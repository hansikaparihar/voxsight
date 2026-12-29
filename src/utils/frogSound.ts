/**
 * Synthesized frog "ribbit" sound generator using the Web Audio API.
 * Zero external audio assets required; gracefully no-ops when audio is blocked or unavailable.
 */

export interface RibbitSyllable {
  offsetSec: number;
  durationSec: number;
  startFreqHz: number;
  peakFreqHz: number;
  endFreqHz: number;
  filterFreqHz: number;
  gainPeak: number;
}

/**
 * Pure timing and pitch envelope plan for a playful two-syllable frog ribbit.
 * Exposed for deterministic unit testing via node:test.
 */
export function buildRibbitPlan(): RibbitSyllable[] {
  return [
    {
      offsetSec: 0,
      durationSec: 0.088,
      startFreqHz: 150,
      peakFreqHz: 225,
      endFreqHz: 182,
      filterFreqHz: 680,
      gainPeak: 0.16,
    },
    {
      offsetSec: 0.105,
      durationSec: 0.135,
      startFreqHz: 188,
      peakFreqHz: 325,
      endFreqHz: 235,
      filterFreqHz: 860,
      gainPeak: 0.2,
    },
  ];
}

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
}

/**
 * Plays a short, friendly two-syllable frog "ribbit" sound when the user taps Pip.
 * Returns true if audio playback was scheduled successfully.
 */
export function playFrogRibbit(): boolean {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime + 0.01;
    const syllables = buildRibbitPlan();

    for (const s of syllables) {
      const t0 = now + s.offsetSec;
      const tMid = t0 + s.durationSec * 0.48;
      const tEnd = t0 + s.durationSec;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(s.startFreqHz, t0);
      osc.frequency.exponentialRampToValueAtTime(s.peakFreqHz, tMid);
      osc.frequency.exponentialRampToValueAtTime(s.endFreqHz, tEnd);

      // Gentle throat vibration (amplitude modulation) for natural frog trill
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(28, t0);
      lfoGain.gain.setValueAtTime(s.gainPeak * 0.35, t0);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(s.filterFreqHz, t0);
      filter.Q.setValueAtTime(3.2, t0);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(s.gainPeak, t0 + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      lfo.connect(lfoGain);
      lfoGain.connect(env.gain);

      osc.connect(filter);
      filter.connect(env);
      env.connect(ctx.destination);

      osc.start(t0);
      lfo.start(t0);
      osc.stop(tEnd + 0.02);
      lfo.stop(tEnd + 0.02);
    }

    return true;
  } catch {
    return false;
  }
}
