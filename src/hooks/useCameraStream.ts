import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseCameraStreamReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isActive: boolean;
  isStarting: boolean;
  facingMode: 'environment' | 'user';
  error: string | null;
  supported: boolean;
  startCamera: (overrideFacing?: 'environment' | 'user') => Promise<boolean>;
  stopCamera: () => void;
  toggleFacingMode: () => Promise<void>;
  captureFrame: () => { base64: string; mimeType: string; previewUrl: string } | null;
  clearError: () => void;
}

export function useCameraStream(initialFacing: 'environment' | 'user' = 'environment'): UseCameraStreamReturn {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [isActive, setIsActive] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(initialFacing);
  const [error, setError] = useState<string | null>(null);

  const supported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
    setIsStarting(false);
  }, []);

  const startCamera = useCallback(
    async (overrideFacing?: 'environment' | 'user'): Promise<boolean> => {
      setError(null);
      if (!supported) {
        setError(
          'Live camera access is not available in this browser or context. Use Upload Photo to analyze an image instead.'
        );
        return false;
      }

      stopCamera();
      setIsStarting(true);
      const targetFacing = overrideFacing ?? facingMode;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setFacingMode(targetFacing);
        setIsActive(true);
        setIsStarting(false);
        return true;
      } catch (err) {
        setIsStarting(false);
        setIsActive(false);
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setError(
            'Camera permission was denied. Allow camera access in your browser settings, or use Upload Photo below.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setError(
            'No camera device was detected. Connect a camera or use Upload Photo to analyze a saved image.'
          );
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setError('Your camera is currently in use by another app. Close it and try again.');
        } else {
          setError('Unable to start the camera. You can still upload a photo for real AI analysis.');
        }
        return false;
      }
    },
    [facingMode, stopCamera, supported]
  );

  const toggleFacingMode = useCallback(async () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (isActive) {
      await startCamera(next);
    }
  }, [facingMode, isActive, startCamera]);

  const captureFrame = useCallback((): { base64: string; mimeType: string; previewUrl: string } | null => {
    const video = videoRef.current;
    if (!video || !isActive || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const maxWidth = 1280;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;

    return {
      base64: dataUrl.slice(commaIdx + 1),
      mimeType: 'image/jpeg',
      previewUrl: dataUrl,
    };
  }, [isActive]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return {
    videoRef,
    isActive,
    isStarting,
    facingMode,
    error,
    supported,
    startCamera,
    stopCamera,
    toggleFacingMode,
    captureFrame,
    clearError: () => setError(null),
  };
}
