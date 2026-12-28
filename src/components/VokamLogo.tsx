import React, { useId } from 'react';

interface VokamLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  inverted?: boolean;
  className?: string;
}

export function VokamLogo({
  size = 'md',
  showText = true,
  inverted = false,
  className = '',
}: VokamLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `vk-bg-${uid}`;
  const glowId = `vk-glow-${uid}`;
  const wingId = `vk-wing-${uid}`;
  const clipId = `vk-clip-${uid}`;

  const iconSizes = {
    sm: 'w-7 h-7',
    md: 'w-8 h-8',
    lg: 'w-11 h-11',
  };

  const textSizes = {
    sm: 'text-[17px]',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  return (
    <span
      data-no-translate
      className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}
    >
      <svg
        viewBox="0 0 512 512"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconSizes[size]} shrink-0`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgId} x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="52%" stopColor="#4338CA" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
          <radialGradient id={glowId} cx="22%" cy="16%" r="70%">
            <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#93C5FD" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={wingId} x1="166" y1="152" x2="256" y2="354" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0E7FF" />
            <stop offset="100%" stopColor="#A5B4FC" />
          </linearGradient>
          <clipPath id={clipId}>
            <circle cx="166" cy="152" r="37.5" />
            <circle cx="256" cy="354" r="37.5" />
            <path d="M131.7 167.2 L221.7 369.2 L290.3 338.8 L200.3 136.8 Z" />
          </clipPath>
        </defs>

        <rect x="0" y="0" width="512" height="512" rx="116" fill={`url(#${bgId})`} />
        <rect x="0" y="0" width="512" height="512" rx="116" fill={`url(#${glowId})`} />
        <rect x="2" y="2" width="508" height="508" rx="114" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="3" />

        <line
          x1="166"
          y1="152"
          x2="256"
          y2="354"
          stroke={`url(#${wingId})`}
          strokeWidth="75"
          strokeLinecap="round"
        />

        <g clipPath={`url(#${clipId})`}>
          <line
            x1="248"
            y1="360"
            x2="338"
            y2="158"
            stroke="#1E1B4B"
            strokeOpacity="0.28"
            strokeWidth="84"
            strokeLinecap="round"
          />
        </g>

        <line
          x1="256"
          y1="354"
          x2="346"
          y2="152"
          stroke="#FFFFFF"
          strokeWidth="75"
          strokeLinecap="round"
        />
      </svg>

      {showText && (
        <span
          className={`${textSizes[size]} font-extrabold font-display tracking-[-0.03em] leading-none ${
            inverted ? 'text-white' : 'text-slate-900 dark:text-white'
          }`}
        >
          Vo<span className={inverted ? 'text-violet-200' : 'text-violet-700 dark:text-violet-400'}>kam</span>
        </span>
      )}
    </span>
  );
}
