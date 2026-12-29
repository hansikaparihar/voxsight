import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  computeParallaxOffset,
  computeRingDashOffset,
  computeScrollHeaderState,
  computeScrollProgress,
  computeStaggerDelayMs,
  easeInOutCubic,
  easeOutCubic,
} from './scrollMotion';

test('clamp guards NaN, inverted bounds, and out-of-range values', () => {
  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(4.5, 0, 10), 4.5);
  assert.equal(clamp(Number.NaN, 0, 10), 0);
  assert.equal(clamp(5, 8, 2), 8);
});

test('easing functions stay normalized on [0, 1]', () => {
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.ok(easeOutCubic(0.5) > 0.5);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(1), 1);
});

test('computeScrollProgress avoids division by zero on short pages', () => {
  const shortPage = computeScrollProgress({
    scrollY: 0,
    viewportHeight: 900,
    documentHeight: 700,
  });
  assert.equal(shortPage.progress, 0);
  assert.equal(shortPage.percent, 0);
  assert.equal(shortPage.hasScrolled, false);

  const halfway = computeScrollProgress({
    scrollY: 500,
    viewportHeight: 900,
    documentHeight: 1900,
  });
  assert.equal(halfway.progress, 0.5);
  assert.equal(halfway.percent, 50);
  assert.equal(halfway.hasScrolled, true);

  const overscrolled = computeScrollProgress({
    scrollY: 1400,
    viewportHeight: 900,
    documentHeight: 1900,
  });
  assert.equal(overscrolled.progress, 1);
  assert.equal(overscrolled.percent, 100);
});

test('computeParallaxOffset caps vertical drift cleanly', () => {
  assert.equal(computeParallaxOffset(100, 0.1, 40), 10);
  assert.equal(computeParallaxOffset(900, 0.1, 40), 40);
  assert.equal(computeParallaxOffset(-50, 0.1, 40), 0);
});

test('computeScrollHeaderState transitions cleanly across thresholds', () => {
  const top = computeScrollHeaderState(0, 16, 96);
  assert.equal(top.isScrolled, false);
  assert.equal(top.elevationRatio, 0);

  const mid = computeScrollHeaderState(56, 16, 96);
  assert.equal(mid.isScrolled, true);
  assert.ok(mid.elevationRatio > 0 && mid.elevationRatio < 1);

  const deep = computeScrollHeaderState(300, 16, 96);
  assert.equal(deep.isScrolled, true);
  assert.equal(deep.elevationRatio, 1);
});

test('computeStaggerDelayMs floors index and caps max delay', () => {
  assert.equal(computeStaggerDelayMs(0, 50, 200), 0);
  assert.equal(computeStaggerDelayMs(2, 50, 200), 100);
  assert.equal(computeStaggerDelayMs(9, 50, 200), 200);
  assert.equal(computeStaggerDelayMs(-2, 50, 200), 0);
});

test('computeRingDashOffset handles 0%, 50%, and 100%', () => {
  const empty = computeRingDashOffset(40, 0);
  assert.equal(Math.round(empty.dashOffset), Math.round(empty.circumference));

  const half = computeRingDashOffset(40, 50);
  assert.equal(Math.round(half.dashOffset), Math.round(half.circumference / 2));

  const full = computeRingDashOffset(40, 100);
  assert.equal(Math.round(full.dashOffset), 0);
});
