import { useI18n } from '@/i18n/I18nProvider';

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  const { t } = useI18n();
  return (
    <ol className="stepper" aria-label={t.common.progress}>
      {steps.map((label, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo';
        return (
          <li key={label} className={`stepper__item stepper__item--${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="stepper__bar" />
            <span className="stepper__label">
              <span className="sr-only">{t.common.stepOf(i + 1, steps.length)}: </span>{label}
              {state === 'done' && <span className="sr-only"> {t.common.done}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
