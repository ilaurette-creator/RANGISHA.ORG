import { useId } from 'react';

/** A clearly fictional identity card. Never a real document design or person. */
export function SpecimenCard({ variant = 'blue', className }: { variant?: 'blue' | 'green'; className?: string }) {
  const id = useId().replace(/:/g, '');
  const head = variant === 'blue' ? '#0a5a9c' : '#1e6b43';
  return (
    <svg viewBox="0 0 280 176" className={className} aria-hidden="true">
      <defs>
        <clipPath id={`c${id}`}><rect width="280" height="176" rx="16" /></clipPath>
        <linearGradient id={`g${id}`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#eef6fb" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#c${id})`}>
        <rect width="280" height="176" fill={`url(#g${id})`} />
        <rect width="280" height="38" fill={head} />
        <rect y="38" width="140" height="5" fill="#00a1de" />
        <rect x="140" y="38" width="70" height="5" fill="#fad201" />
        <rect x="210" y="38" width="70" height="5" fill="#20603d" />
        <rect x="16" y="13" width="92" height="8" rx="4" fill="#fff" opacity="0.9" />
        <circle cx="258" cy="19" r="9" fill="#fad201" />
        {/* portrait placeholder: a neutral silhouette, never a face */}
        <rect x="16" y="58" width="70" height="88" rx="10" fill="#dceaf4" />
        <circle cx="51" cy="88" r="15" fill="#a9c3d6" />
        <path d="M24 146c3-22 16-30 27-30s24 8 27 30z" fill="#a9c3d6" />
        <rect x="102" y="60" width="64" height="7" rx="3.5" fill="#9fb3c4" />
        <rect x="102" y="74" width="120" height="10" rx="5" fill="#2c4256" />
        <rect x="102" y="96" width="50" height="7" rx="3.5" fill="#9fb3c4" />
        <rect x="102" y="110" width="94" height="10" rx="5" fill="#2c4256" />
        <rect x="102" y="132" width="150" height="10" rx="5" fill="#c9d6e2" />
        <text x="140" y="118" textAnchor="middle" transform="rotate(-18 140 100)" fontFamily="Poppins, sans-serif" fontWeight="800" fontSize="30" fill="#d33a2c" opacity="0.18" letterSpacing="4">SPECIMEN</text>
      </g>
      <rect x="0.75" y="0.75" width="278.5" height="174.5" rx="15.25" fill="none" stroke="#c9d6e2" strokeWidth="1.5" />
    </svg>
  );
}
