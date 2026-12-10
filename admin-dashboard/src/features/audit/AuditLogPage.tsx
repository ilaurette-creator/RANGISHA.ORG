import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { auditApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import type { AuditEntry } from '@/api/types';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar, FilterSelect, SearchBox } from '@/components/ui/FilterBar';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListParams } from '@/hooks/useListParams';
import { formatDateTime } from '@/lib/format';

const CATEGORIES = [
  { value: 'auth.', label: 'Sign-in' },
  { value: 'access.denied', label: 'Access denied' },
  { value: 'pii.reveal', label: 'Personal data revealed' },
  { value: 'image.view', label: 'Image viewed' },
  { value: 'found_document.', label: 'Found documents' },
  { value: 'recovery_request.', label: 'Recovery decisions' },
  { value: 'custody.', label: 'Custody' },
  { value: 'handover.', label: 'Handover' },
  { value: 'staff.', label: 'Staff changes' },
];

const SENSITIVE = /^(access\.denied|pii\.reveal|image\.view|auth\.(login_failed|mfa_failed)|handover\.code_failed|staff\.revoke)/;

const columns: Column<AuditEntry>[] = [
  { key: 'id', header: '#', render: (a) => <span className="mono muted">{a.id}</span>, width: '4rem' },
  { key: 'at', header: 'Time (Kigali)', render: (a) => formatDateTime(a.at) },
  { key: 'actor', header: 'Actor', render: (a) => (a.actorType === 'SYSTEM' ? <Badge label="System" /> : <span className="mono">{a.actorStaffNumber}</span>) },
  { key: 'action', header: 'Action', render: (a) => <span className={`mono${SENSITIVE.test(a.action) ? ' text-warn' : ''}`}>{a.action}</span> },
  { key: 'ref', header: 'Reference', render: (a) => <span className="mono">{a.entityRef ?? '—'}</span> },
  { key: 'ip', header: 'IP', render: (a) => <span className="mono muted">{a.ip ?? '—'}</span>, secondary: true },
];

export function AuditLogPage() {
  const { values, page, set, reset, active } = useListParams(['action', 'q'] as const);
  const [search, setSearch] = useState(values.q);
  const debounced = useDebouncedValue(search);
  useEffect(() => { if (debounced !== values.q) set('q', debounced); }, [debounced]); // sync search box → URL
  const query = { ...values, page };
  const list = useQuery({ queryKey: qk.audit(query), queryFn: () => auditApi.list(query), placeholderData: keepPreviousData });

  return (
    <>
      <PageHeader title="Audit log" description="Append-only and hash-chained. Entries hold references and staff numbers only, never document contents or personal data." />
      <Card padded={false}>
        <FilterBar active={active} onReset={() => { setSearch(''); reset(); }}>
          <SearchBox label="Search audit log" placeholder="Staff number or reference" value={search} onChange={setSearch} />
          <FilterSelect label="Category" value={values.action} onChange={(v) => set('action', v)} options={CATEGORIES} />
        </FilterBar>
        <DataTable
          caption="Audit log entries, newest first"
          columns={columns}
          page={list.data}
          isLoading={list.isLoading}
          isFetching={list.isFetching}
          error={list.error}
          onRetry={() => void list.refetch()}
          getRowKey={(a) => String(a.id)}
          emptyTitle="No entries match"
          onPageChange={(p) => set('page', p)}
        />
      </Card>
    </>
  );
}
