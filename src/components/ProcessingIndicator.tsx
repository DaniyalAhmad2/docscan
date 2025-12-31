
import { Loader2 } from 'lucide-react';

interface ProcessingIndicatorProps {
  message?: string;
}

export function ProcessingIndicator({ message = 'Detecting documents...' }: ProcessingIndicatorProps) {
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="glass rounded-2xl p-8 max-w-sm mx-4 text-center">
        {/* Scanner animation */}
        <div className="relative w-32 h-40 mx-auto mb-6 rounded-lg overflow-hidden bg-white/10 border-2 border-white/30">
          {/* Document shape */}
          <div className="absolute inset-4 rounded border-2 border-dashed border-white/50" />
          
          {/* Scanning line */}
          <div 
            className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-primary-400 to-transparent animate-scan"
            style={{ boxShadow: '0 0 20px rgba(59, 130, 246, 0.8)' }}
          />
          
          {/* Corner markers */}
          <div className="absolute top-3 left-3 w-4 h-4 border-l-2 border-t-2 border-primary-400" />
          <div className="absolute top-3 right-3 w-4 h-4 border-r-2 border-t-2 border-primary-400" />
          <div className="absolute bottom-3 left-3 w-4 h-4 border-l-2 border-b-2 border-primary-400" />
          <div className="absolute bottom-3 right-3 w-4 h-4 border-r-2 border-b-2 border-primary-400" />
        </div>

        {/* Loading spinner */}
        <div className="flex items-center justify-center gap-3 text-white">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span className="font-medium">{message}</span>
        </div>

        {/* Progress dots */}
        <div className="flex justify-center gap-2 mt-4">
          {[0, 1, 2].map(i => (
            <div
              key={i}
              className="w-2 h-2 rounded-full bg-white/50 animate-pulse"
              style={{ animationDelay: `${i * 0.2}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
