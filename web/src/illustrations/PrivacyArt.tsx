/** A shield and lock in front of a blurred, masked document: "private by design". */
export function PrivacyArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 440 360" className={className} aria-hidden="true">
      <defs>
        <filter id="pv-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5" /></filter>
        <linearGradient id="pv-shield" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#00a1de" /><stop offset="1" stopColor="#0a5a9c" />
        </linearGradient>
      </defs>
      <circle cx="220" cy="180" r="160" fill="#0d4170" />
      <circle cx="220" cy="180" r="118" fill="#0a5a9c" opacity="0.5" />
      {/* blurred card behind */}
      <g transform="rotate(-8 150 170)">
        <rect x="40" y="110" width="230" height="146" rx="14" fill="#f3f9fd" />
        <g filter="url(#pv-blur)">
          <rect x="40" y="110" width="230" height="32" fill="#1e6b43" />
          <rect x="56" y="156" width="56" height="74" rx="8" fill="#a9c3d6" />
          <rect x="126" y="160" width="120" height="10" rx="5" fill="#2c4256" />
          <rect x="126" y="184" width="90" height="10" rx="5" fill="#2c4256" />
          <rect x="126" y="208" width="110" height="10" rx="5" fill="#2c4256" />
        </g>
        <rect x="126" y="226" width="110" height="22" rx="6" fill="#0b2e4f" />
        <text x="181" y="242" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="13" fontWeight="700" fill="#fad201">•••• 5678</text>
      </g>
      {/* shield */}
      <g transform="translate(232 92)">
        <path d="M80 0 L150 26 V92 C150 140 120 172 80 190 C40 172 10 140 10 92 V26 Z" fill="url(#pv-shield)" stroke="#fff" strokeWidth="5" />
        <rect x="52" y="84" width="56" height="48" rx="9" fill="#fad201" />
        <path d="M62 84 V70 a18 18 0 0 1 36 0 V84" fill="none" stroke="#fad201" strokeWidth="9" />
        <circle cx="80" cy="104" r="7" fill="#0b2e4f" /><rect x="77" y="106" width="6" height="14" rx="3" fill="#0b2e4f" />
      </g>
      {/* eye-off badge */}
      <g transform="translate(60 52)">
        <circle cx="30" cy="30" r="30" fill="#fff" />
        <path d="M14 30c6-9 12-13 16-13s10 4 16 13c-6 9-12 13-16 13s-10-4-16-13z" fill="none" stroke="#0a5a9c" strokeWidth="3.5" strokeLinejoin="round" />
        <circle cx="30" cy="30" r="5" fill="#0a5a9c" />
        <path d="M15 45 L45 15" stroke="#9a3412" strokeWidth="4" strokeLinecap="round" />
      </g>
      {/* sparkles */}
      <g fill="#fad201">
        <path d="M372 64l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" />
        <path d="M58 286l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" />
      </g>
    </svg>
  );
}
