/**
 * Pure TypeScript motion & scroll choreography helpers.
 * Decoupled from DOM APIs so every curve, clamp, and state transition is unit-tested.
 */

export interface ScrollMetrics {
  scrollY: number;
  viewportHeight: number;
  documentHeight: number;
}

export interface HeaderScrollState {
  isScrolled: boolean;
  elevationRatio: number;
}

export interface ScrollProgressResult {
  /** Normalized 0..1 reading progress across the document */
  progress: number;
  /** True when the user has scrolled beyond the header threshold */
  hasScrolled: boolean;
  /** Percentage integer 0..100 for accessibility attributes */
  percent: number;
}

/** Clamps a finite numeric value between min and max safely. */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (min > max) return min;
  return Math.min(max, Math.max(min, value));
}

/** Smooth decelerating cubic easing used for reveals and scroll interpolation. */
export function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

/** Smooth cubic in-out easing for balanced floating drift or progress arcs. */
export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Computes normalized scroll progress (0..1) and percentage without NaN/div-by-zero. */
export function computeScrollProgress(
  metrics: ScrollMetrics,
  thresholdPx = 12
): ScrollProgressResult {
  const scrollY = Math.max(0, Number.isFinite(metrics.scrollY) ? metrics.scrollY : 0);
  const viewportHeight = Math.max(
    0,
    Number.isFinite(metrics.viewportHeight) ? metrics.viewportHeight : 0
  );
  const documentHeight = Math.max(
    0,
    Number.isFinite(metrics.documentHeight) ? metrics.documentHeight : 0
  );
  const maxScroll = Math.max(0, documentHeight - viewportHeight);
  const rawProgress = maxScroll > 0 ? scrollY / maxScroll : 0;
  const progress = clamp(rawProgress, 0, 1);

  return {
    progress,
    hasScrolled: scrollY > Math.max(0, thresholdPx),
    percent: Math.round(progress * 100),
  };
}

/**
 * Computes a gentle, bounded vertical parallax offset in pixels.
 * Designed strictly for compositor transforms (`translate3d`).
 */
export function computeParallaxOffset(
  scrollY: number,
  speed = 0.08,
  maxOffsetPx = 36
): number {
  const safeScroll = Math.max(0, Number.isFinite(scrollY) ? scrollY : 0);
  const safeSpeed = Number.isFinite(speed) ? speed : 0;
  const safeMax = Math.max(0, Number.isFinite(maxOffsetPx) ? maxOffsetPx : 0);
  return clamp(safeScroll * safeSpeed, -safeMax, safeMax);
}

/** Computes sticky header scrolled state & normalized shadow elevation ratio (0..1). */
export function computeScrollHeaderState(
  scrollY: number,
  activateAtPx = 16,
  fullElevationPx = 96
): HeaderScrollState {
  const safeScroll = Math.max(0, Number.isFinite(scrollY) ? scrollY : 0);
  const start = Math.max(0, activateAtPx);
  const end = Math.max(start + 1, fullElevationPx);
  const ratio = clamp((safeScroll - start) / (end - start), 0, 1);

  return {
    isScrolled: safeScroll > start,
    elevationRatio: easeOutCubic(ratio),
  };
}

/** Computes staggered pop-up entrance delay capped so large lists remain snappy. */
export function computeStaggerDelayMs(
  index: number,
  stepMs = 55,
  maxDelayMs = 280
): number {
  const safeIdx = Math.max(0, Math.floor(Number.isFinite(index) ? index : 0));
  const safeStep = Math.max(0, Number.isFinite(stepMs) ? stepMs : 0);
  const safeMax = Math.max(0, Number.isFinite(maxDelayMs) ? maxDelayMs : 0);
  return Math.min(safeIdx * safeStep, safeMax);
}

/** Computes SVG circle stroke-dashoffset for progress rings safely (0..100). */
export function computeRingDashOffset(
  radius: number,
  percent: number
): { circumference: number; dashOffset: number } {
  const safeRadius = Math.max(1, Number.isFinite(radius) ? radius : 1);
  const safePercent = clamp(percent, 0, 100);
  const circumference = 2 * Math.PI * safeRadius;
  const dashOffset = circumference * (1 - safePercent / 100);
  return { circumference, dashOffset };
}
