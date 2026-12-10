import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { foundApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import type { DocumentTypeCode, RejectionReason, ReviewDecisionInput } from '@/api/types';
import { useAuth } from '@/auth/useAuth';
import { RevealFields } from '@/components/documents/RevealFields';
import { SecureImageViewer } from '@/components/documents/SecureImageViewer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DescriptionList } from '@/components/ui/DescriptionList';
import { Field, Select, TextArea, TextInput, optionsFrom } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { Timeline } from '@/components/ui/Timeline';
import { useToast } from '@/components/ui/Toast';
import { formatAge, formatDateTime } from '@/lib/format';
import { DOCUMENT_TYPE_LABELS, FOUND_STATUS, REJECTION_REASONS, RWANDA_DISTRICTS } from '@/lib/labels';

const CHECKLIST = [
  'The images show a genuine identity document (not a copy, screen or drawing)',
  'The details below match what is printed on the document',
  'There are no signs of tampering or alteration',
  'This is not a duplicate of another submission',
] as const;

/** Route wrapper: remounts the workspace per document so checklist state never carries over. */
export function VerificationPage() {
  const { id = '' } = useParams();
  return <VerificationWorkspace key={id} id={id} />;
}

function VerificationWorkspace({ id }: { id: string }) {
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const detail = useQuery({ queryKey: qk.found.detail(id), queryFn: () => foundApi.get(id) });

  const [checked, setChecked] = useState<boolean[]>(CHECKLIST.map(() => false));
  const [corrections, setCorrections] = useState<{ documentType?: DocumentTypeCode; district?: string; foundOn?: string }>({});
  const [note, setNote] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState<RejectionReason | ''>('');
  const [rejectNote, setRejectNote] = useState('');

  const review = useMutation({
    mutationFn: (input: ReviewDecisionInput) => foundApi.review(id, input),
    onSuccess: async (res, input) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.found.all }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
        queryClient.invalidateQueries({ queryKey: qk.lost.all }),
      ]);
      toast.show(input.decision === 'APPROVE'
        ? `${res.document.referenceCode} published.${res.matchesFound ? ` ${res.matchesFound} possible owner match found; the owner will be notified.` : ''}`
        : `${res.document.referenceCode} rejected.`);
      const queue = await foundApi.submissions({ status: 'UNDER_REVIEW', pageSize: 5 });
      const next = queue.items.find((x) => x.id !== id);
      navigate(next ? `/verification/${next.id}` : '/verification');
    },
  });

  if (detail.error) return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  if (!detail.data) return <LoadingState />;
  const d = detail.data;
  const reviewable = d.status === 'UNDER_REVIEW';
  const allChecked = checked.every(Boolean);
  const errorText = review.error instanceof ApiError ? review.error.message : review.error ? 'Could not save the decision.' : null;

  return (
    <div>
      <PageHeader
        title={<>Verify <span className="mono">{d.referenceCode}</span></>}
        description={<>Submitted {formatDateTime(d.createdAt)} ({formatAge(d.createdAt)} ago) via {d.submittedVia === 'COLLECTION_POINT' ? `collection point ${d.submittedByStaffNumber ?? ''}` : 'the finder app'}</>}
        back={{ to: '/verification', label: 'Verification queue' }}
        actions={<StatusBadge status={d.status} map={FOUND_STATUS} />}
      />
      {!reviewable && <Alert tone="info" title="Already decided">This submission is no longer awaiting review.</Alert>}

      <div className="grid grid--verify">
        <Card title="Document images">
          <SecureImageViewer images={d.images} canView={can('image:view_original')} />
        </Card>

        <div className="stack">
          <Card title="Holder details" subtitle="Compare with the image. Reveal only if the masked values are not enough.">
            <RevealFields
              masked={{ docNumber: d.docNumberMasked, holderName: d.holderNameMasked, dateOfBirth: d.holderDobMasked }}
              canReveal={can('pii:view_decrypted')}
              reveal={(reason) => foundApi.reveal(d.id, reason)}
              defaultReason="VERIFY_SUBMISSION"
            />
          </Card>

          <Card title="Classification" subtitle="Correct anything the submitter got wrong">
            <div className="form-grid">
              <Field label="Document type">
                {(p) => (
                  <Select {...p} disabled={!reviewable} value={corrections.documentType ?? d.documentType} options={optionsFrom(DOCUMENT_TYPE_LABELS)}
                    onChange={(e) => setCorrections((c) => ({ ...c, documentType: e.target.value as DocumentTypeCode }))} />
                )}
              </Field>
              <Field label="District found">
                {(p) => (
                  <Select {...p} disabled={!reviewable} value={corrections.district ?? d.district} options={RWANDA_DISTRICTS.map((x) => ({ value: x, label: x }))}
                    onChange={(e) => setCorrections((c) => ({ ...c, district: e.target.value }))} />
                )}
              </Field>
              <Field label="Date found">
                {(p) => (
                  <TextInput {...p} type="date" disabled={!reviewable} value={corrections.foundOn ?? d.foundOn}
                    onChange={(e) => setCorrections((c) => ({ ...c, foundOn: e.target.value }))} />
                )}
              </Field>
            </div>
            <DescriptionList items={[
              { label: 'Where', value: d.locationNote },
              { label: 'Collection point', value: d.collectionPointName },
            ]} />
          </Card>

          {reviewable && (
            <Card title="Checklist">
              <fieldset className="checklist">
                <legend className="sr-only">Verification checklist</legend>
                {CHECKLIST.map((item, i) => (
                  <label key={item} className="checkbox">
                    <input type="checkbox" checked={checked[i]} onChange={(e) => setChecked((c) => c.map((v, j) => (j === i ? e.target.checked : v)))} />
                    <span>{item}</span>
                  </label>
                ))}
              </fieldset>
              <Field label="Note (optional)" hint="Visible to other staff only. Do not copy personal details here.">
                {(p) => <TextArea {...p} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />}
              </Field>
              {errorText && <Alert tone="critical">{errorText}</Alert>}
              <div className="form-actions">
                <Button variant="danger" icon="x" onClick={() => setRejecting(true)} disabled={review.isPending}>Reject</Button>
                <Button icon="check" disabled={!allChecked} loading={review.isPending && review.variables?.decision === 'APPROVE'}
                  title={allChecked ? undefined : 'Complete the checklist first'}
                  onClick={() => review.mutate({ decision: 'APPROVE', corrections, note })}>
                  Approve and publish
                </Button>
              </div>
            </Card>
          )}

          <Card title="History"><Timeline events={d.timeline} /></Card>
        </div>
      </div>

      <Modal
        open={rejecting}
        title="Reject submission"
        onClose={() => setRejecting(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
            <Button variant="danger" loading={review.isPending}
              disabled={!rejectReason || (rejectReason === 'OTHER' && rejectNote.trim().length < 10)}
              onClick={() => { setRejecting(false); review.mutate({ decision: 'REJECT', rejectionReason: rejectReason as RejectionReason, note: rejectNote }); }}>
              Reject submission
            </Button>
          </>
        }
      >
        <div className="stack">
          <Field label="Reason" required>
            {(p) => <Select {...p} value={rejectReason} placeholder="Choose…" options={optionsFrom(REJECTION_REASONS)}
              onChange={(e) => setRejectReason(e.target.value as RejectionReason)} />}
          </Field>
          <Field label="Note" required={rejectReason === 'OTHER'} hint="At least 10 characters when the reason is “Other”.">
            {(p) => <TextArea {...p} value={rejectNote} maxLength={500} onChange={(e) => setRejectNote(e.target.value)} />}
          </Field>
        </div>
      </Modal>
    </div>
  );
}
