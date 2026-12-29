import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isCameraApiSupported,
  mapCameraError,
  releaseMediaStream,
} from '../services/CameraController';
import {
  captureVideoFrame,
  computeQuickFrameSignature,
  type CapturedFrame,
} from '../services/FrameCapture';
import {
  checkTorchSupport,
  getNightModeMessage,
  setTorchEnabled,
  type TorchActionResult,
  type TorchSupportStatus,
} from '../services/NightModeService';
import type { AppLanguage } from '../utils/i18n';

export interface UseCameraStreamReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isActive: boolean;
  isStarting: boolean;
  facingMode: 'environment' | 'user';
  error: string | null;
  supported: boolean;
  torchSupport: TorchSupportStatus;
  isTorchOn: boolean;
  torchMessage: string | null;
  startCamera: (overrideFacing?: 'environment' | 'user') => Promise<boolean>;
  stopCamera: () => void;
  toggleFacingMode: () => Promise<boolean>;
  setTorch: (enabled: boolean, language?: AppLanguage) => Promise<TorchActionResult>;
  toggleTorch: (language?: AppLanguage) => Promise<TorchActionResult>;
  turnOffTorch: (language?: AppLanguage) => Promise<boolean>;
  clearTorchMessage: () => void;
  captureFrame: () => {
    base64: string;
    mimeType: string;
    previewUrl: string;
    signature?: number[];
  } | null;
  getQuickSignature: () => number[] | null;
  captureSampleFrame: (options?: {
    maxWidth?: number;
    quality?: number;
    computeSignature?: boolean;
    preferWebp?: boolean;
    precomputedSignature?: number[];
  }) => CapturedFrame | null;
  clearError: () => void;
}

export function useCameraStream(
  initialFacing: 'environment' | 'user' = 'environment'
): UseCameraStreamReturn {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const torchOnRef = useRef(false);

  const [isActive, setIsActive] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(initialFacing);
  const [error, setError] = useState<string | null>(null);
  const [torchSupport, setTorchSupport] = useState<TorchSupportStatus>('no-camera');
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [torchMessage, setTorchMessage] = useState<string | null>(null);

  torchOnRef.current = isTorchOn;
  const supported = isCameraApiSupported();

  const stopCamera = useCallback(() => {
    const activeStream = streamRef.current;
    if (activeStream && torchOnRef.current) {
      // Best-effort turn off hardware torch before stopping tracks.
      void setTorchEnabled(activeStream, false).finally(() => {
        releaseMediaStream(activeStream);
      });
    } else {
      releaseMediaStream(activeStream);
    }
    streamRef.current = null;
    torchOnRef.current = false;
    setIsTorchOn(false);
    setTorchSupport('no-camera');
    setTorchMessage(null);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
    setIsStarting(false);
  }, []);

  const startCamera = useCallback(
    async (overrideFacing?: 'environment' | 'user'): Promise<boolean> => {
      setError(null);
      setTorchMessage(null);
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
        const detectedSupport = checkTorchSupport(stream);
        setTorchSupport(detectedSupport);
        setIsTorchOn(false);
        torchOnRef.current = false;
        setFacingMode(targetFacing);
        setIsActive(true);
        setIsStarting(false);
        return true;
      } catch (err) {
        setIsStarting(false);
        setIsActive(false);
        setTorchSupport('no-camera');
        setError(mapCameraError(err));
        return false;
      }
    },
    [facingMode, stopCamera, supported]
  );

  const toggleFacingMode = useCallback(async (): Promise<boolean> => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (isActive) {
      return startCamera(next);
    }
    return true;
  }, [facingMode, isActive, startCamera]);

  const setTorch = useCallback(
    async (enabled: boolean, language: AppLanguage = 'en'): Promise<TorchActionResult> => {
      const result = await setTorchEnabled(streamRef.current, enabled, language);
      setTorchSupport(result.support);
      setIsTorchOn(result.enabled);
      torchOnRef.current = result.enabled;
      setTorchMessage(result.message);
      return result;
    },
    []
  );

  const toggleTorch = useCallback(
    async (language: AppLanguage = 'en'): Promise<TorchActionResult> => {
      return setTorch(!torchOnRef.current, language);
    },
    [setTorch]
  );

  const turnOffTorch = useCallback(
    async (language: AppLanguage = 'en'): Promise<boolean> => {
      if (!streamRef.current || !torchOnRef.current) {
        setIsTorchOn(false);
        torchOnRef.current = false;
        return false;
      }
      const res = await setTorchEnabled(streamRef.current, false, language);
      setTorchSupport(res.support);
      setIsTorchOn(false);
      torchOnRef.current = false;
      setTorchMessage(getNightModeMessage('flashlightAutoOff', language));
      return true;
    },
    []
  );

  const getQuickSignature = useCallback((): number[] | null => {
    const video = videoRef.current;
    if (!video || !isActive) return null;
    return computeQuickFrameSignature(video);
  }, [isActive]);

  const captureSampleFrame = useCallback(
    (options?: {
      maxWidth?: number;
      quality?: number;
      computeSignature?: boolean;
      preferWebp?: boolean;
      precomputedSignature?: number[];
    }): CapturedFrame | null => {
      const video = videoRef.current;
      if (!video || !isActive) return null;
      return captureVideoFrame(video, options);
    },
    [isActive]
  );

  const captureFrame = useCallback((): {
    base64: string;
    mimeType: string;
    previewUrl: string;
    signature?: number[];
  } | null => {
    const frame = captureSampleFrame({ maxWidth: 1280, quality: 0.86, computeSignature: true });
    if (!frame) return null;
    return {
      base64: frame.base64,
      mimeType: frame.mimeType,
      previewUrl: frame.previewUrl,
      signature: frame.signature,
    };
  }, [captureSampleFrame]);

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
    torchSupport,
    isTorchOn,
    torchMessage,
    startCamera,
    stopCamera,
    toggleFacingMode,
    setTorch,
    toggleTorch,
    turnOffTorch,
    clearTorchMessage: () => setTorchMessage(null),
    captureFrame,
    getQuickSignature,
    captureSampleFrame,
    clearError: () => setError(null),
  };
}
