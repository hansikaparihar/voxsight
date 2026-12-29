import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  computeParallaxOffset,
  computeScrollHeaderState,
  computeScrollProgress,
} from '../utils/scrollMotion';

interface UseScrollRevealOptions {
  /** Reveal once and stay visible (prevents flicker on scroll up and releases GPU layers) */
  once?: boolean;
}

/**
 * Checks whether the user prefers reduced motion via media query or app setting.
 */
export function prefersReducedMotionNow(): boolean {
  if (typeof window === 'undefined') return true;
  if (document.documentElement.getAttribute('data-motion') === 'reduced') return true;
  if (document.documentElement.getAttribute('data-pip-motion') === 'off') return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/* ---------- Singleton Shared IntersectionObserver (zero observer bloat) ---------- */
type RevealCallback = (isIntersecting: boolean) => void;
const revealCallbacks = new WeakMap<Element, RevealCallback>();
let sharedObserver: IntersectionObserver | null = null;

function getSharedObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          const cb = revealCallbacks.get(entry.target);
          if (cb) cb(entry.isIntersecting);
          if (entry.isIntersecting && entry.target.getAttribute('data-reveal-once') !== 'false') {
            obs.unobserve(entry.target);
            revealCallbacks.delete(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -28px 0px' }
    );
  }
  return sharedObserver;
}

/**
 * High-efficiency TypeScript scroll-reveal hook sharing one global IntersectionObserver.
 * Keeps content immediately reachable in the DOM and honors reduced-motion preferences.
 */
export function useScrollReveal<T extends HTMLElement = HTMLDivElement>(
  options: UseScrollRevealOptions = {}
): { ref: RefObject<T | null>; isVisible: boolean } {
  const { once = true } = options;
  const ref = useRef<T | null>(null);
  const [isVisible, setIsVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (typeof IntersectionObserver === 'undefined') return true;
    return prefersReducedMotionNow();
  });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (isVisible && once) return;
    if (prefersReducedMotionNow()) {
      setIsVisible(true);
      return;
    }

    const observer = getSharedObserver();
    if (!observer) {
      setIsVisible(true);
      return;
    }

    // Reveal immediately if already inside or above the viewport on mount.
    const rect = node.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top <= vh * 0.96) {
      setIsVisible(true);
      return;
    }

    node.setAttribute('data-reveal-once', once ? 'true' : 'false');
    revealCallbacks.set(node, (intersecting) => {
      if (intersecting) setIsVisible(true);
      else if (!once) setIsVisible(false);
    });
    observer.observe(node);

    return () => {
      observer.unobserve(node);
      revealCallbacks.delete(node);
    };
  }, [isVisible, once]);

  return { ref, isVisible };
}

/* ---------- Zero-Rerender Shared Scroll Variable Driver ---------- */
let scrollListeners = 0;
let rafId: number | null = null;
let lastScrolledFlag = false;
const headerSubscribers = new Set<(isScrolled: boolean) => void>();

function applyScrollCssVars(): void {
  rafId = null;
  const root = document.documentElement;
  const scrollY = window.scrollY || root.scrollTop || 0;
  const viewportHeight = window.innerHeight || root.clientHeight || 0;
  const documentHeight = root.scrollHeight || 0;

  const { progress, hasScrolled, percent } = computeScrollProgress({
    scrollY,
    viewportHeight,
    documentHeight,
  });
  const header = computeScrollHeaderState(scrollY, 14, 88);
  const reduced = prefersReducedMotionNow();
  const parallaxA = reduced ? 0 : computeParallaxOffset(scrollY, 0.065, 34);
  const parallaxB = reduced ? 0 : computeParallaxOffset(scrollY, -0.045, 24);

  // Direct compositor CSS custom property writes — ZERO React tree re-renders per frame!
  root.style.setProperty('--vx-scroll-p', String(progress));
  root.style.setProperty('--vx-scroll-opacity', hasScrolled ? '1' : '0');
  root.style.setProperty('--vx-parallax-a', `${parallaxA.toFixed(1)}px`);
  root.style.setProperty('--vx-parallax-b', `${parallaxB.toFixed(1)}px`);
  root.setAttribute('data-scroll-progress', String(percent));

  if (header.isScrolled !== lastScrolledFlag) {
    lastScrolledFlag = header.isScrolled;
    for (const notify of headerSubscribers) notify(header.isScrolled);
  }
}

function scheduleScrollTick(): void {
  if (rafId !== null) return;
  rafId = window.requestAnimationFrame(applyScrollCssVars);
}

/**
 * Subscribes once to the shared rAF-throttled scroll driver.
 * Updates CSS variables directly on <html> so parallax & progress bar stay 60/120fps with zero React churn,
 * and only triggers a tiny React state update when the sticky header crosses its elevation threshold.
 */
export function useScrollChoreography(): { isScrolled: boolean } {
  const [isScrolled, setIsScrolled] = useState<boolean>(lastScrolledFlag);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    headerSubscribers.add(setIsScrolled);
    scrollListeners += 1;

    if (scrollListeners === 1) {
      window.addEventListener('scroll', scheduleScrollTick, { passive: true });
      window.addEventListener('resize', scheduleScrollTick, { passive: true });
    }
    scheduleScrollTick();

    return () => {
      headerSubscribers.delete(setIsScrolled);
      scrollListeners = Math.max(0, scrollListeners - 1);
      if (scrollListeners === 0) {
        window.removeEventListener('scroll', scheduleScrollTick);
        window.removeEventListener('resize', scheduleScrollTick);
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      }
    };
  }, []);

  return { isScrolled };
}

/** Smoothly scrolls an element by ID into view while honoring reduced-motion preferences. */
export function smoothScrollToId(id: string): boolean {
  if (typeof document === 'undefined') return false;
  const target = document.getElementById(id);
  if (!target) return false;
  target.scrollIntoView({
    behavior: prefersReducedMotionNow() ? 'auto' : 'smooth',
    block: 'start',
  });
  return true;
}

/** Smoothly scrolls the window back to the top while honoring reduced-motion preferences. */
export function smoothScrollToTop(): void {
  if (typeof window === 'undefined') return;
  window.scrollTo({
    top: 0,
    behavior: prefersReducedMotionNow() ? 'auto' : 'smooth',
  });
}
