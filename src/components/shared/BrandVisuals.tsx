import React from 'react';

export function DaylineMark({
  size = 32,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill="#193B60" />
      <ellipse
        cx="20"
        cy="21"
        rx="15"
        ry="5.2"
        transform="rotate(-14 20 21)"
        stroke="#80B5EF"
        strokeWidth="2.2"
      />
      <circle cx="20" cy="20" r="8.2" fill="#80B5EF" />
      <path
        d="M8.5 23.8C12 24.8 25.5 22.8 32 17.8"
        stroke="#F7F8FA"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="30.5" cy="10.5" r="1.4" fill="#FFFFFF" />
    </svg>
  );
}

export type DaylineCharacterState =
  | 'idle'
  | 'thinking'
  | 'planning'
  | 'focus'
  | 'rest'
  | 'success'
  | 'loading'
  | 'reviewing';

/**
 * Minimal Saturn-inspired Dayline brand character.
 * Warm sunlit orb with a soft orbital ring in Light Mode; luminous Signature Blue orb
 * with crisp white orbital ring & star sparkles in Dark Mode.
 * Supports subtle animations (respects prefers-reduced-motion & interfaceAnimations).
 */
export function DaylineCharacter({
  state = 'idle',
  size = 64,
  className = '',
}: {
  state?: DaylineCharacterState;
  size?: number;
  className?: string;
}) {
  const isThinking = state === 'thinking' || state === 'loading';
  const isSuccess = state === 'success';
  const isRest = state === 'rest';
  const isFocus = state === 'focus';
  const isPlanning = state === 'planning' || state === 'reviewing';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`dl-anim-breathe select-none shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="dlSaturnLightGrad" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#FFF7E2" />
          <stop offset="52%" stopColor="#E9D6B0" />
          <stop offset="100%" stopColor="#94BFE9" />
        </radialGradient>
        <radialGradient id="dlSaturnDarkGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#A9CFF6" />
          <stop offset="65%" stopColor="#80B5EF" />
          <stop offset="100%" stopColor="#5889C4" />
        </radialGradient>
      </defs>

      {/* Soft orbital halo */}
      <circle
        cx="48"
        cy="48"
        r="34"
        fill="var(--dl-brand, #80B5EF)"
        fillOpacity="0.14"
        className="dark:fill-opacity-20"
      />

      {/* Sparkles / motion ticks (top-left like reference) */}
      <path
        d="M19 25L16.5 19.5M24 21L23 15.5M14.5 29.5L10.5 27"
        stroke="currentColor"
        className="text-[#193B60]/70 dark:text-white/80"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="76" cy="24" r="1.8" className="fill-[#80B5EF] dark:fill-white/85" />
      <circle cx="71" cy="70" r="1.4" className="fill-[#193B60]/45 dark:fill-[#80B5EF]" />

      {/* Back half of orbital ring */}
      <path
        d="M17.5 55.5C15.5 46.5 31 35 51.5 32.5C70 30.2 81.5 36.2 79 45"
        stroke="currentColor"
        className="text-[#193B60] dark:text-[#E4EDF7]"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.72"
      />

      {/* Planet sphere: Light warm cream-blue / Dark Signature Blue */}
      <circle
        cx="48"
        cy="48"
        r="21"
        fill="url(#dlSaturnLightGrad)"
        stroke="#193B60"
        strokeWidth="2.2"
        className="dark:hidden"
      />
      <circle
        cx="48"
        cy="48"
        r="21"
        fill="url(#dlSaturnDarkGrad)"
        stroke="#202124"
        strokeWidth="1.5"
        className="hidden dark:block"
      />

      {/* Subtle surface sheen */}
      <ellipse
        cx="40.5"
        cy="38.5"
        rx="7.5"
        ry="4.2"
        transform="rotate(-24 40.5 38.5)"
        fill="#FFFFFF"
        fillOpacity="0.34"
      />

      {/* Front orbital ring overlapping planet */}
      <path
        d="M17.2 55.2C20.5 63 36.8 63.5 55 58.2C70.8 53.5 80.5 46.8 79 44.2"
        stroke="#FFFFFF"
        strokeWidth="5.2"
        strokeLinecap="round"
      />
      <path
        d="M17.2 55.2C20.5 63 36.8 63.5 55 58.2C70.8 53.5 80.5 46.8 79 44.2"
        stroke="currentColor"
        className="text-[#193B60] dark:text-white"
        strokeWidth="2.6"
        strokeLinecap="round"
      />

      {/* Minimal calm face expressions */}
      {isRest ? (
        <>
          <path d="M40.5 45.5C42 47 43.8 47 45 45.5" stroke="#172435" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M51 45.5C52.5 47 54.3 47 55.5 45.5" stroke="#172435" strokeWidth="2.1" strokeLinecap="round" />
        </>
      ) : isSuccess ? (
        <>
          <path d="M40.5 46C42 44 43.8 44 45 46" stroke="#172435" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M51 46C52.5 44 54.3 44 55.5 46" stroke="#172435" strokeWidth="2.1" strokeLinecap="round" />
        </>
      ) : isFocus ? (
        <>
          <rect x="40" y="44.2" width="4.6" height="2.6" rx="1.3" fill="#172435" />
          <rect x="51.4" y="44.2" width="4.6" height="2.6" rx="1.3" fill="#172435" />
        </>
      ) : (
        <>
          <circle cx="42.5" cy="45.2" r="2.0" fill="#172435" />
          <circle cx="53.5" cy="45.2" r="2.0" fill="#172435" />
        </>
      )}

      {isSuccess ? (
        <path d="M45 50.8C46.8 52.8 49.4 52.8 51.2 50.8" stroke="#172435" strokeWidth="1.9" strokeLinecap="round" />
      ) : isRest ? (
        <path d="M46.5 51H49.5" stroke="#172435" strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <path d="M45.8 50.4C47.2 51.8 49 51.8 50.4 50.4" stroke="#172435" strokeWidth="1.8" strokeLinecap="round" />
      )}

      {/* Subtle state badges */}
      {isThinking && (
        <>
          <circle cx="75" cy="21" r="2.2" fill="var(--dl-brand, #80B5EF)" />
          <circle cx="81" cy="14.5" r="3" fill="var(--dl-accent, #193B60)" />
        </>
      )}
      {isPlanning && (
        <g transform="translate(69, 12)">
          <rect width="14" height="12" rx="3.5" fill="var(--dl-surface, #FFFFFF)" stroke="var(--dl-brand, #80B5EF)" strokeWidth="1.5" />
          <path d="M3.5 4.8H10.5M3.5 8H8.2" stroke="var(--dl-ink, #172435)" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      )}
      {isSuccess && (
        <g transform="translate(69, 13)">
          <circle cx="7" cy="7" r="6.5" fill="#77A894" />
          <path d="M4.2 7L6.2 9L10 5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}
