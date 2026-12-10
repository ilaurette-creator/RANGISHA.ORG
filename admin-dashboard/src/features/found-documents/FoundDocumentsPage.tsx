import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { foundApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import { useAuth } from '@/auth/useAuth';
import { Can } from '@/auth/guards';
import { PageHeader } from '@/components/layout/PageHeader';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar, FilterSelect, SearchBox } from '@/components/ui/FilterBar';
import { optionsFrom } from '@/components/ui/Form';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListParams } from '@/hooks/useListParams';
import { CUSTODY_LABELS, DOCUMENT_TYPE_LABELS, FOUND_STATUS, RWANDA_DISTRICTS } from '@/lib/labels';
import { foundColumns as c } from './columns';
import { FoundDocumentDrawer } from './FoundDocumentDrawer';

const FILTERS = ['q', 'status', 'type', 'district', 'custody'] as const;

export function FoundDocumentsPage() {
  const { user } = useAuth();
  const { values, page, set, reset, active } = useListParams(FILTERS);
  const [search, setSearch] = useState(values.q);
  const debounced = useDebouncedValue(search);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => { if (debounced !== values.q) set('q', debounced); }, [debounced]); // sync search box → URL

  const query = { ...values, page };
  const list = useQuery({ queryKey: qk.found.list(query), queryFn: () => foundApi.list(query), placeholderData: keepPreviousData });
  const scoped = user?.role === 'DOCUMENT_UPLOADER';

  return (
    <>
      <PageHeader
        title="Found documents"
        description={scoped ? 'Documents logged at, or destined for, your collection point.' : 'Every document handed in by finders or logged at collection points.'}
        actions={<Can permission="found:create"><ButtonLink to="/found-documents/new" variant="primary" icon="plus">Log found document</ButtonLink></Can>}
      />
      <Card padded={false}>
        <FilterBar active={active} onReset={() => { setSearch(''); reset(); }}>
          <SearchBox label="Search by reference" placeholder="Reference, e.g. RGS-F-2026-0000031" value={search} onChange={setSearch} />
          <FilterSelect label="Status" value={values.status} onChange={(v) => set('status', v)} options={optionsFrom(FOUND_STATUS)} />
          <FilterSelect label="Type" value={values.type} onChange={(v) => set('type', v)} options={optionsFrom(DOCUMENT_TYPE_LABELS)} />
          <FilterSelect label="Custody" value={values.custody} onChange={(v) => set('custody', v)} options={optionsFrom(CUSTODY_LABELS)} />
          {!scoped && (
            <FilterSelect label="District" value={values.district} onChange={(v) => set('district', v)}
              options={RWANDA_DISTRICTS.map((d) => ({ value: d, label: d }))} />
          )}
        </FilterBar>
        <DataTable
          caption="Found documents"
          columns={[c.ref, c.type, c.number, c.holder, c.foundOn, c.custody, scoped ? c.source : c.point, c.status]}
          page={list.data}
          isLoading={list.isLoading}
          isFetching={list.isFetching}
          error={list.error}
          onRetry={() => void list.refetch()}
          getRowKey={(r) => r.id}
          onRowOpen={(r) => setOpenId(r.id)}
          rowLabel={(r) => `Open found document ${r.referenceCode}`}
          emptyTitle="No documents match these filters"
          onPageChange={(p) => set('page', p)}
        />
      </Card>
      <FoundDocumentDrawer id={openId} onClose={() => setOpenId(null)} />
    </>
  );
}
