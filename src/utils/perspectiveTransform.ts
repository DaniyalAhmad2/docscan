/**
 * Perspective Transform Utilities
 * Apply perspective correction to extract document from image
 */

import { Point } from '@/types';

/**
 * Compute perspective transform matrix using 4-point correspondence
 * Maps source quadrilateral to destination rectangle
 */
export function computePerspectiveMatrix(
  src: [Point, Point, Point, Point],
  dst: [Point, Point, Point, Point]
): number[] {
  // Create the system of equations for homography
  // H * src = dst (in homogeneous coordinates)
  
  const A: number[][] = [];
  const b: number[] = [];
  
  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;
    
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dx);
    b.push(dy);
  }
  
  // Solve using Gaussian elimination
  const h = solveLinearSystem(A, b);
  
  // Return 3x3 matrix as flat array
  return [...h, 1];
}

/**
 * Solve linear system Ax = b using Gaussian elimination with partial pivoting
 */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const augmented: number[][] = A.map((row, i) => [...row, b[i]]);
  
  // Forward elimination
  for (let col = 0; col < n; col++) {
    // Find pivot
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(augmented[row][col]) > Math.abs(augmented[maxRow][col])) {
        maxRow = row;
      }
    }
    
    // Swap rows
    [augmented[col], augmented[maxRow]] = [augmented[maxRow], augmented[col]];
    
    // Eliminate column
    for (let row = col + 1; row < n; row++) {
      const factor = augmented[row][col] / augmented[col][col];
      for (let j = col; j <= n; j++) {
        augmented[row][j] -= factor * augmented[col][j];
      }
    }
  }
  
  // Back substitution
  const x = new Array(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = augmented[row][n];
    for (let col = row + 1; col < n; col++) {
      sum -= augmented[row][col] * x[col];
    }
    x[row] = sum / augmented[row][row];
  }
  
  return x;
}

/**
 * Apply perspective transform to a point
 */
export function transformPoint(point: Point, matrix: number[]): Point {
  const x = point.x;
  const y = point.y;
  
  const w = matrix[6] * x + matrix[7] * y + matrix[8];
  const newX = (matrix[0] * x + matrix[1] * y + matrix[2]) / w;
  const newY = (matrix[3] * x + matrix[4] * y + matrix[5]) / w;
  
  return { x: newX, y: newY };
}

/**
 * Compute inverse perspective transform matrix
 */
export function inversePerspectiveMatrix(matrix: number[]): number[] {
  // Reshape to 3x3
  const m = [
    [matrix[0], matrix[1], matrix[2]],
    [matrix[3], matrix[4], matrix[5]],
    [matrix[6], matrix[7], matrix[8]]
  ];
  
  // Calculate determinant
  const det = 
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  
  if (Math.abs(det) < 1e-10) {
    throw new Error('Matrix is singular');
  }
  
  // Calculate adjugate matrix
  const adj = [
    [
      m[1][1] * m[2][2] - m[1][2] * m[2][1],
      m[0][2] * m[2][1] - m[0][1] * m[2][2],
      m[0][1] * m[1][2] - m[0][2] * m[1][1]
    ],
    [
      m[1][2] * m[2][0] - m[1][0] * m[2][2],
      m[0][0] * m[2][2] - m[0][2] * m[2][0],
      m[0][2] * m[1][0] - m[0][0] * m[1][2]
    ],
    [
      m[1][0] * m[2][1] - m[1][1] * m[2][0],
      m[0][1] * m[2][0] - m[0][0] * m[2][1],
      m[0][0] * m[1][1] - m[0][1] * m[1][0]
    ]
  ];
  
  // Divide by determinant
  return [
    adj[0][0] / det, adj[0][1] / det, adj[0][2] / det,
    adj[1][0] / det, adj[1][1] / det, adj[1][2] / det,
    adj[2][0] / det, adj[2][1] / det, adj[2][2] / det
  ];
}

/**
 * Calculate output dimensions for perspective-corrected document
 */
export function calculateOutputDimensions(
  corners: [Point, Point, Point, Point],
  maxWidth: number = 2000,
  maxHeight: number = 2000
): { width: number; height: number } {
  // Calculate the widths and heights
  const topWidth = distance(corners[0], corners[1]);
  const bottomWidth = distance(corners[3], corners[2]);
  const leftHeight = distance(corners[0], corners[3]);
  const rightHeight = distance(corners[1], corners[2]);
  
  // Use the maximum of parallel edges
  let width = Math.max(topWidth, bottomWidth);
  let height = Math.max(leftHeight, rightHeight);
  
  // Scale down if too large
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  width = Math.round(width * scale);
  height = Math.round(height * scale);
  
  return { width, height };
}

/**
 * Distance between two points
 */
function distance(a: Point, b: Point): number {
  return Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2);
}

/**
 * Apply perspective transform to crop and correct document from image
 */
export function perspectiveTransform(
  sourceCanvas: HTMLCanvasElement,
  corners: [Point, Point, Point, Point],
  outputWidth?: number,
  outputHeight?: number
): HTMLCanvasElement {
  // Calculate output dimensions
  const dims = calculateOutputDimensions(corners);
  const width = outputWidth || dims.width;
  const height = outputHeight || dims.height;
  
  // Create output canvas
  const outputCanvas = document.createElement('canvas');
  outputCanvas.width = width;
  outputCanvas.height = height;
  const ctx = outputCanvas.getContext('2d', { willReadFrequently: true })!;
  
  // Define destination corners (rectangle)
  const dst: [Point, Point, Point, Point] = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height }
  ];
  
  // Get source image data
  const sourceCtx = sourceCanvas.getContext('2d', { willReadFrequently: true })!;
  const sourceData = sourceCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
  const outputData = ctx.createImageData(width, height);
  
  // Compute inverse transform (from output to source)
  const matrix = computePerspectiveMatrix(dst, corners);
  
  // Apply transform with bilinear interpolation
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Transform output pixel to source coordinates
      const srcPoint = transformPoint({ x, y }, matrix);
      const srcX = srcPoint.x;
      const srcY = srcPoint.y;
      
      // Bilinear interpolation
      const color = bilinearInterpolate(sourceData, srcX, srcY);
      
      const idx = (y * width + x) * 4;
      outputData.data[idx] = color.r;
      outputData.data[idx + 1] = color.g;
      outputData.data[idx + 2] = color.b;
      outputData.data[idx + 3] = color.a;
    }
  }
  
  ctx.putImageData(outputData, 0, 0);
  return outputCanvas;
}

/**
 * Bilinear interpolation for smooth pixel sampling
 */
function bilinearInterpolate(
  imageData: ImageData,
  x: number,
  y: number
): { r: number; g: number; b: number; a: number } {
  const { data, width, height } = imageData;
  
  // Clamp coordinates
  x = Math.max(0, Math.min(width - 1, x));
  y = Math.max(0, Math.min(height - 1, y));
  
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  
  const xFrac = x - x0;
  const yFrac = y - y0;
  
  // Get pixel values at four corners
  const getPixel = (px: number, py: number) => {
    const idx = (py * width + px) * 4;
    return {
      r: data[idx],
      g: data[idx + 1],
      b: data[idx + 2],
      a: data[idx + 3]
    };
  };
  
  const p00 = getPixel(x0, y0);
  const p10 = getPixel(x1, y0);
  const p01 = getPixel(x0, y1);
  const p11 = getPixel(x1, y1);
  
  // Interpolate
  const interpolate = (c00: number, c10: number, c01: number, c11: number) => {
    const top = c00 * (1 - xFrac) + c10 * xFrac;
    const bottom = c01 * (1 - xFrac) + c11 * xFrac;
    return Math.round(top * (1 - yFrac) + bottom * yFrac);
  };
  
  return {
    r: interpolate(p00.r, p10.r, p01.r, p11.r),
    g: interpolate(p00.g, p10.g, p01.g, p11.g),
    b: interpolate(p00.b, p10.b, p01.b, p11.b),
    a: interpolate(p00.a, p10.a, p01.a, p11.a)
  };
}

/**
 * Convert canvas to data URL
 */
export function canvasToDataURL(
  canvas: HTMLCanvasElement,
  format: 'image/png' | 'image/jpeg' = 'image/jpeg',
  quality: number = 0.92
): string {
  return canvas.toDataURL(format, quality);
}

/**
 * Convert canvas to Blob
 */
export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: 'image/png' | 'image/jpeg' = 'image/jpeg',
  quality: number = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Failed to create blob'));
        }
      },
      format,
      quality
    );
  });
}
