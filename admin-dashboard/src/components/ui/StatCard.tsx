import { formatNumber } from '@/lib/format';
import { Icon } from './Icon';

/** Stat tile: label · value · optional signed delta vs a named period. */
export function StatCard({ label, value, unit, delta, emphasis = false }: {
  label: string;
  value: number;
  unit?: '%';
  delta?: { value: number; period: string; upIsGood: boolean };
  emphasis?: boolean;
}) {
  const direction = delta ? (delta.value > 0 ? 'up' : delta.value < 0 ? 'down' : 'flat') : null;
  const good = delta && direction !== 'flat' ? (direction === 'up') === delta.upIsGood : null;
  return (
    <div className={`stat ${emphasis ? 'stat--emphasis' : ''}`}>
      <div className="stat__label">{label}</div>
      <div className="stat__value">
        {formatNumber(value)}
        {unit && <span className="stat__unit">{unit}</span>}
      </div>
      {delta && (
        <div className={`stat__delta ${good === null ? '' : good ? 'stat__delta--good' : 'stat__delta--bad'}`}>
          <Icon name={direction === 'up' ? 'arrowRight' : direction === 'down' ? 'arrowRight' : 'minus'} size={14}
            className={direction === 'up' ? 'rot-up' : direction === 'down' ? 'rot-down' : ''} />
          {delta.value > 0 ? '+' : ''}{formatNumber(delta.value)} vs {delta.period}
        </div>
      )}
    </div>
  );
}
