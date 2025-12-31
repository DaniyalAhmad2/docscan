/**
 * Image Processing Utilities
 * Pure image processing functions for document detection
 * No AI/ML - uses classical computer vision techniques
 */

import { ProcessingOptions } from '@/types';

// Default processing options
export const DEFAULT_OPTIONS: ProcessingOptions = {
  cannyLow: 50,
  cannyHigh: 150,
  blurRadius: 2,
  minAreaRatio: 0.05, // Minimum 5% of image area
  maxAreaRatio: 0.95, // Maximum 95% of image area
  adaptiveThreshold: true,
  detectMultiple: true,
};

/**
 * Load image from file or URL
 */
export async function loadImage(source: string | File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    
    if (source instanceof File) {
      const reader = new FileReader();
      reader.onload = (e) => {
        img.src = e.target?.result as string;
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(source);
    } else {
      img.src = source;
    }
  });
}

/**
 * Get ImageData from image
 */
export function getImageData(
  img: HTMLImageElement,
  maxWidth: number = 1200,
  maxHeight: number = 1200
): { imageData: ImageData; scale: number; canvas: HTMLCanvasElement } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  
  // Scale down for performance while maintaining aspect ratio
  let scale = 1;
  if (img.width > maxWidth || img.height > maxHeight) {
    scale = Math.min(maxWidth / img.width, maxHeight / img.height);
  }
  
  canvas.width = Math.floor(img.width * scale);
  canvas.height = Math.floor(img.height * scale);
  
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  
  return { imageData, scale, canvas };
}

/**
 * Convert to grayscale
 */
export function toGrayscale(imageData: ImageData): Uint8ClampedArray {
  const { data, width, height } = imageData;
  const gray = new Uint8ClampedArray(width * height);
  
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    // Luminance formula
    gray[i] = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
  }
  
  return gray;
}

/**
 * Gaussian blur
 */
export function gaussianBlur(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number = 2
): Uint8ClampedArray {
  // Generate Gaussian kernel
  const size = radius * 2 + 1;
  const kernel: number[] = [];
  const sigma = radius / 2;
  let sum = 0;
  
  for (let i = 0; i < size; i++) {
    const x = i - radius;
    const g = Math.exp(-(x * x) / (2 * sigma * sigma));
    kernel.push(g);
    sum += g;
  }
  
  // Normalize kernel
  for (let i = 0; i < size; i++) {
    kernel[i] /= sum;
  }
  
  const temp = new Uint8ClampedArray(width * height);
  const result = new Uint8ClampedArray(width * height);
  
  // Horizontal pass
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let val = 0;
      for (let k = -radius; k <= radius; k++) {
        const px = Math.min(Math.max(x + k, 0), width - 1);
        val += gray[y * width + px] * kernel[k + radius];
      }
      temp[y * width + x] = val;
    }
  }
  
  // Vertical pass
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let val = 0;
      for (let k = -radius; k <= radius; k++) {
        const py = Math.min(Math.max(y + k, 0), height - 1);
        val += temp[py * width + x] * kernel[k + radius];
      }
      result[y * width + x] = val;
    }
  }
  
  return result;
}

/**
 * Sobel edge detection with gradient magnitude and direction
 */
export function sobelEdgeDetection(
  gray: Uint8ClampedArray,
  width: number,
  height: number
): { magnitude: Float32Array; direction: Float32Array } {
  const magnitude = new Float32Array(width * height);
  const direction = new Float32Array(width * height);
  
  // Sobel kernels
  const sobelX = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const sobelY = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let gx = 0;
      let gy = 0;
      
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const idx = (y + ky) * width + (x + kx);
          const kidx = (ky + 1) * 3 + (kx + 1);
          gx += gray[idx] * sobelX[kidx];
          gy += gray[idx] * sobelY[kidx];
        }
      }
      
      const idx = y * width + x;
      magnitude[idx] = Math.sqrt(gx * gx + gy * gy);
      direction[idx] = Math.atan2(gy, gx);
    }
  }
  
  return { magnitude, direction };
}

/**
 * Non-maximum suppression for edge thinning
 */
export function nonMaxSuppression(
  magnitude: Float32Array,
  direction: Float32Array,
  width: number,
  height: number
): Float32Array {
  const result = new Float32Array(width * height);
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const angle = direction[idx];
      const mag = magnitude[idx];
      
      // Quantize angle to 4 directions
      let neighbor1: number, neighbor2: number;
      const absAngle = Math.abs(angle);
      
      if (absAngle < Math.PI / 8 || absAngle > 7 * Math.PI / 8) {
        // Horizontal edge
        neighbor1 = magnitude[y * width + (x - 1)];
        neighbor2 = magnitude[y * width + (x + 1)];
      } else if (absAngle >= Math.PI / 8 && absAngle < 3 * Math.PI / 8) {
        // Diagonal (/)
        neighbor1 = magnitude[(y - 1) * width + (x + 1)];
        neighbor2 = magnitude[(y + 1) * width + (x - 1)];
      } else if (absAngle >= 3 * Math.PI / 8 && absAngle < 5 * Math.PI / 8) {
        // Vertical edge
        neighbor1 = magnitude[(y - 1) * width + x];
        neighbor2 = magnitude[(y + 1) * width + x];
      } else {
        // Diagonal (\)
        neighbor1 = magnitude[(y - 1) * width + (x - 1)];
        neighbor2 = magnitude[(y + 1) * width + (x + 1)];
      }
      
      // Suppress if not local maximum
      if (mag >= neighbor1 && mag >= neighbor2) {
        result[idx] = mag;
      }
    }
  }
  
  return result;
}

/**
 * Double threshold and hysteresis for Canny edge detection
 */
export function hysteresisThreshold(
  edges: Float32Array,
  width: number,
  height: number,
  lowThreshold: number,
  highThreshold: number
): Uint8ClampedArray {
  const result = new Uint8ClampedArray(width * height);
  const STRONG = 255;
  const WEAK = 128;
  
  // Apply double threshold
  for (let i = 0; i < edges.length; i++) {
    if (edges[i] >= highThreshold) {
      result[i] = STRONG;
    } else if (edges[i] >= lowThreshold) {
      result[i] = WEAK;
    }
  }
  
  // Hysteresis: connect weak edges to strong edges
  let changed = true;
  while (changed) {
    changed = false;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        if (result[idx] === WEAK) {
          // Check 8-neighbors for strong edge
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (result[(y + dy) * width + (x + dx)] === STRONG) {
                result[idx] = STRONG;
                changed = true;
                break;
              }
            }
            if (result[idx] === STRONG) break;
          }
        }
      }
    }
  }
  
  // Remove remaining weak edges
  for (let i = 0; i < result.length; i++) {
    if (result[i] !== STRONG) {
      result[i] = 0;
    }
  }
  
  return result;
}

/**
 * Apply adaptive threshold based on image statistics
 */
export function computeAdaptiveThresholds(
  magnitude: Float32Array
): { low: number; high: number } {
  // Calculate statistics
  let sum = 0;
  let count = 0;
  let max = 0;
  
  for (let i = 0; i < magnitude.length; i++) {
    if (magnitude[i] > 0) {
      sum += magnitude[i];
      count++;
      if (magnitude[i] > max) max = magnitude[i];
    }
  }
  
  const mean = count > 0 ? sum / count : 0;
  
  // Use Otsu-like method to find thresholds
  const high = Math.min(mean * 1.5, max * 0.5);
  const low = high * 0.4;
  
  return { low: Math.max(low, 20), high: Math.max(high, 50) };
}

/**
 * Full Canny edge detection pipeline
 */
export function cannyEdgeDetection(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  options: ProcessingOptions
): Uint8ClampedArray {
  // Apply Gaussian blur
  const blurred = gaussianBlur(gray, width, height, options.blurRadius);
  
  // Sobel edge detection
  const { magnitude, direction } = sobelEdgeDetection(blurred, width, height);
  
  // Compute thresholds
  let lowThreshold = options.cannyLow;
  let highThreshold = options.cannyHigh;
  
  if (options.adaptiveThreshold) {
    const adaptive = computeAdaptiveThresholds(magnitude);
    lowThreshold = adaptive.low;
    highThreshold = adaptive.high;
  }
  
  // Non-maximum suppression
  const thinEdges = nonMaxSuppression(magnitude, direction, width, height);
  
  // Hysteresis threshold
  return hysteresisThreshold(thinEdges, width, height, lowThreshold, highThreshold);
}

/**
 * Convert edge array to ImageData for visualization
 */
export function edgesToImageData(
  edges: Uint8ClampedArray,
  width: number,
  height: number
): ImageData {
  const imageData = new ImageData(width, height);
  
  for (let i = 0; i < edges.length; i++) {
    const idx = i * 4;
    const val = edges[i];
    imageData.data[idx] = val;
    imageData.data[idx + 1] = val;
    imageData.data[idx + 2] = val;
    imageData.data[idx + 3] = 255;
  }
  
  return imageData;
}

/**
 * Dilate edges to connect broken lines
 */
export function dilateEdges(
  edges: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number = 1
): Uint8ClampedArray {
  const result = new Uint8ClampedArray(width * height);
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let maxVal = 0;
      
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const ny = y + dy;
          const nx = x + dx;
          
          if (ny >= 0 && ny < height && nx >= 0 && nx < width) {
            maxVal = Math.max(maxVal, edges[ny * width + nx]);
          }
        }
      }
      
      result[y * width + x] = maxVal;
    }
  }
  
  return result;
}

/**
 * Adaptive threshold for document detection
 */
export function adaptiveThreshold(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  blockSize: number = 15,
  c: number = 10
): Uint8ClampedArray {
  const result = new Uint8ClampedArray(width * height);
  const halfBlock = Math.floor(blockSize / 2);
  
  // Calculate integral image for fast mean computation
  const integral = new Float64Array((width + 1) * (height + 1));
  
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      rowSum += gray[y * width + x];
      integral[(y + 1) * (width + 1) + (x + 1)] = 
        rowSum + integral[y * (width + 1) + (x + 1)];
    }
  }
  
  // Apply adaptive threshold
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const y1 = Math.max(0, y - halfBlock);
      const y2 = Math.min(height - 1, y + halfBlock);
      const x1 = Math.max(0, x - halfBlock);
      const x2 = Math.min(width - 1, x + halfBlock);
      
      const area = (y2 - y1 + 1) * (x2 - x1 + 1);
      
      const sum = 
        integral[(y2 + 1) * (width + 1) + (x2 + 1)] -
        integral[y1 * (width + 1) + (x2 + 1)] -
        integral[(y2 + 1) * (width + 1) + x1] +
        integral[y1 * (width + 1) + x1];
      
      const mean = sum / area;
      const threshold = mean - c;
      
      result[y * width + x] = gray[y * width + x] > threshold ? 0 : 255;
    }
  }
  
  return result;
}

/**
 * Simple global threshold (Otsu's method)
 */
export function otsuThreshold(
  gray: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  // Build histogram
  const histogram = new Array(256).fill(0);
  for (let i = 0; i < gray.length; i++) {
    histogram[gray[i]]++;
  }
  
  const total = width * height;
  let sum = 0;
  for (let i = 0; i < 256; i++) {
    sum += i * histogram[i];
  }
  
  let sumB = 0;
  let wB = 0;
  let wF = 0;
  let maxVariance = 0;
  let threshold = 0;
  
  for (let t = 0; t < 256; t++) {
    wB += histogram[t];
    if (wB === 0) continue;
    
    wF = total - wB;
    if (wF === 0) break;
    
    sumB += t * histogram[t];
    
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    
    const variance = wB * wF * (mB - mF) * (mB - mF);
    
    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = t;
    }
  }
  
  const result = new Uint8ClampedArray(width * height);
  for (let i = 0; i < gray.length; i++) {
    result[i] = gray[i] > threshold ? 0 : 255;
  }
  
  return result;
}

/**
 * Find the largest bright rectangular region in the image
 * This is optimized for document detection (white/light paper on darker background)
 */
export function findLargestBrightRegion(
  gray: Uint8ClampedArray,
  width: number,
  height: number
): { x: number; y: number; w: number; h: number; corners: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }] } | null {
  
  // Use Otsu to find threshold
  const histogram = new Array(256).fill(0);
  for (let i = 0; i < gray.length; i++) {
    histogram[gray[i]]++;
  }
  
  const total = width * height;
  let sum = 0;
  for (let i = 0; i < 256; i++) {
    sum += i * histogram[i];
  }
  
  let sumB = 0, wB = 0, maxVariance = 0, threshold = 128;
  
  for (let t = 0; t < 256; t++) {
    wB += histogram[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * histogram[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const variance = wB * wF * (mB - mF) * (mB - mF);
    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = t;
    }
  }
  
  console.log(`Otsu threshold: ${threshold}`);
  
  // Create binary mask (bright pixels = 255)
  const binary = new Uint8ClampedArray(width * height);
  for (let i = 0; i < gray.length; i++) {
    binary[i] = gray[i] > threshold ? 255 : 0;
  }
  
  // Find connected components and get the largest one
  const labels = new Int32Array(width * height);
  let nextLabel = 1;
  const componentSizes: Map<number, number> = new Map();
  const componentBounds: Map<number, { minX: number; maxX: number; minY: number; maxY: number }> = new Map();
  
  // Simple flood-fill labeling
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (binary[idx] === 255 && labels[idx] === 0) {
        // Flood fill this component
        const label = nextLabel++;
        const stack: [number, number][] = [[x, y]];
        let size = 0;
        let minX = x, maxX = x, minY = y, maxY = y;
        
        while (stack.length > 0) {
          const [cx, cy] = stack.pop()!;
          const cidx = cy * width + cx;
          
          if (cx < 0 || cx >= width || cy < 0 || cy >= height) continue;
          if (binary[cidx] !== 255 || labels[cidx] !== 0) continue;
          
          labels[cidx] = label;
          size++;
          minX = Math.min(minX, cx);
          maxX = Math.max(maxX, cx);
          minY = Math.min(minY, cy);
          maxY = Math.max(maxY, cy);
          
          // 4-connected neighbors
          stack.push([cx + 1, cy]);
          stack.push([cx - 1, cy]);
          stack.push([cx, cy + 1]);
          stack.push([cx, cy - 1]);
        }
        
        componentSizes.set(label, size);
        componentBounds.set(label, { minX, maxX, minY, maxY });
      }
    }
  }
  
  // Find largest component that could be a document
  let largestLabel = 0;
  let largestSize = 0;
  const minDocArea = width * height * 0.01; // At least 1% of image
  const maxDocArea = width * height * 0.95; // At most 95% of image
  
  for (const [label, size] of componentSizes) {
    if (size > largestSize && size > minDocArea && size < maxDocArea) {
      const bounds = componentBounds.get(label)!;
      const boundArea = (bounds.maxX - bounds.minX) * (bounds.maxY - bounds.minY);
      const fillRatio = size / boundArea;
      
      // Document should fill at least 50% of its bounding box
      if (fillRatio > 0.5) {
        largestSize = size;
        largestLabel = label;
      }
    }
  }
  
  if (largestLabel === 0) {
    console.log('No suitable bright region found');
    return null;
  }
  
  const bounds = componentBounds.get(largestLabel)!;
  console.log(`Found bright region: ${bounds.minX},${bounds.minY} to ${bounds.maxX},${bounds.maxY}`);
  
  // Now find the actual corners by tracing the boundary
  // Find the 4 extreme points that best represent corners
  const corners = findCornerPoints(binary, labels, largestLabel, width, height, bounds);
  
  return {
    x: bounds.minX,
    y: bounds.minY,
    w: bounds.maxX - bounds.minX,
    h: bounds.maxY - bounds.minY,
    corners
  };
}

/**
 * Find 4 corner points of a labeled region
 */
function findCornerPoints(
  _binary: Uint8ClampedArray,
  labels: Int32Array,
  targetLabel: number,
  width: number,
  height: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number }
): [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }] {
  
  // Collect all boundary points
  const boundaryPoints: { x: number; y: number }[] = [];
  
  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      const idx = y * width + x;
      if (labels[idx] === targetLabel) {
        // Check if this is a boundary pixel
        let isBoundary = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height || labels[ny * width + nx] !== targetLabel) {
            isBoundary = true;
            break;
          }
        }
        if (isBoundary) {
          boundaryPoints.push({ x, y });
        }
      }
    }
  }
  
  if (boundaryPoints.length < 4) {
    // Fallback to bounding box corners
    return [
      { x: bounds.minX, y: bounds.minY },
      { x: bounds.maxX, y: bounds.minY },
      { x: bounds.maxX, y: bounds.maxY },
      { x: bounds.minX, y: bounds.maxY }
    ];
  }
  
  // Find the 4 corners using extreme points method
  // Top-left: minimize x + y
  // Top-right: maximize x - y
  // Bottom-right: maximize x + y
  // Bottom-left: minimize x - y
  
  let topLeft = boundaryPoints[0];
  let topRight = boundaryPoints[0];
  let bottomRight = boundaryPoints[0];
  let bottomLeft = boundaryPoints[0];
  
  let minSum = Infinity, maxSum = -Infinity;
  let minDiff = Infinity, maxDiff = -Infinity;
  
  for (const p of boundaryPoints) {
    const sum = p.x + p.y;
    const diff = p.x - p.y;
    
    if (sum < minSum) {
      minSum = sum;
      topLeft = p;
    }
    if (sum > maxSum) {
      maxSum = sum;
      bottomRight = p;
    }
    if (diff > maxDiff) {
      maxDiff = diff;
      topRight = p;
    }
    if (diff < minDiff) {
      minDiff = diff;
      bottomLeft = p;
    }
  }
  
  return [topLeft, topRight, bottomRight, bottomLeft];
}
