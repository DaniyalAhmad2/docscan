import { useRef, useEffect, useState } from 'react';
import { X, Layers } from 'lucide-react';

interface DebugInfo {
  grayImage?: ImageData;
  edgeImage?: ImageData;
  thresholdImage?: ImageData;
  contourCount: number;
  candidateCount: number;
}

interface DebugViewProps {
  debug: DebugInfo;
  originalImageUrl: string;
  onClose: () => void;
}

type ViewMode = 'original' | 'grayscale' | 'edges' | 'threshold';

export function DebugView({ debug, originalImageUrl, onClose }: DebugViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('edges');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let imageData: ImageData | undefined;
    
    switch (viewMode) {
      case 'grayscale':
        imageData = debug.grayImage;
        break;
      case 'edges':
        imageData = debug.edgeImage;
        break;
      case 'threshold':
        imageData = debug.thresholdImage;
        break;
      case 'original':
        // Load original image
        const img = new Image();
        img.onload = () => {
          canvas.width = img.width;
          canvas.height = img.height;
          ctx.drawImage(img, 0, 0);
        };
        img.src = originalImageUrl;
        return;
    }

    if (imageData) {
      canvas.width = imageData.width;
      canvas.height = imageData.height;
      ctx.putImageData(imageData, 0, 0);
    }
  }, [viewMode, debug, originalImageUrl]);

  const modes: { key: ViewMode; label: string; available: boolean }[] = [
    { key: 'original', label: 'Original', available: true },
    { key: 'grayscale', label: 'Grayscale', available: !!debug.grayImage },
    { key: 'edges', label: 'Edges', available: !!debug.edgeImage },
    { key: 'threshold', label: 'Threshold', available: !!debug.thresholdImage },
  ];

  return (
    <div className="fixed inset-0 bg-black/90 z-50 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-black/50">
        <h2 className="text-white font-semibold flex items-center gap-2">
          <Layers className="w-5 h-5" />
          Processing Debug View
        </h2>
        <button
          onClick={onClose}
          className="p-2 text-white hover:bg-white/20 rounded-full"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* View mode tabs */}
      <div className="flex gap-2 p-4 bg-black/30 overflow-x-auto">
        {modes.map(mode => (
          <button
            key={mode.key}
            onClick={() => mode.available && setViewMode(mode.key)}
            disabled={!mode.available}
            className={`px-4 py-2 rounded-lg font-medium whitespace-nowrap transition-colors
              ${viewMode === mode.key 
                ? 'bg-primary-500 text-white' 
                : mode.available
                  ? 'bg-white/10 text-white/80 hover:bg-white/20'
                  : 'bg-white/5 text-white/30 cursor-not-allowed'
              }`}
          >
            {mode.label}
          </button>
        ))}
      </div>

      {/* Canvas display */}
      <div className="flex-1 overflow-auto p-4 flex items-center justify-center">
        <canvas
          ref={canvasRef}
          className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
          style={{ background: '#1a1a1a' }}
        />
      </div>

      {/* Stats bar */}
      <div className="p-4 bg-black/50 flex flex-wrap gap-6 text-white/80 text-sm">
        <div>
          <span className="text-white/50">Contours found:</span>
          <span className="ml-2 font-medium">{debug.contourCount}</span>
        </div>
        <div>
          <span className="text-white/50">Document candidates:</span>
          <span className="ml-2 font-medium">{debug.candidateCount}</span>
        </div>
        {debug.edgeImage && (
          <div>
            <span className="text-white/50">Processed size:</span>
            <span className="ml-2 font-medium">
              {debug.edgeImage.width} × {debug.edgeImage.height}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
