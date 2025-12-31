import { useRef, useEffect, useState, useCallback } from 'react';
import { DetectedDocument, Point } from '@/types';

interface DocumentOverlayProps {
  imageUrl: string;
  documents: DetectedDocument[];
  selectedDocument: DetectedDocument | null;
  onSelectDocument: (doc: DetectedDocument) => void;
  onUpdateCorners: (docId: string, corners: [Point, Point, Point, Point]) => void;
  editable?: boolean;
}

export function DocumentOverlay({
  imageUrl,
  documents,
  selectedDocument,
  onSelectDocument,
  onUpdateCorners,
  editable = true
}: DocumentOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [draggingCorner, setDraggingCorner] = useState<number | null>(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageDimensions, setImageDimensions] = useState({ width: 0, height: 0 });

  // Handle image load
  const handleImageLoad = useCallback(() => {
    if (imageRef.current) {
      setImageDimensions({
        width: imageRef.current.naturalWidth,
        height: imageRef.current.naturalHeight
      });
      setImageLoaded(true);
    }
  }, []);

  // Calculate scale when image loads or container resizes
  useEffect(() => {
    const updateScale = () => {
      if (!containerRef.current || !imageLoaded || imageDimensions.width === 0) return;
      
      const container = containerRef.current;
      const containerWidth = container.clientWidth;
      const containerHeight = container.clientHeight;
      
      if (containerWidth === 0 || containerHeight === 0) return;
      
      const scaleX = containerWidth / imageDimensions.width;
      const scaleY = containerHeight / imageDimensions.height;
      const newScale = Math.min(scaleX, scaleY);
      
      const scaledWidth = imageDimensions.width * newScale;
      const scaledHeight = imageDimensions.height * newScale;
      
      setScale(newScale);
      setOffset({
        x: (containerWidth - scaledWidth) / 2,
        y: (containerHeight - scaledHeight) / 2
      });
    };

    updateScale();
    
    // Use ResizeObserver for more reliable resize detection
    const resizeObserver = new ResizeObserver(updateScale);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }
    
    window.addEventListener('resize', updateScale);
    return () => {
      window.removeEventListener('resize', updateScale);
      resizeObserver.disconnect();
    };
  }, [imageLoaded, imageDimensions]);

  // Convert image coordinates to screen coordinates
  const toScreen = useCallback((point: Point): Point => ({
    x: point.x * scale + offset.x,
    y: point.y * scale + offset.y
  }), [scale, offset]);

  // Convert screen coordinates to image coordinates
  const toImage = useCallback((point: Point): Point => ({
    x: (point.x - offset.x) / scale,
    y: (point.y - offset.y) / scale
  }), [scale, offset]);

  // Handle corner dragging
  const handlePointerDown = useCallback((e: React.PointerEvent, cornerIndex: number) => {
    if (!editable || !selectedDocument) return;
    
    e.preventDefault();
    e.stopPropagation();
    setDraggingCorner(cornerIndex);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, [editable, selectedDocument]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (draggingCorner === null || !selectedDocument || !containerRef.current) return;
    
    const rect = containerRef.current.getBoundingClientRect();
    const screenPoint = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
    
    const imagePoint = toImage(screenPoint);
    
    // Clamp to image bounds
    const img = imageRef.current;
    if (img) {
      imagePoint.x = Math.max(0, Math.min(img.naturalWidth, imagePoint.x));
      imagePoint.y = Math.max(0, Math.min(img.naturalHeight, imagePoint.y));
    }
    
    const newCorners = [...selectedDocument.corners] as [Point, Point, Point, Point];
    newCorners[draggingCorner] = imagePoint;
    
    onUpdateCorners(selectedDocument.id, newCorners);
  }, [draggingCorner, selectedDocument, toImage, onUpdateCorners]);

  const handlePointerUp = useCallback(() => {
    setDraggingCorner(null);
  }, []);

  // Create SVG path for polygon
  const createPolygonPath = (corners: Point[]): string => {
    const screenCorners = corners.map(toScreen);
    return screenCorners.map((p, i) => 
      `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`
    ).join(' ') + ' Z';
  };

  const scaledWidth = imageDimensions.width * scale;
  const scaledHeight = imageDimensions.height * scale;

  return (
    <div 
      ref={containerRef}
      className="relative w-full h-full min-h-[300px] overflow-hidden bg-black/20 rounded-xl"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Image */}
      <img
        ref={imageRef}
        src={imageUrl}
        alt="Document"
        onLoad={handleImageLoad}
        className="absolute object-contain"
        style={{
          left: offset.x,
          top: offset.y,
          width: scaledWidth > 0 ? scaledWidth : 'auto',
          height: scaledHeight > 0 ? scaledHeight : 'auto',
          maxWidth: '100%',
          maxHeight: '100%'
        }}
        draggable={false}
      />

      {/* SVG Overlay */}
      {imageLoaded && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          <defs>
            {/* Gradient for selection */}
            <linearGradient id="selectionGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.2" />
            </linearGradient>
            
            {/* Glow filter */}
            <filter id="glow">
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Unselected documents */}
          {documents
            .filter(doc => doc.id !== selectedDocument?.id)
            .map(doc => (
              <g key={doc.id} className="pointer-events-auto cursor-pointer">
                <path
                  d={createPolygonPath(doc.corners)}
                  fill="rgba(59, 130, 246, 0.1)"
                  stroke="rgba(59, 130, 246, 0.5)"
                  strokeWidth="2"
                  strokeDasharray="8 4"
                  onClick={() => onSelectDocument(doc)}
                />
              </g>
            ))}

          {/* Selected document */}
          {selectedDocument && (
            <g>
              {/* Fill */}
              <path
                d={createPolygonPath(selectedDocument.corners)}
                fill="url(#selectionGradient)"
                className="animate-pulse"
              />
              
              {/* Border */}
              <path
                d={createPolygonPath(selectedDocument.corners)}
                fill="none"
                stroke="#3b82f6"
                strokeWidth="3"
                filter="url(#glow)"
              />

              {/* Corner handles */}
              {editable && selectedDocument.corners.map((corner, i) => {
                const screenPoint = toScreen(corner);
                return (
                  <g 
                    key={i} 
                    className="pointer-events-auto cursor-move"
                    onPointerDown={(e) => handlePointerDown(e, i)}
                  >
                    {/* Outer ring */}
                    <circle
                      cx={screenPoint.x}
                      cy={screenPoint.y}
                      r="16"
                      fill="rgba(59, 130, 246, 0.2)"
                      stroke="#3b82f6"
                      strokeWidth="2"
                    />
                    {/* Inner dot */}
                    <circle
                      cx={screenPoint.x}
                      cy={screenPoint.y}
                      r="6"
                      fill="#3b82f6"
                    />
                    {/* Touch area */}
                    <circle
                      cx={screenPoint.x}
                      cy={screenPoint.y}
                      r="24"
                      fill="transparent"
                    />
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      )}

      {/* Document info badges */}
      {imageLoaded && documents.map(doc => {
        const center = {
          x: (doc.corners[0].x + doc.corners[2].x) / 2,
          y: (doc.corners[0].y + doc.corners[2].y) / 2
        };
        const screenCenter = toScreen(center);
        const isSelected = doc.id === selectedDocument?.id;
        
        return (
          <div
            key={`badge-${doc.id}`}
            className={`
              absolute transform -translate-x-1/2 -translate-y-1/2
              px-2 py-1 rounded-full text-xs font-medium
              transition-all duration-200 cursor-pointer
              ${isSelected 
                ? 'bg-primary-500 text-white scale-110' 
                : 'bg-white/90 text-gray-700 hover:bg-white'
              }
            `}
            style={{ left: screenCenter.x, top: screenCenter.y }}
            onClick={() => !isSelected && onSelectDocument(doc)}
          >
            {Math.round(doc.confidence * 100)}% {doc.isSpread ? '(Spread)' : ''}
          </div>
        );
      })}
    </div>
  );
}
