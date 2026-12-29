import {
  AUDIO_BEHAVIOR_CONFIG,
  computeTextSimilarity,
  normalizeSpeechPriority,
  SPEECH_PRIORITY_RANK,
  type AudioBehaviorMode,
  type SpeechPriority,
  type SpeechStyleContext,
} from '../utils/audioIntelligence';

export type AudioPriority = SpeechPriority | 'normal' | 'ambient';

export interface AudioSpeakRequest {
  text: string;
  priority: AudioPriority;
  force?: boolean;
  /** Optional normalized object labels used for per-object cooldown suppression. */
  objectLabels?: string[];
  /** Optional detection confidence (0-1); low-confidence ambient commentary stays silent. */
  confidence?: number;
  /** Optional tag so outdated queued items from the same category (e.g. 'scene') can be dropped. */
  category?: string;
  /** Optional speaking style context (conversation, reading, shopping, night, alert). */
  styleContext?: SpeechStyleContext;
}

interface QueuedSpeechItem extends AudioSpeakRequest {
  normalizedPriority: SpeechPriority;
  enqueuedAt: number;
}

/**
 * Intelligent Silence & Priority Speech Coordinator.
 * Prevents VOXSIGHT from constantly narrating unchanged scenes while guaranteeing
 * critical warnings (P1) and direct user answers (P3) are never suppressed.
 */
export class AudioResponseController {
  private behaviorMode: AudioBehaviorMode = 'balanced';
  private commentaryMuted = false;
  private recentUtterances: Array<{ text: string; timestamp: number; priority: SpeechPriority }> = [];
  private objectLastSpoken = new Map<string, number>();
  private lastVisualTimestamp = 0;
  private queue: QueuedSpeechItem[] = [];

  public setBehaviorMode(mode: AudioBehaviorMode): void {
    this.behaviorMode = mode;
  }

  public getBehaviorMode(): AudioBehaviorMode {
    return this.behaviorMode;
  }

  public setCommentaryMuted(muted: boolean): void {
    this.commentaryMuted = muted;
    if (muted) {
      // Drop queued automatic commentary immediately when muted.
      this.queue = this.queue.filter((item) => {
        const rank = SPEECH_PRIORITY_RANK[item.normalizedPriority];
        return rank === 1 || rank === 3;
      });
    }
  }

  public isCommentaryMuted(): boolean {
    return this.commentaryMuted;
  }

  /**
   * Returns true if the speech request should play right now.
   * May also interrupt lower-priority active playback when P1 or P3 arrives.
   */
  public shouldSpeak(
    request: AudioSpeakRequest,
    state: {
      isSpeaking: boolean;
      activePriority?: SpeechPriority | null;
      isUserInteracting?: boolean;
      nowMs?: number;
    }
  ): boolean {
    const cleaned = request.text.trim();
    if (!cleaned) return false;

    const now = state.nowMs ?? Date.now();
    const priority = normalizeSpeechPriority(request.priority);
    const rank = SPEECH_PRIORITY_RANK[priority];
    const cfg = AUDIO_BEHAVIOR_CONFIG[this.behaviorMode];

    // Priority 1 (critical) and Priority 3 (direct user request / forced) are NEVER suppressed.
    if (rank === 1 || rank === 3 || request.force) {
      this.recordSpoken(cleaned, priority, request.objectLabels, now);
      return true;
    }

    // Silence automatic visual & optional commentary when muted.
    if (this.commentaryMuted) return false;

    // Never talk over a user who is speaking or waiting for a direct reply.
    if (state.isUserInteracting) return false;

    // Respect user's Audio Behaviour setting (Minimal / Balanced / Descriptive).
    if (priority === 'important-visual' && !cfg.allowAutoSceneSpeech) return false;
    if (priority === 'optional' && !cfg.allowOptionalCommentary) return false;

    // Do not announce uncertain detections as facts during automatic commentary.
    if (typeof request.confidence === 'number' && request.confidence < cfg.minDetectionConfidence) {
      return false;
    }

    // Never interrupt active speech with P2/P4 commentary.
    if (state.isSpeaking) {
      return false;
    }

    // Global visual cooldown so Pip pauses quietly between routine observations.
    if (this.lastVisualTimestamp > 0 && now - this.lastVisualTimestamp < cfg.visualCooldownMs) {
      return false;
    }

    // Semantic duplicate suppression: catch paraphrased repeats inside duplicate window.
    this.pruneHistory(now, cfg.duplicateWindowMs);
    for (const prev of this.recentUtterances) {
      if (now - prev.timestamp < cfg.duplicateWindowMs) {
        const sim = computeTextSimilarity(prev.text, cleaned);
        if (sim >= 0.62) {
          return false;
        }
      }
    }

    // Per-object cooldown: if ALL named objects were announced recently, stay quiet.
    if (request.objectLabels && request.objectLabels.length > 0) {
      const hasFreshObject = request.objectLabels.some((raw) => {
        const key = raw.trim().toLowerCase();
        const last = this.objectLastSpoken.get(key) ?? 0;
        return last === 0 || now - last >= cfg.objectCooldownMs;
      });
      if (!hasFreshObject) {
        return false;
      }
    }

    this.recordSpoken(cleaned, priority, request.objectLabels, now);
    return true;
  }

  public shouldInterruptActive(
    incomingPriority: AudioPriority,
    activePriority: SpeechPriority | null
  ): boolean {
    if (!activePriority) return false;
    const incomingRank = SPEECH_PRIORITY_RANK[normalizeSpeechPriority(incomingPriority)];
    const activeRank = SPEECH_PRIORITY_RANK[activePriority];
    // P1 interrupts anything; P3 interrupts P2/P4; P2/P4 never interrupt P1/P3.
    if (incomingRank === 1) return true;
    if (incomingRank === 3 && (activeRank === 2 || activeRank === 4)) return true;
    return false;
  }

  public enqueue(request: AudioSpeakRequest, nowMs = Date.now()): void {
    const normalizedPriority = normalizeSpeechPriority(request.priority);
    if (request.category) {
      // Cancel outdated queued items of the same category (e.g. superseded scene updates).
      this.queue = this.queue.filter((item) => item.category !== request.category);
    }
    this.queue.push({ ...request, normalizedPriority, enqueuedAt: nowMs });
    this.queue.sort((a, b) => SPEECH_PRIORITY_RANK[a.normalizedPriority] - SPEECH_PRIORITY_RANK[b.normalizedPriority]);
    if (this.queue.length > 6) {
      this.queue.length = 6;
    }
  }

  public dequeueNext(maxAgeMs = 10000, nowMs = Date.now()): QueuedSpeechItem | null {
    while (this.queue.length > 0) {
      const next = this.queue.shift()!;
      const isUrgent = SPEECH_PRIORITY_RANK[next.normalizedPriority] <= 3;
      if (isUrgent || nowMs - next.enqueuedAt <= maxAgeMs) {
        return next;
      }
    }
    return null;
  }

  public cancelCategory(category: string): void {
    this.queue = this.queue.filter((item) => item.category !== category);
  }

  public cancelAutomaticVisualSpeech(): void {
    this.queue = this.queue.filter((item) => {
      const rank = SPEECH_PRIORITY_RANK[item.normalizedPriority];
      return rank === 1 || rank === 3;
    });
  }

  public clearQueue(): void {
    this.queue = [];
  }

  private recordSpoken(
    text: string,
    priority: SpeechPriority,
    objectLabels: string[] | undefined,
    now: number
  ): void {
    this.recentUtterances.push({ text, timestamp: now, priority });
    if (this.recentUtterances.length > 10) {
      this.recentUtterances.shift();
    }
    if (priority === 'important-visual' || priority === 'optional') {
      this.lastVisualTimestamp = now;
    }
    if (objectLabels && objectLabels.length > 0) {
      for (const raw of objectLabels) {
        this.objectLastSpoken.set(raw.trim().toLowerCase(), now);
      }
    }
  }

  private pruneHistory(now: number, maxAgeMs: number): void {
    this.recentUtterances = this.recentUtterances.filter((u) => now - u.timestamp < Math.max(maxAgeMs, 30000));
    if (this.objectLastSpoken.size > 40) {
      for (const [k, ts] of this.objectLastSpoken.entries()) {
        if (now - ts > 120000) this.objectLastSpoken.delete(k);
      }
    }
  }

  public reset(): void {
    this.recentUtterances = [];
    this.objectLastSpoken.clear();
    this.lastVisualTimestamp = 0;
    this.queue = [];
  }
}
