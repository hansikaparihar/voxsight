export function VoxsightLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3 whitespace-nowrap shrink-0">
      <svg
        width={compact ? 28 : 34}
        height={compact ? 28 : 34}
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
          rx="10"
          fill="#131B2C"
          stroke="rgba(167, 139, 250, 0.35)"
          strokeWidth="1.5"
        />
        <circle cx="18" cy="18" r="9.5" stroke="#3B82F6" strokeWidth="1.75" />
        <circle cx="18" cy="18" r="5" stroke="#22D3EE" strokeWidth="1.75" />
        <line x1="18" y1="15.2" x2="18" y2="20.8" stroke="#A78BFA" strokeWidth="2" strokeLinecap="round" />
        <line x1="15.2" y1="16.8" x2="15.2" y2="19.2" stroke="#F1F5F9" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="20.8" y1="16.8" x2="20.8" y2="19.2" stroke="#F1F5F9" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span
        className={`font-display font-bold tracking-[0.06em] text-[#F1F5F9] ${
          compact ? 'text-base' : 'text-lg'
        }`}
      >
        VOXSIGHT
      </span>
    </span>
  );
}
