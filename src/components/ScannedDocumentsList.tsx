import { useState } from 'react';
import { Download, Trash2, Eye, X, Share2 } from 'lucide-react';
import { ScannedDocument } from '@/types';

interface ScannedDocumentsListProps {
  documents: ScannedDocument[];
  onRemove: (id: string) => void;
  onDownload: (doc: ScannedDocument) => void;
}

export function ScannedDocumentsList({ documents, onRemove, onDownload }: ScannedDocumentsListProps) {
  const [previewDoc, setPreviewDoc] = useState<ScannedDocument | null>(null);

  if (documents.length === 0) {
    return null;
  }

  const handleShare = async (doc: ScannedDocument) => {
    try {
      // Convert base64 to blob
      const response = await fetch(doc.croppedImage);
      const blob = await response.blob();
      const file = new File([blob], `document-${doc.id}.jpg`, { type: 'image/jpeg' });
      
      if (navigator.share && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Scanned Document',
        });
      } else {
        // Fallback to download
        onDownload(doc);
      }
    } catch (error) {
      console.error('Share failed:', error);
      onDownload(doc);
    }
  };

  return (
    <>
      <div className="w-full max-w-4xl mx-auto p-4">
        <h2 className="text-white text-lg font-semibold mb-4 flex items-center gap-2">
          <span>Scanned Documents</span>
          <span className="bg-white/20 px-2 py-0.5 rounded-full text-sm">
            {documents.length}
          </span>
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="group relative glass rounded-xl overflow-hidden aspect-[3/4]"
            >
              {/* Thumbnail */}
              <img
                src={doc.croppedImage}
                alt={`Document ${doc.id}`}
                className="w-full h-full object-cover cursor-pointer"
                onClick={() => setPreviewDoc(doc)}
              />

              {/* Hover overlay */}
              <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 
                transition-opacity flex items-center justify-center gap-2">
                <button
                  onClick={() => setPreviewDoc(doc)}
                  className="touch-button w-10 h-10 rounded-full bg-white/20 
                    hover:bg-white/30 flex items-center justify-center text-white"
                >
                  <Eye className="w-5 h-5" />
                </button>
                <button
                  onClick={() => onDownload(doc)}
                  className="touch-button w-10 h-10 rounded-full bg-white/20 
                    hover:bg-white/30 flex items-center justify-center text-white"
                >
                  <Download className="w-5 h-5" />
                </button>
                <button
                  onClick={() => handleShare(doc)}
                  className="touch-button w-10 h-10 rounded-full bg-white/20 
                    hover:bg-white/30 flex items-center justify-center text-white"
                >
                  <Share2 className="w-5 h-5" />
                </button>
                <button
                  onClick={() => onRemove(doc.id)}
                  className="touch-button w-10 h-10 rounded-full bg-red-500/50 
                    hover:bg-red-500/70 flex items-center justify-center text-white"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>

              {/* Time badge */}
              <div className="absolute bottom-2 left-2 right-2 text-center">
                <span className="text-xs text-white/70 bg-black/50 px-2 py-1 rounded">
                  {new Date(doc.timestamp).toLocaleTimeString()}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Preview modal */}
      {previewDoc && (
        <div 
          className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <button
            onClick={() => setPreviewDoc(null)}
            className="absolute top-4 right-4 touch-button w-12 h-12 rounded-full 
              bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X className="w-6 h-6" />
          </button>

          <img
            src={previewDoc.croppedImage}
            alt="Document preview"
            className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />

          {/* Action buttons */}
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex gap-4">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDownload(previewDoc);
              }}
              className="touch-button flex items-center gap-2 px-6 py-3 
                bg-white text-gray-900 rounded-xl font-medium
                hover:bg-gray-100 transition-colors"
            >
              <Download className="w-5 h-5" />
              Download
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleShare(previewDoc);
              }}
              className="touch-button flex items-center gap-2 px-6 py-3 
                bg-primary-500 text-white rounded-xl font-medium
                hover:bg-primary-600 transition-colors"
            >
              <Share2 className="w-5 h-5" />
              Share
            </button>
          </div>
        </div>
      )}
    </>
  );
}
