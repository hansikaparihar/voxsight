import { useState, type ReactNode } from 'react';
import heroWorldImg from '../assets/images/voxsight_photo_hero_1798481486868.jpg';
import cardEverydayImg from '../assets/images/voxsight_photo_everyday_1798481487361.jpg';
import cardReadingImg from '../assets/images/voxsight_photo_reading_1798481488474.jpg';
import cardShoppingImg from '../assets/images/voxsight_photo_shopping_1798481486761.jpg';
import cardListImg from '../assets/images/voxsight_photo_list_1798481488756.jpg';
import emptyCalmImg from '../assets/images/voxsight_photo_calm_1798481486986.jpg';

export const VOXSIGHT_ART = {
  heroWorld: heroWorldImg,
  everyday: cardEverydayImg,
  reading: cardReadingImg,
  shopping: cardShoppingImg,
  list: cardListImg,
  emptyCalm: emptyCalmImg,
} as const;

interface IllustrationFrameProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallbackBgClass?: string;
  fallbackIcon?: ReactNode;
}

/** Resilient illustration wrapper implementing Zero-Broken-Image Policy. */
export function IllustrationFrame({
  src,
  alt,
  className = '',
  imgClassName = 'w-full h-full object-cover',
  fallbackBgClass = 'bg-[#F8EAE2]',
  fallbackIcon,
}: IllustrationFrameProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center ${fallbackBgClass} ${className}`}
      >
        {fallbackIcon ?? (
          <svg
            width="36"
            height="36"
            viewBox="0 0 36 36"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M9 24C11 15 17 10 27 11C25 21 19 26 9 24Z"
              stroke="#B26E5B"
              strokeWidth="1.6"
              fill="#F4C7B2"
              fillOpacity="0.55"
            />
          </svg>
        )}
      </div>
    );
  }

  return (
    <div className={`overflow-hidden vx-art-surface ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={imgClassName}
      />
    </div>
  );
}

/**
 * Cinematographic sunset-hour atmospheric aura backdrop.
 * Reads GPU-accelerated CSS scroll variables (`--vx-parallax-a/b`) to avoid React re-renders during scroll.
 */
export function DecorativeSky({
  nightMode = false,
}: {
  density?: 'subtle' | 'normal';
  nightMode?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Golden-hour apricot sun bloom */}
      <div
        className={`vx-aura-orb-a absolute -top-32 left-[-4%] w-[560px] h-[560px] rounded-full transition-opacity duration-500 ${
          nightMode ? 'opacity-24' : 'opacity-72'
        }`}
        style={{
          background: nightMode
            ? 'radial-gradient(circle, #824E63 0%, transparent 68%)'
            : 'radial-gradient(circle, #FFC496 0%, rgba(255, 196, 150, 0.35) 40%, transparent 72%)',
        }}
      />
      {/* Sunset coral-rose dusk wash */}
      <div
        className={`vx-aura-orb-b absolute -top-20 -right-24 w-[580px] h-[580px] rounded-full transition-opacity duration-500 ${
          nightMode ? 'opacity-22' : 'opacity-65'
        }`}
        style={{
          background: nightMode
            ? 'radial-gradient(circle, #6E4790 0%, transparent 70%)'
            : 'radial-gradient(circle, #F5A3AC 0%, rgba(245, 163, 172, 0.32) 42%, transparent 72%)',
        }}
      />
      {/* Orchid-lavender horizon mist */}
      <div
        className={`vx-aura-float absolute top-[28%] left-[18%] w-[500px] h-[500px] rounded-full transition-opacity duration-500 ${
          nightMode ? 'opacity-18' : 'opacity-55'
        }`}
        style={{
          background: nightMode
            ? 'radial-gradient(circle, #5B477D 0%, transparent 72%)'
            : 'radial-gradient(circle, #D5ADEF 0%, transparent 72%)',
        }}
      />
      {/* Soft warm amber-peach lower horizon glow */}
      <div
        className={`absolute -bottom-36 right-[6%] w-[520px] h-[520px] rounded-full transition-opacity duration-500 ${
          nightMode ? 'opacity-16' : 'opacity-48'
        }`}
        style={{
          background: nightMode
            ? 'radial-gradient(circle, #53693A 0%, transparent 74%)'
            : 'radial-gradient(circle, #F7CEB0 0%, transparent 74%)',
        }}
      />
      {/* Ultra-subtle filmic sunset vignette for cinematographic depth */}
      <div
        className="absolute inset-0"
        style={{
          background: nightMode
            ? 'radial-gradient(ellipse 100% 85% at 50% 40%, transparent 52%, rgba(8, 6, 14, 0.34) 100%)'
            : 'radial-gradient(ellipse 105% 90% at 50% 38%, transparent 58%, rgba(122, 62, 74, 0.06) 100%)',
        }}
      />
    </div>
  );
}

/** Refined acoustic sound-wave indicator synced strictly with real voice/speech state. */
export function SoundWaveGraphic({
  active,
  tone = 'sage',
  className = '',
}: {
  active: boolean;
  tone?: 'lavender' | 'sage' | 'butter' | 'gold' | 'olive' | 'forest' | 'terracotta';
  className?: string;
}) {
  const barColor =
    tone === 'gold' || tone === 'butter'
      ? '#C8A94E'
      : tone === 'terracotta'
        ? '#C58E73'
        : tone === 'olive' || tone === 'lavender'
          ? '#858D68'
          : '#39483B';
  const heights = [9, 16, 22, 14, 24, 15, 10];

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center gap-[3px] h-6 ${className}`}
    >
      {heights.map((h, i) => (
        <span
          key={i}
          className={
            active
              ? 'w-[2.5px] rounded-full vx-wave-bar'
              : 'w-[2.5px] rounded-full opacity-30 transition-transform duration-200'
          }
          style={{
            height: `${h}px`,
            backgroundColor: barColor,
            animationDelay: `${i * 0.1}s`,
            transform: active ? undefined : 'scaleY(0.32)',
          }}
        />
      ))}
    </span>
  );
}

/** Calm circular processing indicator for real in-flight analysis/thinking states. */
export function ProcessingIndicator({
  size = 18,
  nightMode = false,
  className = '',
}: {
  size?: number;
  nightMode?: boolean;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`vx-spin-slow shrink-0 ${className}`}
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke={nightMode ? '#435246' : '#DCD2C0'}
        strokeWidth="2.2"
      />
      <path
        d="M12 3a9 9 0 0 1 9 9"
        stroke={nightMode ? '#EBD99B' : '#39483B'}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Subtle scanning overlay rendered strictly during active visual analysis. */
export function AnalysisScanOverlay({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#171F1A]/18 transition-opacity duration-200"
    >
      <div
        className="vx-scan-bar absolute inset-x-0 top-0 h-[3px]"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(235, 217, 155, 0.9) 50%, transparent 100%)',
        }}
      />
    </div>
  );
}
