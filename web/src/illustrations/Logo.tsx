/** Rangisha mark: a document coming home (return arrow) under the flag's sun. */
export function LogoMark({ title }: { title?: string }) {
  return (
    <svg viewBox="0 0 48 48" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <rect width="48" height="48" rx="14" fill="#0a5a9c" />
      <circle cx="36" cy="12" r="5" fill="#fad201" />
      <rect x="11" y="13" width="18" height="23" rx="3" fill="#fff" />
      <rect x="14.5" y="18" width="11" height="2.4" rx="1.2" fill="#bfe3f5" />
      <rect x="14.5" y="23" width="8" height="2.4" rx="1.2" fill="#bfe3f5" />
      <path d="M33 22c3.6 3.9 3.2 10-1 13.2-3.2 2.4-7.4 2.6-10.6.8" fill="none" stroke="#2e9a5e" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M20.5 32.2l1.2 4.6 4.5-1.6" fill="none" stroke="#2e9a5e" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
