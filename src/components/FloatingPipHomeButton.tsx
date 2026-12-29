import { useEffect, useRef, useState } from 'react';
import { playFrogRibbit } from '../utils/frogSound';
import { PipMascot, type PipState } from './PipMascot';

interface FloatingPipHomeButtonProps {
  onGoHome: () => void;
  nightMode?: boolean;
  animate?: boolean;
  pipState?: PipState;
  label?: string;
}

/**
 * Floating companion frog button that follows user scrolling cleanly in the corner.
 * Pressing Pip plays a friendly frog ribbit sound, hops joyfully, and returns to the Home screen.
 */
export function FloatingPipHomeButton({
  onGoHome,
  nightMode = false,
  animate = true,
  pipState = 'idle',
  label = 'Return to home screen with Pip',
}: FloatingPipHomeButtonProps) {
  const [hopping, setHopping] = useState(false);
  const [ribbitPulse, setRibbitPulse] = useState(false);
  const hopTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hopTimerRef.current !== null) window.clearTimeout(hopTimerRef.current);
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const handlePress = () => {
    playFrogRibbit();

    if (animate) {
      setHopping(false);
      setRibbitPulse(true);
      // Force clean restart of hop animation on rapid repeated taps.
      window.requestAnimationFrame(() => setHopping(true));

      if (hopTimerRef.current !== null) window.clearTimeout(hopTimerRef.current);
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);

      hopTimerRef.current = window.setTimeout(() => setHopping(false), 540);
      pulseTimerRef.current = window.setTimeout(() => setRibbitPulse(false), 900);
    }

    onGoHome();
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex items-center gap-2 pointer-events-none">
      {ribbitPulse && (
        <span
          aria-hidden="true"
          className="vx-popup-enter rounded-full px-3 py-1 text-xs font-bold tracking-tight vx-surface shadow-md text-[#17161C]"
        >
          Ribbit · Home
        </span>
      )}
      <button
        type="button"
        onClick={handlePress}
        aria-label={label}
        title="Tap Pip to ribbit & return Home"
        data-testid="floating-pip-home"
        className={`vx-floating-pip pointer-events-auto group relative w-12 h-12 sm:w-16 sm:h-16 rounded-full flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 ${
          hopping ? 'vx-frog-hop' : ''
        }`}
      >
        <span className="scale-[0.82] sm:scale-100 inline-flex items-center justify-center">
          <PipMascot
            state={hopping ? 'success' : pipState}
            size="sm"
            animate={animate}
            nightMode={nightMode}
          />
        </span>
        {ribbitPulse && (
          <span
            aria-hidden="true"
            className="vx-ribbit-ring pointer-events-none absolute inset-0 rounded-full"
          />
        )}
      </button>
    </div>
  );
}
