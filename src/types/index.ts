// Point type
export interface Point {
  x: number;
  y: number;
}

// Detected document/quadrilateral
export interface DetectedDocument {
  id: string;
  corners: [Point, Point, Point, Point]; // Top-left, Top-right, Bottom-right, Bottom-left
  confidence: number;
  area: number;
  aspectRatio: number;
  isSpread?: boolean; // Two-page spread detection
}

// Debug information from processing
export interface DebugInfo {
  grayImage?: ImageData;
  edgeImage?: ImageData;
  thresholdImage?: ImageData;
  contourCount: number;
  candidateCount: number;
}

// Image processing result
export interface ProcessingResult {
  documents: DetectedDocument[];
  processingTime: number;
  imageWidth: number;
  imageHeight: number;
  edgeImageData?: ImageData;
  debug?: DebugInfo;
}

// Processing options
export interface ProcessingOptions {
  cannyLow: number;
  cannyHigh: number;
  blurRadius: number;
  minAreaRatio: number;
  maxAreaRatio: number;
  adaptiveThreshold: boolean;
  detectMultiple: boolean;
}

// App state
export type AppView = 'upload' | 'processing' | 'result' | 'crop';

// Scanned document output
export interface ScannedDocument {
  id: string;
  originalImage: string;
  croppedImage: string;
  corners: [Point, Point, Point, Point];
  timestamp: number;
}
