import type { AppLanguage } from '../utils/i18n';

export type TorchSupportStatus = 'unknown' | 'supported' | 'unsupported' | 'no-camera';

export interface TorchActionResult {
  ok: boolean;
  enabled: boolean;
  support: TorchSupportStatus;
  reason: 'ok' | 'no-camera' | 'unsupported' | 'failed';
  message: string;
}

export interface LowLightEstimate {
  isLowLight: boolean;
  averageLuma: number;
  level: 'unknown' | 'dark' | 'dim' | 'adequate';
}

export const LOW_LIGHT_DARK_THRESHOLD = 55;
export const LOW_LIGHT_DIM_THRESHOLD = 95;

export const NIGHT_MODE_MESSAGES = {
  en: {
    activated: "Night Mode is on. I'll be extra careful with my descriptions.",
    deactivated: 'Night Mode is now off.',
    lowLightCaution: "It's quite dark here. I'll be careful with what I identify.",
    uncertainAhead: "I can see something ahead, but I can't identify it confidently.",
    flashlightOn: 'The flashlight is on.',
    flashlightOff: 'The flashlight is off.',
    flashlightUnsupported: "Your device doesn't support camera flashlight control.",
    flashlightNeedsCamera:
      'Turn on the camera first so I can check whether your device supports flashlight control.',
    flashlightError:
      'Unable to change the flashlight right now. Your browser or device may restrict torch control.',
    flashlightAutoOff: 'The flashlight has been turned off.',
    safetyNote:
      'Night Mode is a visual description aid only. It does not replace a cane, guide dog, or other mobility aid, and cannot measure exact distances or guarantee obstacle detection.',
  },
  hi: {
    activated: 'नाइट मोड चालू है। मैं अपने विवरण में अतिरिक्त सावधानी बरतूँगा।',
    deactivated: 'नाइट मोड अब बंद है।',
    lowLightCaution: 'यहाँ काफी अंधेरा है। जो पहचान सकूँगा वही सावधानी से बताऊँगा।',
    uncertainAhead: 'आगे कुछ दिखाई दे रहा है, लेकिन मैं उसे भरोसे के साथ नहीं पहचान पा रहा हूँ।',
    flashlightOn: 'फ्लैशलाइट चालू है।',
    flashlightOff: 'फ्लैशलाइट बंद है।',
    flashlightUnsupported: 'आपका डिवाइस कैमरा फ्लैशलाइट नियंत्रण को सपोर्ट नहीं करता है।',
    flashlightNeedsCamera:
      'फ्लैशलाइट की जांच के लिए पहले कैमरा चालू करें।',
    flashlightError:
      'इस समय फ्लैशलाइट बदलना संभव नहीं है। ब्राउज़र या डिवाइस इसकी अनुमति नहीं दे सकता है।',
    flashlightAutoOff: 'फ्लैशलाइट बंद कर दी गई है।',
    safetyNote:
      'नाइट मोड केवल दृश्य विवरण में मदद करता है। यह छड़ी, गाइड डॉग या अन्य मोबिलिटी सहायता का विकल्प नहीं है और न ही सटीक दूरी माप सकता है।',
  },
} as const;

export function getNightModeMessage(
  key: keyof (typeof NIGHT_MODE_MESSAGES)['en'],
  language: AppLanguage = 'en'
): string {
  return NIGHT_MODE_MESSAGES[language === 'hi' ? 'hi' : 'en'][key];
}

/**
 * Extracts the primary active video track from a live MediaStream, if present.
 */
function getActiveVideoTrack(stream: MediaStream | null): MediaStreamTrack | null {
  if (!stream) return null;
  const tracks = stream.getVideoTracks();
  return tracks.find((t) => t.readyState === 'live') ?? null;
}

/**
 * Checks whether the current camera stream's video track exposes hardware torch capability.
 * Never claims support when the browser or camera does not report `torch: true`.
 */
export function checkTorchSupport(stream: MediaStream | null): TorchSupportStatus {
  const track = getActiveVideoTrack(stream);
  if (!track) return 'no-camera';
  if (typeof track.getCapabilities !== 'function') {
    return 'unsupported';
  }
  try {
    const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
    if (caps && caps.torch === true) {
      return 'supported';
    }
    return 'unsupported';
  } catch {
    return 'unsupported';
  }
}

/**
 * Applies hardware torch constraint via MediaStreamTrack.applyConstraints where supported.
 * Gracefully reports unsupported or failed states without pretending the flashlight is on.
 */
export async function setTorchEnabled(
  stream: MediaStream | null,
  enabled: boolean,
  language: AppLanguage = 'en'
): Promise<TorchActionResult> {
  const track = getActiveVideoTrack(stream);
  if (!track) {
    return {
      ok: false,
      enabled: false,
      support: 'no-camera',
      reason: 'no-camera',
      message: getNightModeMessage('flashlightNeedsCamera', language),
    };
  }

  const support = checkTorchSupport(stream);
  if (support !== 'supported') {
    return {
      ok: false,
      enabled: false,
      support: 'unsupported',
      reason: 'unsupported',
      message: getNightModeMessage('flashlightUnsupported', language),
    };
  }

  try {
    await track.applyConstraints({
      advanced: [{ torch: enabled } as MediaTrackConstraintSet & { torch: boolean }],
    });
    return {
      ok: true,
      enabled,
      support: 'supported',
      reason: 'ok',
      message: getNightModeMessage(enabled ? 'flashlightOn' : 'flashlightOff', language),
    };
  } catch {
    return {
      ok: false,
      enabled: false,
      support: 'unsupported',
      reason: 'failed',
      message: getNightModeMessage('flashlightError', language),
    };
  }
}

/**
 * Pure helper estimating room brightness from the 12x12 perceived luma signature (0–255)
 * produced by FrameCapture. Does not retain or transmit raw image data.
 */
export function estimateLowLightFromSignature(
  signature: number[] | null | undefined
): LowLightEstimate {
  if (!signature || signature.length === 0) {
    return { isLowLight: false, averageLuma: -1, level: 'unknown' };
  }
  let sum = 0;
  for (let i = 0; i < signature.length; i += 1) {
    sum += signature[i];
  }
  const avg = Math.round(sum / signature.length);
  if (avg < LOW_LIGHT_DARK_THRESHOLD) {
    return { isLowLight: true, averageLuma: avg, level: 'dark' };
  }
  if (avg < LOW_LIGHT_DIM_THRESHOLD) {
    return { isLowLight: true, averageLuma: avg, level: 'dim' };
  }
  return { isLowLight: false, averageLuma: avg, level: 'adequate' };
}

export { buildNightModePromptDirective } from '../utils/voxsightLogic';
