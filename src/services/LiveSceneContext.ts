import type { LocalDetection } from '../utils/visionPipeline';
import type { VisionMode } from '../utils/voxsightLogic';

export interface SceneSnapshot {
  id: string;
  mode: VisionMode;
  model?: string;
  timestamp: string;
  sceneSummary: string;
  detectedItems: string[];
  hasMeaningfulChange: boolean;
  changeDescription: string;
  confidenceNote: string;
  warnings: string[];
}

export interface LiveSceneState {
  localDetections: LocalDetection[];
  lastLocalDetectionAt: string | null;
  latestGeminiSnapshot: SceneSnapshot | null;
  meaningfulChangesSinceLast: string[];
}

const MAX_SNAPSHOTS = 5;

/**
 * Pure rolling in-memory hybrid scene state across local detector + Gemini analyses.
 * Holds concise text & normalized bounding boxes only — NEVER raw image data.
 */
export class LiveSceneContext {
  private snapshots: SceneSnapshot[] = [];
  private localDetections: LocalDetection[] = [];
  private lastLocalDetectionAt: string | null = null;
  private recentChanges: string[] = [];

  public updateLocalDetections(detections: LocalDetection[], timestampIso = new Date().toISOString()): void {
    const prevLabels = new Set(this.localDetections.map((d) => d.label));
    const nextLabels = new Set(detections.map((d) => d.label));
    const added: string[] = [];
    for (const d of detections) {
      if (!prevLabels.has(d.label) && d.score >= 0.55) {
        added.push(`${d.label} (${d.positionHint})`);
      }
    }
    const removed = [...prevLabels].filter((l) => !nextLabels.has(l));
    if (added.length > 0) {
      this.recentChanges = [...added.map((a) => `Spotted ${a}`), ...this.recentChanges].slice(0, 4);
    } else if (removed.length > 0 && prevLabels.size > 0) {
      this.recentChanges = [`${removed[0]} moved out of view`, ...this.recentChanges].slice(0, 4);
    }
    this.localDetections = detections;
    this.lastLocalDetectionAt = timestampIso;
  }

  public getLocalDetections(): LocalDetection[] {
    return this.localDetections;
  }

  public getState(): LiveSceneState {
    return {
      localDetections: this.localDetections,
      lastLocalDetectionAt: this.lastLocalDetectionAt,
      latestGeminiSnapshot: this.snapshots[0] ?? null,
      meaningfulChangesSinceLast: [...this.recentChanges],
    };
  }

  public addSnapshot(snapshot: SceneSnapshot): SceneSnapshot[] {
    this.snapshots = [snapshot, ...this.snapshots].slice(0, MAX_SNAPSHOTS);
    if (snapshot.changeDescription) {
      this.recentChanges = [snapshot.changeDescription, ...this.recentChanges].slice(0, 4);
    }
    return this.getSnapshots();
  }

  public getLatest(): SceneSnapshot | null {
    return this.snapshots[0] ?? null;
  }

  public getSnapshots(): SceneSnapshot[] {
    return [...this.snapshots];
  }

  public buildRecentHistoryText(limit = 2): string {
    return this.snapshots
      .slice(0, limit)
      .reverse()
      .map(
        (s, idx) =>
          `Snapshot ${idx + 1}: ${s.sceneSummary}` +
          (s.detectedItems.length > 0 ? ` [Objects: ${s.detectedItems.slice(0, 8).join(', ')}]` : '')
      )
      .join('\n');
  }

  public clear(): void {
    this.snapshots = [];
    this.localDetections = [];
    this.lastLocalDetectionAt = null;
    this.recentChanges = [];
  }
}

/**
 * Pure helper to compare two item sets conservatively so live mode
 * avoids chattering when the scene is essentially unchanged.
 */
export function hasSignificantItemChange(
  previousItems: string[],
  nextItems: string[]
): boolean {
  const norm = (items: string[]) =>
    new Set(
      items
        .map((s) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ''))
        .filter(Boolean)
    );

  const prevSet = norm(previousItems);
  const nextSet = norm(nextItems);

  if (prevSet.size === 0 && nextSet.size === 0) return false;
  if (prevSet.size === 0 && nextSet.size > 0) return true;

  let added = 0;
  let removed = 0;
  for (const item of nextSet) {
    if (!prevSet.has(item)) added += 1;
  }
  for (const item of prevSet) {
    if (!nextSet.has(item)) removed += 1;
  }
  return added + removed >= 1;
}
