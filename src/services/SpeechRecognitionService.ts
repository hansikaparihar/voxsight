import { speechLocaleFor, type AppLanguage } from '../utils/i18n';
import { redactSensitiveText } from '../utils/voxsightLogic';

export interface SpeechRecognitionResultEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string; confidence?: number };
    };
  };
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export type RecognitionErrorCode =
  | 'unsupported'
  | 'insecure-context'
  | 'not-allowed'
  | 'audio-capture'
  | 'network'
  | 'no-speech'
  | 'aborted'
  | 'start-failed'
  | null;

export interface SpeechRecognitionCallbacks {
  onListeningChange?: (listening: boolean) => void;
  onInterimTranscript?: (text: string) => void;
  onFinalTranscript?: (text: string) => void;
  onError?: (code: RecognitionErrorCode, message: string) => void;
  onPermissionChange?: (state: 'unknown' | 'requesting' | 'granted' | 'denied') => void;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, unknown>;
  const ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  return typeof ctor === 'function' ? (ctor as SpeechRecognitionConstructor) : null;
}

function isBrowserSecureContext(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.isSecureContext) return true;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

/**
 * Modular SpeechRecognitionService fixing common Web Speech API lifecycle issues:
 * - Secure-context & constructor checks
 * - Non-destructive permission probing (no double-getUserMedia mic locking on start)
 * - Clean abort() teardown when pausing for TTS (prevents echo & InvalidStateError)
 * - Duplicate final transcript suppression across Chrome/Safari continuous mode
 * - Capped exponential backoff retry on transient errors
 * - Automatic locale restart when switching English <-> Hindi
 */
export class SpeechRecognitionService {
  private callbacks: SpeechRecognitionCallbacks;
  private ctor: SpeechRecognitionConstructor | null;
  private instance: SpeechRecognitionLike | null = null;
  private continuousDesired = false;
  private pausedForSpeech = false;
  private activeLocale: string;
  private permissionState: 'unknown' | 'requesting' | 'granted' | 'denied' = 'unknown';
  private restartTimer: number | null = null;
  private retryAttempts = 0;
  private lastFinalText = '';
  private lastFinalAt = 0;
  private disposed = false;

  constructor(language: AppLanguage, callbacks: SpeechRecognitionCallbacks = {}) {
    this.callbacks = callbacks;
    this.ctor = getSpeechRecognitionCtor();
    this.activeLocale = speechLocaleFor(language);
  }

  public isSupported(): boolean {
    return Boolean(this.ctor);
  }

  public isSecureContext(): boolean {
    return isBrowserSecureContext();
  }

  public supportsContinuous(): boolean {
    return Boolean(this.ctor) && isBrowserSecureContext();
  }

  public getPermissionState() {
    return this.permissionState;
  }

  public setLanguage(language: AppLanguage): void {
    const nextLocale = speechLocaleFor(language);
    if (nextLocale === this.activeLocale) return;
    this.activeLocale = nextLocale;
    // Seamlessly restart active continuous recognition with the new language locale.
    if (this.continuousDesired && !this.pausedForSpeech && !this.disposed) {
      this.teardownInstance(true);
      this.scheduleRestart(220);
    }
  }

  public setPausedForSpeech(paused: boolean): void {
    if (this.pausedForSpeech === paused) return;
    this.pausedForSpeech = paused;
    if (paused) {
      this.clearRestartTimer();
      this.teardownInstance(true);
    } else if (this.continuousDesired && !this.disposed && !this.instance) {
      // Allow brief acoustic tail decay after TTS finishes before reopening mic.
      this.scheduleRestart(320);
    }
  }

  private clearRestartTimer(): void {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  private teardownInstance(useAbort = false): void {
    this.clearRestartTimer();
    const rec = this.instance;
    if (!rec) return;
    this.instance = null;
    try {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      if (useAbort && typeof rec.abort === 'function') {
        rec.abort();
      } else {
        rec.stop();
      }
    } catch {
      // Ignore already-stopped errors.
    }
    this.callbacks.onListeningChange?.(false);
  }

  private scheduleRestart(delayMs: number): void {
    this.clearRestartTimer();
    if (this.disposed || !this.continuousDesired || this.pausedForSpeech) return;
    this.restartTimer = window.setTimeout(() => {
      if (this.disposed || !this.continuousDesired || this.pausedForSpeech || this.instance) return;
      this.spawnInstance(true);
    }, delayMs);
  }

  public async requestMicrophonePermission(language: AppLanguage): Promise<boolean> {
    if (!this.isSecureContext()) {
      this.callbacks.onError?.(
        'insecure-context',
        language === 'hi'
          ? 'माइक्रोफ़ोन के लिए HTTPS या localhost आवश्यक है। कृपया नीचे टेक्स्ट बॉक्स का उपयोग करें।'
          : 'Microphone access requires HTTPS or localhost. Use manual text input in this preview context.'
      );
      return false;
    }

    if (this.permissionState === 'granted') return true;

    // Query existing permission status first without opening/locking the mic hardware!
    try {
      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        const status = await navigator.permissions.query({
          name: 'microphone' as PermissionName,
        });
        if (status.state === 'granted') {
          this.permissionState = 'granted';
          this.callbacks.onPermissionChange?.('granted');
          return true;
        }
        if (status.state === 'denied') {
          this.permissionState = 'denied';
          this.callbacks.onPermissionChange?.('denied');
          this.callbacks.onError?.(
            'not-allowed',
            language === 'hi'
              ? 'माइक्रोफ़ोन की अनुमति बंद है। ब्राउज़र साइट सेटिंग में माइक्रोफ़ोन सक्षम करें या नीचे टेक्स्ट बॉक्स का उपयोग करें।'
              : 'Microphone permission is blocked in your browser. Allow microphone access in site settings and press Retry.'
          );
          return false;
        }
      }
    } catch {
      // Permissions API unsupported or rejected; proceed to explicit getUserMedia prompt.
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      // Let SpeechRecognition trigger its native permission dialog if getUserMedia is absent.
      return true;
    }

    this.permissionState = 'requesting';
    this.callbacks.onPermissionChange?.('requesting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Release hardware probe track immediately and wait briefly so Web Speech can claim the mic cleanly.
      for (const track of stream.getTracks()) {
        track.stop();
      }
      await new Promise((resolve) => window.setTimeout(resolve, 120));
      this.permissionState = 'granted';
      this.callbacks.onPermissionChange?.('granted');
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.permissionState = 'unknown';
        this.callbacks.onPermissionChange?.('unknown');
        this.callbacks.onError?.(
          'audio-capture',
          language === 'hi'
            ? 'इस डिवाइस पर कोई माइक्रोफ़ोन नहीं मिला। कृपया टेक्स्ट या कीबोर्ड इनपुट का उपयोग करें।'
            : 'No microphone device was detected. Connect a microphone or type commands manually.'
        );
      } else {
        this.permissionState = 'denied';
        this.callbacks.onPermissionChange?.('denied');
        this.callbacks.onError?.(
          'not-allowed',
          language === 'hi'
            ? 'माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र सेटिंग में अनुमति दें या टेक्स्ट बॉक्स का उपयोग करें।'
            : 'Microphone permission was denied. Allow microphone access in browser settings, then tap Retry.'
        );
      }
      return false;
    }
  }

  private spawnInstance(continuous: boolean): boolean {
    if (!this.ctor || this.disposed || this.pausedForSpeech) return false;

    this.teardownInstance(true);
    let recognition: SpeechRecognitionLike;
    try {
      recognition = new this.ctor();
    } catch {
      this.callbacks.onError?.(
        'start-failed',
        'Could not initialize browser speech recognition. Try manual text input or Retry.'
      );
      return false;
    }

    recognition.continuous = continuous;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.lang = this.activeLocale;

    recognition.onstart = () => {
      this.retryAttempts = 0;
      this.callbacks.onListeningChange?.(true);
    };

    recognition.onresult = (event) => {
      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const phrase = result[0]?.transcript ?? '';
        if (result.isFinal) {
          finalText += ` ${phrase}`;
        } else {
          interim += ` ${phrase}`;
        }
      }

      const trimmedInterim = interim.trim();
      const trimmedFinal = finalText.trim();

      if (trimmedFinal || trimmedInterim) {
        this.callbacks.onInterimTranscript?.(redactSensitiveText(trimmedFinal || trimmedInterim));
      }

      if (trimmedFinal) {
        const now = Date.now();
        const normalized = trimmedFinal.toLowerCase();
        // Suppress duplicate final emissions seen on mobile Chrome/Safari.
        if (normalized === this.lastFinalText && now - this.lastFinalAt < 1200) {
          return;
        }
        this.lastFinalText = normalized;
        this.lastFinalAt = now;
        this.callbacks.onFinalTranscript?.(trimmedFinal);
      }
    };

    recognition.onerror = (event) => {
      const code = event.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        this.continuousDesired = false;
        this.permissionState = 'denied';
        this.callbacks.onPermissionChange?.('denied');
        this.callbacks.onListeningChange?.(false);
        this.callbacks.onError?.(
          'not-allowed',
          'Microphone permission was denied. Enable microphone access in browser settings and press Retry.'
        );
        return;
      }
      if (code === 'audio-capture') {
        this.continuousDesired = false;
        this.callbacks.onListeningChange?.(false);
        this.callbacks.onError?.(
          'audio-capture',
          'No microphone is available or another app is using it. Close other apps or type commands manually.'
        );
        return;
      }
      if (code === 'no-speech') {
        // Normal silence in continuous mode — allow onend to restart quietly.
        if (!continuous) {
          this.callbacks.onError?.('no-speech', 'No speech was detected. Tap the microphone to try again.');
        }
        return;
      }
      if (code === 'network') {
        if (continuous && this.retryAttempts < 3) {
          this.retryAttempts += 1;
          const delay = Math.min(4000, 600 * Math.pow(2, this.retryAttempts));
          this.callbacks.onError?.(
            'network',
            'Voice recognition lost network briefly. Retrying automatically...'
          );
          this.scheduleRestart(delay);
        } else {
          this.continuousDesired = false;
          this.callbacks.onError?.(
            'network',
            'Speech recognition service encountered a network error. Check your connection or type commands manually.'
          );
        }
        return;
      }
      if (code !== 'aborted') {
        this.callbacks.onError?.(
          'start-failed',
          `Voice recognition paused (${code}). Tap Retry or use manual text input.`
        );
      }
    };

    recognition.onend = () => {
      if (this.instance === recognition) {
        this.instance = null;
      }
      this.callbacks.onListeningChange?.(false);
      if (this.continuousDesired && !this.pausedForSpeech && !this.disposed) {
        const delay = Math.min(1800, 260 + this.retryAttempts * 250);
        this.scheduleRestart(delay);
      }
    };

    this.instance = recognition;
    try {
      recognition.start();
      return true;
    } catch {
      this.instance = null;
      this.callbacks.onListeningChange?.(false);
      this.callbacks.onError?.(
        'start-failed',
        'Could not start microphone listening. Wait a moment and tap Retry.'
      );
      return false;
    }
  }

  public async startContinuous(language: AppLanguage): Promise<boolean> {
    this.activeLocale = speechLocaleFor(language);
    if (!this.isSupported()) {
      this.callbacks.onError?.(
        'unsupported',
        language === 'hi'
          ? 'इस ब्राउज़र में निरंतर वॉइस पहचान समर्थित नहीं है। कृपया टेक्स्ट बॉक्स का उपयोग करें।'
          : 'Speech recognition is not supported in this browser. Use Chrome or Edge for continuous voice commands, or type manually below.'
      );
      return false;
    }

    const granted = await this.requestMicrophonePermission(language);
    if (!granted) return false;

    this.retryAttempts = 0;
    this.continuousDesired = true;
    if (this.pausedForSpeech) {
      return true;
    }
    return this.spawnInstance(true);
  }

  public async startOneShot(language: AppLanguage): Promise<boolean> {
    this.activeLocale = speechLocaleFor(language);
    if (!this.isSupported()) {
      this.callbacks.onError?.(
        'unsupported',
        language === 'hi'
          ? 'इस ब्राउज़र में वॉइस डिक्टेशन समर्थित नहीं है। कृपया टेक्स्ट बॉक्स का उपयोग करें।'
          : 'Voice dictation is not supported in this browser. Type your command or question below.'
      );
      return false;
    }

    const granted = await this.requestMicrophonePermission(language);
    if (!granted) return false;

    this.retryAttempts = 0;
    return this.spawnInstance(false);
  }

  public stop(): void {
    this.continuousDesired = false;
    this.teardownInstance(true);
  }

  public dispose(): void {
    this.disposed = true;
    this.continuousDesired = false;
    this.teardownInstance(true);
  }
}
