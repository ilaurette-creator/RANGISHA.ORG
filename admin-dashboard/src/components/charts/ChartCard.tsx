import { useState, type ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';

/** Card with a chart ⇄ table toggle: every value is reachable without hover or colour. */
export function ChartCard({ title, subtitle, chart, table }: { title: string; subtitle?: string; chart: ReactNode; table: ReactNode }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <Card
      title={title}
      subtitle={subtitle}
      actions={
        <button type="button" className="btn btn--ghost btn--sm" aria-pressed={showTable} onClick={() => setShowTable((s) => !s)}>
          <Icon name={showTable ? 'chart' : 'table'} size={16} /> {showTable ? 'Show chart' : 'Show table'}
        </button>
      }
    >
      {showTable ? <div className="chart-table">{table}</div> : chart}
    </Card>
  );
}
