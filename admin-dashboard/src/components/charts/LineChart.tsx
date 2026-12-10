import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatNumber } from '@/lib/format';
import { niceTicks } from './scale';
import { useElementWidth } from './useElementWidth';

export interface LineSeries {
  key: string;
  label: string;
  color: string; // CSS colour (a --series-N variable)
}

export interface LinePoint {
  x: string;
  label: string;
  values: Record<string, number>;
}

const HEIGHT = 240;
const M = { top: 14, right: 96, bottom: 30, left: 40 };

/**
 * Multi-series line chart: 2px lines, end markers with a surface ring, hairline
 * grid, legend + direct end labels, and a crosshair tooltip that also works with
 * the keyboard (focus the chart, then use ← →).
 */
export function LineChart({ data, series, ariaLabel }: { data: LinePoint[]; series: LineSeries[]; ariaLabel: string }) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const innerW = width - M.left - M.right;
  const innerH = HEIGHT - M.top - M.bottom;
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => d.values[s.key] ?? 0)));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1]!;
  const x = (i: number) => M.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v: number) => M.top + innerH - (v / top) * innerH;

  const last = data.length - 1;
  const ends = series.map((s) => ({ s, value: data[last]?.values[s.key] ?? 0 }));
  const endYs = ends.map((e) => y(e.value));
  // Direct end labels only when they sit well apart; otherwise legend + tooltip carry identity.
  const endLabelsFit = endYs.every((a, i) => endYs.every((b, j) => i === j || Math.abs(a - b) >= 16));

  const onPointer = (e: PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = Math.round((px / rect.width) * (data.length - 1));
    setActive(Math.min(last, Math.max(0, i)));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight') setActive((a) => Math.min(last, (a ?? -1) + 1));
    else if (e.key === 'ArrowLeft') setActive((a) => Math.max(0, (a ?? last + 1) - 1));
    else if (e.key === 'Escape') setActive(null);
    else return;
    e.preventDefault();
  };

  const activePoint = active !== null ? data[active] : undefined;
  const tooltipLeft = active !== null ? Math.min(width - 170, Math.max(0, x(active) + 12)) : 0;

  return (
    <div className="chart" ref={ref}>
      <ul className="chart-legend">
        {series.map((s) => (
          <li key={s.key}><span className="chart-legend__line" style={{ background: s.color }} />{s.label}</li>
        ))}
      </ul>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={ariaLabel}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
        className="chart__svg"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} className={t === 0 ? 'chart__baseline' : 'chart__grid'} />
            <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="chart__tick">{formatNumber(t)}</text>
          </g>
        ))}
        {data.map((d, i) => (i % 2 === last % 2 ? (
          <text key={d.x} x={x(i)} y={HEIGHT - 8} textAnchor="middle" className="chart__tick">{d.label}</text>
        ) : null))}
        {activePoint && active !== null && <line x1={x(active)} x2={x(active)} y1={M.top} y2={M.top + innerH} className="chart__crosshair" />}
        {series.map((s) => (
          <polyline
            key={s.key}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={data.map((d, i) => `${x(i)},${y(d.values[s.key] ?? 0)}`).join(' ')}
          />
        ))}
        {ends.map(({ s, value }) => (
          <g key={s.key}>
            <circle cx={x(last)} cy={y(value)} r={4} fill={s.color} stroke="var(--surface-1)" strokeWidth={2} />
            {endLabelsFit && (
              <text x={x(last) + 10} y={y(value)} dy="0.32em" className="chart__end-label">
                {s.label} <tspan className="chart__end-value">{formatNumber(value)}</tspan>
              </text>
            )}
          </g>
        ))}
        {activePoint && active !== null && series.map((s) => (
          <circle key={s.key} cx={x(active)} cy={y(activePoint.values[s.key] ?? 0)} r={4} fill={s.color} stroke="var(--surface-1)" strokeWidth={2} />
        ))}
        <rect
          x={M.left}
          y={M.top}
          width={innerW}
          height={innerH}
          fill="transparent"
          onPointerMove={onPointer}
          onPointerLeave={() => setActive(null)}
        />
      </svg>
      {activePoint && (
        <div className="chart-tooltip" style={{ left: tooltipLeft, top: 36 }} aria-live="polite">
          <p className="chart-tooltip__title">Week of {activePoint.label}</p>
          {series.map((s) => (
            <p key={s.key} className="chart-tooltip__row">
              <span className="chart-legend__line" style={{ background: s.color }} />
              <strong>{formatNumber(activePoint.values[s.key] ?? 0)}</strong>
              <span>{s.label}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
