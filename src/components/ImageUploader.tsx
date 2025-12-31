import React, { useRef, useState, useCallback, useEffect } from 'react';
import { Camera, Upload, Image as ImageIcon, X, SwitchCamera, Loader2 } from 'lucide-react';

interface ImageUploaderProps {
  onImageSelect: (file: File) => void;
  isProcessing: boolean;
}

export function ImageUploader({ onImageSelect, isProcessing }: ImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Detect if we're on a mobile device
  useEffect(() => {
    const checkMobile = () => {
      const userAgent = navigator.userAgent || navigator.vendor;
      const isMobileDevice = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent.toLowerCase());
      setIsMobile(isMobileDevice);
    };
    checkMobile();
  }, []);

  // Start camera stream when modal opens
  useEffect(() => {
    if (!showCamera) return;
    
    let mounted = true;
    
    const initCamera = async () => {
      setCameraError(null);
      setCameraReady(false);
      
      try {
        // Stop any existing stream
        if (stream) {
          stream.getTracks().forEach(track => track.stop());
        }
        
        const constraints: MediaStreamConstraints = {
          video: {
            facingMode: facingMode,
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          }
        };
        
        console.log('Requesting camera with constraints:', constraints);
        const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        
        if (!mounted) {
          mediaStream.getTracks().forEach(track => track.stop());
          return;
        }
        
        console.log('Got media stream:', mediaStream);
        setStream(mediaStream);
        
        // Wait for video element to be available
        const checkVideo = () => {
          if (videoRef.current && mounted) {
            console.log('Setting video srcObject');
            videoRef.current.srcObject = mediaStream;
            videoRef.current.onloadedmetadata = () => {
              console.log('Video metadata loaded');
              if (mounted) {
                videoRef.current?.play()
                  .then(() => {
                    console.log('Video playing');
                    setCameraReady(true);
                  })
                  .catch(err => {
                    console.error('Play failed:', err);
                    setCameraError('Failed to start video playback');
                  });
              }
            };
          } else if (mounted) {
            setTimeout(checkVideo, 50);
          }
        };
        
        checkVideo();
        
      } catch (err) {
        console.error('Camera error:', err);
        if (mounted) {
          if (err instanceof DOMException) {
            if (err.name === 'NotAllowedError') {
              setCameraError('Camera access denied. Please allow camera permissions.');
            } else if (err.name === 'NotFoundError') {
              setCameraError('No camera found on this device.');
            } else {
              setCameraError(`Camera error: ${err.message}`);
            }
          } else {
            setCameraError('Unable to access camera. Please check permissions.');
          }
        }
      }
    };
    
    initCamera();
    
    return () => {
      mounted = false;
    };
  }, [showCamera, facingMode]);

  // Stop camera stream
  const stopCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
    setCameraError(null);
    setCameraReady(false);
  }, [stream]);

  // Switch between front and back camera
  const switchCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setCameraReady(false);
    setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
  }, [stream]);

  // Capture photo from video stream
  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    ctx.drawImage(video, 0, 0);
    
    canvas.toBlob((blob) => {
      if (blob) {
        const file = new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' });
        stopCamera();
        onImageSelect(file);
      }
    }, 'image/jpeg', 0.92);
  }, [onImageSelect, stopCamera]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [stream]);

  const handleCameraClick = useCallback(() => {
    if (isMobile) {
      // On mobile, use native camera input
      cameraInputRef.current?.click();
    } else {
      // On desktop, show camera modal (stream starts via useEffect)
      setShowCamera(true);
    }
  }, [isMobile]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onImageSelect(file);
    }
    // Reset input
    e.target.value = '';
  }, [onImageSelect]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      onImageSelect(file);
    }
  }, [onImageSelect]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  return (
    <>
      <div className="w-full max-w-2xl mx-auto p-4">
        {/* Drop Zone */}
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`
            relative rounded-2xl border-2 border-dashed transition-all duration-300
            ${isDragging 
              ? 'border-white bg-white/20 scale-105' 
              : 'border-white/50 bg-white/10 hover:border-white hover:bg-white/15'
            }
            ${isProcessing ? 'pointer-events-none opacity-50' : ''}
          `}
        >
          <div className="p-8 md:p-12 text-center">
            <div className="mb-6">
              <div className="w-20 h-20 mx-auto rounded-full bg-white/20 flex items-center justify-center mb-4">
                <ImageIcon className="w-10 h-10 text-white" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">
                Upload Document Image
              </h3>
              <p className="text-white/70 text-sm">
                Drop an image here or use the buttons below
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              {/* Camera Button */}
              <button
                onClick={handleCameraClick}
                disabled={isProcessing}
                className="touch-button flex items-center justify-center gap-2 px-6 py-3 
                  bg-white text-primary-600 font-semibold rounded-xl
                  hover:bg-primary-50 active:bg-primary-100
                  transition-colors shadow-lg hover:shadow-xl
                  disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Camera className="w-5 h-5" />
                <span>Take Photo</span>
              </button>

              {/* Upload Button */}
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessing}
                className="touch-button flex items-center justify-center gap-2 px-6 py-3
                  bg-white/20 text-white font-semibold rounded-xl
                  hover:bg-white/30 active:bg-white/40
                  transition-colors border border-white/30
                  disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Upload className="w-5 h-5" />
                <span>Choose File</span>
              </button>
            </div>

            {/* Hidden File Inputs */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        {/* Supported Formats */}
        <p className="text-center text-white/50 text-xs mt-4">
          Supports JPG, PNG, WEBP • Max 20MB
        </p>
      </div>

      {/* Camera Modal (Desktop) */}
      {showCamera && (
        <div className="fixed inset-0 bg-black z-50 flex flex-col">
          {/* Camera header */}
          <div className="flex items-center justify-between p-4 bg-black/50">
            <button
              onClick={stopCamera}
              className="touch-button p-2 text-white hover:bg-white/20 rounded-full"
            >
              <X className="w-6 h-6" />
            </button>
            <span className="text-white font-medium">Take Photo</span>
            <button
              onClick={switchCamera}
              className="touch-button p-2 text-white hover:bg-white/20 rounded-full"
            >
              <SwitchCamera className="w-6 h-6" />
            </button>
          </div>

          {/* Camera view */}
          <div className="flex-1 relative overflow-hidden bg-gray-900">
            {cameraError ? (
              <div className="absolute inset-0 flex items-center justify-center text-white text-center p-4">
                <div>
                  <Camera className="w-16 h-16 mx-auto mb-4 opacity-50" />
                  <p className="text-lg mb-2">{cameraError}</p>
                  <button
                    onClick={() => {
                      setCameraError(null);
                      setFacingMode(prev => prev); // Trigger re-init
                    }}
                    className="mt-4 px-6 py-2 bg-white/20 hover:bg-white/30 rounded-lg"
                  >
                    Try Again
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Loading indicator */}
                {!cameraReady && (
                  <div className="absolute inset-0 flex items-center justify-center text-white z-10">
                    <div className="text-center">
                      <Loader2 className="w-12 h-12 mx-auto mb-4 animate-spin" />
                      <p>Starting camera...</p>
                    </div>
                  </div>
                )}
                
                {/* Video element */}
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover transition-opacity duration-300 ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
                  style={{ transform: facingMode === 'user' ? 'scaleX(-1)' : 'none' }}
                />
              </>
            )}

            {/* Document guide overlay */}
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute inset-8 md:inset-16 border-2 border-white/50 rounded-lg">
                <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-lg" />
                <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-lg" />
                <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-lg" />
                <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-lg" />
              </div>
              <p className="absolute bottom-4 left-0 right-0 text-center text-white/70 text-sm">
                Position document within the frame
              </p>
            </div>
          </div>

          {/* Capture button */}
          <div className="p-6 bg-black/50 flex justify-center">
            <button
              onClick={capturePhoto}
              disabled={!!cameraError || !cameraReady}
              className="w-20 h-20 rounded-full bg-white flex items-center justify-center
                hover:bg-gray-100 active:bg-gray-200 transition-colors
                disabled:opacity-50 disabled:cursor-not-allowed
                shadow-lg"
            >
              <div className="w-16 h-16 rounded-full border-4 border-gray-300" />
            </button>
          </div>

          {/* Hidden canvas for capture */}
          <canvas ref={canvasRef} className="hidden" />
        </div>
      )}
    </>
  );
}
