import type { ReactNode } from 'react';
import { Icon } from './Icon';

/** One row of filters above the content they scope. */
export function FilterBar({ children, onReset, active }: { children: ReactNode; onReset?: () => void; active?: boolean }) {
  return (
    <div className="filter-bar" role="search">
      {children}
      {onReset && active && (
        <button type="button" className="btn btn--ghost btn--sm" onClick={onReset}>
          <Icon name="x" size={14} /> Clear filters
        </button>
      )}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <label className="search-box">
      <span className="sr-only">{label}</span>
      <Icon name="search" size={16} />
      <input
        type="search"
        className="input"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        maxLength={40}
        autoComplete="off"
        spellCheck={false}
      />
    </label>
  );
}

export function FilterSelect({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <label className="filter-select">
      <span className="sr-only">{label}</span>
      <select className="input select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{label}: all</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
