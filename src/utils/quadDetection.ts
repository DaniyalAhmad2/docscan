/**
 * Quadrilateral Detection Utilities
 * Find rectangular/quadrilateral shapes that likely represent documents
 */

import { Point, DetectedDocument } from '@/types';
import { 
  simplifyContour, 
  convexHull, 
  polygonArea, 
  contourPerimeter,
  boundingRect
} from './contourDetection';

/**
 * Find quadrilateral approximation of a contour
 */
export function findQuadrilateral(contour: Point[]): Point[] | null {
  if (contour.length < 4) return null;
  
  // Get convex hull first
  const hull = convexHull(contour);
  if (hull.length < 4) return null;
  
  // Try different epsilon values for simplification - more values for better detection
  const perimeter = contourPerimeter(hull);
  const epsilons = [0.01, 0.015, 0.02, 0.025, 0.03, 0.04, 0.05, 0.06, 0.08, 0.1, 0.12, 0.15];
  
  for (const epsilonRatio of epsilons) {
    const epsilon = perimeter * epsilonRatio;
    const simplified = simplifyContour(hull, epsilon);
    
    if (simplified.length === 4) {
      // Found a quadrilateral
      const ordered = orderCorners(simplified);
      if (isValidQuadrilateral(ordered)) {
        return ordered;
      }
    }
    
    // Also try with 5 or 6 points and merge close ones
    if (simplified.length >= 4 && simplified.length <= 6) {
      const merged = mergeClosePoints(simplified, perimeter * 0.05);
      if (merged.length === 4) {
        const ordered = orderCorners(merged);
        if (isValidQuadrilateral(ordered)) {
          return ordered;
        }
      }
    }
  }
  
  // If we can't get exactly 4 points, try to find the 4 best corners
  if (hull.length >= 4) {
    const corners = findBestFourCorners(hull);
    if (corners && isValidQuadrilateral(corners)) {
      return orderCorners(corners);
    }
  }
  
  // Last resort: use bounding rectangle of the convex hull
  const rect = boundingRect(hull);
  if (rect.width > 20 && rect.height > 20) {
    const rectCorners: Point[] = [
      { x: rect.x, y: rect.y },
      { x: rect.x + rect.width, y: rect.y },
      { x: rect.x + rect.width, y: rect.y + rect.height },
      { x: rect.x, y: rect.y + rect.height }
    ];
    return rectCorners;
  }
  
  return null;
}

/**
 * Merge points that are very close together
 */
function mergeClosePoints(points: Point[], threshold: number): Point[] {
  const merged: Point[] = [];
  const used = new Set<number>();
  
  for (let i = 0; i < points.length; i++) {
    if (used.has(i)) continue;
    
    let sumX = points[i].x;
    let sumY = points[i].y;
    let count = 1;
    
    for (let j = i + 1; j < points.length; j++) {
      if (used.has(j)) continue;
      
      const dist = distance(points[i], points[j]);
      if (dist < threshold) {
        sumX += points[j].x;
        sumY += points[j].y;
        count++;
        used.add(j);
      }
    }
    
    merged.push({ x: sumX / count, y: sumY / count });
    used.add(i);
  }
  
  return merged;
}

/**
 * Find the 4 best corner points from a polygon
 */
function findBestFourCorners(points: Point[]): Point[] | null {
  if (points.length < 4) return null;
  
  // Calculate angles at each vertex
  const angles: { point: Point; angle: number; index: number }[] = [];
  
  for (let i = 0; i < points.length; i++) {
    const prev = points[(i - 1 + points.length) % points.length];
    const curr = points[i];
    const next = points[(i + 1) % points.length];
    
    const angle = calculateAngle(prev, curr, next);
    angles.push({ point: curr, angle, index: i });
  }
  
  // Sort by angle (smaller angles = sharper corners)
  angles.sort((a, b) => a.angle - b.angle);
  
  // Take the 4 sharpest corners that are well-distributed
  const selectedCorners: Point[] = [];
  const usedIndices = new Set<number>();
  
  for (const corner of angles) {
    if (selectedCorners.length >= 4) break;
    
    // Check if this corner is far enough from already selected ones
    let farEnough = true;
    const minDistance = contourPerimeter(points) / 8;
    
    for (const selected of selectedCorners) {
      const dist = distance(corner.point, selected);
      if (dist < minDistance) {
        farEnough = false;
        break;
      }
    }
    
    if (farEnough) {
      selectedCorners.push(corner.point);
      usedIndices.add(corner.index);
    }
  }
  
  if (selectedCorners.length === 4) {
    return selectedCorners;
  }
  
  return null;
}

/**
 * Calculate angle at vertex B in triangle ABC
 */
function calculateAngle(a: Point, b: Point, c: Point): number {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  
  const dot = v1.x * v2.x + v1.y * v2.y;
  const cross = v1.x * v2.y - v1.y * v2.x;
  
  return Math.abs(Math.atan2(cross, dot));
}

/**
 * Distance between two points
 */
function distance(a: Point, b: Point): number {
  return Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2);
}

/**
 * Order corners: top-left, top-right, bottom-right, bottom-left
 */
export function orderCorners(corners: Point[]): [Point, Point, Point, Point] {
  // Sort by y coordinate
  const sorted = [...corners].sort((a, b) => a.y - b.y);
  
  // Top two and bottom two
  const top = sorted.slice(0, 2).sort((a, b) => a.x - b.x);
  const bottom = sorted.slice(2, 4).sort((a, b) => a.x - b.x);
  
  return [
    top[0],      // Top-left
    top[1],      // Top-right
    bottom[1],   // Bottom-right
    bottom[0]    // Bottom-left
  ];
}

/**
 * Check if quadrilateral is valid (convex and reasonable shape)
 */
export function isValidQuadrilateral(corners: Point[]): boolean {
  if (corners.length !== 4) return false;
  
  // Check convexity - allow some tolerance
  const signs: number[] = [];
  for (let i = 0; i < 4; i++) {
    const p1 = corners[i];
    const p2 = corners[(i + 1) % 4];
    const p3 = corners[(i + 2) % 4];
    
    const cross = (p2.x - p1.x) * (p3.y - p2.y) - (p2.y - p1.y) * (p3.x - p2.x);
    signs.push(Math.sign(cross));
  }
  
  // All cross products should have the same sign for a convex polygon
  // Be more lenient - allow if mostly same sign
  const positives = signs.filter(s => s > 0).length;
  const negatives = signs.filter(s => s < 0).length;
  if (positives > 0 && negatives > 0 && Math.min(positives, negatives) > 1) {
    return false;
  }
  
  // Check that no edge is too short relative to others
  const edges: number[] = [];
  for (let i = 0; i < 4; i++) {
    edges.push(distance(corners[i], corners[(i + 1) % 4]));
  }
  
  const minEdge = Math.min(...edges);
  const maxEdge = Math.max(...edges);
  
  // Edge ratio shouldn't be too extreme - be more lenient
  if (maxEdge / minEdge > 20) return false;
  
  // Check angles aren't too extreme - be more lenient
  for (let i = 0; i < 4; i++) {
    const angle = calculateAngle(
      corners[(i - 1 + 4) % 4],
      corners[i],
      corners[(i + 1) % 4]
    );
    
    // Angles should be between 20 and 160 degrees (more lenient)
    const degrees = (angle * 180) / Math.PI;
    if (degrees < 20 || degrees > 160) return false;
  }
  
  return true;
}

/**
 * Calculate confidence score for a detected document
 */
export function calculateConfidence(
  corners: [Point, Point, Point, Point],
  imageWidth: number,
  imageHeight: number
): number {
  let score = 1.0;
  
  // 1. Rectangularity score (how close angles are to 90 degrees)
  const angles: number[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = calculateAngle(
      corners[(i - 1 + 4) % 4],
      corners[i],
      corners[(i + 1) % 4]
    );
    angles.push((angle * 180) / Math.PI);
  }
  
  const angleDeviation = angles.reduce((sum, a) => sum + Math.abs(90 - a), 0) / 4;
  score *= Math.max(0, 1 - angleDeviation / 45);
  
  // 2. Aspect ratio score (documents usually have aspect ratio 1:1 to 1:2)
  const topWidth = distance(corners[0], corners[1]);
  const bottomWidth = distance(corners[3], corners[2]);
  const leftHeight = distance(corners[0], corners[3]);
  const rightHeight = distance(corners[1], corners[2]);
  
  const avgWidth = (topWidth + bottomWidth) / 2;
  const avgHeight = (leftHeight + rightHeight) / 2;
  const aspectRatio = Math.max(avgWidth, avgHeight) / Math.min(avgWidth, avgHeight);
  
  if (aspectRatio >= 1 && aspectRatio <= 2) {
    score *= 1.0;
  } else if (aspectRatio <= 3) {
    score *= 0.8;
  } else {
    score *= 0.5;
  }
  
  // 3. Parallel edges score
  const widthRatio = Math.min(topWidth, bottomWidth) / Math.max(topWidth, bottomWidth);
  const heightRatio = Math.min(leftHeight, rightHeight) / Math.max(leftHeight, rightHeight);
  score *= (widthRatio + heightRatio) / 2;
  
  // 4. Size score (shouldn't be too small)
  const area = polygonArea(corners);
  const imageArea = imageWidth * imageHeight;
  const areaRatio = area / imageArea;
  
  if (areaRatio < 0.05) {
    score *= 0.5;
  } else if (areaRatio < 0.1) {
    score *= 0.8;
  }
  
  return Math.max(0, Math.min(1, score));
}

/**
 * Detect if a quadrilateral likely represents a two-page spread
 */
export function isPageSpread(
  corners: [Point, Point, Point, Point],
  imageWidth: number
): boolean {
  const topWidth = distance(corners[0], corners[1]);
  const leftHeight = distance(corners[0], corners[3]);
  
  // A spread is typically wider than tall with ratio > 1.5
  const aspectRatio = topWidth / leftHeight;
  
  // Check if it spans most of the image width
  const widthRatio = topWidth / imageWidth;
  
  return aspectRatio > 1.5 && widthRatio > 0.7;
}

/**
 * Generate unique ID
 */
function generateId(): string {
  return Math.random().toString(36).substring(2, 9);
}

/**
 * Detect documents from contours
 */
export function detectDocuments(
  contours: Point[][],
  imageWidth: number,
  imageHeight: number,
  minAreaRatio: number = 0.05,
  maxAreaRatio: number = 0.95,
  detectMultiple: boolean = true
): DetectedDocument[] {
  const imageArea = imageWidth * imageHeight;
  const minArea = imageArea * minAreaRatio;
  const maxArea = imageArea * maxAreaRatio;
  
  const candidates: DetectedDocument[] = [];
  
  console.log(`detectDocuments: Processing ${contours.length} contours, minArea=${minArea}, maxArea=${maxArea}`);
  
  for (let i = 0; i < contours.length; i++) {
    const contour = contours[i];
    const quad = findQuadrilateral(contour);
    if (!quad) {
      // Log large contours that failed to find quad
      if (contour.length > 100) {
        console.log(`Contour ${i}: ${contour.length} points, failed to find quad`);
      }
      continue;
    }
    
    const area = polygonArea(quad);
    const areaRatio = area / imageArea;
    
    if (area < minArea) {
      console.log(`Contour ${i}: area ${area.toFixed(0)} (${(areaRatio * 100).toFixed(1)}%) too small`);
      continue;
    }
    if (area > maxArea) {
      console.log(`Contour ${i}: area ${area.toFixed(0)} (${(areaRatio * 100).toFixed(1)}%) too large`);
      continue;
    }
    
    const corners = quad as [Point, Point, Point, Point];
    if (!isValidQuadrilateral(corners)) {
      console.log(`Contour ${i}: invalid quadrilateral shape`);
      continue;
    }
    
    const confidence = calculateConfidence(corners, imageWidth, imageHeight);
    console.log(`Contour ${i}: area ${(areaRatio * 100).toFixed(1)}%, confidence ${(confidence * 100).toFixed(0)}%`);
    
    // Lower confidence threshold to 0.15
    if (confidence < 0.15) {
      console.log(`Contour ${i}: confidence too low`);
      continue;
    }
    
    const topWidth = distance(corners[0], corners[1]);
    const leftHeight = distance(corners[0], corners[3]);
    
    candidates.push({
      id: generateId(),
      corners,
      confidence,
      area,
      aspectRatio: topWidth / leftHeight,
      isSpread: isPageSpread(corners, imageWidth)
    });
  }
  
  console.log(`detectDocuments: Found ${candidates.length} candidates`);
  
  // Sort by confidence and area (prefer larger documents with higher confidence)
  candidates.sort((a, b) => {
    const scoreA = a.confidence * 0.5 + (a.area / imageArea) * 0.5;
    const scoreB = b.confidence * 0.5 + (b.area / imageArea) * 0.5;
    return scoreB - scoreA;
  });
  
  if (!detectMultiple) {
    return candidates.slice(0, 1);
  }
  
  // Remove overlapping detections
  return removeOverlapping(candidates);
}

/**
 * Remove overlapping document detections
 */
function removeOverlapping(documents: DetectedDocument[]): DetectedDocument[] {
  const result: DetectedDocument[] = [];
  
  for (const doc of documents) {
    let overlaps = false;
    
    for (const existing of result) {
      if (computeOverlap(doc.corners, existing.corners) > 0.5) {
        overlaps = true;
        break;
      }
    }
    
    if (!overlaps) {
      result.push(doc);
    }
  }
  
  return result;
}

/**
 * Compute overlap ratio between two quadrilaterals
 */
function computeOverlap(
  corners1: [Point, Point, Point, Point],
  corners2: [Point, Point, Point, Point]
): number {
  const rect1 = boundingRect(corners1);
  const rect2 = boundingRect(corners2);
  
  // Simple bounding box overlap
  const overlapX = Math.max(0, 
    Math.min(rect1.x + rect1.width, rect2.x + rect2.width) - 
    Math.max(rect1.x, rect2.x)
  );
  const overlapY = Math.max(0,
    Math.min(rect1.y + rect1.height, rect2.y + rect2.height) -
    Math.max(rect1.y, rect2.y)
  );
  
  const overlapArea = overlapX * overlapY;
  const minArea = Math.min(
    rect1.width * rect1.height,
    rect2.width * rect2.height
  );
  
  return overlapArea / minArea;
}

/**
 * Create a fallback document that covers most of the image
 * Used when no document is detected - allows user to manually adjust
 */
export function createFallbackDocument(
  width: number,
  height: number
): DetectedDocument {
  // Create a rectangle with 10% margin
  const margin = 0.1;
  const corners: [Point, Point, Point, Point] = [
    { x: width * margin, y: height * margin },                    // Top-left
    { x: width * (1 - margin), y: height * margin },             // Top-right
    { x: width * (1 - margin), y: height * (1 - margin) },       // Bottom-right
    { x: width * margin, y: height * (1 - margin) }              // Bottom-left
  ];
  
  const area = (width * (1 - 2 * margin)) * (height * (1 - 2 * margin));
  
  return {
    id: 'fallback-' + Math.random().toString(36).substring(2, 9),
    corners,
    confidence: 0.3, // Low confidence since it's a fallback
    area,
    aspectRatio: width / height,
    isSpread: width > height * 1.5
  };
}
