import { useState, useCallback } from 'react';
import { FileText, Info, X } from 'lucide-react';
import { 
  ImageUploader, 
  ProcessingIndicator, 
  ResultView, 
  ScannedDocumentsList 
} from '@/components';
import { useDocumentScanner } from '@/hooks/useDocumentScanner';
import { AppView, DetectedDocument, ScannedDocument } from '@/types';

function App() {
  const [view, setView] = useState<AppView>('upload');
  const [showAbout, setShowAbout] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  const {
    isProcessing,
    result,
    error,
    scannedDocuments,
    selectedDocument,
    originalImageUrl,
    processImage,
    selectDocument,
    updateCorners,
    saveDocument,
    removeScannedDocument,
    reset
  } = useDocumentScanner();

  const handleImageSelect = useCallback(async (file: File) => {
    setView('processing');
    await processImage(file);
    setView('result');
  }, [processImage]);

  const handleSaveDocument = useCallback(async (doc: DetectedDocument) => {
    setIsSaving(true);
    try {
      await saveDocument(doc);
      // Stay on result view to allow saving more documents
    } catch (err) {
      console.error('Failed to save document:', err);
    } finally {
      setIsSaving(false);
    }
  }, [saveDocument]);

  const handleDownload = useCallback((doc: ScannedDocument) => {
    const link = document.createElement('a');
    link.href = doc.croppedImage;
    link.download = `docscan-${doc.id}-${Date.now()}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const handleReset = useCallback(() => {
    reset();
    setView('upload');
  }, [reset]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="glass-dark py-4 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center">
              <FileText className="w-6 h-6 text-primary-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">DocScan</h1>
              <p className="text-xs text-white/60 hidden sm:block">
                Document Scanner
              </p>
            </div>
          </div>
          
          <button
            onClick={() => setShowAbout(true)}
            className="touch-button p-2 text-white/70 hover:text-white transition-colors"
          >
            <Info className="w-6 h-6" />
          </button>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {view === 'upload' && (
          <div className="flex-1 flex flex-col items-center justify-center py-8">
            <ImageUploader 
              onImageSelect={handleImageSelect}
              isProcessing={isProcessing}
            />
            
            {/* Show previously scanned documents */}
            {scannedDocuments.length > 0 && (
              <ScannedDocumentsList
                documents={scannedDocuments}
                onRemove={removeScannedDocument}
                onDownload={handleDownload}
              />
            )}
          </div>
        )}

        {view === 'processing' && (
          <ProcessingIndicator message="Detecting documents..." />
        )}

        {view === 'result' && result && originalImageUrl && (
          <ResultView
            imageUrl={originalImageUrl}
            result={result}
            selectedDocument={selectedDocument}
            onSelectDocument={selectDocument}
            onUpdateCorners={updateCorners}
            onSaveDocument={handleSaveDocument}
            onReset={handleReset}
            isSaving={isSaving}
          />
        )}

        {/* Error display */}
        {error && (
          <div className="fixed bottom-4 left-4 right-4 max-w-md mx-auto 
            bg-red-500 text-white rounded-xl p-4 shadow-lg flex items-center gap-3">
            <span className="flex-1">{error}</span>
            <button
              onClick={handleReset}
              className="p-1 hover:bg-white/20 rounded"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}
      </main>

      {/* Footer - only show on upload view */}
      {view === 'upload' && (
        <footer className="glass-dark py-3 px-4 text-center text-white/50 text-sm">
          <p>
            Pure image processing • No AI • No cloud uploads • 100% on-device
          </p>
        </footer>
      )}

      {/* About modal */}
      {showAbout && (
        <div 
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 
            flex items-center justify-center p-4"
          onClick={() => setShowAbout(false)}
        >
          <div 
            className="glass rounded-2xl p-6 max-w-md w-full text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold">About DocScan</h2>
              <button
                onClick={() => setShowAbout(false)}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="space-y-4 text-white/80">
              <p>
                DocScan is a lightweight document scanner that works entirely in your browser.
              </p>
              
              <div className="space-y-2">
                <h3 className="font-semibold text-white">Features:</h3>
                <ul className="list-disc list-inside space-y-1 text-sm">
                  <li>Automatic document detection using edge detection</li>
                  <li>Handles multiple documents in one image</li>
                  <li>Supports single pages and two-page spreads</li>
                  <li>Adjustable corner selection</li>
                  <li>Perspective correction</li>
                  <li>Works offline after first load</li>
                </ul>
              </div>
              
              <div className="space-y-2">
                <h3 className="font-semibold text-white">Technical:</h3>
                <ul className="list-disc list-inside space-y-1 text-sm">
                  <li>Pure JavaScript/TypeScript - no external AI</li>
                  <li>Canny edge detection algorithm</li>
                  <li>Contour detection and analysis</li>
                  <li>Quadrilateral fitting</li>
                  <li>Homography-based perspective transform</li>
                </ul>
              </div>

              <div className="pt-4 border-t border-white/20">
                <p className="text-xs text-white/50">
                  All processing happens locally on your device.
                  No images are uploaded to any server.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
