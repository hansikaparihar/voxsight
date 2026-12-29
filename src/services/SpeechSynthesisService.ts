import {
  computeNaturalPauseMs,
  pickBestBrowserVoice,
  prepareNaturalSpeechText,
  splitIntoNaturalSentences,
  type NeuralVoiceName,
  type SpeechPriority,
  type SpeechStyleContext,
  type VoiceEngineMode,
} from '../utils/audioIntelligence';
import { speechLocaleFor, type AppLanguage } from '../utils/i18n';
import type { AudioSettings } from '../utils/voxsightLogic';

export interface SpeechEngineState {
  isSpeaking: boolean;
  isPaused: boolean;
  lastSpokenText: string;
  activePriority: SpeechPriority | null;
  activeEngine: VoiceEngineMode;
  lastSpeechLatencyMs: number;
  fallbackNotice: string | null;
}

export interface SpeechCallbacks {
  onStateChange?: (state: SpeechEngineState) => void;
  onError?: (message: string) => void;
  onLatencyMeasured?: (latencyMs: number) => void;
  onPlaybackComplete?: () => void;
}

export interface SpeakOptions {
  force?: boolean;
  rateOverride?: number;
  langOverride?: AppLanguage;
  priority?: SpeechPriority;
  voiceEngine?: VoiceEngineMode;
  neuralVoice?: NeuralVoiceName;
  nightMode?: boolean;
  styleContext?: SpeechStyleContext;
}

const MAX_TTS_CACHE_ITEMS = 18;

/**
 * Dual-engine natural speech synthesizer:
 * 1. Optional Neural AI Voice via `/api/tts` (Gemini 3.8 Flash Lite TTS) with in-memory WAV cache
 *    and immediate AbortController cancellation.
 * 2. Enhanced browser SpeechSynthesis fallback ranking natural/neural OS voices with sentence pacing.
 *
 * Guarantees accurate real-playback `isSpeaking` state so Pip only animates while speaking.
 */
export class SpeechSynthesisService {
  private callbacks: SpeechCallbacks;
  private utteranceId = 0;
  private isSpeaking = false;
  private isPaused = false;
  private lastSpokenText = '';
  private activePriority: SpeechPriority | null = null;
  private activeEngine: VoiceEngineMode = 'browser';
  private lastSpeechLatencyMs = 0;
  private fallbackNotice: string | null = null;

  private watchdogTimer: number | null = null;
  private keepAliveTimer: number | null = null;
  private sentenceGapTimer: number | null = null;
  private abortController: AbortController | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private currentObjectUrl: string | null = null;
  private ttsCache = new Map<string, string>(); // cacheKey -> base64 WAV (bounded LRU)
  private lastOptions: { audioSettings: AudioSettings; language: AppLanguage; opts?: SpeakOptions } | null = null;

  constructor(callbacks: SpeechCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  public getVoices(): SpeechSynthesisVoice[] {
    if (!this.isSupported()) return [];
    try {
      return window.speechSynthesis.getVoices();
    } catch {
      return [];
    }
  }

  public getState(): SpeechEngineState {
    return {
      isSpeaking: this.isSpeaking,
      isPaused: this.isPaused,
      lastSpokenText: this.lastSpokenText,
      activePriority: this.activePriority,
      activeEngine: this.activeEngine,
      lastSpeechLatencyMs: this.lastSpeechLatencyMs,
      fallbackNotice: this.fallbackNotice,
    };
  }

  private emit() {
    this.callbacks.onStateChange?.(this.getState());
  }

  private clearTimers() {
    if (this.watchdogTimer !== null) {
      window.clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.keepAliveTimer !== null) {
      window.clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    if (this.sentenceGapTimer !== null) {
      window.clearTimeout(this.sentenceGapTimer);
      this.sentenceGapTimer = null;
    }
  }

  private stopActiveMedia() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.audioEl) {
      const el = this.audioEl;
      this.audioEl = null;
      // Detach handlers first so clearing src never triggers a spurious onerror fallback.
      el.onplay = null;
      el.onpause = null;
      el.onended = null;
      el.onerror = null;
      try {
        el.pause();
        el.removeAttribute('src');
        el.load?.();
      } catch {
        // Ignore media stop error.
      }
    }
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
  }

  private base64WavToObjectUrl(base64: string, mimeType = 'audio/wav'): string {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    return URL.createObjectURL(blob);
  }

  private setCache(key: string, base64: string) {
    if (this.ttsCache.has(key)) this.ttsCache.delete(key);
    this.ttsCache.set(key, base64);
    if (this.ttsCache.size > MAX_TTS_CACHE_ITEMS) {
      const oldest = this.ttsCache.keys().next().value;
      if (oldest) this.ttsCache.delete(oldest);
    }
  }

  public speak(
    text: string,
    audioSettings: AudioSettings,
    language: AppLanguage,
    options?: SpeakOptions
  ): boolean {
    const cleaned = prepareNaturalSpeechText(text);
    if (!cleaned) return false;

    this.lastSpokenText = cleaned;
    this.lastOptions = { audioSettings, language, opts: options };

    if (!options?.force && !audioSettings.autoSpeak) {
      this.emit();
      return false;
    }

    const requestStartedAt = performance.now();
    const currentId = ++this.utteranceId;
    this.clearTimers();
    this.stopActiveMedia();

    if (this.isSupported()) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore cancel errors on strict browsers.
      }
    }

    const priority: SpeechPriority = options?.priority ?? 'user-requested';
    const targetLang = options?.langOverride ?? language;
    const rate = Math.min(2.0, Math.max(0.6, options?.rateOverride ?? audioSettings.speechRate));
    const useNeural =
      options?.voiceEngine === 'natural-ai' &&
      typeof fetch !== 'undefined' &&
      typeof Audio !== 'undefined' &&
      cleaned.length <= 720;

    this.activePriority = priority;
    this.isPaused = false;

    if (useNeural) {
      this.activeEngine = 'natural-ai';
      this.fallbackNotice = null;
      void this.playNeuralWithFallback(
        currentId,
        cleaned,
        audioSettings,
        targetLang,
        rate,
        options,
        requestStartedAt
      );
      return true;
    }

    this.activeEngine = 'browser';
    this.fallbackNotice = null;
    return this.playBrowserSpeech(
      currentId,
      cleaned,
      audioSettings,
      targetLang,
      rate,
      requestStartedAt,
      options?.styleContext,
      options?.nightMode
    );
  }

  private async playNeuralWithFallback(
    currentId: number,
    text: string,
    audioSettings: AudioSettings,
    targetLang: AppLanguage,
    rate: number,
    options: SpeakOptions | undefined,
    requestStartedAt: number
  ): Promise<void> {
    const voice = options?.neuralVoice ?? 'Kore';
    const styleContext: SpeechStyleContext = options?.nightMode
      ? 'night'
      : options?.styleContext ?? (options?.priority === 'critical' ? 'alert' : 'conversation');
    const cacheKey = `${targetLang}|${voice}|${styleContext}|${text}`;
    const controller = new AbortController();
    this.abortController = controller;

    // Timeout ensures neural TTS never stalls urgent feedback — drops seamlessly to browser voice.
    const timeoutId = window.setTimeout(() => controller.abort(), 7500);
    let settled = false;
    let hasStartedPlaying = false;
    let fallbackStarted = false;

    const triggerBrowserFallback = (notice: string) => {
      if (settled || fallbackStarted || hasStartedPlaying || currentId !== this.utteranceId) {
        return;
      }
      fallbackStarted = true;
      window.clearTimeout(timeoutId);
      this.stopActiveMedia();
      this.activeEngine = 'browser';
      this.fallbackNotice = notice;
      this.emit();
      this.playBrowserSpeech(
        currentId,
        text,
        audioSettings,
        targetLang,
        rate,
        requestStartedAt,
        styleContext,
        options?.nightMode
      );
    };

    try {
      let audioBase64 = this.ttsCache.get(cacheKey);
      let mimeType = 'audio/wav';

      if (!audioBase64) {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            language: targetLang,
            voice,
            nightMode: Boolean(options?.nightMode),
            styleContext,
            speechRate: rate,
          }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (!data.audioBase64) throw new Error('Empty neural TTS payload');
        audioBase64 = data.audioBase64;
        mimeType = data.mimeType || 'audio/wav';
        this.setCache(cacheKey, audioBase64);
      }

      window.clearTimeout(timeoutId);
      if (settled || fallbackStarted || currentId !== this.utteranceId) return;

      const objUrl = this.base64WavToObjectUrl(audioBase64, mimeType);
      this.currentObjectUrl = objUrl;
      const audio = new Audio(objUrl);
      audio.playbackRate = Math.min(1.5, Math.max(0.75, rate));
      if ('preservesPitch' in audio) {
        audio.preservesPitch = true;
      }
      this.audioEl = audio;

      const finish = () => {
        if (settled || currentId !== this.utteranceId) return;
        settled = true;
        window.clearTimeout(timeoutId);
        this.clearTimers();
        this.stopActiveMedia();
        this.isSpeaking = false;
        this.isPaused = false;
        this.activePriority = null;
        this.emit();
        this.callbacks.onPlaybackComplete?.();
      };

      audio.onplay = () => {
        if (settled || currentId !== this.utteranceId) return;
        hasStartedPlaying = true;
        if (this.isSupported()) {
          try {
            if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
              window.speechSynthesis.cancel();
            }
          } catch {
            // Ignore cancel errors.
          }
        }
        const latency = Math.round(performance.now() - requestStartedAt);
        this.lastSpeechLatencyMs = latency;
        this.callbacks.onLatencyMeasured?.(latency);
        this.isSpeaking = true;
        this.isPaused = false;
        this.emit();
      };
      audio.onpause = () => {
        if (settled || currentId !== this.utteranceId || audio.ended) return;
        this.isPaused = true;
        this.emit();
      };
      audio.onended = finish;
      audio.onerror = () => {
        if (settled || currentId !== this.utteranceId) return;
        if (hasStartedPlaying) {
          finish();
          return;
        }
        triggerBrowserFallback('Natural AI voice could not play right now — using your browser voice.');
      };

      await audio.play();
    } catch {
      window.clearTimeout(timeoutId);
      if (settled || currentId !== this.utteranceId) return;
      if (hasStartedPlaying) {
        settled = true;
        this.clearTimers();
        this.stopActiveMedia();
        this.isSpeaking = false;
        this.isPaused = false;
        this.activePriority = null;
        this.emit();
        this.callbacks.onPlaybackComplete?.();
        return;
      }
      // Seamless automatic fallback to fast local browser voice if neural TTS fails/times out/offline.
      triggerBrowserFallback('Natural AI voice was unavailable or slow — using your browser voice.');
    }
  }

  private playBrowserSpeech(
    currentId: number,
    text: string,
    audioSettings: AudioSettings,
    targetLang: AppLanguage,
    rate: number,
    requestStartedAt: number,
    styleContext?: SpeechStyleContext,
    nightMode?: boolean
  ): boolean {
    if (!this.isSupported()) {
      this.isSpeaking = false;
      this.activePriority = null;
      this.emit();
      return false;
    }

    const synth = window.speechSynthesis;
    const chunks = splitIntoNaturalSentences(text, 190);
    if (chunks.length === 0) return false;

    const matchedVoice = pickBestBrowserVoice(this.getVoices(), targetLang, audioSettings.voiceURI);
    const effectiveContext: SpeechStyleContext = nightMode ? 'night' : styleContext ?? 'conversation';
    // Subtle context-aware pacing and pitch so browser fallback sounds calmer and less monotonous.
    const rateFactor =
      effectiveContext === 'night'
        ? 0.94
        : effectiveContext === 'reading'
          ? 0.96
          : effectiveContext === 'alert'
            ? 1.0
            : 0.98;
    const effectiveRate = Math.min(2.0, Math.max(0.6, Number((rate * rateFactor).toFixed(2))));
    const pitchBias = effectiveContext === 'night' ? -0.04 : effectiveContext === 'reading' ? -0.02 : 0;
    const pitch = Math.min(1.22, Math.max(0.82, Number((audioSettings.speechPitch + pitchBias).toFixed(2))));
    let chunkIndex = 0;

    const finishIfCurrent = () => {
      if (currentId !== this.utteranceId) return;
      this.clearTimers();
      this.isSpeaking = false;
      this.isPaused = false;
      this.activePriority = null;
      this.emit();
      this.callbacks.onPlaybackComplete?.();
    };

    const speakNextChunk = () => {
      if (currentId !== this.utteranceId) return;
      const phrase = chunks[chunkIndex];
      if (!phrase) {
        finishIfCurrent();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(phrase);
      utterance.lang = speechLocaleFor(targetLang);
      utterance.rate = effectiveRate;
      utterance.pitch = pitch;
      utterance.volume = 0.96;
      if (matchedVoice) utterance.voice = matchedVoice;

      utterance.onstart = () => {
        if (currentId !== this.utteranceId) return;
        if (chunkIndex === 0) {
          const latency = Math.round(performance.now() - requestStartedAt);
          this.lastSpeechLatencyMs = latency;
          this.callbacks.onLatencyMeasured?.(latency);
        }
        this.isSpeaking = true;
        this.isPaused = false;
        this.emit();
      };

      utterance.onpause = () => {
        if (currentId !== this.utteranceId) return;
        this.isPaused = true;
        this.emit();
      };

      utterance.onresume = () => {
        if (currentId !== this.utteranceId) return;
        this.isPaused = false;
        this.emit();
      };

      utterance.onend = () => {
        if (currentId !== this.utteranceId) return;
        chunkIndex += 1;
        if (chunkIndex < chunks.length) {
          // Punctuation-aware natural breathing pause between sentence groups.
          const pauseMs = computeNaturalPauseMs(phrase);
          this.sentenceGapTimer = window.setTimeout(speakNextChunk, pauseMs);
        } else {
          finishIfCurrent();
        }
      };

      utterance.onerror = (event) => {
        if (currentId !== this.utteranceId) return;
        if (event.error === 'not-allowed') {
          this.callbacks.onError?.('Tap anywhere or press Play so your browser can play audio.');
        } else if (event.error !== 'canceled' && event.error !== 'interrupted') {
          this.callbacks.onError?.(`I had trouble playing audio just now (${event.error}).`);
        }
        finishIfCurrent();
      };

      try {
        synth.speak(utterance);
      } catch {
        finishIfCurrent();
      }
    };

    // Keep isSpeaking strictly tied to real utterance.onstart so Pip never animates while silent.
    this.isPaused = false;
    speakNextChunk();

    // Chrome keep-alive prevents long passages from stalling silently.
    this.keepAliveTimer = window.setInterval(() => {
      if (currentId !== this.utteranceId || this.isPaused) return;
      try {
        if (synth.speaking && !synth.paused) {
          synth.resume();
        }
      } catch {
        // Ignore keep-alive errors.
      }
    }, 9000);

    // Safety watchdog guarantees isSpeaking can never remain stuck forever.
    const words = text.split(/\s+/).length;
    const maxDurationMs = Math.max(4500, Math.min(95000, Math.ceil((words / (1.8 * rate)) * 1000) + 5000));
    this.watchdogTimer = window.setTimeout(() => {
      if (currentId === this.utteranceId && !this.isPaused) {
        finishIfCurrent();
      }
    }, maxDurationMs);

    return true;
  }

  public repeatLast(): boolean {
    if (!this.lastSpokenText || !this.lastOptions) return false;
    return this.speak(this.lastSpokenText, this.lastOptions.audioSettings, this.lastOptions.language, {
      ...this.lastOptions.opts,
      force: true,
      priority: 'user-requested',
    });
  }

  public pause(): void {
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
      this.isPaused = true;
      this.emit();
      return;
    }
    if (!this.isSupported()) return;
    try {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
        this.isPaused = true;
        this.emit();
      }
    } catch {
      // Ignore pause errors.
    }
  }

  public resume(): void {
    if (this.audioEl && this.audioEl.paused) {
      void this.audioEl.play().catch(() => {});
      this.isPaused = false;
      this.emit();
      return;
    }
    if (!this.isSupported()) return;
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        this.isPaused = false;
        this.emit();
      }
    } catch {
      // Ignore resume errors.
    }
  }

  public stop(): void {
    this.utteranceId += 1;
    this.clearTimers();
    this.stopActiveMedia();
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors.
      }
    }
    this.isSpeaking = false;
    this.isPaused = false;
    this.activePriority = null;
    this.emit();
  }

  public dispose(): void {
    this.stop();
    this.ttsCache.clear();
  }
}
