import type { FoundDocumentSummary } from '@/api/types';
import type { Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/Badge';
import { CUSTODY_LABELS, DOCUMENT_TYPE_LABELS, FOUND_STATUS } from '@/lib/labels';
import { formatAge, formatDate } from '@/lib/format';

/** Column definitions shared by Found documents, Pending submissions and Verification. */
export const foundColumns = {
  ref: { key: 'ref', header: 'Reference', render: (r) => <span className="mono">{r.referenceCode}</span> },
  type: { key: 'type', header: 'Document', render: (r) => DOCUMENT_TYPE_LABELS[r.documentType] },
  number: { key: 'number', header: 'Number', render: (r) => <span className="mono">{r.docNumberMasked ?? '—'}</span> },
  holder: { key: 'holder', header: 'Holder', render: (r) => r.holderNameMasked ?? '—', secondary: true },
  district: { key: 'district', header: 'District', render: (r) => r.district, secondary: true },
  foundOn: { key: 'found', header: 'Found', render: (r) => formatDate(r.foundOn), secondary: true },
  custody: { key: 'custody', header: 'Custody', render: (r) => CUSTODY_LABELS[r.custody], secondary: true },
  point: { key: 'point', header: 'Collection point', render: (r) => r.collectionPointName ?? '—', secondary: true },
  status: { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} map={FOUND_STATUS} /> },
  source: {
    key: 'source', header: 'Submitted via',
    render: (r) => (r.submittedVia === 'COLLECTION_POINT' ? `Collection point${r.submittedByStaffNumber ? ` (${r.submittedByStaffNumber})` : ''}` : 'Finder app'),
    secondary: true,
  },
  waiting: { key: 'waiting', header: 'Waiting', align: 'right', render: (r) => formatAge(r.createdAt) },
} satisfies Record<string, Column<FoundDocumentSummary>>;
