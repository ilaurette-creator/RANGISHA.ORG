import { formatNumber } from '@/lib/format';
import { useElementWidth } from './useElementWidth';

const BAR = 14;        // bar thickness (≤ 24px)
const ROW = 34;
const LABEL_W = 150;
const VALUE_W = 44;

/**
 * Single-series horizontal bars: thin marks, 4px rounded data-end, square at the
 * baseline, value at the tip. One colour (no legend needed for one series).
 */
export function BarList({ data, color, ariaLabel }: { data: { label: string; value: number }[]; color: string; ariaLabel: string }) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const max = Math.max(1, ...data.map((d) => d.value));
  const track = Math.max(40, width - LABEL_W - VALUE_W);
  const height = data.length * ROW;

  return (
    <div className="chart" ref={ref}>
      <svg width={width} height={height} role="img" aria-label={ariaLabel} className="chart__svg">
        <line x1={LABEL_W} x2={LABEL_W} y1={0} y2={height} className="chart__baseline" />
        {data.map((d, i) => {
          const w = Math.max(d.value > 0 ? 2 : 0, (d.value / max) * track);
          const yTop = i * ROW + (ROW - BAR) / 2;
          const r = Math.min(4, w);
          // Square at the baseline, rounded at the data end.
          const path = `M${LABEL_W},${yTop} h${w - r} a${r},${r} 0 0 1 ${r},${r} v${BAR - 2 * r} a${r},${r} 0 0 1 ${-r},${r} h${-(w - r)} z`;
          return (
            <g key={d.label} className="bar-row">
              <title>{`${d.label}: ${formatNumber(d.value)}`}</title>
              <rect x={0} y={i * ROW} width={width} height={ROW} fill="transparent" />
              <text x={LABEL_W - 10} y={i * ROW + ROW / 2} dy="0.32em" textAnchor="end" className="chart__label">{d.label}</text>
              <path d={path} fill={color} className="bar-row__bar" />
              <text x={LABEL_W + w + 8} y={i * ROW + ROW / 2} dy="0.32em" className="chart__value">{formatNumber(d.value)}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
