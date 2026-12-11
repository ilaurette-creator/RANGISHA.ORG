import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';
import { useI18n } from '@/i18n/I18nProvider';

/** Label + control + hint + error, wired up for screen readers. `error` may be a problem code (see lib/validation). */
export function Field({ label, hint, error, optional, children }: {
  label: ReactNode; hint?: ReactNode; error?: string | null; optional?: boolean; children: ReactElement<Record<string, unknown>>;
}) {
  const id = useId();
  const { t, problem } = useI18n();
  const message = problem(error);
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = message ? `${id}-error` : undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
        id,
        'aria-invalid': message ? true : undefined,
        'aria-describedby': [hintId, errorId].filter(Boolean).join(' ') || undefined,
      })
    : children;
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label} {optional && <span className="field__optional">{t.common.optional}</span>}
      </label>
      {hint && <span className="field__hint" id={hintId}>{hint}</span>}
      {control}
      {message && <span className="field__error" id={errorId} role="alert">{message}</span>}
    </div>
  );
}
