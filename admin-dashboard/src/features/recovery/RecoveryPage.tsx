import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { recoveryApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import type { RecoveryRequestSummary, RecoveryStatus } from '@/api/types';
import { ChallengeChecks } from '@/components/documents/ChallengeChecks';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar, SearchBox } from '@/components/ui/FilterBar';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListParams } from '@/hooks/useListParams';
import { formatAge, formatNumber } from '@/lib/format';
import { DOCUMENT_TYPE_LABELS, RECOVERY_STATUS } from '@/lib/labels';

const PIPELINE: { status: RecoveryStatus; label: string }[] = [
  { status: 'SUBMITTED', label: 'New' },
  { status: 'UNDER_REVIEW', label: 'Under review' },
  { status: 'INFO_REQUESTED', label: 'Info requested' },
  { status: 'APPROVED', label: 'Awaiting pickup' },
  { status: 'COMPLETED', label: 'Handed over' },
  { status: 'REJECTED', label: 'Rejected' },
];

const columns: Column<RecoveryRequestSummary>[] = [
  { key: 'ref', header: 'Request', render: (r) => <span className="mono">{r.referenceCode}</span> },
  { key: 'doc', header: 'Document', render: (r) => <>{DOCUMENT_TYPE_LABELS[r.documentType]} <span className="mono muted">{r.docNumberMasked ?? ''}</span></> },
  { key: 'requester', header: 'Requester', render: (r) => r.requesterNameMasked, secondary: true },
  { key: 'checks', header: 'Answers', render: (r) => <ChallengeChecks checks={r.checks} compact /> },
  { key: 'point', header: 'Handover point', render: (r) => r.handoverPointName ?? '—', secondary: true },
  { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} map={RECOVERY_STATUS} /> },
  { key: 'updated', header: 'Updated', align: 'right', render: (r) => `${formatAge(r.updatedAt)} ago` },
];

export function RecoveryPage() {
  const navigate = useNavigate();
  const { values, page, set, reset, active } = useListParams(['status', 'q'] as const);
  const [search, setSearch] = useState(values.q);
  const debounced = useDebouncedValue(search);
  useEffect(() => { if (debounced !== values.q) set('q', debounced); }, [debounced]); // sync search box → URL

  const summary = useQuery({ queryKey: qk.recovery.summary, queryFn: recoveryApi.summary });
  const query = { ...values, page };
  const list = useQuery({ queryKey: qk.recovery.list(query), queryFn: () => recoveryApi.list(query), placeholderData: keepPreviousData });

  return (
    <>
      <PageHeader title="Recovery tracking" description="Every ownership claim, from the owner's request to the handover at a collection point." />
      <div className="pipeline" role="group" aria-label="Filter by stage">
        {PIPELINE.map((p) => (
          <button key={p.status} type="button" className="pipeline__stage" aria-pressed={values.status === p.status}
            onClick={() => set('status', values.status === p.status ? '' : p.status)}>
            <span className="pipeline__count">{formatNumber(summary.data?.[p.status] ?? 0)}</span>
            <span className="pipeline__label">{p.label}</span>
          </button>
        ))}
      </div>
      <Card padded={false}>
        <FilterBar active={active} onReset={() => { setSearch(''); reset(); }}>
          <SearchBox label="Search by reference" placeholder="Request or document reference" value={search} onChange={setSearch} />
        </FilterBar>
        <DataTable
          caption="Recovery requests"
          columns={columns}
          page={list.data}
          isLoading={list.isLoading}
          isFetching={list.isFetching}
          error={list.error}
          onRetry={() => void list.refetch()}
          getRowKey={(r) => r.id}
          onRowOpen={(r) => navigate(`/recovery/${r.id}`)}
          rowLabel={(r) => `Open recovery request ${r.referenceCode}`}
          emptyTitle="No recovery requests here"
          onPageChange={(p) => set('page', p)}
        />
      </Card>
    </>
  );
}
