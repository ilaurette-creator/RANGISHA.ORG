/** A partner collection point (police station or sector office) with the flag flying. */
export function StationArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 520 380" className={className} aria-hidden="true">
      <ellipse cx="260" cy="350" rx="240" ry="22" fill="#e5f4ea" />
      {/* flag */}
      <rect x="84" y="60" width="5" height="250" rx="2" fill="#6b7c8c" />
      <g className="station-flag">
        <rect x="89" y="64" width="96" height="32" fill="#00a1de" />
        <rect x="89" y="96" width="96" height="16" fill="#fad201" />
        <rect x="89" y="112" width="96" height="16" fill="#20603d" />
        <circle cx="168" cy="80" r="8" fill="#fad201" />
      </g>
      {/* building */}
      <rect x="150" y="150" width="300" height="190" rx="8" fill="#ffffff" stroke="#c9d6e2" strokeWidth="3" />
      <path d="M134 156 L300 86 L466 156 Z" fill="#0a5a9c" />
      <rect x="134" y="152" width="332" height="14" rx="4" fill="#0b2e4f" />
      <rect x="252" y="120" width="96" height="22" rx="6" fill="#fff" />
      <rect x="262" y="128" width="76" height="6" rx="3" fill="#0a5a9c" />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={176 + i * 70} y="186" width="44" height="54" rx="6" fill="#bfe3f5" stroke="#9fc6dd" strokeWidth="2" />
      ))}
      {/* door + counter window with a document being handed over */}
      <rect x="272" y="262" width="56" height="78" rx="6" fill="#1e6b43" />
      <circle cx="318" cy="302" r="3" fill="#fad201" />
      <rect x="176" y="262" width="70" height="44" rx="6" fill="#e3f3fb" stroke="#9fc6dd" strokeWidth="2" />
      <g transform="rotate(-10 214 286)">
        <rect x="196" y="274" width="38" height="26" rx="4" fill="#fff" stroke="#0a5a9c" strokeWidth="2" />
        <rect x="200" y="280" width="10" height="13" rx="2" fill="#a9c3d6" />
        <rect x="214" y="281" width="16" height="3" rx="1.5" fill="#2c4256" />
        <rect x="214" y="288" width="12" height="3" rx="1.5" fill="#2c4256" />
      </g>
      <rect x="354" y="262" width="70" height="44" rx="6" fill="#e3f3fb" stroke="#9fc6dd" strokeWidth="2" />
      {/* steps */}
      <rect x="252" y="340" width="96" height="10" rx="3" fill="#b9c8d6" />
      {/* trees */}
      <g>
        <rect x="470" y="272" width="8" height="70" rx="3" fill="#6b4f2a" />
        <circle cx="474" cy="262" r="34" fill="#2e9a5e" /><circle cx="456" cy="246" r="20" fill="#6fbf8c" />
        <rect x="40" y="290" width="7" height="52" rx="3" fill="#6b4f2a" />
        <circle cx="43" cy="280" r="26" fill="#2e9a5e" />
      </g>
      {/* check badge */}
      <g transform="translate(400 70)">
        <circle cx="34" cy="34" r="34" fill="#fad201" />
        <path d="M20 35l10 10 19-21" fill="none" stroke="#0b2e4f" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
