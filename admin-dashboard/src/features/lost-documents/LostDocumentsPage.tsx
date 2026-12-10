import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { lostApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import type { LostDocumentSummary, LostStatus } from '@/api/types';
import { useAuth } from '@/auth/useAuth';
import { RevealFields } from '@/components/documents/RevealFields';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/Badge';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { DescriptionList } from '@/components/ui/DescriptionList';
import { FilterBar, FilterSelect, SearchBox } from '@/components/ui/FilterBar';
import { optionsFrom } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { Timeline } from '@/components/ui/Timeline';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListParams } from '@/hooks/useListParams';
import { formatDate } from '@/lib/format';
import { DOCUMENT_TYPE_LABELS, LOST_STATUS, RWANDA_DISTRICTS } from '@/lib/labels';

const FILTERS = ['q', 'status', 'type', 'district'] as const;

const columns: Column<LostDocumentSummary>[] = [
  { key: 'ref', header: 'Reference', render: (r) => <span className="mono">{r.referenceCode}</span> },
  { key: 'type', header: 'Document', render: (r) => DOCUMENT_TYPE_LABELS[r.documentType] },
  { key: 'number', header: 'Number', render: (r) => <span className="mono">{r.docNumberMasked ?? '—'}</span> },
  { key: 'holder', header: 'Holder', render: (r) => r.holderNameMasked, secondary: true },
  { key: 'district', header: 'District', render: (r) => r.district ?? '—', secondary: true },
  { key: 'lost', header: 'Lost', render: (r) => (r.lostFrom === r.lostTo ? formatDate(r.lostTo) : `${formatDate(r.lostFrom)} – ${formatDate(r.lostTo)}`), secondary: true },
  { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} map={LOST_STATUS} /> },
  { key: 'matches', header: 'Matches', align: 'right', render: (r) => r.matchCount || '—' },
];

export function LostDocumentsPage() {
  const { values, page, set, reset, active } = useListParams(FILTERS);
  const [search, setSearch] = useState(values.q);
  const debounced = useDebouncedValue(search);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => { if (debounced !== values.q) set('q', debounced); }, [debounced]); // sync search box → URL

  const query = { ...values, page };
  const list = useQuery({ queryKey: qk.lost.list(query), queryFn: () => lostApi.list(query), placeholderData: keepPreviousData });

  return (
    <>
      <PageHeader title="Lost documents" description="Reports filed by owners. Personal details are masked; reviewers can reveal them when verifying, and every reveal is logged." />
      <Card padded={false}>
        <FilterBar active={active} onReset={() => { setSearch(''); reset(); }}>
          <SearchBox label="Search by reference" placeholder="Reference, e.g. RGS-L-2026-0000012" value={search} onChange={setSearch} />
          <FilterSelect label="Status" value={values.status} onChange={(v) => set('status', v)} options={optionsFrom(LOST_STATUS)} />
          <FilterSelect label="Type" value={values.type} onChange={(v) => set('type', v)} options={optionsFrom(DOCUMENT_TYPE_LABELS)} />
          <FilterSelect label="District" value={values.district} onChange={(v) => set('district', v)}
            options={RWANDA_DISTRICTS.map((d) => ({ value: d, label: d }))} />
        </FilterBar>
        <DataTable
          caption="Lost document reports"
          columns={columns}
          page={list.data}
          isLoading={list.isLoading}
          isFetching={list.isFetching}
          error={list.error}
          onRetry={() => void list.refetch()}
          getRowKey={(r) => r.id}
          onRowOpen={(r) => setOpenId(r.id)}
          rowLabel={(r) => `Open lost report ${r.referenceCode}`}
          emptyTitle="No reports match these filters"
          onPageChange={(p) => set('page', p)}
        />
      </Card>
      <LostDocumentDrawer id={openId} onClose={() => setOpenId(null)} />
    </>
  );
}

function LostDocumentDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can } = useAuth();
  const detail = useQuery({ queryKey: qk.lost.detail(id ?? ''), queryFn: () => lostApi.get(id!), enabled: Boolean(id) });
  const d = detail.data;
  return (
    <Modal open={Boolean(id)} onClose={onClose} variant="drawer" title={d ? d.referenceCode : 'Lost report'}>
      {detail.error ? <ErrorState error={detail.error} /> : !d ? <LoadingState /> : (
        <div className="stack">
          <div><StatusBadge status={d.status as LostStatus} map={LOST_STATUS} /></div>
          <section>
            <h3 className="section-title">Holder details</h3>
            <RevealFields
              key={d.id}
              masked={{ docNumber: d.docNumberMasked, holderName: d.holderNameMasked, dateOfBirth: null }}
              canReveal={can('pii:view_decrypted')}
              reveal={(reason) => lostApi.reveal(d.id, reason)}
              defaultReason="VERIFY_RECOVERY_REQUEST"
            />
          </section>
          <section>
            <h3 className="section-title">Report</h3>
            <DescriptionList items={[
              { label: 'Document type', value: DOCUMENT_TYPE_LABELS[d.documentType] },
              { label: 'District', value: d.district },
              { label: 'Lost between', value: `${formatDate(d.lostFrom)} and ${formatDate(d.lostTo)}` },
              { label: 'Where', value: d.locationNote },
              { label: 'Police certificate', value: d.policeCertificateRef ? <span className="mono">{d.policeCertificateRef}</span> : null },
              { label: 'Expires', value: formatDate(d.expiresAt) },
              { label: 'Matched found documents', value: d.matchedFoundReferences.length ? <span className="mono">{d.matchedFoundReferences.join(', ')}</span> : 'None yet' },
            ]} />
          </section>
          <section>
            <h3 className="section-title">History</h3>
            <Timeline events={d.timeline} />
          </section>
        </div>
      )}
    </Modal>
  );
}
