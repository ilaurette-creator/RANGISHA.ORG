import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';

/** Label + control + hint + error, wired up for screen readers. */
export function Field({ label, hint, error, optional, children }: {
  label: ReactNode; hint?: ReactNode; error?: string | null; optional?: boolean; children: ReactElement<Record<string, unknown>>;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': [hintId, errorId].filter(Boolean).join(' ') || undefined,
      })
    : children;
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label} {optional && <span className="field__optional">(optional)</span>}
      </label>
      {hint && <span className="field__hint" id={hintId}>{hint}</span>}
      {control}
      {error && <span className="field__error" id={errorId} role="alert">{error}</span>}
    </div>
  );
}
