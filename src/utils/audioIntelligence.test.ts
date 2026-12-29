import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNaturalPauseMs,
  computeTextSimilarity,
  detectsCloserLookOffer,
  isAffirmativeReply,
  pickBestBrowserVoice,
  prepareNaturalSpeechText,
  splitIntoNaturalSentences,
} from './audioIntelligence';
import { AudioResponseController } from '../services/AudioResponseController';

test('computeTextSimilarity catches paraphrased duplicate observations', () => {
  const sim = computeTextSimilarity(
    "There's a wooden chair nearby.",
    'I can see a wooden chair ahead.'
  );
  assert.ok(sim >= 0.65, `expected high similarity, got ${sim}`);
  const diff = computeTextSimilarity(
    "There's a wooden chair nearby.",
    'A bottle of water is on the table.'
  );
  assert.ok(diff < 0.2, `expected low similarity, got ${diff}`);
});

test('prepareNaturalSpeechText removes robotic prefixes and cleans INR', () => {
  assert.equal(
    prepareNaturalSpeechText('Object detected. A chair costs ₹250.'),
    'A chair costs 250 rupees.'
  );
  assert.equal(
    prepareNaturalSpeechText('Analysis complete. *Two items* found.'),
    'Two items found.'
  );
  assert.equal(
    prepareNaturalSpeechText('Processing failed: Dr. Rao prescribed 500mg, MRP ₹45!!'),
    "I couldn't finish that. Doctor Rao prescribed 500 milligrams, price 45 rupees."
  );
});

test('computeNaturalPauseMs creates calm punctuation-aware breathing pauses', () => {
  assert.equal(computeNaturalPauseMs('Would you like a closer look?'), 300);
  assert.equal(computeNaturalPauseMs('There is a chair nearby.'), 240);
  assert.equal(computeNaturalPauseMs('सामने एक कुर्सी है।'), 240);
  assert.equal(computeNaturalPauseMs('First,'), 150);
  assert.equal(computeNaturalPauseMs('All set!'), 260);
});

test('pickBestBrowserVoice favors natural/neural English and Hindi voices', () => {
  const voices = [
    { voiceURI: 'espeak-en', name: 'eSpeak English', lang: 'en-US', localService: true },
    { voiceURI: 'aria-en', name: 'Microsoft Aria Online (Natural)', lang: 'en-US', localService: false },
    { voiceURI: 'lekha-hi', name: 'Lekha', lang: 'hi-IN', localService: true },
  ];
  assert.equal(pickBestBrowserVoice(voices, 'en')?.voiceURI, 'aria-en');
  assert.equal(pickBestBrowserVoice(voices, 'hi')?.voiceURI, 'lekha-hi');
});

test('AudioResponseController enforces intelligent silence, minimal mode, and object cooldowns', () => {
  const ctrl = new AudioResponseController();
  ctrl.setBehaviorMode('balanced');

  // First useful object announcement allowed
  assert.equal(
    ctrl.shouldSpeak(
      { text: "There's a chair nearby.", priority: 'important-visual', objectLabels: ['chair'], confidence: 0.85 },
      { isSpeaking: false, nowMs: 1000 }
    ),
    true
  );

  // Paraphrased repeat of same chair suppressed inside cooldown window
  assert.equal(
    ctrl.shouldSpeak(
      { text: 'I can see a chair ahead.', priority: 'important-visual', objectLabels: ['chair'], confidence: 0.9 },
      { isSpeaking: false, nowMs: 12000 }
    ),
    false
  );

  // User request ALWAYS gets through immediately even during cooldown
  assert.equal(
    ctrl.shouldSpeak(
      { text: "It's a wooden chair.", priority: 'user-requested' },
      { isSpeaking: true, nowMs: 12500 }
    ),
    true
  );

  // Critical alert ALWAYS gets through
  assert.equal(
    ctrl.shouldSpeak(
      { text: 'Your camera stopped unexpectedly.', priority: 'critical' },
      { isSpeaking: true, nowMs: 12600 }
    ),
    true
  );

  // Minimal mode silences automatic visual commentary
  ctrl.setBehaviorMode('minimal');
  assert.equal(
    ctrl.shouldSpeak(
      { text: "There's a bottle on the desk.", priority: 'important-visual', objectLabels: ['bottle'], confidence: 0.95 },
      { isSpeaking: false, nowMs: 90000 }
    ),
    false
  );

  // Mute commentary silences visual & optional, keeps critical & user-requested
  ctrl.setBehaviorMode('descriptive');
  ctrl.setCommentaryMuted(true);
  assert.equal(
    ctrl.shouldSpeak({ text: 'A mug appeared.', priority: 'important-visual' }, { isSpeaking: false, nowMs: 120000 }),
    false
  );
  assert.equal(
    ctrl.shouldSpeak({ text: 'Reading your receipt now.', priority: 'user-requested' }, { isSpeaking: false, nowMs: 121000 }),
    true
  );
});

test('splitIntoNaturalSentences and conversational offer helpers work cleanly', () => {
  const chunks = splitIntoNaturalSentences(
    'First sentence with clear detail. Second sentence continues smoothly. Third sentence closes politely.',
    65
  );
  assert.ok(chunks.length >= 2);
  assert.equal(detectsCloserLookOffer("I can't read that clearly yet. Would you like me to take a closer look?"), true);
  assert.equal(isAffirmativeReply('Yes please!'), true);
  assert.equal(isAffirmativeReply('What color is the mug?'), false);
});

test('AudioResponseController stays quiet while user interacts and purges stale visual queue items', () => {
  const ctrl = new AudioResponseController();
  ctrl.setBehaviorMode('balanced');

  // Suppresses automatic visual commentary while user is actively listening/asking
  assert.equal(
    ctrl.shouldSpeak(
      { text: 'A chair is nearby.', priority: 'important-visual', objectLabels: ['chair'], confidence: 0.9 },
      { isSpeaking: false, isUserInteracting: true, nowMs: 1000 }
    ),
    false
  );

  // Critical & direct user replies still pass while interacting
  assert.equal(
    ctrl.shouldSpeak(
      { text: 'Taking a closer look now.', priority: 'user-requested' },
      { isSpeaking: false, isUserInteracting: true, nowMs: 1100 }
    ),
    true
  );

  // Purges queued automatic visual updates while keeping urgent user/critical speech
  ctrl.enqueue(
    { text: 'Old table scene.', priority: 'important-visual', category: 'scene', styleContext: 'conversation' },
    1000
  );
  ctrl.enqueue(
    { text: 'Camera stopped.', priority: 'critical', category: 'system', styleContext: 'alert' },
    1000
  );
  ctrl.cancelAutomaticVisualSpeech();
  const next = ctrl.dequeueNext(10000, 1500);
  assert.equal(next?.text, 'Camera stopped.');
  assert.equal(next?.styleContext, 'alert');
  assert.equal(ctrl.dequeueNext(10000, 1500), null);
});

test('SpeechSynthesisService never replays in browser voice after neural audio finishes', async () => {
  const { SpeechSynthesisService } = await import('../services/SpeechSynthesisService');
  const origWindow = (globalThis as { window?: unknown }).window;
  const origFetch = globalThis.fetch;
  const origAudio = (globalThis as { Audio?: unknown }).Audio;
  const origUtterance = (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
  const origUrl = globalThis.URL;

  let browserSpeakCalls = 0;
  interface MockAudioElement {
    onplay: (() => void) | null;
    onpause: (() => void) | null;
    onended: (() => void) | null;
    onerror: (() => void) | null;
    ended: boolean;
    paused: boolean;
    playbackRate: number;
    pause: () => void;
    removeAttribute: (name: string) => void;
    load: () => void;
    play: () => Promise<void>;
  }
  const holder: { audio: MockAudioElement | null } = { audio: null };
  let removeAttributeTriggeredError = false;

  const mockSynth = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => [],
    cancel: () => {},
    resume: () => {},
    pause: () => {},
    speak: () => {
      browserSpeakCalls += 1;
    },
  };

  (globalThis as { window?: unknown }).window = {
    speechSynthesis: mockSynth,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };
  (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = class {
    text: string;
    lang = '';
    rate = 1;
    pitch = 1;
    volume = 1;
    voice: unknown = null;
    onstart: (() => void) | null = null;
    onpause: (() => void) | null = null;
    onresume: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: ((e: { error: string }) => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  };
  globalThis.fetch = (async () => ({
    ok: true,
    json: async () => ({ audioBase64: 'UklGRg==', mimeType: 'audio/wav' }),
  })) as unknown as typeof fetch;
  globalThis.URL = Object.assign(URL, {
    createObjectURL: () => 'blob:mock-tts',
    revokeObjectURL: () => {},
  });
  (globalThis as { Audio?: unknown }).Audio = class {
    onplay: (() => void) | null = null;
    onpause: (() => void) | null = null;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    ended = false;
    paused = false;
    playbackRate = 1;
    constructor() {
      holder.audio = this;
    }
    pause() {
      this.paused = true;
    }
    removeAttribute() {
      // Simulate Chrome firing onerror when src is cleared if handler wasn't detached first.
      if (this.onerror) {
        removeAttributeTriggeredError = true;
        this.onerror();
      }
    }
    load() {}
    async play() {
      this.onplay?.();
    }
  };

  try {
    const service = new SpeechSynthesisService();
    let completed = 0;
    const svc = new SpeechSynthesisService({ onPlaybackComplete: () => (completed += 1) });
    service.dispose();

    const started = svc.speak(
      'There is a mug on your desk.',
      { autoSpeak: true, speechRate: 1, speechPitch: 1, voiceURI: '', cameraFacing: 'environment' },
      'en',
      { force: true, voiceEngine: 'natural-ai', neuralVoice: 'Kore', priority: 'user-requested' }
    );
    assert.equal(started, true);
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(holder.audio, 'Expected neural Audio element to be created');

    holder.audio.ended = true;
    holder.audio.onended?.();
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(removeAttributeTriggeredError, false, 'onerror must be detached before clearing src');
    assert.equal(browserSpeakCalls, 0, 'Browser voice must NOT replay after neural TTS finishes');
    assert.equal(completed, 1, 'onPlaybackComplete should fire exactly once');
    svc.dispose();
  } finally {
    (globalThis as { window?: unknown }).window = origWindow;
    globalThis.fetch = origFetch;
    (globalThis as { Audio?: unknown }).Audio = origAudio;
    (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = origUtterance;
    globalThis.URL = origUrl;
  }
});

test('SpeechSynthesisService falls back to browser voice at most once on simultaneous error + reject', async () => {
  const { SpeechSynthesisService } = await import('../services/SpeechSynthesisService');
  const origWindow = (globalThis as { window?: unknown }).window;
  const origFetch = globalThis.fetch;
  const origAudio = (globalThis as { Audio?: unknown }).Audio;
  const origUtterance = (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
  const origUrl = globalThis.URL;

  let browserSpeakCalls = 0;
  const mockSynth = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => [],
    cancel: () => {},
    resume: () => {},
    pause: () => {},
    speak: () => {
      browserSpeakCalls += 1;
    },
  };

  (globalThis as { window?: unknown }).window = {
    speechSynthesis: mockSynth,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };
  (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = class {
    text: string;
    lang = '';
    rate = 1;
    pitch = 1;
    volume = 1;
    voice: unknown = null;
    onstart: (() => void) | null = null;
    onpause: (() => void) | null = null;
    onresume: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: ((e: { error: string }) => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  };
  globalThis.fetch = (async () => ({
    ok: true,
    json: async () => ({ audioBase64: 'UklGRg==', mimeType: 'audio/wav' }),
  })) as unknown as typeof fetch;
  globalThis.URL = Object.assign(URL, {
    createObjectURL: () => 'blob:mock-tts',
    revokeObjectURL: () => {},
  });
  (globalThis as { Audio?: unknown }).Audio = class {
    onplay: (() => void) | null = null;
    onpause: (() => void) | null = null;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    ended = false;
    paused = false;
    playbackRate = 1;
    pause() {}
    removeAttribute() {}
    load() {}
    async play() {
      this.onerror?.();
      throw new Error('NotAllowedError');
    }
  };

  try {
    const svc = new SpeechSynthesisService();
    svc.speak(
      'Hello there.',
      { autoSpeak: true, speechRate: 1, speechPitch: 1, voiceURI: '', cameraFacing: 'environment' },
      'en',
      { force: true, voiceEngine: 'natural-ai', neuralVoice: 'Kore', priority: 'user-requested' }
    );
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(browserSpeakCalls, 1, 'Browser fallback must fire exactly once');
    svc.dispose();
  } finally {
    (globalThis as { window?: unknown }).window = origWindow;
    globalThis.fetch = origFetch;
    (globalThis as { Audio?: unknown }).Audio = origAudio;
    (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = origUtterance;
    globalThis.URL = origUrl;
  }
});
