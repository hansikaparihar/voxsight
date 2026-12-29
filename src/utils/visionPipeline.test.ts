import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePositionHint,
  filterAndNormalizeDetections,
  formatLocalDetectionSpeech,
  hasLocalSceneShifted,
  isSceneStale,
  shouldTriggerAdaptiveGeminiCall,
  VisionMetricsTracker,
} from './visionPipeline';

test('computePositionHint maps horizontal center cleanly without inventing distances', () => {
  assert.equal(computePositionHint(10, 80, 640), 'on your left');
  assert.equal(computePositionHint(260, 120, 640), 'ahead');
  assert.equal(computePositionHint(480, 100, 640), 'on your right');
});

test('filterAndNormalizeDetections filters low-confidence noise and normalizes labels', () => {
  const result = filterAndNormalizeDetections(
    [
      { label: 'dining table', score: 0.82, bbox: { x: 200, y: 100, width: 200, height: 150 } },
      { label: 'cell phone', score: 0.31, bbox: { x: 20, y: 20, width: 50, height: 80 } },
      { label: 'potted plant', score: 0.65, bbox: { x: 500, y: 100, width: 90, height: 120 } },
    ],
    { minScore: 0.45, frameWidth: 640 }
  );
  assert.equal(result.length, 2);
  assert.equal(result[0].label, 'table');
  assert.equal(result[0].positionHint, 'ahead');
  assert.equal(result[1].label, 'plant');
  assert.equal(result[1].positionHint, 'on your right');
});

test('hasLocalSceneShifted ignores flicker and flags confident new objects', () => {
  const stable = hasLocalSceneShifted(
    ['chair', 'table'],
    [
      { label: 'chair', score: 0.7, bbox: { x: 0, y: 0, width: 10, height: 10 }, positionHint: 'ahead' },
      { label: 'table', score: 0.65, bbox: { x: 0, y: 0, width: 10, height: 10 }, positionHint: 'ahead' },
    ]
  );
  assert.equal(stable.shifted, false);

  const noisyNew = hasLocalSceneShifted(
    ['chair'],
    [
      { label: 'chair', score: 0.7, bbox: { x: 0, y: 0, width: 10, height: 10 }, positionHint: 'ahead' },
      { label: 'cup', score: 0.48, bbox: { x: 0, y: 0, width: 10, height: 10 }, positionHint: 'ahead' },
    ],
    0.55
  );
  assert.equal(noisyNew.shifted, false);

  const realNew = hasLocalSceneShifted(
    ['chair'],
    [
      { label: 'chair', score: 0.7, bbox: { x: 0, y: 0, width: 10, height: 10 }, positionHint: 'ahead' },
      { label: 'person', score: 0.81, bbox: { x: 450, y: 20, width: 120, height: 300 }, positionHint: 'on your right' },
    ],
    0.55
  );
  assert.equal(realNew.shifted, true);
  assert.equal(realNew.added[0].label, 'person');
});

test('formatLocalDetectionSpeech uses warm natural phrasing with Night Mode caution', () => {
  const chair = [
    { label: 'chair', score: 0.85, bbox: { x: 260, y: 120, width: 120, height: 180 }, positionHint: 'ahead' as const },
  ];
  assert.equal(formatLocalDetectionSpeech(chair), "There's a chair nearby.");
  assert.match(formatLocalDetectionSpeech(chair, { nightMode: true }), /lighting is dim/i);
  assert.doesNotMatch(formatLocalDetectionSpeech(chair), /object detected/i);
});

test('shouldTriggerAdaptiveGeminiCall respects Quick, Balanced, and cooldown rules', () => {
  assert.equal(
    shouldTriggerAdaptiveGeminiCall({
      mode: 'quick',
      hasPreviousGemini: true,
      msSinceLastGemini: 25000,
      frameDiffScore: 0.2,
      localShifted: true,
      hasPendingQuestion: false,
    }).trigger,
    false
  );
  assert.equal(
    shouldTriggerAdaptiveGeminiCall({
      mode: 'balanced',
      hasPreviousGemini: true,
      msSinceLastGemini: 3000,
      frameDiffScore: 0.2,
      localShifted: true,
      hasPendingQuestion: false,
    }).trigger,
    false
  );
  assert.equal(
    shouldTriggerAdaptiveGeminiCall({
      mode: 'balanced',
      hasPreviousGemini: true,
      msSinceLastGemini: 9000,
      frameDiffScore: 0.01,
      localShifted: true,
      hasPendingQuestion: false,
    }).reason,
    'local-shift'
  );
  assert.equal(
    shouldTriggerAdaptiveGeminiCall({
      mode: 'quick',
      hasPreviousGemini: true,
      msSinceLastGemini: 500,
      frameDiffScore: 0,
      localShifted: false,
      hasPendingQuestion: true,
    }).reason,
    'manual'
  );
});

test('isSceneStale and VisionMetricsTracker track latency accurately', () => {
  const now = Date.parse('2026-12-28T10:00:30.000Z');
  assert.equal(isSceneStale('2026-12-28T10:00:25.000Z', 15000, now), false);
  assert.equal(isSceneStale('2026-12-28T10:00:05.000Z', 15000, now), true);

  const tracker = new VisionMetricsTracker();
  tracker.setDetectorInitMs(845);
  tracker.recordLocalInference(42, 'CPU');
  tracker.recordLocalInference(58, 'CPU');
  tracker.recordGeminiRequest({ totalMs: 2600, geminiServerMs: 2450, payloadKB: 48.2, model: 'gemini-3.5-flash-lite', nowMs: now });
  tracker.incrementSkippedStatic();
  const snap = tracker.getSnapshot(now);
  assert.equal(snap.detectorInitMs, 845);
  assert.equal(snap.avgLocalInferenceMs, 50);
  assert.equal(snap.lastGeminiMs, 2450);
  assert.equal(snap.lastUploadMs, 150);
  assert.equal(snap.skippedStaticFrames, 1);
  assert.equal(snap.requestsPerMinute, 1);
});

test('shouldTriggerAdaptiveGeminiCall honors user maxRefreshOverrideMs cadence', () => {
  // User chose 4s refresh: idle-refresh triggers once >= 4s even if balanced default is 22s.
  assert.equal(
    shouldTriggerAdaptiveGeminiCall({
      mode: 'balanced',
      hasPreviousGemini: true,
      msSinceLastGemini: 4200,
      frameDiffScore: 0.025,
      localShifted: false,
      hasPendingQuestion: false,
      maxRefreshOverrideMs: 4000,
    }).reason,
    'idle-refresh'
  );
  // Still skips during cooldown (< max(3500, 0.75 * 4000) = 3500ms).
  assert.equal(
    shouldTriggerAdaptiveGeminiCall({
      mode: 'balanced',
      hasPreviousGemini: true,
      msSinceLastGemini: 2500,
      frameDiffScore: 0.08,
      localShifted: true,
      hasPendingQuestion: false,
      maxRefreshOverrideMs: 4000,
    }).trigger,
    false
  );
  // When user chose 15s, quiet minor diff at 10s skips idle refresh.
  assert.equal(
    shouldTriggerAdaptiveGeminiCall({
      mode: 'balanced',
      hasPreviousGemini: true,
      msSinceLastGemini: 10000,
      frameDiffScore: 0.025,
      localShifted: false,
      hasPendingQuestion: false,
      maxRefreshOverrideMs: 15000,
    }).trigger,
    false
  );
});
