import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRibbitPlan } from './frogSound';

test('buildRibbitPlan returns a valid two-syllable frog ribbit envelope', () => {
  const plan = buildRibbitPlan();
  assert.equal(plan.length, 2);

  const [first, second] = plan;
  assert.ok(first.offsetSec === 0);
  assert.ok(second.offsetSec > first.durationSec);

  for (const s of plan) {
    assert.ok(s.durationSec > 0 && s.durationSec < 0.3);
    assert.ok(s.startFreqHz > 0 && s.peakFreqHz > s.startFreqHz);
    assert.ok(s.endFreqHz > 0 && s.filterFreqHz > s.peakFreqHz);
    assert.ok(s.gainPeak > 0 && s.gainPeak <= 0.25);
  }
});
