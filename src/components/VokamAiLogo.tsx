import React from 'react';

interface VokamAiLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom brand mark for Assistant IA Vokam:
 * An open orbit ring cradling a luminous sky-blue compass star.
 */
export function VokamAiLogo({ size = 24, className = '' }: VokamAiLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect width="36" height="36" rx="10" fill="url(#vokamAiBg)" />
      <path
        d="M8.5 19.5C8.5 13.7 12.9 9 18.4 9C21.8 9 24.8 10.7 26.6 13.3"
        stroke="rgba(255,255,255,0.85)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M27.5 16.5C27.5 22.3 23.1 27 17.6 27C14.2 27 11.2 25.3 9.4 22.7"
        stroke="rgba(224,242,254,0.65)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M18 10.2L20.1 15.9L25.8 18L20.1 20.1L18 25.8L15.9 20.1L10.2 18L15.9 15.9L18 10.2Z"
        fill="#FFFFFF"
      />
      <circle cx="18" cy="18" r="2.2" fill="#0284C7" />
      <defs>
        <linearGradient id="vokamAiBg" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>
      </defs>
    </svg>
  );
}
