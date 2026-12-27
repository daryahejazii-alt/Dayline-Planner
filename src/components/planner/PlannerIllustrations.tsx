import React from 'react';

export type PlannerCategoryId =
  | 'planning'
  | 'tasks'
  | 'projects'
  | 'focus'
  | 'habits'
  | 'health'
  | 'reviews'
  | 'resources'
  | 'archive';

interface PlannerIllustrationProps {
  category: PlannerCategoryId;
  className?: string;
}

const INK = 'var(--dl-illus-ink)';
const PAPER = 'var(--dl-illus-paper)';

export const PlannerIllustration: React.FC<PlannerIllustrationProps> = ({
  category,
  className = 'w-[120px] h-[84px]',
}) => {
  switch (category) {
    case 'planning':
      return (
        <svg viewBox="0 0 120 84" fill="none" aria-hidden="true" className={className}>
          {/* Soft pastel sky halo */}
          <ellipse cx="58" cy="43" rx="44" ry="30" className="fill-[#DCEBFA] dark:fill-[#80B5EF]/15" />
          <ellipse cx="78" cy="54" rx="22" ry="16" className="fill-[#CBE1F9] dark:fill-[#80B5EF]/10" />

          {/* Back stand leg of calendar */}
          <path
            d="M27 25 L19 64 L32 64"
            fill="#4B89D4"
            fillOpacity="0.88"
            stroke={INK}
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Main calendar face */}
          <rect
            x="28"
            y="18"
            width="54"
            height="47"
            rx="5"
            fill={PAPER}
            stroke={INK}
            strokeWidth="1.7"
          />

          {/* Calendar top header tint */}
          <path
            d="M29 23C29 20.8 30.8 19 33 19H77C79.2 19 81 20.8 81 23V28H29V23Z"
            className="fill-[#E7F1FC] dark:fill-[#80B5EF]/20"
          />

          {/* 4 spiral rings */}
          {[37, 48, 59, 70].map((rx) => (
            <path
              key={rx}
              d={`M${rx} 20V13.5C${rx} 11.8 ${rx + 4} 11.8 ${rx + 4} 13.5V19`}
              stroke={INK}
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          ))}

          {/* Calendar grid cells (4x3) */}
          {[34, 44, 54, 64].map((gx, cIdx) =>
            [33, 42, 51].map((gy, rIdx) => {
              const isHighlighted = cIdx === 2 && rIdx === 1;
              return (
                <rect
                  key={`${gx}-${gy}`}
                  x={gx}
                  y={gy}
                  width="6.5"
                  height="6"
                  rx="1.5"
                  fill={isHighlighted ? '#80B5EF' : '#B7D4F5'}
                  fillOpacity={isHighlighted ? 0.95 : 0.45}
                  stroke={isHighlighted ? INK : 'none'}
                  strokeWidth={isHighlighted ? 1.4 : 0}
                />
              );
            })
          )}

          {/* Overlapping clock circle */}
          <circle
            cx="81"
            cy="55"
            r="14.5"
            fill={PAPER}
            stroke={INK}
            strokeWidth="1.7"
          />
          <circle cx="81" cy="55" r="11.5" className="fill-[#EDF4FC] dark:fill-[#80B5EF]/15" />
          <path
            d="M81 46V55L86 58"
            stroke={INK}
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="81" cy="55" r="1.4" fill={INK} />
        </svg>
      );

    case 'tasks':
      return (
        <svg viewBox="0 0 120 84" fill="none" aria-hidden="true" className={className}>
          {/* Soft lavender-blue halo */}
          <ellipse cx="56" cy="43" rx="43" ry="29" className="fill-[#E7E3FA] dark:fill-[#A79BCB]/18" />
          <ellipse cx="83" cy="56" rx="18" ry="14" className="fill-[#DCE7FA] dark:fill-[#80B5EF]/12" />

          {/* Clipboard */}
          <rect
            x="29"
            y="16"
            width="46"
            height="54"
            rx="5.5"
            fill={PAPER}
            stroke={INK}
            strokeWidth="1.7"
          />
          {/* Clip top bar */}
          <rect
            x="43"
            y="12"
            width="18"
            height="8"
            rx="2.5"
            fill="#80B5EF"
            stroke={INK}
            strokeWidth="1.6"
          />
          <circle cx="52" cy="14" r="2" fill={PAPER} stroke={INK} strokeWidth="1.3" />

          {/* 3 checkmarks + task lines */}
          {[31, 43, 55].map((cy, idx) => (
            <g key={cy}>
              <path
                d={`M36 ${cy}L39 ${cy + 3}L44 ${cy - 3}`}
                stroke={INK}
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <line
                x1="49"
                y1={cy}
                x2={idx === 1 ? '67' : '64'}
                y2={cy}
                stroke={idx === 0 ? '#80B5EF' : '#9EBCE3'}
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </g>
          ))}

          {/* Angled pen */}
          <g transform="translate(86 44) rotate(24)">
            <rect
              x="-4"
              y="-20"
              width="8"
              height="34"
              rx="3"
              fill="#80B5EF"
              stroke={INK}
              strokeWidth="1.6"
            />
            <path
              d="M-3.5 14L0 23L3.5 14Z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <line x1="-4" y1="-12" x2="4" y2="-12" stroke={INK} strokeWidth="1.4" />
          </g>
        </svg>
      );

    case 'projects':
      return (
        <svg viewBox="0 0 120 84" fill="none" aria-hidden="true" className={className}>
          {/* Soft mint halo */}
          <ellipse cx="47" cy="43" rx="34" ry="28" className="fill-[#DDF2EA] dark:fill-[#77A894]/18" />
          <ellipse cx="80" cy="46" rx="24" ry="22" className="fill-[#E4EFFC] dark:fill-[#80B5EF]/14" />

          {/* Flagpole & milestone pennant */}
          <line x1="78" y1="22" x2="78" y2="11" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
          <path
            d="M78 11.5L90 15.5L78 19.5Z"
            fill="#4B89D4"
            stroke={INK}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Board container */}
          <rect
            x="23"
            y="22"
            width="72"
            height="43"
            rx="5.5"
            fill={PAPER}
            stroke={INK}
            strokeWidth="1.7"
          />

          {/* Connector lines */}
          <path
            d="M44 37H53M63 33V48H68M46 42V50H54"
            stroke={INK}
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Milestone nodes */}
          <rect x="31" y="33" width="13" height="8.5" rx="2" fill="#A59BE4" stroke={INK} strokeWidth="1.4" />
          <rect x="53" y="29" width="13" height="8" rx="2" fill="#9ECAFA" stroke={INK} strokeWidth="1.4" />
          <rect x="53" y="45" width="14" height="8.5" rx="2" fill="#4B89D4" stroke={INK} strokeWidth="1.4" />
          <rect x="74" y="40" width="14" height="8.5" rx="2" fill="#C4DFFA" stroke={INK} strokeWidth="1.4" />

          {/* Subtle organic sage cloud/leaf accent at corner */}
          <path
            d="M84 67C84 63.5 87 61 90.5 61.5C91.8 58.8 95.5 58 98 60C100.5 60 102.5 62.5 102 65.5C102 66.5 101.2 67 100 67H84Z"
            fill="#93C7B3"
            stroke={INK}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'focus':
      return (
        <svg viewBox="0 0 120 84" fill="none" aria-hidden="true" className={className}>
          {/* Warm soft blush halo */}
          <circle cx="48" cy="44" r="27" className="fill-[#F7E3DC] dark:fill-[#E5A18B]/18" />
          <circle cx="88" cy="24" r="4.5" className="fill-[#9EC8F6] dark:fill-[#80B5EF]/45" />

          {/* Timer circle */}
          <circle cx="60" cy="42" r="25" fill={PAPER} stroke={INK} strokeWidth="1.8" />

          {/* Active sky-blue quadrant arc */}
          <path
            d="M60 22A20 20 0 0 1 80 42L68 42A8 8 0 0 0 60 34Z"
            fill="#80B5EF"
            fillOpacity="0.82"
          />

          {/* Subtle tick marks */}
          <line x1="60" y1="20" x2="60" y2="23.5" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="82" y1="42" x2="78.5" y2="42" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="60" y1="64" x2="60" y2="60.5" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="38" y1="42" x2="41.5" y2="42" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />

          {/* Needle */}
          <line x1="60" y1="42" x2="49" y2="51" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="60" cy="42" r="2.2" fill={INK} />

          {/* Minimal calm botanical leaf */}
          <path
            d="M84 69C84 57 93 49 102 49C102 58 95 66 84 69Z"
            fill="#80B5EF"
            fillOpacity="0.72"
            stroke={INK}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M84 69L94 57" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'habits':
      return (
        <svg viewBox="0 0 120 84" fill="none" aria-hidden="true" className={className}>
          {/* Soft warm cream halo */}
          <ellipse cx="47" cy="44" rx="34" ry="27" className="fill-[#F6EBDC] dark:fill-[#E8C46E]/15" />
          <ellipse cx="86" cy="49" rx="19" ry="21" className="fill-[#F2E5D3] dark:fill-[#E8C46E]/10" />

          {/* Habit calendar sheet */}
          <rect x="24" y="18" width="50" height="48" rx="5" fill={PAPER} stroke={INK} strokeWidth="1.7" />

          {/* 4 spiral loops */}
          {[33, 43, 53, 63].map((rx) => (
            <path
              key={rx}
              d={`M${rx} 20V13.5C${rx} 11.8 ${rx + 3.5} 11.8 ${rx + 3.5} 13.5V19`}
              stroke={INK}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          ))}

          {/* Habit grid squares + checkmarks */}
          {[30, 40, 50, 60].map((gx, c) =>
            [29, 39, 49].map((gy, r) => {
              const checked = (r === 0 && c === 0) || (r === 1 && c === 2) || (r === 2 && c === 0);
              return (
                <g key={`${gx}-${gy}`}>
                  <rect
                    x={gx}
                    y={gy}
                    width="7"
                    height="7"
                    rx="1.5"
                    fill={checked ? '#D7E9FC' : 'transparent'}
                    stroke={checked ? '#80B5EF' : '#CBD5E1'}
                    strokeWidth="1.2"
                  />
                  {checked && (
                    <path
                      d={`M${gx + 1.4} ${gy + 3.6}L${gx + 3.1} ${gy + 5.2}L${gx + 6} ${gy + 1.8}`}
                      stroke={INK}
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                </g>
              );
            })
          )}

          {/* Potted botanical sprout */}
          <path
            d="M84 55H98L96 67H86L84 55Z"
            fill="#80B5EF"
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M91 55V39" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
          <path
            d="M91 49C84 48 80 42 82 37C87 38 91 43 91 49Z"
            fill="#93C7B3"
            stroke={INK}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M91 45C97 44 102 38 100 33C95 34 91 39 91 45Z"
            fill="#80B5EF"
            fillOpacity="0.85"
            stroke={INK}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'health':
      return (
        <svg viewBox="0 0 120 84" fill="none" aria-hidden="true" className={className}>
          {/* Soft mint-aqua halo */}
          <ellipse cx="56" cy="43" rx="41" ry="29" className="fill-[#DCF0EE] dark:fill-[#6CB8AE]/18" />

          {/* Heart with ECG pulse */}
          <path
            d="M52 66C52 66 28 50 28 34.5C28 27 33.8 21.5 40.8 21.5C45.3 21.5 49.4 23.9 52 27.6C54.6 23.9 58.7 21.5 63.2 21.5C70.2 21.5 76 27 76 34.5C76 50 52 66 52 66Z"
            fill="#5B98DF"
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M34 42H43L46.5 34L51 49L55 37L58 42H70"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Minimal horizontal dumbbell */}
          <g transform="translate(71 53)">
            <rect x="0" y="3" width="4.5" height="12" rx="1.5" fill="#80B5EF" stroke={INK} strokeWidth="1.5" />
            <rect x="4.5" y="1" width="4.5" height="16" rx="1.5" fill="#80B5EF" stroke={INK} strokeWidth="1.5" />
            <rect x="9" y="6.8" width="12" height="4.4" fill="#B7D4F5" stroke={INK} strokeWidth="1.4" />
            <rect x="21" y="1" width="4.5" height="16" rx="1.5" fill="#80B5EF" stroke={INK} strokeWidth="1.5" />
            <rect x="25.5" y="3" width="4.5" height="12" rx="1.5" fill="#80B5EF" stroke={INK} strokeWidth="1.5" />
          </g>
        </svg>
      );

    case 'reviews':
      return (
        <svg viewBox="0 0 120 84" fill="none" aria-hidden="true" className={className}>
          {/* Soft lavender halo */}
          <ellipse cx="59" cy="43" rx="43" ry="28" className="fill-[#E5E2FA] dark:fill-[#B9A5E8]/18" />

          {/* Outer notebook cover */}
          <path
            d="M22 28L56 22L92 27L88 64L55 59L24 64L22 28Z"
            fill="#95BCEB"
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />

          {/* Left page */}
          <path
            d="M27 25C36 22 47 22 56 26V58C47 54 36 54 27 57V25Z"
            fill={PAPER}
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />

          {/* Right page */}
          <path
            d="M56 26C65 22 76 22 86 24V56C76 54 65 54 56 58V26Z"
            fill={PAPER}
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />

          {/* Ruled lines */}
          <path
            d="M33 34L49 33M33 41L49 40M33 48L47 47"
            stroke="#9EBCE3"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M62 34L71 33M62 41L79 40M62 48L77 47"
            stroke="#9EBCE3"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Lavender bookmark ribbon */}
          <path
            d="M72 20H79V41L75.5 37.5L72 41V20Z"
            fill="#A595E5"
            stroke={INK}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'resources':
      return (
        <svg viewBox="0 0 120 84" fill="none" aria-hidden="true" className={className}>
          {/* Soft cool blue-slate halo */}
          <ellipse cx="58" cy="43" rx="43" ry="28" className="fill-[#DFE7F5] dark:fill-[#80B5EF]/16" />

          {/* Folder back tab */}
          <path
            d="M24 27C24 24.8 25.8 23 28 23H45L50 28H79C81.2 28 83 29.8 83 32V61C83 63.2 81.2 65 79 65H28C25.8 65 24 63.2 24 61V27Z"
            fill="#5692DB"
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />

          {/* Tucked template sheet */}
          <path
            d="M61 18H84L92 26V58H61V18Z"
            fill={PAPER}
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M84 18V26H92" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
          <path
            d="M67 28H77M67 35H84M67 42H84"
            stroke="#9EBCE3"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Folder front flap */}
          <path
            d="M27 36C27 33.8 28.8 32 31 32H75C77.2 32 79 33.8 79 36L76 62C75.8 63.7 74.3 65 72.6 65H30.5C28.6 65 27 63.4 27 61.5V36Z"
            fill="#80B5EF"
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'archive':
      return (
        <svg viewBox="0 0 120 84" fill="none" aria-hidden="true" className={className}>
          {/* Soft sky-blue halo */}
          <ellipse cx="58" cy="43" rx="43" ry="29" className="fill-[#DCEBFA] dark:fill-[#80B5EF]/16" />

          {/* Stored sheets peeking from box */}
          <path
            d="M34 32L41 18L76 23L73 35"
            fill={PAPER}
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M44 29L68 32"
            stroke="#9EBCE3"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Box back rim */}
          <rect
            x="28"
            y="30"
            width="56"
            height="36"
            rx="4.5"
            fill="#4B89D4"
            stroke={INK}
            strokeWidth="1.7"
          />

          {/* Box front slot handle */}
          <rect
            x="47"
            y="41"
            width="18"
            height="4.5"
            rx="2.2"
            fill={PAPER}
            stroke={INK}
            strokeWidth="1.4"
          />

          {/* Circular restore/archive badge */}
          <circle cx="81" cy="56" r="14" fill={PAPER} stroke={INK} strokeWidth="1.7" />
          <path
            d="M87.5 56A6.8 6.8 0 1 1 83.2 49.6"
            stroke={INK}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path
            d="M83 46.5L85.8 50.2L81.5 51.8"
            stroke={INK}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};
