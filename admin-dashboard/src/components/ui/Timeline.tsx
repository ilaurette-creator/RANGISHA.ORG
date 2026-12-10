import type { TimelineEvent } from '@/api/types';
import { formatDateTime } from '@/lib/format';

export function Timeline({ events }: { events: TimelineEvent[] }) {
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <ol className="timeline">
      {sorted.map((e, i) => (
        <li key={`${e.at}-${i}`} className={`timeline__item timeline__item--${e.tone ?? 'neutral'}`}>
          <span className="timeline__dot" aria-hidden="true" />
          <div>
            <p className="timeline__label">{e.label}</p>
            <p className="timeline__meta">
              <time dateTime={e.at}>{formatDateTime(e.at)}</time>
              {e.actor && <> · {e.actor}</>}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
