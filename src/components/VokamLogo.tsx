import React, { useId } from 'react';

interface VokamLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  inverted?: boolean;
  className?: string;
}

/**
 * Vokam signature mark — "L'Arc Continu" (Sky Blue & White Edition)
 */
export function VokamLogo({
  size = 'md',
  showText = true,
  inverted = false,
  className = '',
}: VokamLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `vk-sky-${uid}`;
  const haloId = `vk-halo-${uid}`;
  const arcId = `vk-arc-${uid}`;
  const backId = `vk-back-${uid}`;
  const frontId = `vk-front-${uid}`;
  const clipId = `vk-clip-${uid}`;

  const iconSizes = {
    sm: 'w-7 h-7',
    md: 'w-8 h-8',
    lg: 'w-11 h-11',
  };

  const textSizes = {
    sm: 'text-[17px]',
    md: 'text-[21px]',
    lg: 'text-[26px]',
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
          <linearGradient id={bgId} x1="36" y1="24" x2="476" y2="488" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
          <radialGradient id={haloId} cx="72%" cy="24%" r="54%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={arcId} x1="252" y1="98" x2="414" y2="254" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E0F2FE" />
          </linearGradient>
          <linearGradient id={backId} x1="120" y1="168" x2="256" y2="404" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#BAE6FD" />
          </linearGradient>
          <linearGradient id={frontId} x1="224" y1="404" x2="342" y2="178" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F0F9FF" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>
          <clipPath id={clipId}>
            <rect x="0" y="0" width="512" height="512" rx="124" />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          <rect x="0" y="0" width="512" height="512" fill={`url(#${bgId})`} />
          <rect x="0" y="0" width="512" height="512" fill={`url(#${haloId})`} />
          <rect
            x="6"
            y="6"
            width="500"
            height="500"
            rx="118"
            stroke="#FFFFFF"
            strokeOpacity="0.38"
            strokeWidth="4"
          />

          {/* Left sculpted open-book wing */}
          <path
            d="M114 202 C114 185 128 172 145 174 L182 179 C195 181 206 189 211 202 L266 346 L236 404 C224 412 206 406 198 391 L117 216 C115 211 114 206 114 202 Z"
            fill={`url(#${backId})`}
          />

          {/* Folded crease shadow */}
          <path
            d="M211 202 L252 309 L230 356 L190 248 Z"
            fill="#0369A1"
            fillOpacity="0.22"
          />

          {/* Right ascending compass-nib wing */}
          <path
            d="M198 391 L276 226 C282 214 294 206 308 206 L332 206 C351 206 364 225 356 243 L276 393 C262 419 224 422 204 401 C201 398 199 394 198 391 Z"
            fill={`url(#${frontId})`}
          />

          {/* Nib diamond aperture & sky dot */}
          <path d="M241 312 L257 346 L241 372 L225 346 Z" fill="#0284C7" />
          <circle cx="241" cy="346" r="6.5" fill="#E0F2FE" />

          {/* Signal beacon anchor dot */}
          <circle cx="268" cy="144" r="14" fill={`url(#${arcId})`} />

          {/* Dual unbroken continuity arcs */}
          <path
            d="M312 134 A94 94 0 0 1 396 218"
            stroke={`url(#${arcId})`}
            strokeWidth="20"
            strokeLinecap="round"
          />
          <path
            d="M308 86 A144 144 0 0 1 444 222"
            stroke={`url(#${arcId})`}
            strokeWidth="24"
            strokeLinecap="round"
          />
        </g>
      </svg>

      {showText && (
        <span
          className={`${textSizes[size]} font-extrabold font-display tracking-[-0.035em] leading-none ${
            inverted ? 'text-white' : 'text-[#0C2340] dark:text-[#F0F9FF]'
          }`}
        >
          Vo
          <span className={inverted ? 'text-sky-200' : 'text-[#0284C7] dark:text-[#38BDF8]'}>
            kam
          </span>
        </span>
      )}
    </span>
  );
}
