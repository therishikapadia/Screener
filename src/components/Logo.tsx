import React, { useId } from 'react';

/** Screener mark (lens over rising bars). Keep in sync with branding/logo.svg. */
export function Logo({ size = 56, className = '' }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className={className} role="img" aria-label="Screener">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#15221B" />
          <stop offset="1" stopColor="#060908" />
        </linearGradient>
        <clipPath id={`${id}lens`}>
          <circle cx="226" cy="226" r="96" />
        </clipPath>
      </defs>
      <rect width="512" height="512" rx="112" fill={`url(#${id}bg)`} />
      <g clipPath={`url(#${id}lens)`}>
        <rect x="158" y="250" width="36" height="140" rx="10" fill="#1F7A45" />
        <rect x="208" y="205" width="36" height="185" rx="10" fill="#22A55A" />
        <rect x="258" y="150" width="36" height="240" rx="10" fill="#4ADE80" />
      </g>
      <circle cx="226" cy="226" r="118" fill="none" stroke="#F4F4F5" strokeWidth="30" />
      <path d="M312 312 L392 392" stroke="#F4F4F5" strokeWidth="44" strokeLinecap="round" />
    </svg>
  );
}
