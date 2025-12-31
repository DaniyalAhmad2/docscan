import { useState, useCallback } from 'react';
import { 
  X, 
  RotateCcw, 
  ChevronLeft, 
  ChevronRight,
  Crop,
  FileText,
  Layers,
  Bug
} from 'lucide-react';
import { DetectedDocument, ProcessingResult, Point } from '@/types';
import { DocumentOverlay } from './DocumentOverlay';
import { DebugView } from './DebugView';
import { CropPreview } from './CropPreview';

interface ResultViewProps {
  imageUrl: string;
  result: ProcessingResult;
  selectedDocument: DetectedDocument | null;
  onSelectDocument: (doc: DetectedDocument | null) => void;
  onUpdateCorners: (docId: string, corners: [Point, Point, Point, Point]) => void;
  onSaveDocument: (doc: DetectedDocument) => Promise<void>;
  onReset: () => void;
  isSaving: boolean;
}

export function ResultView({
  imageUrl,
  result,
  selectedDocument,
  onSelectDocument,
  onUpdateCorners,
  onSaveDocument,
  onReset,
  isSaving
}: ResultViewProps) {
  const [showStats, setShowStats] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const { documents, processingTime, imageWidth, imageHeight, debug } = result;

  const handlePrevDocument = useCallback(() => {
    if (!selectedDocument || documents.length <= 1) return;
    const currentIndex = documents.findIndex(d => d.id === selectedDocument.id);
    const prevIndex = (currentIndex - 1 + documents.length) % documents.length;
    onSelectDocument(documents[prevIndex]);
  }, [documents, selectedDocument, onSelectDocument]);

  const handleNextDocument = useCallback(() => {
    if (!selectedDocument || documents.length <= 1) return;
    const currentIndex = documents.findIndex(d => d.id === selectedDocument.id);
    const nextIndex = (currentIndex + 1) % documents.length;
    onSelectDocument(documents[nextIndex]);
  }, [documents, selectedDocument, onSelectDocument]);

  const handleSave = useCallback(async () => {
    if (!selectedDocument) return;
    await onSaveDocument(selectedDocument);
  }, [selectedDocument, onSaveDocument]);

  return (
    <div className="flex flex-col h-full">
      {/* Debug View Modal */}
      {showDebug && debug && (
        <DebugView
          debug={debug}
          originalImageUrl={imageUrl}
          onClose={() => setShowDebug(false)}
        />
      )}

      {/* Header */}
      <div className="flex items-center justify-between p-4 glass-dark">
        <button
          onClick={onReset}
          className="touch-button flex items-center gap-2 px-4 py-2 
            text-white/80 hover:text-white transition-colors"
        >
          <RotateCcw className="w-5 h-5" />
          <span className="hidden sm:inline">New Scan</span>
        </button>

        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-white/70" />
          <span className="text-white font-medium">
            {documents.length} document{documents.length !== 1 ? 's' : ''} found
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Debug button */}
          {debug && (
            <button
              onClick={() => setShowDebug(true)}
              className="touch-button px-3 py-2 text-white/80 hover:text-white transition-colors"
              title="View processing debug"
            >
              <Bug className="w-5 h-5" />
            </button>
          )}
          <button
            onClick={() => setShowStats(!showStats)}
            className="touch-button px-3 py-2 text-white/80 hover:text-white transition-colors"
          >
            <FileText className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Stats panel */}
      {showStats && (
        <div className="glass-dark p-4 text-white/80 text-sm grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <span className="text-white/50">Processing time</span>
            <p className="font-medium">{Math.round(processingTime)}ms</p>
          </div>
          <div>
            <span className="text-white/50">Image size</span>
            <p className="font-medium">{imageWidth} × {imageHeight}</p>
          </div>
          {selectedDocument && (
            <>
              <div>
                <span className="text-white/50">Confidence</span>
                <p className="font-medium">{Math.round(selectedDocument.confidence * 100)}%</p>
              </div>
              <div>
                <span className="text-white/50">Aspect ratio</span>
                <p className="font-medium">{selectedDocument.aspectRatio.toFixed(2)}</p>
              </div>
            </>
          )}
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 relative overflow-hidden p-2 sm:p-4 min-h-0" style={{ minHeight: '300px' }}>
        {documents.length > 0 ? (
          <div className="h-full w-full relative">
            <DocumentOverlay
              imageUrl={imageUrl}
              documents={documents}
              selectedDocument={selectedDocument}
              onSelectDocument={onSelectDocument}
              onUpdateCorners={onUpdateCorners}
              editable={true}
            />
            
            {/* Crop Preview */}
            {selectedDocument && (
              <CropPreview
                imageUrl={imageUrl}
                document={selectedDocument}
              />
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-white/70">
            <FileText className="w-16 h-16 mb-4 opacity-50" />
            <p className="text-lg font-medium mb-2">No documents detected</p>
            <p className="text-sm text-white/50 text-center px-4">
              Try taking a clearer photo with better lighting and contrast
            </p>
            <button
              onClick={onReset}
              className="mt-6 px-6 py-3 bg-white/20 hover:bg-white/30 
                rounded-xl transition-colors flex items-center gap-2"
            >
              <RotateCcw className="w-5 h-5" />
              Try Again
            </button>
          </div>
        )}

        {/* Document navigation (when multiple documents) */}
        {documents.length > 1 && (
          <>
            <button
              onClick={handlePrevDocument}
              className="absolute left-4 top-1/2 -translate-y-1/2 
                touch-button w-12 h-12 rounded-full glass
                flex items-center justify-center text-white
                hover:bg-white/20 transition-colors"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              onClick={handleNextDocument}
              className="absolute right-4 top-1/2 -translate-y-1/2
                touch-button w-12 h-12 rounded-full glass
                flex items-center justify-center text-white
                hover:bg-white/20 transition-colors"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}
      </div>

      {/* Bottom action bar */}
      {documents.length > 0 && selectedDocument && (
        <div className="p-4 glass-dark">
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={onReset}
              className="touch-button flex items-center gap-2 px-6 py-3
                bg-white/10 hover:bg-white/20 text-white rounded-xl
                transition-colors"
            >
              <X className="w-5 h-5" />
              <span>Cancel</span>
            </button>
            
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="touch-button flex items-center gap-2 px-8 py-3
                bg-green-500 hover:bg-green-600 text-white rounded-xl
                font-semibold shadow-lg hover:shadow-xl
                transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <>
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <Crop className="w-5 h-5" />
                  <span>Crop & Save</span>
                </>
              )}
            </button>
          </div>

          {/* Document indicator dots */}
          {documents.length > 1 && (
            <div className="flex justify-center gap-2 mt-4">
              {documents.map((doc) => (
                <button
                  key={doc.id}
                  onClick={() => onSelectDocument(doc)}
                  className={`w-2 h-2 rounded-full transition-all ${
                    doc.id === selectedDocument.id
                      ? 'w-6 bg-white'
                      : 'bg-white/40 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
