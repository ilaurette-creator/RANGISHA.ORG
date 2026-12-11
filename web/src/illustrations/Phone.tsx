/** A phone showing the Rangisha app with a confirmed-match notice. */
export function PhoneArt({ className }: { className?: string }) {
  return (
    <div className={className} aria-hidden="true">
      <svg viewBox="0 0 230 440">
        <rect x="2" y="2" width="226" height="436" rx="36" fill="#0b2e4f" />
        <rect x="12" y="14" width="206" height="412" rx="28" fill="#f6fafd" />
        <rect x="88" y="22" width="54" height="10" rx="5" fill="#0b2e4f" />
        {/* app header */}
        <rect x="12" y="40" width="206" height="62" fill="#0a5a9c" />
        <rect x="26" y="56" width="30" height="30" rx="9" fill="#fff" />
        <circle cx="49" cy="63" r="3.5" fill="#fad201" />
        <rect x="32" y="64" width="12" height="15" rx="2" fill="#0a5a9c" />
        <rect x="64" y="62" width="80" height="9" rx="4.5" fill="#fff" />
        <rect x="64" y="77" width="54" height="6" rx="3" fill="#bfe3f5" />
        {/* match card */}
        <rect x="24" y="118" width="182" height="128" rx="16" fill="#fff" stroke="#dbe5ee" />
        <circle cx="48" cy="144" r="14" fill="#e5f4ea" />
        <path d="M41 144l5 5 9-10" fill="none" stroke="#1e6b43" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="70" y="136" width="96" height="8" rx="4" fill="#1e6b43" />
        <rect x="70" y="150" width="70" height="6" rx="3" fill="#9fb3c4" />
        <rect x="38" y="174" width="150" height="6" rx="3" fill="#c9d6e2" />
        <rect x="38" y="188" width="120" height="6" rx="3" fill="#c9d6e2" />
        <rect x="38" y="210" width="96" height="24" rx="12" fill="#0a5a9c" />
        <rect x="52" y="219" width="68" height="6" rx="3" fill="#fff" />
        {/* status list */}
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(24 ${262 + i * 44})`}>
            <rect width="182" height="36" rx="12" fill="#fff" stroke="#dbe5ee" />
            <circle cx="20" cy="18" r="7" fill={['#2e9a5e', '#00a1de', '#fad201'][i]} />
            <rect x="36" y="11" width={[100, 80, 110][i]} height="6" rx="3" fill="#2c4256" />
            <rect x="36" y="22" width={[60, 90, 50][i]} height="5" rx="2.5" fill="#c9d6e2" />
          </g>
        ))}
      </svg>
    </div>
  );
}
