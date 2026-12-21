import React from 'react';

interface TeamCrestProps {
  code: string;
  size?: number;
}

/**
 * Custom geometric SVG team shields — replaces flat circular text badges
 * with authentic sports broadcast iconography.
 */
export function TeamCrest({ code, size = 44 }: TeamCrestProps) {
  const isInd = code.toUpperCase() === 'IND';
  const id = isInd ? 'ind-crest' : 'aus-crest';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 52"
      fill="none"
      role="img"
      aria-label={`${code} crest`}
      className="shrink-0 select-none"
    >
      <defs>
        <clipPath id={id}>
          <path d="M24 2L44 9V25C44 37 35 45.5 24 50C13 45.5 4 37 4 25V9L24 2Z" />
        </clipPath>
      </defs>

      {isInd ? (
        <g clipPath={`url(#${id})`}>
          <rect x="4" y="2" width="40" height="48" fill="#173f8a" />
          <path d="M0 33L48 16V24L0 41V33Z" fill="#ff9933" opacity="0.92" />
          <path d="M0 40L48 23V28L0 45V40Z" fill="#ffffff" opacity="0.88" />
          <path d="M0 44L48 27V33L0 50V44Z" fill="#138808" opacity="0.92" />
          <rect x="4" y="2" width="40" height="19" fill="#0f2d68" opacity="0.55" />
        </g>
      ) : (
        <g clipPath={`url(#${id})`}>
          <rect x="4" y="2" width="40" height="48" fill="#0d4a2d" />
          <path d="M0 32L48 12V28L0 48V32Z" fill="#e5b018" />
          <path d="M4 2H44V20L4 36V2Z" fill="#0a3b24" />
          <circle cx="14" cy="14" r="1.7" fill="#fde047" />
          <circle cx="20" cy="10" r="1.3" fill="#fde047" />
          <circle cx="17" cy="20" r="1.2" fill="#fde047" />
        </g>
      )}

      <path
        d="M24 2.5L43.5 9.3V25C43.5 36.6 34.8 44.9 24 49.4C13.2 44.9 4.5 36.6 4.5 25V9.3L24 2.5Z"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1.5"
      />
      <text
        x="24"
        y="30"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="13.5"
        fontWeight="800"
        fontFamily="'Barlow Condensed', sans-serif"
        letterSpacing="0.8"
        style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.45)', strokeWidth: 2 }}
      >
        {code.slice(0, 3).toUpperCase()}
      </text>
    </svg>
  );
}
