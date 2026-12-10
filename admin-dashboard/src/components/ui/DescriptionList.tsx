import type { ReactNode } from 'react';

export function DescriptionList({ items, columns = 2 }: { items: { label: string; value: ReactNode }[]; columns?: 1 | 2 | 3 }) {
  return (
    <dl className={`dl dl--${columns}`}>
      {items.map((it) => (
        <div key={it.label} className="dl__item">
          <dt>{it.label}</dt>
          <dd>{it.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
