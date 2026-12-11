/** The sun from the Rwandan flag: 24 rays around a disc. */
export function Sun({ className, rayClassName }: { className?: string; rayClassName?: string }) {
  const rays = Array.from({ length: 24 }, (_, i) => i * 15);
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <g className={rayClassName}>
        {rays.map((a) => (
          <path key={a} d="M100 8 L106 46 L94 46 Z" fill="#fad201" transform={`rotate(${a} 100 100)`} />
        ))}
      </g>
      <circle cx="100" cy="100" r="46" fill="#00a1de" />
      <circle cx="100" cy="100" r="38" fill="#fad201" />
    </svg>
  );
}
