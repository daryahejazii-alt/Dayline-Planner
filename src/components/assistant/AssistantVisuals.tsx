import React from 'react';

/**
 * Calm abstract planning emblem for the Assistant header.
 * Purely geometric/organic ribbon curves — intentionally free of planets, orbital rings, or mascots.
 */
export const AssistantMark: React.FC<{ size?: number; className?: string }> = ({
  size = 24,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M14 3.5C8.9 6.8 6.5 11.4 6.5 16.2C6.5 20.6 9.8 24 14 24C18.2 24 21.5 20.6 21.5 16.2C21.5 11.4 19.1 6.8 14 3.5Z"
      fill="var(--dl-brand, #80B5EF)"
      fillOpacity="0.22"
      stroke="var(--dl-brand, #80B5EF)"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path
      d="M14 9.2V19.2M10.4 14.5C11.7 13.6 13.1 13.4 14 14.2C14.9 13.4 16.3 13.6 17.6 14.5"
      stroke="var(--dl-accent, #193B60)"
      className="dark:stroke-[#F4F4F5]"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Subtle flowing ribbon background composition for the Assistant Welcome header.
 * Keeps contrast airy and editorial without competing with typography or using space motifs.
 */
export const AssistantHeroWave: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 360 180"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M40 135C110 80 175 115 245 55C285 20 328 18 360 28V180H10C20 158 28 144 40 135Z"
      fill="var(--dl-brand, #80B5EF)"
      fillOpacity="0.11"
    />
    <path
      d="M105 150C170 96 225 128 292 68C320 44 342 36 360 38"
      stroke="var(--dl-brand, #80B5EF)"
      strokeOpacity="0.28"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M158 158C215 116 258 134 316 86C334 71 348 64 360 62"
      stroke="var(--dl-brand, #80B5EF)"
      strokeOpacity="0.18"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Geometric calendar + focus-check composition for the Adjusted Day hero card.
 */
export const AdjustedDayHeroIllustration: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <svg
    width="104"
    height="84"
    viewBox="0 0 104 84"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect
      x="14"
      y="14"
      width="62"
      height="54"
      rx="12"
      fill="var(--dl-surface, #FFFFFF)"
      fillOpacity="0.88"
      stroke="var(--dl-brand, #80B5EF)"
      strokeOpacity="0.45"
      strokeWidth="1.5"
    />
    <path
      d="M14 29H76"
      stroke="var(--dl-brand, #80B5EF)"
      strokeOpacity="0.35"
      strokeWidth="1.5"
    />
    <rect x="26" y="9" width="5" height="10" rx="2.5" fill="var(--dl-brand, #80B5EF)" />
    <rect x="59" y="9" width="5" height="10" rx="2.5" fill="var(--dl-brand, #80B5EF)" />
    <rect x="24" y="38" width="24" height="5" rx="2.5" fill="var(--dl-brand, #80B5EF)" fillOpacity="0.5" />
    <rect x="24" y="48" width="34" height="5" rx="2.5" fill="#77A894" fillOpacity="0.55" />
    <rect x="24" y="58" width="18" height="4" rx="2" fill="var(--dl-ink-subtle, #94A3B8)" fillOpacity="0.38" />
    <circle cx="76" cy="54" r="15" fill="var(--dl-accent, #193B60)" />
    <path
      d="M70 54L74.2 58.2L82.5 49.8"
      stroke="var(--dl-accent-ink, #FFFFFF)"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export type AssistantActionGraphicKind =
  | 'plan_day'
  | 'plan_week'
  | 'reorganize'
  | 'brain_dump'
  | 'break_goal'
  | 'review_progress';

/**
 * Six bespoke miniature graphic compositions for the Assistant Home 2x3 action grid.
 */
export const ActionMiniGraphic: React.FC<{ kind: AssistantActionGraphicKind }> = ({ kind }) => {
  switch (kind) {
    case 'plan_day':
      return (
        <svg width="46" height="36" viewBox="0 0 46 36" fill="none" aria-hidden="true">
          <rect x="2" y="3" width="42" height="30" rx="8" fill="#E3F0FC" className="dark:fill-[#2B3746]" />
          <rect x="8" y="9" width="22" height="4.5" rx="2.25" fill="#5D9BE6" />
          <rect x="8" y="16" width="28" height="4.5" rx="2.25" fill="#80B5EF" />
          <rect x="8" y="23" width="16" height="4.5" rx="2.25" fill="#193B60" className="dark:fill-[#A9CFF6]" />
          <circle cx="35" cy="11.25" r="2.2" fill="#E5A18B" />
        </svg>
      );
    case 'plan_week':
      return (
        <svg width="46" height="36" viewBox="0 0 46 36" fill="none" aria-hidden="true">
          <rect x="2" y="3" width="42" height="30" rx="8" fill="#EAE6FA" className="dark:fill-[#332E47]" />
          <rect x="8" y="9" width="8" height="8" rx="2.2" fill="#8D75DA" />
          <rect x="19" y="9" width="8" height="8" rx="2.2" fill="#B9A5E8" />
          <rect x="30" y="9" width="8" height="8" rx="2.2" fill="#FFFFFF" fillOpacity="0.65" className="dark:fill-white/20" />
          <rect x="8" y="20" width="19" height="6.5" rx="2.2" fill="#B9A5E8" fillOpacity="0.65" />
          <rect x="30" y="20" width="8" height="6.5" rx="2.2" fill="#8D75DA" fillOpacity="0.8" />
        </svg>
      );
    case 'reorganize':
      return (
        <svg width="46" height="36" viewBox="0 0 46 36" fill="none" aria-hidden="true">
          <rect x="2" y="3" width="42" height="30" rx="8" fill="#FAEBDF" className="dark:fill-[#40322B]" />
          <rect x="8" y="10" width="14" height="5.5" rx="2.5" fill="#DF8F70" />
          <rect x="24" y="20" width="14" height="5.5" rx="2.5" fill="#C97353" />
          <path
            d="M26 11.5H33M33 11.5L30.5 9M33 11.5L30.5 14"
            stroke="#A55539"
            className="dark:stroke-[#F2B59D]"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M20 22.8H13M13 22.8L15.5 20.3M13 22.8L15.5 25.3"
            stroke="#A55539"
            className="dark:stroke-[#F2B59D]"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'brain_dump':
      return (
        <svg width="46" height="36" viewBox="0 0 46 36" fill="none" aria-hidden="true">
          <rect x="2" y="3" width="42" height="30" rx="8" fill="#F8E7EE" className="dark:fill-[#3F2C36]" />
          <circle cx="11" cy="12" r="2" fill="#D57396" />
          <rect x="16" y="10.2" width="19" height="3.6" rx="1.8" fill="#D57396" fillOpacity="0.65" />
          <circle cx="11" cy="19" r="2" fill="#D57396" />
          <rect x="16" y="17.2" width="14" height="3.6" rx="1.8" fill="#D57396" fillOpacity="0.85" />
          <circle cx="11" cy="26" r="2" fill="#D57396" />
          <rect x="16" y="24.2" width="21" height="3.6" rx="1.8" fill="#D57396" fillOpacity="0.5" />
        </svg>
      );
    case 'break_goal':
      return (
        <svg width="46" height="36" viewBox="0 0 46 36" fill="none" aria-hidden="true">
          <rect x="2" y="3" width="42" height="30" rx="8" fill="#E3F2EA" className="dark:fill-[#263B32]" />
          <rect x="8" y="21" width="8" height="6.5" rx="2" fill="#8CC4A8" />
          <rect x="19" y="16" width="8" height="11.5" rx="2" fill="#5EA683" />
          <rect x="30" y="10" width="8" height="17.5" rx="2" fill="#3B7F60" />
          <circle cx="34" cy="7.5" r="2" fill="#3B7F60" className="dark:fill-[#9ED3B8]" />
        </svg>
      );
    case 'review_progress':
      return (
        <svg width="46" height="36" viewBox="0 0 46 36" fill="none" aria-hidden="true">
          <rect x="2" y="3" width="42" height="30" rx="8" fill="#E3EFF8" className="dark:fill-[#2B3642]" />
          <path
            d="M9 24L17 17L25 20L36 10"
            stroke="#4683C6"
            className="dark:stroke-[#80B5EF]"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="17" cy="17" r="2.2" fill="#4683C6" className="dark:fill-[#80B5EF]" />
          <circle cx="25" cy="20" r="2.2" fill="#4683C6" className="dark:fill-[#80B5EF]" />
          <circle cx="36" cy="10" r="2.6" fill="#193B60" className="dark:fill-[#FFFFFF]" />
        </svg>
      );
  }
};
