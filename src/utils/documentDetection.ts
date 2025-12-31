/**
 * Document Detection Pipeline
 * Edge detection → Contour finding → Rectangle/Quadrilateral fitting
 * NO AI - Pure image processing approach
 */

import { ProcessingResult, ProcessingOptions, DetectedDocument, Point } from '@/types';
import { 
  loadImage, 
  getImageData, 
  toGrayscale, 
  edgesToImageData,
  DEFAULT_OPTIONS,
  gaussianBlur
} from './imageProcessing';
import { detectAllDocuments } from './shapeDetection';

export interface DebugInfo {
  grayImage?: ImageData;
  edgeImage?: ImageData;
  thresholdImage?: ImageData;
  contourCount: number;
  candidateCount: number;
}

/**
 * Convert Uint8ClampedArray to ImageData
 */
function arrayToImageData(data: Uint8ClampedArray, width: number, height: number): ImageData {
  const imageData = new ImageData(width, height);
  for (let i = 0; i < data.length; i++) {
    const idx = i * 4;
    imageData.data[idx] = data[i];
    imageData.data[idx + 1] = data[i];
    imageData.data[idx + 2] = data[i];
    imageData.data[idx + 3] = 255;
  }
  return imageData;
}

/**
 * Canny edge detection implementation
 */
function cannyEdgeDetection(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  lowThreshold: number,
  highThreshold: number
): Uint8ClampedArray {
  // Compute Sobel gradients
  const gx = new Float32Array(width * height);
  const gy = new Float32Array(width * height);
  const magnitude = new Float32Array(width * height);
  const direction = new Float32Array(width * height);
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      
      // Sobel X kernel: [[-1,0,1],[-2,0,2],[-1,0,1]]
      gx[idx] = 
        -gray[(y-1) * width + (x-1)] + gray[(y-1) * width + (x+1)] +
        -2 * gray[y * width + (x-1)] + 2 * gray[y * width + (x+1)] +
        -gray[(y+1) * width + (x-1)] + gray[(y+1) * width + (x+1)];
      
      // Sobel Y kernel: [[-1,-2,-1],[0,0,0],[1,2,1]]
      gy[idx] = 
        -gray[(y-1) * width + (x-1)] - 2 * gray[(y-1) * width + x] - gray[(y-1) * width + (x+1)] +
        gray[(y+1) * width + (x-1)] + 2 * gray[(y+1) * width + x] + gray[(y+1) * width + (x+1)];
      
      magnitude[idx] = Math.sqrt(gx[idx] * gx[idx] + gy[idx] * gy[idx]);
      direction[idx] = Math.atan2(gy[idx], gx[idx]);
    }
  }
  
  // Non-maximum suppression
  const suppressed = new Float32Array(width * height);
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const angle = direction[idx];
      const mag = magnitude[idx];
      
      // Quantize angle to 4 directions (0, 45, 90, 135 degrees)
      let n1 = 0, n2 = 0;
      const absAngle = Math.abs(angle);
      
      if (absAngle < Math.PI / 8 || absAngle > 7 * Math.PI / 8) {
        // Horizontal edge - compare with vertical neighbors
        n1 = magnitude[y * width + (x - 1)];
        n2 = magnitude[y * width + (x + 1)];
      } else if (absAngle >= Math.PI / 8 && absAngle < 3 * Math.PI / 8) {
        // 45-degree edge
        n1 = magnitude[(y - 1) * width + (x + 1)];
        n2 = magnitude[(y + 1) * width + (x - 1)];
      } else if (absAngle >= 3 * Math.PI / 8 && absAngle < 5 * Math.PI / 8) {
        // Vertical edge - compare with horizontal neighbors
        n1 = magnitude[(y - 1) * width + x];
        n2 = magnitude[(y + 1) * width + x];
      } else {
        // 135-degree edge
        n1 = magnitude[(y - 1) * width + (x - 1)];
        n2 = magnitude[(y + 1) * width + (x + 1)];
      }
      
      // Keep only local maxima
      if (mag >= n1 && mag >= n2) {
        suppressed[idx] = mag;
      }
    }
  }
  
  // Double thresholding and hysteresis
  const result = new Uint8ClampedArray(width * height);
  const STRONG = 255;
  const WEAK = 128;
  
  for (let i = 0; i < suppressed.length; i++) {
    if (suppressed[i] >= highThreshold) {
      result[i] = STRONG;
    } else if (suppressed[i] >= lowThreshold) {
      result[i] = WEAK;
    }
  }
  
  // Hysteresis - promote weak edges connected to strong edges
  let changed = true;
  while (changed) {
    changed = false;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        if (result[idx] === WEAK) {
          // Check 8-connected neighborhood for strong edges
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
    if (result[i] !== STRONG) result[i] = 0;
  }
  
  return result;
}

/**
 * Dilate edges to connect nearby edge pixels
 */
function dilateEdges(
  edges: Uint8ClampedArray,
  width: number,
  height: number,
  iterations: number = 1
): Uint8ClampedArray {
  let current = new Uint8ClampedArray(edges);
  
  for (let iter = 0; iter < iterations; iter++) {
    const next = new Uint8ClampedArray(width * height);
    
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        
        // 3x3 dilation - take max of neighborhood
        let maxVal = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            maxVal = Math.max(maxVal, current[(y + dy) * width + (x + dx)]);
          }
        }
        next[idx] = maxVal;
      }
    }
    
    current = next;
  }
  
  return current;
}

/**
 * Create fallback document covering central area of image
 */
function createFallbackDocument(width: number, height: number): DetectedDocument {
  const margin = 0.1;
  return {
    id: 'fallback-' + Math.random().toString(36).substring(2, 9),
    corners: [
      { x: width * margin, y: height * margin },
      { x: width * (1 - margin), y: height * margin },
      { x: width * (1 - margin), y: height * (1 - margin) },
      { x: width * margin, y: height * (1 - margin) }
    ],
    confidence: 0.2,
    area: width * height * (1 - 2 * margin) ** 2,
    aspectRatio: width / height,
    isSpread: false
  };
}

/**
 * Main document detection pipeline
 * Uses edge detection → contour finding → rectangle fitting
 */
export async function detectDocumentsFromImage(
  source: string | File,
  options: Partial<ProcessingOptions> = {}
): Promise<ProcessingResult & { debug?: DebugInfo }> {
  const startTime = performance.now();
  const opts = { ...DEFAULT_OPTIONS, ...options };
  
  // Load and prepare image
  const img = await loadImage(source);
  const { imageData, scale } = getImageData(img, 1200, 1200);
  const { width, height } = imageData;
  
  console.log(`Processing image: ${width}x${height}, scale: ${scale.toFixed(3)}`);
  
  // Convert to grayscale
  const gray = toGrayscale(imageData);
  
  // Apply Gaussian blur to reduce noise
  const blurred = gaussianBlur(gray, width, height, opts.blurRadius);
  
  let documents: DetectedDocument[] = [];
  let edges: Uint8ClampedArray = new Uint8ClampedArray(0);
  const debug: DebugInfo = { contourCount: 0, candidateCount: 0 };
  
  // Strategy 1: Standard Canny edge detection + Rectangle fitting
  console.log('Strategy 1: Canny edge detection (standard thresholds)...');
  edges = cannyEdgeDetection(blurred, width, height, opts.cannyLow, opts.cannyHigh);
  let dilated = dilateEdges(edges, width, height, 2);
  
  documents = detectAllDocuments(dilated, width, height, {
    minAreaRatio: opts.minAreaRatio,
    maxAreaRatio: opts.maxAreaRatio
  });
  console.log(`Strategy 1: Found ${documents.length} documents`);
  
  // Strategy 2: Lower thresholds for faint edges
  if (documents.length === 0) {
    console.log('Strategy 2: Lower edge thresholds...');
    edges = cannyEdgeDetection(blurred, width, height, 20, 60);
    dilated = dilateEdges(edges, width, height, 3);
    
    documents = detectAllDocuments(dilated, width, height, {
      minAreaRatio: opts.minAreaRatio * 0.5,
      maxAreaRatio: opts.maxAreaRatio
    });
    console.log(`Strategy 2: Found ${documents.length} documents`);
  }
  
  // Strategy 3: Very aggressive for low contrast images
  if (documents.length === 0) {
    console.log('Strategy 3: Aggressive thresholds...');
    edges = cannyEdgeDetection(blurred, width, height, 10, 40);
    dilated = dilateEdges(edges, width, height, 4);
    
    documents = detectAllDocuments(dilated, width, height, {
      minAreaRatio: 0.01,
      maxAreaRatio: 0.99
    });
    console.log(`Strategy 3: Found ${documents.length} documents`);
  }
  
  // Strategy 4: Without blur for sharp images
  if (documents.length === 0) {
    console.log('Strategy 4: Without blur...');
    edges = cannyEdgeDetection(gray, width, height, 30, 100);
    dilated = dilateEdges(edges, width, height, 2);
    
    documents = detectAllDocuments(dilated, width, height, {
      minAreaRatio: 0.01,
      maxAreaRatio: 0.99
    });
    console.log(`Strategy 4: Found ${documents.length} documents`);
  }
  
  // Fallback: If nothing found, create a default document selection
  if (documents.length === 0) {
    console.log('Creating fallback document...');
    documents = [createFallbackDocument(width, height)];
  }
  
  // Scale coordinates back to original image size
  if (scale !== 1) {
    documents = documents.map(doc => ({
      ...doc,
      corners: doc.corners.map(p => ({
        x: p.x / scale,
        y: p.y / scale
      })) as [Point, Point, Point, Point],
      area: doc.area / (scale * scale)
    }));
  }
  
  const processingTime = performance.now() - startTime;
  console.log(`Detection completed in ${processingTime.toFixed(0)}ms, found ${documents.length} document(s)`);
  
  // Create debug images
  debug.edgeImage = edgesToImageData(edges, width, height);
  debug.grayImage = arrayToImageData(gray, width, height);
  debug.contourCount = documents.length;
  debug.candidateCount = documents.length;
  
  return {
    documents,
    processingTime,
    imageWidth: img.width,
    imageHeight: img.height,
    edgeImageData: debug.edgeImage,
    debug
  };
}

/**
 * Quick document detection for preview
 */
export async function quickDetectDocuments(
  source: string | File
): Promise<DetectedDocument[]> {
  const result = await detectDocumentsFromImage(source, {
    blurRadius: 1,
    detectMultiple: true
  });
  
  return result.documents;
}

/**
 * Re-export utilities
 */
export { loadImage, getImageData } from './imageProcessing';
export { perspectiveTransform, canvasToDataURL, canvasToBlob } from './perspectiveTransform';
