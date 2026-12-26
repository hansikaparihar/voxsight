import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionResultEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, unknown>;
  const ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  return typeof ctor === 'function' ? (ctor as SpeechRecognitionConstructor) : null;
}

export interface UseVoiceRecognitionReturn {
  supported: boolean;
  isListening: boolean;
  transcript: string;
  error: string | null;
  startListening: () => void;
  stopListening: () => void;
  clearError: () => void;
}

export function useVoiceRecognition(
  onFinalTranscript: (transcript: string) => void
): UseVoiceRecognitionReturn {
  const ctorRef = useRef<SpeechRecognitionConstructor | null>(getSpeechRecognitionCtor());
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const callbackRef = useRef(onFinalTranscript);
  callbackRef.current = onFinalTranscript;

  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors if already ended.
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    setError(null);
    const Ctor = ctorRef.current;
    if (!Ctor) {
      setError(
        'Voice dictation is not supported in this browser. Type a command or question in the text box instead.'
      );
      return;
    }

    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore prior session stop failure.
    }

    const recognition = new Ctor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = navigator.language || 'en-US';

    recognition.onstart = () => {
      setIsListening(true);
      setTranscript('');
      setError(null);
    };

    recognition.onresult = (event) => {
      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const phrase = result[0]?.transcript ?? '';
        if (result.isFinal) {
          finalText += phrase;
        } else {
          interim += phrase;
        }
      }
      setTranscript((finalText || interim).trim());
      if (finalText.trim()) {
        callbackRef.current(finalText.trim());
      }
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setError('Microphone permission was denied. Allow microphone access in your browser settings.');
      } else if (event.error === 'no-speech') {
        setError('No speech was detected. Please try speaking again closer to the microphone.');
      } else if (event.error === 'audio-capture') {
        setError('No microphone was found on this device.');
      } else if (event.error !== 'aborted') {
        setError(`Voice recognition stopped (${event.error}). You can type a command below.`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setError('Could not start microphone listening. Please try again.');
    }
  }, []);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup failure.
      }
    };
  }, []);

  return {
    supported: Boolean(ctorRef.current),
    isListening,
    transcript,
    error,
    startListening,
    stopListening,
    clearError: () => setError(null),
  };
}
