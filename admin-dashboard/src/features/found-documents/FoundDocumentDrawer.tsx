import { useQuery } from '@tanstack/react-query';
import { foundApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import { useAuth } from '@/auth/useAuth';
import { RevealFields } from '@/components/documents/RevealFields';
import { SecureImageViewer } from '@/components/documents/SecureImageViewer';
import { Alert } from '@/components/ui/Alert';
import { StatusBadge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { DescriptionList } from '@/components/ui/DescriptionList';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { Timeline } from '@/components/ui/Timeline';
import { formatDate } from '@/lib/format';
import { CUSTODY_LABELS, DOCUMENT_TYPE_LABELS, FOUND_STATUS, REJECTION_REASONS } from '@/lib/labels';

export function FoundDocumentDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can } = useAuth();
  const detail = useQuery({
    queryKey: qk.found.detail(id ?? ''),
    queryFn: () => foundApi.get(id!),
    enabled: Boolean(id),
    // Poll while the security scan runs so the status updates by itself.
    refetchInterval: (q) => (q.state.data?.status === 'SUBMITTED' ? 2000 : false),
  });
  const d = detail.data;
  return (
    <Modal open={Boolean(id)} onClose={onClose} variant="drawer" size="lg" title={d ? d.referenceCode : 'Found document'}>
      {detail.error ? <ErrorState error={detail.error} /> : !d ? <LoadingState /> : (
        <div className="stack">
          <div className="row">
            <StatusBadge status={d.status} map={FOUND_STATUS} />
            {d.status === 'UNDER_REVIEW' && can('found:review') && (
              <ButtonLink to={`/verification/${d.id}`} size="sm" variant="primary" icon="shield">Review now</ButtonLink>
            )}
          </div>
          {d.status === 'REJECTED' && d.rejectionReason && (
            <Alert tone="critical" title={`Rejected: ${REJECTION_REASONS[d.rejectionReason]}`}>{d.reviewNote}</Alert>
          )}
          <section>
            <h3 className="section-title">Images</h3>
            <SecureImageViewer key={d.id} images={d.images} canView={can('image:view_original')} />
          </section>
          <section>
            <h3 className="section-title">Holder details</h3>
            <RevealFields
              key={d.id}
              masked={{ docNumber: d.docNumberMasked, holderName: d.holderNameMasked, dateOfBirth: d.holderDobMasked }}
              canReveal={can('pii:view_decrypted')}
              reveal={(reason) => foundApi.reveal(d.id, reason)}
              defaultReason="VERIFY_SUBMISSION"
            />
          </section>
          <section>
            <h3 className="section-title">Document</h3>
            <DescriptionList items={[
              { label: 'Document type', value: DOCUMENT_TYPE_LABELS[d.documentType] },
              { label: 'Found on', value: formatDate(d.foundOn) },
              { label: 'District', value: d.district },
              { label: 'Where', value: d.locationNote },
              { label: 'Custody', value: CUSTODY_LABELS[d.custody] },
              { label: 'Collection point', value: d.collectionPointName },
              { label: 'Submitted via', value: d.submittedVia === 'COLLECTION_POINT' ? `Collection point (${d.submittedByStaffNumber ?? '—'})` : 'Finder app' },
              { label: 'Reviewed by', value: d.reviewedByStaffNumber },
              { label: 'Available until', value: d.availableUntil ? formatDate(d.availableUntil) : null },
              ...(can('lost:view') ? [{ label: 'Matched lost reports', value: d.matchedLostReferences.length ? <span className="mono">{d.matchedLostReferences.join(', ')}</span> : 'None' }] : []),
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
