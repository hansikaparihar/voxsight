import { useCallback, useEffect, useState } from 'react';
import { playFrogRibbit } from '../utils/frogSound';
import { PipMascot } from './PipMascot';

interface SplashIntroProps {
  nightMode?: boolean;
  animate?: boolean;
  onFinish: () => void;
}

/**
 * Eye-catching opening intro featuring Pip the frog hopping in over warm concentric
 * ripples while the VOXSIGHT wordmark unveils smoothly. Auto-dismisses quickly,
 * supports Escape/Enter/click skip, and skips immediately when `?autostart=1` is set.
 */
export function SplashIntro({
  nightMode = false,
  animate = true,
  onFinish,
}: SplashIntroProps) {
  const [phase, setPhase] = useState<'enter' | 'exit'>('enter');
  const [hopBoost, setHopBoost] = useState(false);

  const dismiss = useCallback(() => {
    setPhase((prev) => {
      if (prev === 'exit') return prev;
      return 'exit';
    });
  }, []);

  useEffect(() => {
    if (!animate) {
      onFinish();
      return;
    }

    const exitTimer = window.setTimeout(() => {
      setPhase('exit');
    }, 2400);

    return () => window.clearTimeout(exitTimer);
  }, [animate, onFinish]);

  useEffect(() => {
    if (phase !== 'exit') return;
    const finishTimer = window.setTimeout(() => {
      onFinish();
    }, 520);
    return () => window.clearTimeout(finishTimer);
  }, [phase, onFinish]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        dismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismiss]);

  const handleFrogTap = (event: React.MouseEvent) => {
    event.stopPropagation();
    setHopBoost(false);
    window.requestAnimationFrame(() => setHopBoost(true));
    void playFrogRibbit();
  };

  const titleLetters = 'VOXSIGHT'.split('');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to VOXSIGHT"
      data-testid="splash-intro"
      data-phase={phase}
      onClick={dismiss}
      className={`fixed inset-0 z-[120] flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        phase === 'exit' ? 'opacity-0 scale-[1.04] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background: nightMode
          ? 'radial-gradient(ellipse 80% 65% at 50% 42%, #2c2138 0%, #17121f 52%, #0e0c14 100%)'
          : 'radial-gradient(ellipse 85% 65% at 50% 38%, #fff1e2 0%, #f9dfd8 44%, #e9dcf4 78%, #faf0e6 100%)',
      }}
    >
      {/* Atmospheric organic color blooms behind Pip */}
      <div
        aria-hidden="true"
        className="vx-splash-bloom pointer-events-none absolute w-[420px] h-[420px] sm:w-[560px] sm:h-[560px] rounded-full blur-3xl"
        style={{
          background: nightMode
            ? 'radial-gradient(circle, rgba(212,228,142,0.22) 0%, rgba(207,168,236,0.16) 52%, transparent 72%)'
            : 'radial-gradient(circle, rgba(255,192,140,0.68) 0%, rgba(242,162,174,0.44) 48%, rgba(210,178,240,0.24) 74%, transparent 100%)',
        }}
      />

      {/* Concentric lily-pad ripple rings */}
      <div aria-hidden="true" className="relative flex flex-col items-center justify-center">
        <span
          className={`vx-splash-ripple absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border-2 ${
            nightMode ? 'border-[#D4E48E]/45' : 'border-[#8FA96B]/45'
          }`}
        />
        <span
          className={`vx-splash-ripple absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border ${
            nightMode ? 'border-[#CFA8EC]/40' : 'border-[#E69AA8]/45'
          }`}
          style={{ animationDelay: '0.45s' }}
        />

        {/* Soft organic floating sage/apricot pebbles */}
        <span
          aria-hidden="true"
          className="vx-splash-float-a absolute -left-24 -top-6 w-7 h-5 rounded-[60%_40%_55%_45%]"
          style={{ backgroundColor: nightMode ? 'rgba(212,228,142,0.38)' : 'rgba(182,210,140,0.72)' }}
        />
        <span
          aria-hidden="true"
          className="vx-splash-float-b absolute -right-24 -top-2 w-6 h-6 rounded-[45%_55%_40%_60%]"
          style={{ backgroundColor: nightMode ? 'rgba(244,185,190,0.35)' : 'rgba(247,191,176,0.78)' }}
        />
        <span
          aria-hidden="true"
          className="vx-splash-float-a absolute -right-16 bottom-6 w-4 h-4 rounded-full"
          style={{
            backgroundColor: nightMode ? 'rgba(207,168,236,0.4)' : 'rgba(218,196,246,0.85)',
            animationDelay: '0.2s',
          }}
        />

        {/* Central Lily-pad Halo + Hopping Pip Frog */}
        <button
          type="button"
          onClick={handleFrogTap}
          aria-label="Tap Pip to play a frog sound"
          className={`vx-splash-frog-in relative z-10 flex items-center justify-center w-36 h-36 sm:w-44 sm:h-44 rounded-[46%_54%_52%_48%/50%_46%_54%_50%] cursor-pointer focus:outline-none ${
            hopBoost ? 'vx-frog-hop' : ''
          }`}
          style={{
            background: nightMode
              ? 'linear-gradient(155deg, rgba(46,56,42,0.92) 0%, rgba(30,26,42,0.92) 100%)'
              : 'linear-gradient(155deg, rgba(255,253,249,0.95) 0%, rgba(232,242,212,0.92) 100%)',
            boxShadow: nightMode
              ? '0 24px 64px rgba(0,0,0,0.52), 0 0 0 1px rgba(212,228,142,0.28)'
              : '0 22px 54px rgba(102,52,68,0.16), 0 0 0 1px rgba(255,255,255,0.95)',
          }}
          onAnimationEnd={() => setHopBoost(false)}
        >
          <PipMascot
            state="success"
            size="lg"
            animate={animate}
            nightMode={nightMode}
            className="scale-110"
          />
        </button>

        {/* Ground shadow synced softly beneath Pip */}
        <span
          aria-hidden="true"
          className="vx-splash-shadow mt-2 w-24 h-3 rounded-full"
          style={{
            background: nightMode ? 'rgba(0,0,0,0.45)' : 'rgba(92,58,64,0.16)',
          }}
        />
      </div>

      {/* Staggered Editorial VOXSIGHT Wordmark */}
      <div className="relative z-10 mt-6 text-center px-6">
        <h1
          className={`font-display text-[clamp(2.35rem,6vw,3.75rem)] font-extrabold tracking-[0.14em] leading-none flex items-center justify-center ${
            nightMode ? 'text-[#F7F4FB]' : 'text-[#1E1A22]'
          }`}
        >
          {titleLetters.map((char, index) => (
            <span
              key={`${char}-${index}`}
              className="vx-splash-letter inline-block"
              style={{ animationDelay: `${260 + index * 52}ms` }}
            >
              {char}
            </span>
          ))}
        </h1>
        <p
          className={`vx-splash-tagline mt-3 text-sm sm:text-base font-medium tracking-[0.01em] ${
            nightMode ? 'text-[#D6CEE2]' : 'text-[#594B57]'
          }`}
        >
          See the world in your own way
        </p>
      </div>

      {/* Quiet skip hint */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          dismiss();
        }}
        className={`vx-splash-tagline absolute bottom-8 px-5 py-2 rounded-full text-xs font-semibold tracking-[0.02em] cursor-pointer transition-colors ${
          nightMode
            ? 'text-[#D8D0E4] bg-white/10 hover:bg-white/20'
            : 'text-[#4E404A] bg-white/70 hover:bg-white'
        }`}
      >
        Tap anywhere to enter
      </button>
    </div>
  );
}
