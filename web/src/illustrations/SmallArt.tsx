/** Small illustrations for empty states, success screens and page headers. */
export function EmptyArt() {
  return (
    <svg viewBox="0 0 200 150" aria-hidden="true">
      <ellipse cx="100" cy="136" rx="80" ry="10" fill="#e3f3fb" />
      <path d="M36 44 h44 l12 12 h72 a8 8 0 0 1 8 8 v62 a8 8 0 0 1 -8 8 H36 a8 8 0 0 1 -8 -8 V52 a8 8 0 0 1 8 -8z" fill="#bfe3f5" />
      <rect x="52" y="28" width="96" height="70" rx="8" fill="#fff" stroke="#c9d6e2" strokeWidth="2" />
      <rect x="64" y="42" width="50" height="6" rx="3" fill="#9fb3c4" />
      <rect x="64" y="56" width="72" height="6" rx="3" fill="#c9d6e2" />
      <path d="M28 76 h144 v50 a8 8 0 0 1 -8 8 H36 a8 8 0 0 1 -8 -8z" fill="#0a5a9c" />
      <path d="M164 18l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fad201" />
    </svg>
  );
}

export function SuccessMark() {
  return (
    <svg viewBox="0 0 72 72" width="88" height="88" className="success-mark" aria-hidden="true">
      <circle cx="36" cy="36" r="30" fill="#e5f4ea" stroke="#2e9a5e" strokeWidth="4" />
      <path d="M23 37l9 9 18-20" fill="none" stroke="#1e6b43" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Header art for the "I lost" pages: a magnifying glass over a card. */
export function SearchArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 220" className={className} aria-hidden="true">
      <rect x="30" y="50" width="190" height="120" rx="14" fill="#fff" stroke="#c9d6e2" strokeWidth="2" transform="rotate(-6 125 110)" />
      <rect x="44" y="70" width="44" height="56" rx="8" fill="#bfe3f5" transform="rotate(-6 125 110)" />
      <rect x="100" y="74" width="96" height="9" rx="4.5" fill="#2c4256" transform="rotate(-6 125 110)" />
      <rect x="100" y="94" width="70" height="9" rx="4.5" fill="#9fb3c4" transform="rotate(-6 125 110)" />
      <circle cx="210" cy="118" r="48" fill="rgb(255 255 255 / 0.6)" stroke="#0a5a9c" strokeWidth="12" />
      <path d="M244 152 l42 42" stroke="#0b2e4f" strokeWidth="16" strokeLinecap="round" />
      <path d="M270 30l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#fad201" />
    </svg>
  );
}

/** Header art for the "I found" pages: a hand-off heart over a card. */
export function HandoverArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 220" className={className} aria-hidden="true">
      <rect x="70" y="40" width="180" height="114" rx="14" fill="#fff" stroke="#c9d6e2" strokeWidth="2" transform="rotate(5 160 97)" />
      <rect x="70" y="40" width="180" height="26" rx="12" fill="#1e6b43" transform="rotate(5 160 97)" />
      <rect x="86" y="80" width="40" height="52" rx="8" fill="#bfe3f5" transform="rotate(5 160 97)" />
      <rect x="138" y="86" width="90" height="9" rx="4.5" fill="#2c4256" transform="rotate(5 160 97)" />
      <rect x="138" y="106" width="64" height="9" rx="4.5" fill="#9fb3c4" transform="rotate(5 160 97)" />
      <path d="M40 196 c30-30 70-34 110-20 l40 14" fill="none" stroke="#e0a974" strokeWidth="22" strokeLinecap="round" />
      <path d="M268 30 c-10-14-32-6-28 10 c3 12 28 26 28 26 s25-14 28-26 c4-16-18-24-28-10z" fill="#fad201" />
    </svg>
  );
}
