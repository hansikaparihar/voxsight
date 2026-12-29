import { useEffect, useState, type ReactNode } from 'react';
import { useScrollChoreography, useScrollReveal } from '../hooks/useScrollReveal';
import { computeRingDashOffset, computeStaggerDelayMs } from '../utils/scrollMotion';

export type RevealVariant = 'rise' | 'pop' | 'slide-left' | 'scale';

interface ScrollRevealProps {
  children: ReactNode;
  variant?: RevealVariant;
  delayIndex?: number;
  stepMs?: number;
  className?: string;
  as?: 'div' | 'section' | 'article' | 'aside';
  id?: string;
  'aria-labelledby'?: string;
  'aria-label'?: string;
}

/**
 * Scroll-triggered entrance wrapper using pure compositor transforms & opacity.
 * Automatically releases GPU `will-change` after settling so scrolling stays silky-smooth.
 */
export function ScrollReveal({
  children,
  variant = 'rise',
  delayIndex = 0,
  stepMs = 45,
  className = '',
  as = 'div',
  id,
  'aria-labelledby': ariaLabelledBy,
  'aria-label': ariaLabel,
}: ScrollRevealProps) {
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>();
  const [settled, setSettled] = useState(false);
  const delayMs = computeStaggerDelayMs(delayIndex, stepMs, 220);
  const Tag = as;

  useEffect(() => {
    if (!isVisible || settled) return;
    const t = window.setTimeout(() => setSettled(true), 560 + delayMs);
    return () => window.clearTimeout(t);
  }, [delayMs, isVisible, settled]);

  return (
    <Tag
      ref={ref as never}
      id={id}
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabel}
      data-reveal={settled ? 'settled' : isVisible ? 'visible' : 'hidden'}
      data-reveal-variant={variant}
      className={`vx-reveal vx-reveal-${variant} ${className}`}
      style={{ transitionDelay: isVisible && !settled ? `${delayMs}ms` : '0ms' }}
    >
      {children}
    </Tag>
  );
}

/**
 * Zero-rerender luminous sunset gradient reading bar along the very top viewport edge.
 * Reads `--vx-scroll-p` and `--vx-scroll-opacity` straight on the compositor.
 */
export function ScrollProgressBar({ nightMode = false }: { nightMode?: boolean }) {
  useScrollChoreography();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 inset-x-0 z-50 h-[3px] transition-opacity duration-200"
      style={{ opacity: 'var(--vx-scroll-opacity, 0)' }}
    >
      <div
        className="h-full origin-left will-change-transform"
        style={{
          transform: 'scaleX(var(--vx-scroll-p, 0))',
          background: nightMode
            ? 'linear-gradient(90deg, #D4E48E 0%, #CFA8EC 52%, #F4A89F 100%)'
            : 'linear-gradient(90deg, #F49F7E 0%, #EC91AA 46%, #B88CE2 100%)',
        }}
      />
    </div>
  );
}

interface ProgressRingCardProps {
  title: string;
  centerValue: string;
  centerLabel?: string;
  percent: number;
  stats: Array<{ label: string; value: number | string }>;
  onAction?: () => void;
  actionLabel?: string;
  className?: string;
}

/**
 * Dark obsidian summary ring card graded with a soft cinematographic sunset-orchid rim sheen.
 */
export function ObsidianProgressCard({
  title,
  centerValue,
  centerLabel,
  percent,
  stats,
  onAction,
  actionLabel,
  className = '',
}: ProgressRingCardProps) {
  const radius = 38;
  const { circumference, dashOffset } = computeRingDashOffset(radius, percent);

  return (
    <section
      aria-label={title}
      className={`vx-obsidian-card rounded-[28px] p-5 sm:p-6 text-[#F8F6FA] relative overflow-hidden ${className}`}
    >
      {/* Subtle sunset-orchid diagonal sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-14 -right-10 w-48 h-48 rounded-full opacity-28"
        style={{
          background: 'radial-gradient(circle, #E59CB4 0%, rgba(199, 155, 232, 0.35) 45%, transparent 72%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-10 w-48 h-48 rounded-full opacity-20"
        style={{
          background: 'radial-gradient(circle, #FFB98A 0%, transparent 70%)',
        }}
      />

      <div className="relative z-10 flex items-center justify-between gap-2 mb-4">
        <h2 className="text-sm sm:text-[15px] font-semibold text-[#FDF9F6] tracking-[-0.01em]">
          {title}
        </h2>
        {onAction && actionLabel && (
          <button
            type="button"
            onClick={onAction}
            className="text-xs font-medium text-[#EBDAD6] hover:text-white underline-offset-4 hover:underline cursor-pointer whitespace-nowrap"
          >
            {actionLabel}
          </button>
        )}
      </div>

      <div className="relative z-10 flex items-center gap-5">
        {/* Crisp SVG Progress Ring */}
        <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
          <svg width="96" height="96" viewBox="0 0 96 96" className="-rotate-90" aria-hidden="true">
            <circle
              cx="48"
              cy="48"
              r={radius}
              stroke="rgba(255,244,238,0.14)"
              strokeWidth="8.5"
              fill="none"
            />
            <circle
              cx="48"
              cy="48"
              r={radius}
              stroke="#E6E89A"
              strokeWidth="8.5"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 680ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xl font-bold text-white tabular-nums leading-none">
              {centerValue}
            </span>
            {centerLabel && (
              <span className="text-[10px] font-medium text-[#D8CFD4] mt-1">{centerLabel}</span>
            )}
          </div>
        </div>

        {/* Clean tabular metric stack */}
        <div className="flex-1 min-w-0 space-y-2.5">
          {stats.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#D1C6CC] truncate">{item.label}</span>
              <span className="text-base font-bold text-white tabular-nums shrink-0">
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

interface FloatingPopupToastProps {
  message: string | null;
  tone?: 'info' | 'accent' | 'error';
  onDismiss: () => void;
}

/**
 * Springy non-blocking floating pop-up toast for instant user feedback.
 */
export function FloatingPopupToast({
  message,
  tone = 'info',
  onDismiss,
}: FloatingPopupToastProps) {
  if (!message) return null;

  const toneClass =
    tone === 'error'
      ? 'bg-[#FCEAEA] text-[#7A2727] border-[#F0C0C0]'
      : tone === 'accent'
        ? 'bg-[#1A161E] text-[#FFFFFF] border-[#382F3E]'
        : 'bg-[#FFFFFF]/95 backdrop-blur-md text-[#17161C] border-[#EFE2DC]';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,420px)] pointer-events-none"
    >
      <div
        className={`vx-popup-enter pointer-events-auto rounded-full px-5 py-3 shadow-xl border flex items-center justify-between gap-3 text-sm font-medium ${toneClass}`}
      >
        <span className="truncate">{message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="text-xs font-semibold opacity-75 hover:opacity-100 cursor-pointer shrink-0 whitespace-nowrap"
        >
          OK
        </button>
      </div>
    </div>
  );
}
