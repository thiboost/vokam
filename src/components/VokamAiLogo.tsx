import React, { useId } from 'react';

interface VokamAiLogoProps {
  size?: number;
  className?: string;
}

/**
 * Modern geometric emblem for Assistant IA Vokam:
 * A crisp faceted neural prism with luminous dual wave arcs on a deep sky gradient.
 */
export function VokamAiLogo({ size = 24, className = '' }: VokamAiLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `vokam-ai-bg-${uid}`;
  const coreId = `vokam-ai-core-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={bgId} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="55%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0C4A6E" />
        </linearGradient>
        <linearGradient id={coreId} x1="12" y1="10" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>

      <rect width="40" height="40" rx="12" fill={`url(#${bgId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="38.5"
        height="38.5"
        rx="11.25"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.5"
      />

      {/* Precision V-prism neural glyph */}
      <path
        d="M11.5 13.5L20 28.5L28.5 13.5"
        stroke={`url(#${coreId})`}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Inner luminous node */}
      <path
        d="M15.8 14.2L20 21.5L24.2 14.2"
        stroke="rgba(224,242,254,0.8)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="11.2" r="2.1" fill="#FFFFFF" />
    </svg>
  );
}
