import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SpeechRecognitionService,
  type RecognitionErrorCode,
} from '../services/SpeechRecognitionService';
import type { AppLanguage } from '../utils/i18n';

export type VoiceListeningState =
  | 'off'
  | 'requesting-permission'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'unsupported'
  | 'denied';

export interface UseVoiceRecognitionReturn {
  supported: boolean;
  supportsContinuous: boolean;
  isSecureContext: boolean;
  isListening: boolean;
  continuousMode: boolean;
  listeningState: VoiceListeningState;
  transcript: string;
  error: string | null;
  errorCode: RecognitionErrorCode;
  startListening: (customHandler?: (text: string) => void) => Promise<boolean>;
  enableContinuousListening: () => Promise<boolean>;
  disableContinuousListening: () => void;
  stopListening: () => void;
  retryListening: () => Promise<boolean>;
  setProcessing: (processing: boolean) => void;
  clearError: () => void;
}

export function useVoiceRecognition(
  onFinalTranscript: (transcript: string) => void,
  language: AppLanguage,
  options?: { isSpeaking?: boolean }
): UseVoiceRecognitionReturn {
  const isSpeaking = Boolean(options?.isSpeaking);

  const callbackRef = useRef(onFinalTranscript);
  const overrideHandlerRef = useRef<((text: string) => void) | null>(null);
  const languageRef = useRef(language);
  const continuousModeRef = useRef(false);
  const serviceRef = useRef<SpeechRecognitionService | null>(null);

  callbackRef.current = onFinalTranscript;
  languageRef.current = language;

  const [isListening, setIsListening] = useState(false);
  const [continuousMode, setContinuousMode] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<RecognitionErrorCode>(null);

  if (!serviceRef.current) {
    serviceRef.current = new SpeechRecognitionService(language, {
      onListeningChange: (listening) => {
        setIsListening(listening);
        if (!listening && !continuousModeRef.current) {
          overrideHandlerRef.current = null;
        }
      },
      onInterimTranscript: (text) => {
        if (text) setTranscript(text);
      },
      onFinalTranscript: (rawFinal) => {
        const handler = overrideHandlerRef.current;
        if (handler) {
          overrideHandlerRef.current = null;
          handler(rawFinal);
        } else {
          callbackRef.current(rawFinal);
        }
      },
      onPermissionChange: (state) => {
        setIsRequesting(state === 'requesting');
        setPermissionDenied(state === 'denied');
        if (state === 'granted') {
          setError(null);
          setErrorCode(null);
        }
      },
      onError: (code, message) => {
        setErrorCode(code);
        setError(message);
        if (code === 'not-allowed' || code === 'audio-capture' || code === 'unsupported') {
          continuousModeRef.current = false;
          setContinuousMode(false);
        }
      },
    });
  }

  // Keep SpeechRecognition locale synchronized when user switches English <-> Hindi.
  useEffect(() => {
    serviceRef.current?.setLanguage(language);
  }, [language]);

  // Echo prevention: cleanly pause microphone recognition while VOXSIGHT speaks.
  useEffect(() => {
    serviceRef.current?.setPausedForSpeech(isSpeaking);
  }, [isSpeaking]);

  // Release hardware & timers on unmount.
  useEffect(() => {
    const service = serviceRef.current;
    return () => {
      continuousModeRef.current = false;
      overrideHandlerRef.current = null;
      service?.dispose();
    };
  }, []);

  const stopListening = useCallback(() => {
    overrideHandlerRef.current = null;
    continuousModeRef.current = false;
    setContinuousMode(false);
    serviceRef.current?.stop();
  }, []);

  const disableContinuousListening = useCallback(() => {
    overrideHandlerRef.current = null;
    continuousModeRef.current = false;
    setContinuousMode(false);
    serviceRef.current?.stop();
  }, []);

  const enableContinuousListening = useCallback(async (): Promise<boolean> => {
    const service = serviceRef.current;
    if (!service) return false;
    setError(null);
    setErrorCode(null);
    overrideHandlerRef.current = null;

    const ok = await service.startContinuous(languageRef.current);
    continuousModeRef.current = ok;
    setContinuousMode(ok);
    return ok;
  }, []);

  const startListening = useCallback(async (customHandler?: (text: string) => void): Promise<boolean> => {
    const service = serviceRef.current;
    if (!service) return false;
    setError(null);
    setErrorCode(null);
    overrideHandlerRef.current = customHandler ?? null;

    if (continuousModeRef.current && !customHandler) {
      return service.startContinuous(languageRef.current);
    }
    return service.startOneShot(languageRef.current);
  }, []);

  const retryListening = useCallback(async (): Promise<boolean> => {
    setPermissionDenied(false);
    setError(null);
    setErrorCode(null);
    if (continuousModeRef.current) {
      return enableContinuousListening();
    }
    return enableContinuousListening();
  }, [enableContinuousListening]);

  const supported = serviceRef.current.isSupported();
  const supportsContinuous = serviceRef.current.supportsContinuous();
  const isSecureContext = serviceRef.current.isSecureContext();

  const listeningState: VoiceListeningState = !supported
    ? 'unsupported'
    : permissionDenied
      ? 'denied'
      : isRequesting
        ? 'requesting-permission'
        : isProcessing
          ? 'processing'
          : isSpeaking
            ? 'speaking'
            : isListening
              ? 'listening'
              : 'off';

  return {
    supported,
    supportsContinuous,
    isSecureContext,
    isListening,
    continuousMode,
    listeningState,
    transcript,
    error,
    errorCode,
    startListening,
    enableContinuousListening,
    disableContinuousListening,
    stopListening,
    retryListening,
    setProcessing: setIsProcessing,
    clearError: () => {
      setError(null);
      setErrorCode(null);
    },
  };
}
