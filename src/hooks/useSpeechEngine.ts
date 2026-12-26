import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioSettings } from '../utils/voxsightLogic';

export interface UseSpeechEngineReturn {
  supported: boolean;
  voices: SpeechSynthesisVoice[];
  isSpeaking: boolean;
  lastSpokenText: string;
  speak: (text: string, options?: { force?: boolean; rateOverride?: number }) => boolean;
  repeatLast: () => boolean;
  stop: () => void;
}

export function useSpeechEngine(audioSettings: AudioSettings): UseSpeechEngineReturn {
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lastSpokenText, setLastSpokenText] = useState('');
  const lastSpokenRef = useRef('');

  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;

    const loadVoices = () => {
      const available = synth.getVoices();
      if (available.length > 0) {
        setVoices(available);
      }
    };

    loadVoices();
    synth.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [supported]);

  const stop = useCallback(() => {
    if (!supported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors.
    }
    setIsSpeaking(false);
  }, [supported]);

  const speak = useCallback(
    (text: string, options?: { force?: boolean; rateOverride?: number }): boolean => {
      const trimmed = text.trim();
      if (!trimmed) return false;

      lastSpokenRef.current = trimmed;
      setLastSpokenText(trimmed);

      if (!supported) return false;
      if (!options?.force && !audioSettings.autoSpeak) return false;

      try {
        const synth = window.speechSynthesis;
        synth.cancel();

        const utterance = new SpeechSynthesisUtterance(trimmed);
        utterance.rate = Math.min(2.0, Math.max(0.6, options?.rateOverride ?? audioSettings.speechRate));
        utterance.pitch = Math.min(1.5, Math.max(0.6, audioSettings.speechPitch));

        if (audioSettings.voiceURI) {
          const match = synth.getVoices().find((v) => v.voiceURI === audioSettings.voiceURI);
          if (match) utterance.voice = match;
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);

        synth.speak(utterance);
        return true;
      } catch {
        setIsSpeaking(false);
        return false;
      }
    },
    [supported, audioSettings.autoSpeak, audioSettings.speechPitch, audioSettings.speechRate, audioSettings.voiceURI]
  );

  const repeatLast = useCallback((): boolean => {
    const text = lastSpokenRef.current;
    if (!text) return false;
    return speak(text, { force: true });
  }, [speak]);

  useEffect(() => {
    return () => {
      if (supported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore unmount cleanup errors.
        }
      }
    };
  }, [supported]);

  return {
    supported,
    voices,
    isSpeaking,
    lastSpokenText,
    speak,
    repeatLast,
    stop,
  };
}
