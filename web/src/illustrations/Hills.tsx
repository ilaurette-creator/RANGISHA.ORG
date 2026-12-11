/** Rwanda's terraced hills, in three layers (moved at different speeds on scroll). */
export function HillsBack() {
  return (
    <svg viewBox="0 0 1440 300" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 170 C 120 110 220 90 340 128 C 450 162 520 96 640 84 C 780 70 860 150 990 140 C 1110 130 1180 70 1300 86 C 1370 96 1410 120 1440 132 L1440 300 L0 300Z" fill="#b9e2c6" />
    </svg>
  );
}

const MID = 'M0 210 C 140 150 260 140 380 176 C 500 210 600 128 760 126 C 900 124 980 196 1120 182 C 1240 170 1330 130 1440 150 L1440 300 L0 300Z';

export function HillsMid() {
  // Terrace lines follow the hill tops, like hillside farming across the country.
  const terraces = [0, 1, 2, 3, 4, 5];
  return (
    <svg viewBox="0 0 1440 300" preserveAspectRatio="none" aria-hidden="true">
      <defs><clipPath id="hill-mid"><path d={MID} /></clipPath></defs>
      <path d={MID} fill="#6fbf8c" />
      <g clipPath="url(#hill-mid)" fill="none" stroke="#5aad79" strokeWidth="3" strokeLinecap="round" opacity="0.9">
        {terraces.map((i) => (
          <path key={i} d={`M${560 + i * 6} ${166 + i * 16} C ${640} ${144 + i * 16} ${860} ${142 + i * 16} ${960 - i * 8} ${186 + i * 14}`} />
        ))}
        {terraces.slice(0, 4).map((i) => (
          <path key={`l${i}`} d={`M${60 + i * 10} ${222 + i * 18} C ${160} ${186 + i * 18} ${280} ${182 + i * 18} ${360 - i * 10} ${206 + i * 16}`} />
        ))}
      </g>
    </svg>
  );
}

export function HillsFront() {
  return (
    <svg viewBox="0 0 1440 300" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 250 C 180 200 320 214 470 236 C 640 262 760 196 930 200 C 1100 204 1220 252 1440 226 L1440 300 L0 300Z" fill="#2e9a5e" />
      <path d="M0 282 C 240 258 420 268 620 280 C 860 294 1100 262 1440 274 L1440 300 L0 300Z" fill="#20603d" />
      {/* a few trees */}
      <g fill="#1e6b43">
        <circle cx="210" cy="214" r="11" /><rect x="208" y="222" width="4" height="12" />
        <circle cx="236" cy="220" r="8" /><rect x="234.5" y="226" width="3" height="10" />
        <circle cx="1180" cy="222" r="10" /><rect x="1178" y="229" width="4" height="12" />
        <circle cx="1206" cy="228" r="7" /><rect x="1204.5" y="233" width="3" height="9" />
      </g>
    </svg>
  );
}
