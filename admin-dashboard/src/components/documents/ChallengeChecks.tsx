import type { ChallengeChecks as Checks } from '@/api/types';
import { Icon } from '@/components/ui/Icon';

const ROWS: { key: keyof Checks; label: string }[] = [
  { key: 'number', label: 'Document number' },
  { key: 'dateOfBirth', label: 'Date of birth' },
  { key: 'name', label: 'Name' },
];

/** Result of comparing the claimant's answers (as HMACs) with the found document. */
export function ChallengeChecks({ checks, compact = false }: { checks: Checks; compact?: boolean }) {
  return (
    <ul className={`checks ${compact ? 'checks--compact' : ''}`}>
      {ROWS.map(({ key, label }) => {
        const v = checks[key];
        const state = v === null ? 'na' : v ? 'pass' : 'fail';
        const text = v === null ? 'not comparable' : v ? 'matches' : 'does not match';
        return (
          <li key={key} className={`checks__item checks__item--${state}`} title={`${label}: ${text}`}>
            <Icon name={state === 'pass' ? 'check' : state === 'fail' ? 'x' : 'minus'} size={14} />
            <span className={compact ? 'sr-only' : undefined}>{label}: {text}</span>
            {compact && <span aria-hidden="true">{label.split(' ')[0]}</span>}
          </li>
        );
      })}
    </ul>
  );
}
