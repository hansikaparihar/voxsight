export type AudioBehaviorMode = 'minimal' | 'balanced' | 'descriptive';
export type VoiceEngineMode = 'natural-ai' | 'browser';
export type NeuralVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';
export type SpeechStyleContext = 'conversation' | 'reading' | 'night' | 'shopping' | 'alert';

/**
 * 4-tier speech priority matching VOXSIGHT's intelligent silence design:
 * 1 (critical)         — Camera stopped unexpectedly, mic denied, major failure
 * 2 (important-visual) — Meaningful scene change, newly identified relevant object
 * 3 (user-requested)   — Answers, reading labels, descriptions, follow-ups, confirmations
 * 4 (optional)         — Repeated observations, minor commentary, decorative remarks
 */
export type SpeechPriority = 'critical' | 'important-visual' | 'user-requested' | 'optional';

export const SPEECH_PRIORITY_RANK: Record<SpeechPriority, 1 | 2 | 3 | 4> = {
  critical: 1,
  'important-visual': 2,
  'user-requested': 3,
  optional: 4,
};

export interface AudioBehaviorConfig {
  mode: AudioBehaviorMode;
  label: string;
  labelHi: string;
  description: string;
  allowAutoSceneSpeech: boolean;
  allowOptionalCommentary: boolean;
  visualCooldownMs: number;
  duplicateWindowMs: number;
  objectCooldownMs: number;
  minDetectionConfidence: number;
}

export const AUDIO_BEHAVIOR_CONFIG: Record<AudioBehaviorMode, AudioBehaviorConfig> = {
  minimal: {
    mode: 'minimal',
    label: 'Minimal',
    labelHi: 'न्यूनतम',
    description: 'Speaks only when asked or for important system alerts. Quiet during camera preview.',
    allowAutoSceneSpeech: false,
    allowOptionalCommentary: false,
    visualCooldownMs: 25000,
    duplicateWindowMs: 45000,
    objectCooldownMs: 60000,
    minDetectionConfidence: 0.72,
  },
  balanced: {
    mode: 'balanced',
    label: 'Balanced',
    labelHi: 'संतुलित',
    description: 'Recommended default. Shares useful new details quietly without repeating unchanged scenes.',
    allowAutoSceneSpeech: true,
    allowOptionalCommentary: false,
    visualCooldownMs: 9000,
    duplicateWindowMs: 28000,
    objectCooldownMs: 36000,
    minDetectionConfidence: 0.56,
  },
  descriptive: {
    mode: 'descriptive',
    label: 'Descriptive',
    labelHi: 'विस्तृत',
    description: 'More frequent environmental updates when you want continuous awareness.',
    allowAutoSceneSpeech: true,
    allowOptionalCommentary: true,
    visualCooldownMs: 4800,
    duplicateWindowMs: 16000,
    objectCooldownMs: 18000,
    minDetectionConfidence: 0.45,
  },
};

export const NEURAL_VOICE_OPTIONS: Array<{
  name: NeuralVoiceName;
  label: string;
  tone: string;
}> = [
  { name: 'Kore', label: 'Kore', tone: 'Warm, calm, balanced' },
  { name: 'Zephyr', label: 'Zephyr', tone: 'Gentle, airy, reassuring' },
  { name: 'Puck', label: 'Puck', tone: 'Friendly, light, conversational' },
  { name: 'Charon', label: 'Charon', tone: 'Deep, steady, clear' },
  { name: 'Fenrir', label: 'Fenrir', tone: 'Grounded, crisp, attentive' },
];

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'to', 'of', 'in', 'on', 'at', 'for',
  'and', 'or', 'but', 'with', 'this', 'that', 'it', 'its', 'there', 'here', 'i', 'can', 'see',
  'looks', 'like', 'you', 'your', 'me', 'my', 'very', 'just', 'some', 'few', 'nearby', 'ahead',
]);

export function extractNormalizedKeywords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return new Set(words);
}

/**
 * Symmetric Jaccard similarity over meaningful keywords (0 = disjoint, 1 = identical semantics).
 * Catches paraphrased repeats like "There's a chair nearby" vs "I can see a chair ahead".
 */
export function computeTextSimilarity(a: string, b: string): number {
  const setA = extractNormalizedKeywords(a);
  const setB = extractNormalizedKeywords(b);
  if (setA.size === 0 || setB.size === 0) {
    return a.trim().toLowerCase() === b.trim().toLowerCase() ? 1 : 0;
  }
  let intersection = 0;
  for (const word of setA) {
    if (setB.has(word)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Makes text read more warmly and naturally aloud without robotic symbols or abrupt abbreviations.
 */
export function prepareNaturalSpeechText(raw: string): string {
  return raw
    .replace(/[*_`#>]+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^object detected[:.\s-]*/i, '')
    .replace(/^analysis complete[:.\s-]*/i, '')
    .replace(/^processing failed[:.\s-]*/i, "I couldn't finish that. ")
    .replace(/^error[:.\s-]*/i, '')
    .replace(/^unable to process image\.?\s*/i, "I couldn't make that out clearly. ")
    .replace(/\bi have detected\b/gi, 'I can see')
    .replace(/₹\s*(\d+(?:[.,]\d+)?)/g, '$1 rupees')
    .replace(/\bMRP\.?\s*/gi, 'price ')
    .replace(/\bEXP\.?\s*(?=\d|[A-Za-z]{3})/gi, 'expiry ')
    .replace(/(\d+)\s*mg\b/gi, '$1 milligrams')
    .replace(/(\d+)\s*ml\b/gi, '$1 millilitres')
    .replace(/(\d+)\s*kg\b/gi, '$1 kilograms')
    .replace(/\bDr\.\s*/g, 'Doctor ')
    .replace(/\bMr\.\s*/g, 'Mister ')
    .replace(/\bMrs\.\s*/g, 'Missus ')
    .replace(/\be\.g\.\s*/gi, 'for example, ')
    .replace(/\bi\.e\.\s*/gi, 'that is, ')
    .replace(/\bapprox\.\s*/gi, 'about ')
    .replace(/\bvs\.?\s+/gi, 'versus ')
    .replace(/\bmin\.\s*/gi, 'minutes ')
    .replace(/\bsec\.\s*/gi, 'seconds ')
    .replace(/!{2,}/g, '.')
    .replace(/\s*\|\s*/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Computes a calm, punctuation-aware breathing pause (ms) after a spoken chunk
 * so browser SpeechSynthesis sounds natural instead of rushing mechanically.
 */
export function computeNaturalPauseMs(chunk: string): number {
  const trimmed = chunk.trim();
  if (!trimmed) return 120;
  if (/[?]$/.test(trimmed)) return 300;
  if (/[।]$/.test(trimmed)) return 240;
  if (/[!]$/.test(trimmed)) return 260;
  if (/[.]$/.test(trimmed)) return 240;
  if (/[,;:—–]$/.test(trimmed)) return 150;
  return 180;
}

/**
 * Splits longer passages into conversational sentence groups with natural cadence.
 */
export function splitIntoNaturalSentences(text: string, maxChars = 190): string[] {
  const cleaned = prepareNaturalSpeechText(text);
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?।])\s+/);
  const out: string[] = [];
  let buf = '';
  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    if (!buf) {
      buf = trimmed;
    } else if (buf.length + 1 + trimmed.length <= maxChars) {
      buf = `${buf} ${trimmed}`;
    } else {
      out.push(buf);
      buf = trimmed;
    }
  }
  if (buf) out.push(buf);
  return out;
}

export interface BrowserVoiceLike {
  voiceURI: string;
  name: string;
  lang: string;
  localService?: boolean;
}

const NATURAL_VOICE_HINTS = [
  'natural',
  'neural',
  'online',
  'enhanced',
  'premium',
  'aria',
  'jenny',
  'samantha',
  'ava',
  'allison',
  'susan',
  'karen',
  'serena',
  'lekha',
  'swara',
  'neerja',
  'aditi',
  'google us english',
  'google uk english',
  'google हिन्दी',
  'google hindi',
];

export function scoreBrowserVoice(voice: BrowserVoiceLike, targetLang: 'en' | 'hi'): number {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  const prefix = targetLang === 'hi' ? 'hi' : 'en';
  if (!lang.startsWith(prefix)) return -100;

  let score = 10;
  if (targetLang === 'en' && (lang === 'en-in' || lang === 'en-gb' || lang === 'en-us')) score += 6;
  if (targetLang === 'hi' && lang === 'hi-in') score += 8;

  for (let i = 0; i < NATURAL_VOICE_HINTS.length; i++) {
    if (name.includes(NATURAL_VOICE_HINTS[i])) {
      score += 20 - Math.min(10, Math.floor(i / 2));
      break;
    }
  }

  // Penalize classic robotic compact/espeak voices when better options exist.
  if (/\b(espeak|festival|mbrola|compact|novelty|whisper|trinoids|zarvox|boing)\b/.test(name)) {
    score -= 30;
  }
  if (voice.localService) score += 2;
  return score;
}

export function pickBestBrowserVoice<T extends BrowserVoiceLike>(
  voices: T[],
  targetLang: 'en' | 'hi',
  preferredURI?: string
): T | null {
  if (voices.length === 0) return null;
  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) return exact;
  }
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    const s = scoreBrowserVoice(voice, targetLang);
    if (s > bestScore) {
      bestScore = s;
      best = voice;
    }
  }
  return bestScore > -50 ? best : null;
}

/**
 * Checks whether a spoken assistant message ends by inviting the user to confirm a closer look.
 */
export function detectsCloserLookOffer(text: string): boolean {
  return /\b(take a closer look|look closer|scan it closely|want me to check|would you like me to (read|check|look))\b/i.test(
    text
  );
}

/**
 * Detects brief affirmative replies ("yes", "sure", "please", "go ahead") when Pip offered a closer look.
 */
export function isAffirmativeReply(text: string): boolean {
  const norm = text.trim().toLowerCase().replace(/[.!?,]+$/g, '').trim();
  return /^(yes|yeah|yep|sure|okay|ok|please|go ahead|yes please|do it|check it|take a look|look closer|हां|हाँ|जी|ठीक है|ज़रूर)$/.test(
    norm
  );
}

/**
 * Maps legacy priority strings to the 4-tier speech priority scale cleanly.
 */
export function normalizeSpeechPriority(
  priority?: SpeechPriority | 'normal' | 'ambient'
): SpeechPriority {
  if (!priority || priority === 'normal') return 'user-requested';
  if (priority === 'ambient') return 'important-visual';
  return priority;
}
