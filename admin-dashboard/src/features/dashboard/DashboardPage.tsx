import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { dashboardApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import { useAuth } from '@/auth/useAuth';
import { Can } from '@/auth/guards';
import { BarList } from '@/components/charts/BarList';
import { ChartCard } from '@/components/charts/ChartCard';
import { LineChart } from '@/components/charts/LineChart';
import { PageHeader } from '@/components/layout/PageHeader';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { DOCUMENT_TYPE_LABELS } from '@/lib/labels';
import { ageInHours, formatAge, formatDate, formatNumber, formatShortDate } from '@/lib/format';

const SERIES = [
  { key: 'found', label: 'Found', color: 'var(--series-1)' },
  { key: 'returned', label: 'Returned', color: 'var(--series-2)' },
];

export function DashboardPage() {
  const { user } = useAuth();
  const stats = useQuery({ queryKey: qk.dashboard, queryFn: dashboardApi.stats, refetchInterval: 60_000 });

  if (stats.error) return <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />;
  if (!stats.data) return <LoadingState />;
  const s = stats.data;

  const weekly = s.weekly.map((w) => ({ x: w.weekStart, label: formatShortDate(w.weekStart), values: { found: w.found, returned: w.returned } }));
  const byType = s.byType.map((t) => ({ label: DOCUMENT_TYPE_LABELS[t.documentType], value: t.count }));

  return (
    <>
      <PageHeader
        title={`Muraho, ${user?.fullName.split(' ')[0] ?? ''}`}
        description={s.scope === 'NATIONAL' ? 'Document recovery across all of Rwanda' : `Your collection point: ${s.scopeName}`}
        actions={
          <Can permission="found:create">
            <ButtonLink to="/found-documents/new" variant="primary" icon="plus">Log found document</ButtonLink>
          </Can>
        }
      />

      <div className="stats-grid">
        {s.tiles.map((t) => <StatCard key={t.key} label={t.label} value={t.value} unit={t.unit} delta={t.delta} />)}
      </div>

      <div className="grid grid--2-1">
        <ChartCard
          title="Documents found and returned per week"
          subtitle="Last 12 weeks · weeks start Monday"
          chart={<LineChart data={weekly} series={SERIES} ariaLabel="Line chart of documents found and returned per week over the last 12 weeks" />}
          table={
            <table className="table table--compact">
              <caption className="sr-only">Documents found and returned per week</caption>
              <thead><tr><th scope="col">Week of</th><th scope="col" className="num">Found</th><th scope="col" className="num">Returned</th></tr></thead>
              <tbody>
                {s.weekly.map((w) => (
                  <tr key={w.weekStart}><td>{formatDate(w.weekStart)}</td><td className="num">{w.found}</td><td className="num">{w.returned}</td></tr>
                ))}
              </tbody>
            </table>
          }
        />
        <ChartCard
          title="Found documents by type"
          subtitle="Last 90 days, excluding rejected"
          chart={byType.length ? <BarList data={byType} color="var(--series-1)" ariaLabel="Bar chart of found documents by type over the last 90 days" />
            : <EmptyState title="No documents yet" />}
          table={
            <table className="table table--compact">
              <caption className="sr-only">Found documents by type</caption>
              <thead><tr><th scope="col">Type</th><th scope="col" className="num">Documents</th></tr></thead>
              <tbody>{byType.map((t) => <tr key={t.label}><td>{t.label}</td><td className="num">{formatNumber(t.value)}</td></tr>)}</tbody>
            </table>
          }
        />
      </div>

      <div className="grid grid--2">
        <Can permission="found:review" fallback={
          <Card title="Oldest submissions awaiting review" subtitle="A reviewer must verify them before they can be matched">
            <WorkList items={s.oldestPending.map((p) => ({ key: p.id, ref: p.referenceCode, type: p.documentType, meta: `${formatAge(p.createdAt)} waiting`, warn: ageInHours(p.createdAt) > 48 }))} />
          </Card>
        }>
          <Card title="Review queue" subtitle="Oldest first · target: within 48 hours"
            actions={<ButtonLink to="/verification" size="sm" variant="ghost" icon="arrowRight">Open queue</ButtonLink>}>
            <WorkList items={s.oldestPending.map((p) => ({ key: p.id, ref: p.referenceCode, type: p.documentType, meta: `${formatAge(p.createdAt)} waiting`, warn: ageInHours(p.createdAt) > 48, to: `/verification/${p.id}` }))} />
          </Card>
        </Can>
        <Card title="Pickups due" subtitle="Approved recovery requests waiting for the owner"
          actions={<ButtonLink to="/recovery?status=APPROVED" size="sm" variant="ghost" icon="arrowRight">All pickups</ButtonLink>}>
          <WorkList items={s.pickupsDue.map((p) => ({ key: p.id, ref: p.referenceCode, type: p.documentType, meta: p.pickupCodeExpiresAt ? `Code expires ${formatDate(p.pickupCodeExpiresAt)}` : '', to: `/recovery/${p.id}` }))} />
        </Card>
      </div>
    </>
  );
}

function WorkList({ items }: { items: { key: string; ref: string; type: keyof typeof DOCUMENT_TYPE_LABELS; meta: string; warn?: boolean; to?: string }[] }) {
  if (items.length === 0) return <EmptyState title="All clear" message="Nothing is waiting right now." icon="check" />;
  return (
    <ul className="worklist">
      {items.map((it) => {
        const body = (
          <>
            <span className="mono">{it.ref}</span>
            <span className="muted">{DOCUMENT_TYPE_LABELS[it.type]}</span>
            <span className={`worklist__meta ${it.warn ? 'is-warn' : ''}`}>{it.warn && '⚠ '}{it.meta}</span>
          </>
        );
        return <li key={it.key}>{it.to ? <Link to={it.to} className="worklist__row">{body}</Link> : <div className="worklist__row">{body}</div>}</li>;
      })}
    </ul>
  );
}
