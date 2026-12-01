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
      <rect
        x="3.5"
        y="3.5"
        width="33"
        height="33"
        rx="8.5"
        fill="#426FA5"
        fillOpacity="0.26"
        stroke="#91B6DC"
        strokeOpacity="0.32"
        strokeWidth="1"
      />
      <path
        d="M9.5 27C12.2 21.4 16.6 18.8 20 18.8C23.4 18.8 27.8 21.4 30.5 27"
        stroke="#91B6DC"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path d="M8.5 27H31.5" stroke="#E4EDF7" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="10" y="10.5" width="13.5" height="2.4" rx="1.2" fill="#E4EDF7" />
      <rect x="10" y="14.4" width="9" height="2" rx="1" fill="#91B6DC" />
      <circle cx="28" cy="13" r="3.1" fill="#91B6DC" />
      <circle cx="28" cy="13" r="1.3" fill="#193B60" />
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
 * Original abstract geometric Dayline brand companion.
 * Soft Blue & Deep Ocean pebble-horizon character with calm expressions tailored per state.
 * Respects reduced-motion automatically via CSS `.dl-anim-breathe`.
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

  const bodyFill = isSuccess ? '#77A894' : isRest ? '#A79BCB' : '#426FA5';
  const crownFill = isSuccess ? '#E4F0EB' : isRest ? '#E4EDF7' : '#91B6DC';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 88 88"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`dl-anim-breathe select-none shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Subtle aura */}
      <circle cx="44" cy="46" r="38" fill="#E4EDF7" fillOpacity="0.65" className="dark:opacity-15" />

      {/* Ground horizon bar */}
      <rect x="20" y="70" width="48" height="3.5" rx="1.75" fill="#91B6DC" fillOpacity="0.55" />

      {/* Pebble geometric torso */}
      <rect x="22" y="24" width="44" height="42" rx="20" fill="#193B60" />
      <rect x="25" y="27" width="38" height="36" rx="17" fill={bodyFill} fillOpacity="0.45" />

      {/* Horizon visor band */}
      <rect x="28" y="34" width="32" height="16" rx="8" fill="#E4EDF7" />

      {/* Eyes by calm state */}
      {isRest ? (
        <>
          <path d="M35 42C36.5 43.6 38.5 43.6 40 42" stroke="#193B60" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M48 42C49.5 43.6 51.5 43.6 53 42" stroke="#193B60" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : isSuccess ? (
        <>
          <path d="M35 42.5C36.5 40.5 38.5 40.5 40 42.5" stroke="#193B60" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M48 42.5C49.5 40.5 51.5 40.5 53 42.5" stroke="#193B60" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : isFocus ? (
        <>
          <rect x="35" y="40.5" width="5" height="3" rx="1.5" fill="#193B60" />
          <rect x="48" y="40.5" width="5" height="3" rx="1.5" fill="#193B60" />
        </>
      ) : (
        <>
          <circle cx="37.5" cy="42" r="2.3" fill="#193B60" />
          <circle cx="50.5" cy="42" r="2.3" fill="#193B60" />
        </>
      )}

      {/* Subtle horizon smile / line */}
      {isSuccess ? (
        <path d="M40.5 56C42.5 58 45.5 58 47.5 56" stroke="#E4EDF7" strokeWidth="2.2" strokeLinecap="round" />
      ) : (
        <path d="M39 56.5H49" stroke="#91B6DC" strokeWidth="2" strokeLinecap="round" />
      )}

      {/* Top geometric beacon / state accent */}
      <circle cx="44" cy="17" r="4.5" fill={crownFill} stroke="#193B60" strokeWidth="2" />

      {/* State badges */}
      {isThinking && (
        <>
          <circle cx="67" cy="24" r="2.5" fill="#91B6DC" />
          <circle cx="74" cy="17" r="3.5" fill="#426FA5" />
        </>
      )}
      {isPlanning && (
        <g transform="translate(59, 13)">
          <rect width="16" height="14" rx="4" fill="#FFFFFF" stroke="#426FA5" strokeWidth="1.6" />
          <path d="M4 5.5H12M4 9H9" stroke="#193B60" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}
      {isSuccess && (
        <g transform="translate(60, 14)">
          <circle cx="7" cy="7" r="7" fill="#77A894" />
          <path d="M4 7L6.2 9.2L10.5 4.8" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}
