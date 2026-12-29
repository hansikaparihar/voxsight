export type PipState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'success'
  | 'error';

export const PIP_DIALOGUE = {
  idle: "Hi, I'm Pip. Ready whenever you are.",
  listening: "I'm listening. Take your time.",
  thinking: 'Taking a closer look now.',
  speaking: 'Here is what I can see.',
  success: 'All set. Here is what I found.',
  error: "I couldn't quite make that out. Let's try again.",
  cameraOff: 'Your camera is off.',
  nightIdle: "Night Mode is on. I'll be extra careful with my descriptions.",
  nightDark: "It's quite dark here. I'll be careful with what I identify.",
} as const;

export const PIP_STATE_LABEL: Record<PipState, { en: string; hi: string }> = {
  idle: { en: 'Ready', hi: 'तैयार है' },
  listening: { en: 'Listening', hi: 'सुन रहा है' },
  thinking: { en: 'Thinking', hi: 'जांच रहा है' },
  speaking: { en: 'Speaking', hi: 'बोल रहा है' },
  success: { en: 'Found it', hi: 'मिल गया' },
  error: { en: "Let's try again", hi: 'फिर कोशिश करें' },
};

interface PipMascotProps {
  state?: PipState;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  animate?: boolean;
  nightMode?: boolean;
  label?: string;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<PipMascotProps['size']>, number> = {
  xs: 36,
  sm: 52,
  md: 72,
  lg: 108,
  xl: 144,
};

/**
 * Pip — VOXSIGHT's charming squat olive-sage frog companion,
 * inspired directly by the user's reference illustration:
 * soft organic dome body, raised rounded eyes, wide happy U-smile,
 * tucked seated knees, cream belly, and delicate pastel watercolor cloud wash behind.
 */
export function PipMascot({
  state = 'idle',
  size = 'md',
  animate = true,
  nightMode = false,
  label,
  className = '',
}: PipMascotProps) {
  const px = SIZE_MAP[size];
  const uid = `pip-frog-ref-${nightMode ? 'n' : 'd'}-${state}-${size}`;

  const bodyAnim = !animate
    ? ''
    : state === 'listening'
      ? 'pip-anim-listen'
      : state === 'thinking'
        ? 'pip-anim-think'
        : state === 'speaking'
          ? 'pip-anim-speak'
          : state === 'success'
            ? 'pip-anim-success'
            : state === 'error'
              ? 'pip-anim-error'
              : 'pip-anim-idle';

  // Exact soft sunlit olive-sage frog tones matching the reference image
  const bodyTop = nightMode ? '#7F946E' : '#B7CF8E';
  const bodyMid = nightMode ? '#657A56' : '#A4BE7B';
  const bodyShade = nightMode ? '#48583E' : '#859C62';
  const bellyFill = nightMode ? '#C2CCB2' : '#FBF7E8';
  const legDark = nightMode ? '#3A4732' : '#657343';
  const smileInk = nightMode ? '#222A22' : '#40392F';
  const ringColor = nightMode ? '#EBD99B' : '#859C62';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: px, height: px }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible"
      >
        <defs>
          <radialGradient id={`${uid}-body`} cx="45%" cy="28%" r="72%">
            <stop offset="0%" stopColor={bodyTop} />
            <stop offset="68%" stopColor={bodyMid} />
            <stop offset="100%" stopColor={bodyShade} />
          </radialGradient>
        </defs>

        {/* Soft organic watercolor cloud washes behind Pip (echoing the reference) */}
        <circle
          cx="42"
          cy="60"
          r="34"
          fill={nightMode ? '#2B3A2E' : '#F5DAE0'}
          opacity={nightMode ? 0.65 : 0.65}
        />
        <circle
          cx="78"
          cy="66"
          r="28"
          fill={nightMode ? '#303827' : '#DCE7C7'}
          opacity={nightMode ? 0.55 : 0.72}
        />
        <circle
          cx="66"
          cy="44"
          r="22"
          fill={nightMode ? '#333120' : '#FBF0C4'}
          opacity={nightMode ? 0.4 : 0.55}
        />

        {/* Real-time acoustic pulse only when listening or speaking */}
        {(state === 'listening' || state === 'speaking') && (
          <>
            <circle
              cx="60"
              cy="64"
              r="42"
              stroke={ringColor}
              strokeWidth="1.8"
              opacity={animate ? 0.45 : 0.25}
              className={animate ? 'pip-anim-ring' : ''}
            />
            {animate && (
              <circle
                cx="60"
                cy="64"
                r="42"
                stroke={ringColor}
                strokeWidth="1.2"
                opacity="0.28"
                className="pip-anim-ring"
                style={{ animationDelay: '0.9s' }}
              />
            )}
          </>
        )}

        {/* Animated Squat Frog Body */}
        <g className={bodyAnim}>
          {/* Tucked seated wide outer legs (classic cozy frog silhouette) */}
          <path
            d="M27 83C21 76 23 64 33 62L40 89C32 91 28 89 27 83Z"
            fill={bodyMid}
          />
          <path
            d="M93 83C99 76 97 64 87 62L80 89C88 91 92 89 93 83Z"
            fill={bodyMid}
          />

          {/* Main plump wide dome torso */}
          <path
            d="M60 40C84 40 97 56 96 76C95 90 83 94 60 94C37 94 25 90 24 76C23 56 36 40 60 40Z"
            fill={`url(#${uid}-body)`}
          />

          {/* Raised soft rounded eye mounds integrated seamlessly */}
          <circle cx="42" cy="40" r="11.5" fill={bodyTop} />
          <circle cx="78" cy="40" r="11.5" fill={bodyTop} />

          {/* Smooth bridge across top of head */}
          <ellipse cx="60" cy="46" rx="22" ry="11" fill={bodyTop} opacity="0.65" />

          {/* Cream flared frog belly patch */}
          <path
            d="M60 66C70 66 76 74 75 88C75 91.5 68 94 60 94C52 94 45 91.5 45 88C44 74 50 66 60 66Z"
            fill={bellyFill}
          />

          {/* Subtle dark olive seated crease curves framing the belly */}
          <path
            d="M41 72C46 77 48 84 45 90.5C41 91.5 34 90.5 31 88.5"
            stroke={legDark}
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
            opacity="0.72"
          />
          <path
            d="M79 72C74 77 72 84 75 90.5C79 91.5 86 90.5 89 88.5"
            stroke={legDark}
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
            opacity="0.72"
          />

          {/* Little front grounded paws */}
          <path
            d="M46 92.5C49 91 53 91.5 54.5 93.5"
            stroke={legDark}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M74 92.5C71 91 67 91.5 65.5 93.5"
            stroke={legDark}
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Soft rosy cheeks matching reference warmth */}
          <ellipse cx="34" cy="59" rx="5.5" ry="3.2" fill="#E9B8B0" opacity={nightMode ? 0.28 : 0.52} />
          <ellipse cx="86" cy="59" rx="5.5" ry="3.2" fill="#E9B8B0" opacity={nightMode ? 0.28 : 0.52} />

          {/* Tiny soft olive nostrils */}
          <circle cx="55.8" cy="49" r="1.25" fill={legDark} opacity="0.6" />
          <circle cx="64.2" cy="49" r="1.25" fill={legDark} opacity="0.6" />

          {/* Eyes per state (natural blinking in idle) */}
          {state === 'success' ? (
            <g>
              <path
                d="M38 41C40 37.5 44 37.5 46 41"
                stroke={smileInk}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M74 41C76 37.5 80 37.5 82 41"
                stroke={smileInk}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </g>
          ) : state === 'error' ? (
            <g>
              <path d="M38 34.5L46 36.2" stroke={smileInk} strokeWidth="1.7" strokeLinecap="round" opacity="0.7" />
              <path d="M82 34.5L74 36.2" stroke={smileInk} strokeWidth="1.7" strokeLinecap="round" opacity="0.7" />
              <circle cx="42" cy="40.5" r="3.1" fill={smileInk} />
              <circle cx="78" cy="40.5" r="3.1" fill={smileInk} />
              <circle cx="43.1" cy="39.3" r="1" fill="#FFFFFF" opacity="0.9" />
              <circle cx="79.1" cy="39.3" r="1" fill="#FFFFFF" opacity="0.9" />
            </g>
          ) : (
            <g className={animate && state === 'idle' ? 'pip-anim-blink' : ''}>
              <ellipse
                cx={state === 'thinking' ? 43.2 : 42}
                cy={state === 'thinking' ? 39 : 40}
                rx="3.2"
                ry={state === 'listening' ? 3.8 : 3.2}
                fill={smileInk}
              />
              <ellipse
                cx={state === 'thinking' ? 79.2 : 78}
                cy={state === 'thinking' ? 39 : 40}
                rx="3.2"
                ry={state === 'listening' ? 3.8 : 3.2}
                fill={smileInk}
              />
              <circle
                cx={state === 'thinking' ? 44.3 : 43.1}
                cy={state === 'thinking' ? 37.8 : 38.8}
                r="1.05"
                fill="#FFFFFF"
                opacity="0.9"
              />
              <circle
                cx={state === 'thinking' ? 80.3 : 79.1}
                cy={state === 'thinking' ? 37.8 : 38.8}
                r="1.05"
                fill="#FFFFFF"
                opacity="0.9"
              />
            </g>
          )}

          {/* Classic wide cheerful U-smile matching the reference frog */}
          {state === 'speaking' ? (
            <ellipse
              cx="60"
              cy="58.5"
              rx="6.2"
              ry="3.6"
              fill={smileInk}
              opacity="0.88"
              className={animate ? 'pip-anim-mouth' : ''}
            />
          ) : state === 'thinking' ? (
            <path
              d="M52 58.5C57 56.8 63 56.8 68 58"
              stroke={smileInk}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          ) : state === 'error' ? (
            <path
              d="M51 60.5C56 57.2 64 57.2 69 60.5"
              stroke={smileInk}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M44 57C50 64.5 70 64.5 76 57"
              stroke={smileInk}
              strokeWidth="2.6"
              strokeLinecap="round"
              fill="none"
            />
          )}

          {/* Restrained golden crescent moon mark only in Night Mode */}
          {nightMode && (
            <g transform="translate(88, 16)" opacity="0.92">
              <circle cx="9" cy="9" r="6.2" fill="#EBD99B" />
              <circle cx="11.6" cy="7.2" r="5.3" fill="#222D26" />
            </g>
          )}
        </g>
      </svg>
    </span>
  );
}
