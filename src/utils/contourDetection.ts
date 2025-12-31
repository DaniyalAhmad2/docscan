/**
 * Contour Detection Utilities
 * Find and process contours from edge-detected images
 */

import { Point } from '@/types';

/**
 * Find contours using Moore-Neighbor tracing algorithm
 */
export function findContours(
  edges: Uint8ClampedArray,
  width: number,
  height: number,
  minLength: number = 50
): Point[][] {
  const visited = new Uint8Array(width * height);
  const contours: Point[][] = [];
  
  // Moore neighborhood (8-connected)
  const directions: [number, number][] = [
    [0, -1], [1, -1], [1, 0], [1, 1],
    [0, 1], [-1, 1], [-1, 0], [-1, -1]
  ];
  
  // Find starting points and trace contours
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      
      if (edges[idx] > 0 && visited[idx] === 0) {
        // Check if this is a boundary pixel (has at least one non-edge neighbor)
        let isBoundary = false;
        for (const [dx, dy] of directions) {
          if (edges[(y + dy) * width + (x + dx)] === 0) {
            isBoundary = true;
            break;
          }
        }
        
        if (isBoundary) {
          const contour = traceContour(edges, visited, width, height, x, y, directions);
          if (contour.length >= minLength) {
            contours.push(contour);
          }
        }
      }
    }
  }
  
  return contours;
}

/**
 * Trace a single contour using Moore-Neighbor algorithm
 */
function traceContour(
  edges: Uint8ClampedArray,
  visited: Uint8Array,
  width: number,
  height: number,
  startX: number,
  startY: number,
  directions: [number, number][]
): Point[] {
  const contour: Point[] = [];
  let x = startX;
  let y = startY;
  let dir = 0; // Starting direction
  
  const maxSteps = width * height;
  let steps = 0;
  
  do {
    const idx = y * width + x;
    if (visited[idx] === 0) {
      contour.push({ x, y });
      visited[idx] = 1;
    }
    
    // Find next boundary pixel (rotate clockwise from backtrack direction)
    let found = false;
    const startDir = (dir + 5) % 8; // Start from backtrack direction + 1
    
    for (let i = 0; i < 8; i++) {
      const checkDir = (startDir + i) % 8;
      const [dx, dy] = directions[checkDir];
      const nx = x + dx;
      const ny = y + dy;
      
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        if (edges[ny * width + nx] > 0) {
          x = nx;
          y = ny;
          dir = checkDir;
          found = true;
          break;
        }
      }
    }
    
    if (!found) break;
    steps++;
  } while ((x !== startX || y !== startY) && steps < maxSteps);
  
  return contour;
}

/**
 * Simplify contour using Douglas-Peucker algorithm
 */
export function simplifyContour(contour: Point[], epsilon: number): Point[] {
  if (contour.length < 3) return contour;
  
  // Find the point with the maximum distance from the line between first and last
  let maxDist = 0;
  let maxIdx = 0;
  const first = contour[0];
  const last = contour[contour.length - 1];
  
  for (let i = 1; i < contour.length - 1; i++) {
    const dist = perpendicularDistance(contour[i], first, last);
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }
  
  // If max distance is greater than epsilon, recursively simplify
  if (maxDist > epsilon) {
    const left = simplifyContour(contour.slice(0, maxIdx + 1), epsilon);
    const right = simplifyContour(contour.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  } else {
    return [first, last];
  }
}

/**
 * Calculate perpendicular distance from point to line
 */
function perpendicularDistance(point: Point, lineStart: Point, lineEnd: Point): number {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  
  if (dx === 0 && dy === 0) {
    return Math.sqrt((point.x - lineStart.x) ** 2 + (point.y - lineStart.y) ** 2);
  }
  
  const t = ((point.x - lineStart.x) * dx + (point.y - lineStart.y) * dy) / (dx * dx + dy * dy);
  
  const nearestX = lineStart.x + t * dx;
  const nearestY = lineStart.y + t * dy;
  
  return Math.sqrt((point.x - nearestX) ** 2 + (point.y - nearestY) ** 2);
}

/**
 * Compute convex hull using Graham scan algorithm
 */
export function convexHull(points: Point[]): Point[] {
  if (points.length < 3) return points;
  
  // Find the lowest point (and leftmost if tied)
  let lowest = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].y > points[lowest].y || 
        (points[i].y === points[lowest].y && points[i].x < points[lowest].x)) {
      lowest = i;
    }
  }
  
  const pivot = points[lowest];
  
  // Sort points by polar angle with respect to pivot
  const sorted = points
    .filter((_, i) => i !== lowest)
    .map(p => ({
      point: p,
      angle: Math.atan2(p.y - pivot.y, p.x - pivot.x),
      dist: (p.x - pivot.x) ** 2 + (p.y - pivot.y) ** 2
    }))
    .sort((a, b) => {
      if (Math.abs(a.angle - b.angle) < 1e-10) {
        return a.dist - b.dist;
      }
      return a.angle - b.angle;
    })
    .map(item => item.point);
  
  // Build hull
  const hull: Point[] = [pivot];
  
  for (const p of sorted) {
    while (hull.length >= 2 && crossProduct(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) {
      hull.pop();
    }
    hull.push(p);
  }
  
  return hull;
}

/**
 * Cross product of vectors OA and OB
 */
function crossProduct(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/**
 * Calculate polygon area using Shoelace formula
 */
export function polygonArea(points: Point[]): number {
  if (points.length < 3) return 0;
  
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    area += points[i].x * points[j].y;
    area -= points[j].x * points[i].y;
  }
  
  return Math.abs(area) / 2;
}

/**
 * Calculate contour perimeter
 */
export function contourPerimeter(points: Point[]): number {
  let perimeter = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    perimeter += Math.sqrt(
      (points[j].x - points[i].x) ** 2 + (points[j].y - points[i].y) ** 2
    );
  }
  return perimeter;
}

/**
 * Get bounding rectangle of contour
 */
export function boundingRect(points: Point[]): { x: number; y: number; width: number; height: number } {
  let minX = Infinity, minY = Infinity;
  let maxX = -Infinity, maxY = -Infinity;
  
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY
  };
}

/**
 * Get centroid of polygon
 */
export function centroid(points: Point[]): Point {
  let cx = 0, cy = 0;
  for (const p of points) {
    cx += p.x;
    cy += p.y;
  }
  return { x: cx / points.length, y: cy / points.length };
}

/**
 * Simple contour finding using flood-fill like approach
 * Better for thresholded binary images
 */
export function findContoursSimple(
  binary: Uint8ClampedArray,
  width: number,
  height: number,
  minLength: number = 30
): Point[][] {
  const visited = new Uint8Array(width * height);
  const contours: Point[][] = [];
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      
      // Look for edge pixels (white pixel next to black pixel)
      if (binary[idx] > 0 && visited[idx] === 0) {
        // Check if this is a border pixel
        let isBorder = false;
        if (binary[idx - 1] === 0 || binary[idx + 1] === 0 ||
            binary[idx - width] === 0 || binary[idx + width] === 0) {
          isBorder = true;
        }
        
        if (isBorder) {
          const contour = traceContourSimple(binary, visited, width, height, x, y);
          if (contour.length >= minLength) {
            contours.push(contour);
          }
        }
      }
    }
  }
  
  return contours;
}

/**
 * Simple contour tracing
 */
function traceContourSimple(
  binary: Uint8ClampedArray,
  visited: Uint8Array,
  width: number,
  height: number,
  startX: number,
  startY: number
): Point[] {
  const contour: Point[] = [];
  const stack: [number, number][] = [[startX, startY]];
  const directions = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  
  while (stack.length > 0 && contour.length < 10000) {
    const [x, y] = stack.pop()!;
    const idx = y * width + x;
    
    if (visited[idx]) continue;
    visited[idx] = 1;
    
    // Check if this is still a border pixel
    let isBorder = false;
    for (const [dx, dy] of directions) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        if (binary[ny * width + nx] === 0) {
          isBorder = true;
          break;
        }
      }
    }
    
    if (isBorder) {
      contour.push({ x, y });
      
      // Add neighbors to stack
      for (const [dx, dy] of directions) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const nidx = ny * width + nx;
          if (binary[nidx] > 0 && !visited[nidx]) {
            stack.push([nx, ny]);
          }
        }
      }
    }
  }
  
  return contour;
}
