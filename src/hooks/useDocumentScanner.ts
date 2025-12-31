import { useState, useCallback } from 'react';
import { 
  ProcessingResult, 
  ProcessingOptions, 
  DetectedDocument,
  ScannedDocument,
  Point 
} from '@/types';
import { detectDocumentsFromImage, loadImage, getImageData } from '@/utils/documentDetection';
import { perspectiveTransform, canvasToDataURL } from '@/utils/perspectiveTransform';
import { DEFAULT_OPTIONS } from '@/utils/imageProcessing';

interface UseDocumentScannerReturn {
  // State
  isProcessing: boolean;
  result: ProcessingResult | null;
  error: string | null;
  scannedDocuments: ScannedDocument[];
  selectedDocument: DetectedDocument | null;
  originalImageUrl: string | null;
  
  // Actions
  processImage: (source: string | File, options?: Partial<ProcessingOptions>) => Promise<void>;
  selectDocument: (doc: DetectedDocument | null) => void;
  updateCorners: (docId: string, corners: [Point, Point, Point, Point]) => void;
  cropDocument: (doc: DetectedDocument) => Promise<string>;
  saveDocument: (doc: DetectedDocument) => Promise<ScannedDocument>;
  removeScannedDocument: (id: string) => void;
  reset: () => void;
}

export function useDocumentScanner(): UseDocumentScannerReturn {
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<ProcessingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scannedDocuments, setScannedDocuments] = useState<ScannedDocument[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<DetectedDocument | null>(null);
  const [originalImageUrl, setOriginalImageUrl] = useState<string | null>(null);
  const [imageSource, setImageSource] = useState<string | File | null>(null);

  const processImage = useCallback(async (
    source: string | File,
    options: Partial<ProcessingOptions> = {}
  ) => {
    setIsProcessing(true);
    setError(null);
    setSelectedDocument(null);
    setImageSource(source);
    
    try {
      // Create URL for display
      if (source instanceof File) {
        const url = URL.createObjectURL(source);
        setOriginalImageUrl(url);
      } else {
        setOriginalImageUrl(source);
      }
      
      // Process the image
      const processingResult = await detectDocumentsFromImage(source, {
        ...DEFAULT_OPTIONS,
        ...options
      });
      
      setResult(processingResult);
      
      // Auto-select the first document if found
      if (processingResult.documents.length > 0) {
        setSelectedDocument(processingResult.documents[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image');
      console.error('Processing error:', err);
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const selectDocument = useCallback((doc: DetectedDocument | null) => {
    setSelectedDocument(doc);
  }, []);

  const updateCorners = useCallback((
    docId: string,
    corners: [Point, Point, Point, Point]
  ) => {
    if (!result) return;
    
    const updatedDocuments = result.documents.map(doc => 
      doc.id === docId ? { ...doc, corners } : doc
    );
    
    setResult({ ...result, documents: updatedDocuments });
    
    if (selectedDocument?.id === docId) {
      setSelectedDocument({ ...selectedDocument, corners });
    }
  }, [result, selectedDocument]);

  const cropDocument = useCallback(async (doc: DetectedDocument): Promise<string> => {
    if (!imageSource) {
      throw new Error('No image loaded');
    }
    
    const img = await loadImage(imageSource);
    const { canvas } = getImageData(img, img.width, img.height);
    
    // Draw original image at full resolution
    const ctx = canvas.getContext('2d')!;
    canvas.width = img.width;
    canvas.height = img.height;
    ctx.drawImage(img, 0, 0);
    
    // Apply perspective transform
    const croppedCanvas = perspectiveTransform(canvas, doc.corners);
    
    return canvasToDataURL(croppedCanvas, 'image/jpeg', 0.92);
  }, [imageSource]);

  const saveDocument = useCallback(async (doc: DetectedDocument): Promise<ScannedDocument> => {
    if (!originalImageUrl) {
      throw new Error('No image loaded');
    }
    
    const croppedImage = await cropDocument(doc);
    
    const scanned: ScannedDocument = {
      id: doc.id,
      originalImage: originalImageUrl,
      croppedImage,
      corners: doc.corners,
      timestamp: Date.now()
    };
    
    setScannedDocuments(prev => [...prev, scanned]);
    
    return scanned;
  }, [originalImageUrl, cropDocument]);

  const removeScannedDocument = useCallback((id: string) => {
    setScannedDocuments(prev => prev.filter(doc => doc.id !== id));
  }, []);

  const reset = useCallback(() => {
    setIsProcessing(false);
    setResult(null);
    setError(null);
    setSelectedDocument(null);
    if (originalImageUrl && originalImageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(originalImageUrl);
    }
    setOriginalImageUrl(null);
    setImageSource(null);
  }, [originalImageUrl]);

  return {
    isProcessing,
    result,
    error,
    scannedDocuments,
    selectedDocument,
    originalImageUrl,
    processImage,
    selectDocument,
    updateCorners,
    cropDocument,
    saveDocument,
    removeScannedDocument,
    reset
  };
}
