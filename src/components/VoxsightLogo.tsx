export function VoxsightLogo({
  compact = false,
  hideLabelOnMobile = false,
  nightMode = false,
}: {
  compact?: boolean;
  hideLabelOnMobile?: boolean;
  nightMode?: boolean;
}) {
  const iconSize = compact ? 28 : 32;
  return (
    <span
      className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0"
      aria-label={hideLabelOnMobile ? 'VOXSIGHT' : undefined}
    >
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="11"
          fill={nightMode ? '#D4E48E' : '#17161C'}
          stroke={nightMode ? '#E1EEA7' : '#2D2A37'}
          strokeWidth="1.25"
        />
        {/* Clean organic eye / aperture emblem */}
        <path
          d="M7.5 18C10.5 12.8 14.1 10.6 18 10.6C21.9 10.6 25.5 12.8 28.5 18C25.5 23.2 21.9 25.4 18 25.4C14.1 25.4 10.5 23.2 7.5 18Z"
          stroke={nightMode ? '#17161C' : '#F7F5F9'}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle
          cx="18"
          cy="18"
          r="4"
          fill={nightMode ? '#17161C' : '#D4E48E'}
        />
        <circle
          cx="18"
          cy="18"
          r="1.7"
          fill={nightMode ? '#D4E48E' : '#17161C'}
        />
      </svg>
      <span
        className={`font-display font-bold tracking-[0.04em] text-[#17161C] ${
          compact ? 'text-[15px]' : 'text-[17px]'
        } ${hideLabelOnMobile ? 'hidden sm:inline' : ''}`}
      >
        VOXSIGHT
      </span>
    </span>
  );
}
