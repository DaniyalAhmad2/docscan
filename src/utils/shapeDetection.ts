/**
 * Shape Detection Utilities
 * Find rectangles and quadrilaterals in edge-detected images
 */

import { Point, DetectedDocument } from '@/types';

/**
 * Find all closed contours from edge image
 */
export function findAllContours(
  edges: Uint8ClampedArray,
  width: number,
  height: number,
  minPerimeter: number = 100
): Point[][] {
  const visited = new Uint8Array(width * height);
  const contours: Point[][] = [];
  
  // 8-connected neighborhood
  const dx = [1, 1, 0, -1, -1, -1, 0, 1];
  const dy = [0, 1, 1, 1, 0, -1, -1, -1];
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      
      if (edges[idx] > 0 && visited[idx] === 0) {
        // Check if it's a border pixel (edge pixel with at least one non-edge neighbor)
        let isBorder = false;
        for (let d = 0; d < 8; d++) {
          const nx = x + dx[d];
          const ny = y + dy[d];
          if (edges[ny * width + nx] === 0) {
            isBorder = true;
            break;
          }
        }
        
        if (isBorder) {
          const contour = traceContour(edges, visited, width, height, x, y, dx, dy);
          if (contour.length >= minPerimeter / 2) {
            contours.push(contour);
          }
        }
      }
    }
  }
  
  return contours;
}

/**
 * Trace a contour starting from a point
 */
function traceContour(
  edges: Uint8ClampedArray,
  visited: Uint8Array,
  width: number,
  height: number,
  startX: number,
  startY: number,
  dx: number[],
  dy: number[]
): Point[] {
  const contour: Point[] = [];
  let x = startX;
  let y = startY;
  let prevDir = 0;
  
  const maxIterations = width * height;
  let iterations = 0;
  
  do {
    const idx = y * width + x;
    if (visited[idx] === 0) {
      contour.push({ x, y });
      visited[idx] = 1;
    }
    
    // Find next edge pixel, starting from direction opposite to where we came from
    let found = false;
    const startDir = (prevDir + 5) % 8;
    
    for (let i = 0; i < 8; i++) {
      const dir = (startDir + i) % 8;
      const nx = x + dx[dir];
      const ny = y + dy[dir];
      
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nidx = ny * width + nx;
        if (edges[nidx] > 0 && visited[nidx] === 0) {
          x = nx;
          y = ny;
          prevDir = dir;
          found = true;
          break;
        }
      }
    }
    
    if (!found) break;
    iterations++;
  } while (iterations < maxIterations && (x !== startX || y !== startY));
  
  return contour;
}

/**
 * Approximate a contour with fewer points using Douglas-Peucker algorithm
 */
export function approximatePolygon(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points;
  
  // Find point furthest from line between first and last
  let maxDist = 0;
  let maxIdx = 0;
  const start = points[0];
  const end = points[points.length - 1];
  
  for (let i = 1; i < points.length - 1; i++) {
    const dist = pointToLineDistance(points[i], start, end);
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }
  
  if (maxDist > epsilon) {
    const left = approximatePolygon(points.slice(0, maxIdx + 1), epsilon);
    const right = approximatePolygon(points.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  
  return [start, end];
}

/**
 * Distance from point to line segment
 */
function pointToLineDistance(point: Point, lineStart: Point, lineEnd: Point): number {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  const lenSq = dx * dx + dy * dy;
  
  if (lenSq === 0) {
    return Math.sqrt((point.x - lineStart.x) ** 2 + (point.y - lineStart.y) ** 2);
  }
  
  let t = ((point.x - lineStart.x) * dx + (point.y - lineStart.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  
  const projX = lineStart.x + t * dx;
  const projY = lineStart.y + t * dy;
  
  return Math.sqrt((point.x - projX) ** 2 + (point.y - projY) ** 2);
}

/**
 * Get convex hull of points using Graham scan
 */
export function convexHull(points: Point[]): Point[] {
  if (points.length < 3) return points;
  
  // Find bottom-most point (and leftmost if tie)
  let start = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].y > points[start].y || 
        (points[i].y === points[start].y && points[i].x < points[start].x)) {
      start = i;
    }
  }
  
  const pivot = points[start];
  
  // Sort by polar angle
  const sorted = points
    .filter((_, i) => i !== start)
    .map(p => ({
      point: p,
      angle: Math.atan2(p.y - pivot.y, p.x - pivot.x)
    }))
    .sort((a, b) => a.angle - b.angle)
    .map(p => p.point);
  
  const hull: Point[] = [pivot];
  
  for (const p of sorted) {
    while (hull.length >= 2) {
      const a = hull[hull.length - 2];
      const b = hull[hull.length - 1];
      const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
      if (cross <= 0) {
        hull.pop();
      } else {
        break;
      }
    }
    hull.push(p);
  }
  
  return hull;
}

/**
 * Try to fit a quadrilateral to a contour
 * Returns 4 corners if successful, null otherwise
 */
export function fitQuadrilateral(contour: Point[]): Point[] | null {
  if (contour.length < 4) return null;
  
  // Get convex hull first
  const hull = convexHull(contour);
  if (hull.length < 4) return null;
  
  // Calculate perimeter for epsilon
  let perimeter = 0;
  for (let i = 0; i < hull.length; i++) {
    const j = (i + 1) % hull.length;
    perimeter += Math.sqrt(
      (hull[j].x - hull[i].x) ** 2 + (hull[j].y - hull[i].y) ** 2
    );
  }
  
  // Try different epsilon values to get exactly 4 points
  const epsilons = [0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.08, 0.1, 0.12, 0.15];
  
  for (const eps of epsilons) {
    const approx = approximatePolygon([...hull, hull[0]], eps * perimeter);
    // Remove duplicate last point if present
    const polygon = approx[approx.length - 1].x === approx[0].x && 
                    approx[approx.length - 1].y === approx[0].y
      ? approx.slice(0, -1)
      : approx;
    
    if (polygon.length === 4) {
      return orderCorners(polygon);
    }
  }
  
  // If we can't get exactly 4, find the 4 most prominent corners
  if (hull.length >= 4) {
    const corners = findFourCorners(hull);
    if (corners) {
      return orderCorners(corners);
    }
  }
  
  return null;
}

/**
 * Find 4 best corner points from a hull
 */
function findFourCorners(hull: Point[]): Point[] | null {
  if (hull.length < 4) return null;
  
  // Calculate angle at each vertex
  const angles: { point: Point; angle: number }[] = [];
  
  for (let i = 0; i < hull.length; i++) {
    const prev = hull[(i - 1 + hull.length) % hull.length];
    const curr = hull[i];
    const next = hull[(i + 1) % hull.length];
    
    const v1 = { x: prev.x - curr.x, y: prev.y - curr.y };
    const v2 = { x: next.x - curr.x, y: next.y - curr.y };
    
    const dot = v1.x * v2.x + v1.y * v2.y;
    const cross = v1.x * v2.y - v1.y * v2.x;
    const angle = Math.abs(Math.atan2(cross, dot));
    
    angles.push({ point: curr, angle });
  }
  
  // Sort by angle (smaller = sharper corner)
  angles.sort((a, b) => a.angle - b.angle);
  
  // Take 4 sharpest corners that are well-separated
  const selected: Point[] = [];
  const minDist = Math.sqrt(
    (hull[0].x - hull[Math.floor(hull.length/2)].x) ** 2 +
    (hull[0].y - hull[Math.floor(hull.length/2)].y) ** 2
  ) / 4;
  
  for (const { point } of angles) {
    if (selected.length >= 4) break;
    
    let farEnough = true;
    for (const sel of selected) {
      const dist = Math.sqrt((point.x - sel.x) ** 2 + (point.y - sel.y) ** 2);
      if (dist < minDist) {
        farEnough = false;
        break;
      }
    }
    
    if (farEnough) {
      selected.push(point);
    }
  }
  
  return selected.length === 4 ? selected : null;
}

/**
 * Order corners: top-left, top-right, bottom-right, bottom-left
 */
export function orderCorners(corners: Point[]): [Point, Point, Point, Point] {
  // Sort by y first
  const sorted = [...corners].sort((a, b) => a.y - b.y);
  
  // Top two and bottom two
  const top = sorted.slice(0, 2).sort((a, b) => a.x - b.x);
  const bottom = sorted.slice(2, 4).sort((a, b) => a.x - b.x);
  
  return [top[0], top[1], bottom[1], bottom[0]];
}

/**
 * Calculate area of a polygon
 */
export function polygonArea(points: Point[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    area += points[i].x * points[j].y;
    area -= points[j].x * points[i].y;
  }
  return Math.abs(area) / 2;
}

/**
 * Check if a quadrilateral is valid (reasonable shape for a document)
 */
export function isValidDocumentShape(corners: Point[]): boolean {
  if (corners.length !== 4) return false;
  
  // Check it's convex
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const p1 = corners[i];
    const p2 = corners[(i + 1) % 4];
    const p3 = corners[(i + 2) % 4];
    
    const cross = (p2.x - p1.x) * (p3.y - p2.y) - (p2.y - p1.y) * (p3.x - p2.x);
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== 0 && Math.sign(cross) !== sign) return false;
  }
  
  // Check edge lengths are reasonable
  const edges: number[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    edges.push(Math.sqrt(
      (corners[j].x - corners[i].x) ** 2 + 
      (corners[j].y - corners[i].y) ** 2
    ));
  }
  
  const minEdge = Math.min(...edges);
  const maxEdge = Math.max(...edges);
  
  // Edges shouldn't be too different (max 15:1 ratio)
  if (minEdge < 10 || maxEdge / minEdge > 15) return false;
  
  // Check angles are reasonable (between 30 and 150 degrees)
  for (let i = 0; i < 4; i++) {
    const prev = corners[(i - 1 + 4) % 4];
    const curr = corners[i];
    const next = corners[(i + 1) % 4];
    
    const v1 = { x: prev.x - curr.x, y: prev.y - curr.y };
    const v2 = { x: next.x - curr.x, y: next.y - curr.y };
    
    const dot = v1.x * v2.x + v1.y * v2.y;
    const len1 = Math.sqrt(v1.x * v1.x + v1.y * v1.y);
    const len2 = Math.sqrt(v2.x * v2.x + v2.y * v2.y);
    
    if (len1 === 0 || len2 === 0) return false;
    
    const cosAngle = dot / (len1 * len2);
    const angle = Math.acos(Math.max(-1, Math.min(1, cosAngle))) * 180 / Math.PI;
    
    if (angle < 30 || angle > 150) return false;
  }
  
  return true;
}

/**
 * Generate unique ID
 */
function generateId(): string {
  return Math.random().toString(36).substring(2, 9);
}

/**
 * Detect all documents (rectangles/quadrilaterals) from edge image
 */
export function detectAllDocuments(
  edges: Uint8ClampedArray,
  width: number,
  height: number,
  options: {
    minAreaRatio?: number;
    maxAreaRatio?: number;
  } = {}
): DetectedDocument[] {
  const {
    minAreaRatio = 0.02,  // Minimum 2% of image
    maxAreaRatio = 0.98   // Maximum 98% of image
  } = options;
  
  const imageArea = width * height;
  const minArea = imageArea * minAreaRatio;
  const maxArea = imageArea * maxAreaRatio;
  
  // Find all contours
  const contours = findAllContours(edges, width, height, 50);
  console.log(`Found ${contours.length} contours`);
  
  const documents: DetectedDocument[] = [];
  
  for (const contour of contours) {
    // Try to fit a quadrilateral
    const quad = fitQuadrilateral(contour);
    if (!quad) continue;
    
    // Check area
    const area = polygonArea(quad);
    if (area < minArea || area > maxArea) continue;
    
    // Validate shape
    if (!isValidDocumentShape(quad)) continue;
    
    const corners = quad as [Point, Point, Point, Point];
    
    // Calculate confidence based on how rectangular it is
    const confidence = calculateRectangularity(corners);
    
    // Calculate aspect ratio
    const topWidth = Math.sqrt(
      (corners[1].x - corners[0].x) ** 2 + (corners[1].y - corners[0].y) ** 2
    );
    const leftHeight = Math.sqrt(
      (corners[3].x - corners[0].x) ** 2 + (corners[3].y - corners[0].y) ** 2
    );
    
    documents.push({
      id: generateId(),
      corners,
      confidence,
      area,
      aspectRatio: topWidth / leftHeight,
      isSpread: topWidth > leftHeight * 1.5
    });
  }
  
  // Sort by area (largest first) and remove overlapping
  documents.sort((a, b) => b.area - a.area);
  
  return removeOverlapping(documents);
}

/**
 * Calculate how rectangular a quadrilateral is (0-1)
 */
function calculateRectangularity(corners: [Point, Point, Point, Point]): number {
  // Calculate angles at each corner
  let angleSum = 0;
  
  for (let i = 0; i < 4; i++) {
    const prev = corners[(i - 1 + 4) % 4];
    const curr = corners[i];
    const next = corners[(i + 1) % 4];
    
    const v1 = { x: prev.x - curr.x, y: prev.y - curr.y };
    const v2 = { x: next.x - curr.x, y: next.y - curr.y };
    
    const dot = v1.x * v2.x + v1.y * v2.y;
    const len1 = Math.sqrt(v1.x * v1.x + v1.y * v1.y);
    const len2 = Math.sqrt(v2.x * v2.x + v2.y * v2.y);
    
    const cosAngle = dot / (len1 * len2);
    const angle = Math.acos(Math.max(-1, Math.min(1, cosAngle))) * 180 / Math.PI;
    
    // How close to 90 degrees?
    angleSum += Math.abs(90 - angle);
  }
  
  // Average deviation from 90 degrees
  const avgDeviation = angleSum / 4;
  
  // Convert to 0-1 score (0 deviation = 1.0, 45 deviation = 0)
  return Math.max(0, 1 - avgDeviation / 45);
}

/**
 * Remove overlapping document detections
 */
function removeOverlapping(documents: DetectedDocument[]): DetectedDocument[] {
  const result: DetectedDocument[] = [];
  
  for (const doc of documents) {
    let dominated = false;
    
    for (const existing of result) {
      const overlap = calculateOverlap(doc.corners, existing.corners);
      if (overlap > 0.5) {
        dominated = true;
        break;
      }
    }
    
    if (!dominated) {
      result.push(doc);
    }
  }
  
  return result;
}

/**
 * Calculate overlap between two quadrilaterals (0-1)
 */
function calculateOverlap(
  corners1: [Point, Point, Point, Point],
  corners2: [Point, Point, Point, Point]
): number {
  // Use bounding box overlap as approximation
  const bbox1 = getBoundingBox(corners1);
  const bbox2 = getBoundingBox(corners2);
  
  const overlapX = Math.max(0,
    Math.min(bbox1.x + bbox1.width, bbox2.x + bbox2.width) -
    Math.max(bbox1.x, bbox2.x)
  );
  const overlapY = Math.max(0,
    Math.min(bbox1.y + bbox1.height, bbox2.y + bbox2.height) -
    Math.max(bbox1.y, bbox2.y)
  );
  
  const overlapArea = overlapX * overlapY;
  const minArea = Math.min(bbox1.width * bbox1.height, bbox2.width * bbox2.height);
  
  return minArea > 0 ? overlapArea / minArea : 0;
}

/**
 * Get bounding box of corners
 */
function getBoundingBox(corners: Point[]): { x: number; y: number; width: number; height: number } {
  let minX = Infinity, minY = Infinity;
  let maxX = -Infinity, maxY = -Infinity;
  
  for (const p of corners) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
