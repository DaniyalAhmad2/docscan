import { useEffect, useState, useRef } from 'react';
import { DetectedDocument } from '@/types';
import { perspectiveTransform } from '@/utils/perspectiveTransform';
import { Eye, EyeOff, Maximize2 } from 'lucide-react';

interface CropPreviewProps {
  imageUrl: string;
  document: DetectedDocument;
}

export function CropPreview({ imageUrl, document }: CropPreviewProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let isCancelled = false;

    const generatePreview = async () => {
      setIsLoading(true);
      
      // Load the image
      const img = new Image();
      img.crossOrigin = 'anonymous';
      
      img.onload = async () => {
        if (isCancelled) return;
        
        try {
          // Calculate output dimensions maintaining aspect ratio
          const corners = document.corners;
          
          // Calculate approximate width and height from corners
          const topWidth = Math.hypot(
            corners[1].x - corners[0].x,
            corners[1].y - corners[0].y
          );
          const bottomWidth = Math.hypot(
            corners[2].x - corners[3].x,
            corners[2].y - corners[3].y
          );
          const leftHeight = Math.hypot(
            corners[3].x - corners[0].x,
            corners[3].y - corners[0].y
          );
          const rightHeight = Math.hypot(
            corners[2].x - corners[1].x,
            corners[2].y - corners[1].y
          );
          
          const avgWidth = (topWidth + bottomWidth) / 2;
          const avgHeight = (leftHeight + rightHeight) / 2;
          
          // Scale down for preview (max 400px on longest side)
          const maxSize = 400;
          const scale = Math.min(maxSize / Math.max(avgWidth, avgHeight), 1);
          const outputWidth = Math.round(avgWidth * scale);
          const outputHeight = Math.round(avgHeight * scale);
          
          // Create source canvas from image
          const sourceCanvas = window.document.createElement('canvas');
          sourceCanvas.width = img.naturalWidth;
          sourceCanvas.height = img.naturalHeight;
          const sourceCtx = sourceCanvas.getContext('2d');
          if (!sourceCtx) return;
          sourceCtx.drawImage(img, 0, 0);
          
          // Apply perspective transform
          const resultCanvas = perspectiveTransform(
            sourceCanvas,
            corners,
            outputWidth,
            outputHeight
          );
          
          if (isCancelled) return;
          
          // Convert to data URL
          const url = resultCanvas.toDataURL('image/jpeg', 0.9);
          setPreviewUrl(url);
        } catch (error) {
          console.error('Error generating preview:', error);
        } finally {
          if (!isCancelled) {
            setIsLoading(false);
          }
        }
      };
      
      img.onerror = () => {
        if (!isCancelled) {
          setIsLoading(false);
        }
      };
      
      img.src = imageUrl;
    };

    generatePreview();

    return () => {
      isCancelled = true;
    };
  }, [imageUrl, document.corners]);

  if (!showPreview) {
    return (
      <button
        onClick={() => setShowPreview(true)}
        className="absolute bottom-20 right-4 z-10 flex items-center gap-2
          px-3 py-2 glass rounded-lg text-white/80 hover:text-white
          transition-colors"
      >
        <Eye className="w-4 h-4" />
        <span className="text-sm">Show Preview</span>
      </button>
    );
  }

  return (
    <>
      {/* Preview panel */}
      <div 
        className={`absolute z-10 glass rounded-xl overflow-hidden shadow-2xl
          transition-all duration-300 ${
            isExpanded 
              ? 'inset-4' 
              : 'bottom-20 right-4 w-48 sm:w-56 h-auto'
          }`}
      >
        {/* Preview header */}
        <div className="flex items-center justify-between px-3 py-2 bg-black/30">
          <span className="text-white/80 text-xs font-medium">Crop Preview</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1 text-white/60 hover:text-white transition-colors"
              title={isExpanded ? "Minimize" : "Expand"}
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowPreview(false)}
              className="p-1 text-white/60 hover:text-white transition-colors"
              title="Hide preview"
            >
              <EyeOff className="w-4 h-4" />
            </button>
          </div>
        </div>
        
        {/* Preview content */}
        <div className={`flex items-center justify-center bg-gray-900/50 ${
          isExpanded ? 'p-4 h-[calc(100%-40px)]' : 'p-2'
        }`}>
          {isLoading ? (
            <div className={`flex flex-col items-center justify-center ${
              isExpanded ? 'h-full' : 'h-32'
            }`}>
              <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span className="text-white/60 text-xs mt-2">Generating...</span>
            </div>
          ) : previewUrl ? (
            <img 
              src={previewUrl}
              alt="Crop preview"
              className={`object-contain rounded shadow-lg ${
                isExpanded ? 'max-w-full max-h-full' : 'max-w-full max-h-40'
              }`}
            />
          ) : (
            <div className={`flex items-center justify-center text-white/40 text-xs ${
              isExpanded ? 'h-full' : 'h-32'
            }`}>
              Preview unavailable
            </div>
          )}
        </div>
        
        {/* Preview stats */}
        {previewUrl && !isLoading && (
          <div className="px-3 py-2 bg-black/30 text-white/60 text-xs flex justify-between">
            <span>Confidence: {Math.round(document.confidence * 100)}%</span>
            {document.isSpread && <span className="text-blue-400">2-page spread</span>}
          </div>
        )}
      </div>
      
      <canvas ref={canvasRef} className="hidden" />
    </>
  );
}
