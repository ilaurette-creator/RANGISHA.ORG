import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { recoveryApi, referenceApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import type { IdentityCheck, RecoveryAction, RecoveryRequestDetail, RecoveryStatus } from '@/api/types';
import { useAuth } from '@/auth/useAuth';
import { env } from '@/config/env';
import { ChallengeChecks } from '@/components/documents/ChallengeChecks';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DescriptionList } from '@/components/ui/DescriptionList';
import { Field, Select, TextArea, TextInput } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { Timeline } from '@/components/ui/Timeline';
import { useToast } from '@/components/ui/Toast';
import { FoundDocumentDrawer } from '@/features/found-documents/FoundDocumentDrawer';
import { formatDate, formatDateTime } from '@/lib/format';
import { CUSTODY_LABELS, DOCUMENT_TYPE_LABELS, IDENTITY_CHECKS, RECOVERY_STATUS } from '@/lib/labels';

const CLOSED: RecoveryStatus[] = ['COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED'];

export function RecoveryDetailPage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [openFound, setOpenFound] = useState(false);
  const detail = useQuery({ queryKey: qk.recovery.detail(id), queryFn: () => recoveryApi.get(id) });

  const act = useMutation({
    mutationFn: (action: RecoveryAction) => recoveryApi.act(id, action),
    onSuccess: (updated, action) => {
      queryClient.setQueryData(qk.recovery.detail(id), updated);
      void queryClient.invalidateQueries({ queryKey: qk.recovery.all });
      void queryClient.invalidateQueries({ queryKey: qk.found.all });
      void queryClient.invalidateQueries({ queryKey: qk.dashboard });
      const messages: Record<RecoveryAction['action'], string> = {
        START_REVIEW: 'Review started.',
        REQUEST_INFO: 'The owner has been asked for more information.',
        APPROVE: updated.status === 'APPROVED' ? 'Approved. The owner receives the pickup code by SMS.' : 'Your approval is recorded. A second reviewer must also approve.',
        REJECT: 'Request rejected.',
        CONFIRM_CUSTODY: 'Document marked as received at your collection point.',
        COMPLETE_HANDOVER: 'Handover complete. The case is closed.',
      };
      toast.show(messages[action.action]);
    },
  });

  if (detail.error) return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  if (!detail.data) return <LoadingState />;
  const r = detail.data;
  const actionError = act.error instanceof ApiError ? act.error.message : act.error ? 'The action failed. Please try again.' : null;

  return (
    <>
      <PageHeader
        title={<>Recovery <span className="mono">{r.referenceCode}</span></>}
        description={`Requested ${formatDateTime(r.createdAt)}`}
        back={{ to: '/recovery', label: 'Recovery tracking' }}
        actions={<StatusBadge status={r.status} map={RECOVERY_STATUS} />}
      />
      {actionError && <Alert tone="critical" title="Action not completed">{actionError}</Alert>}

      <div className="grid grid--2-1">
        <div className="stack">
          <Card title="Ownership check" subtitle="The owner's answers are compared with the found document. They are stored as one-way hashes, never as plain text.">
            <ChallengeChecks checks={r.checks} />
            <DescriptionList items={[
              { label: 'Requester', value: r.requesterNameMasked },
              { label: 'Police loss certificate', value: r.policeCertificateRef ? <span className="mono">{r.policeCertificateRef}</span> : 'Not provided' },
              { label: 'Approvals', value: `${r.approvals.length} of ${r.approvalsRequired}${r.approvals.length ? ` (${r.approvals.map((a) => a.staffNumber).join(', ')})` : ''}` },
              { label: 'Decision reason', value: r.decisionReason },
            ]} />
            {r.infoRequestNote && <Alert tone="warning" title="Information requested from the owner">{r.infoRequestNote}</Alert>}
          </Card>

          <Card title="Document" actions={<Button size="sm" variant="ghost" icon="document" onClick={() => setOpenFound(true)}>Open document</Button>}>
            <DescriptionList items={[
              { label: 'Found document', value: <span className="mono">{r.foundReference}</span> },
              { label: 'Type', value: DOCUMENT_TYPE_LABELS[r.documentType] },
              { label: 'Number', value: <span className="mono">{r.docNumberMasked ?? '—'}</span> },
              { label: 'Custody', value: CUSTODY_LABELS[r.custody] },
              { label: 'Handover point', value: r.handoverPointName },
              { label: 'Pickup code expires', value: r.pickupCodeExpiresAt ? formatDate(r.pickupCodeExpiresAt) : null },
              { label: 'Handed over', value: r.handedOverAt ? formatDateTime(r.handedOverAt) : null },
              { label: 'Identity check', value: r.identityCheck ? IDENTITY_CHECKS[r.identityCheck] : null },
            ]} />
          </Card>

          <Card title="History"><Timeline events={r.timeline} /></Card>
        </div>

        <div className="stack">
          {can('recovery:decide') && <ReviewerActions r={r} busy={act.isPending} onAct={(a) => act.mutate(a)} />}
          {(can('custody:receive') || can('handover:complete')) && <HandoverActions r={r} busy={act.isPending} onAct={(a) => act.mutate(a)} />}
          {CLOSED.includes(r.status) ? (
            <Card title="Case closed">
              <p className="muted">{r.status === 'COMPLETED' ? 'The document was handed back to its owner. Images and personal details are purged on the retention schedule.' : 'No further action is possible on this request.'}</p>
            </Card>
          ) : !can('recovery:decide') && !can('handover:complete') && (
            <Card title="Read-only"><p className="muted">Your role can follow recovery requests but not act on them.</p></Card>
          )}
        </div>
      </div>
      <FoundDocumentDrawer id={openFound ? r.foundDocumentId : null} onClose={() => setOpenFound(false)} />
    </>
  );
}

function ReviewerActions({ r, busy, onAct }: { r: RecoveryRequestDetail; busy: boolean; onAct: (a: RecoveryAction) => void }) {
  const points = useQuery({ queryKey: qk.collectionPoints, queryFn: referenceApi.collectionPoints, staleTime: Infinity });
  const [dialog, setDialog] = useState<'approve' | 'reject' | 'info' | null>(null);
  const [text, setText] = useState('');
  const [pointId, setPointId] = useState(r.handoverPointId ?? '');
  const close = () => { setDialog(null); setText(''); };

  if (r.status === 'SUBMITTED' || r.status === 'INFO_REQUESTED') {
    return (
      <Card title="Decision">
        <p className="muted">{r.status === 'SUBMITTED' ? 'Start the review to approve, reject or ask for more information.' : 'Resume the review once the owner has replied.'}</p>
        <Button icon="shield" loading={busy} onClick={() => onAct({ action: 'START_REVIEW' })}>{r.status === 'SUBMITTED' ? 'Start review' : 'Resume review'}</Button>
      </Card>
    );
  }
  if (r.status !== 'UNDER_REVIEW') return null;

  const valid = text.trim().length >= 10 && (dialog !== 'approve' || Boolean(pointId));
  return (
    <Card title="Decision" subtitle={r.approvalsRequired > 1 ? `${r.documentType === 'PASSPORT' ? 'Passports' : 'This type'} need ${r.approvalsRequired} approvals from different reviewers.` : undefined}>
      <div className="stack stack--tight">
        <Button icon="check" onClick={() => { setDialog('approve'); setText('Document number and date of birth match the challenge answers.'); }}>Approve</Button>
        <Button variant="secondary" icon="info" onClick={() => setDialog('info')}>Request more information</Button>
        <Button variant="danger" icon="x" onClick={() => setDialog('reject')}>Reject</Button>
      </div>
      <p className="muted small">You cannot decide a request for a document you published yourself (four-eyes rule).</p>
      <Modal
        open={dialog !== null}
        onClose={close}
        title={dialog === 'approve' ? 'Approve recovery' : dialog === 'reject' ? 'Reject recovery' : 'Request more information'}
        footer={
          <>
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button variant={dialog === 'reject' ? 'danger' : 'primary'} disabled={!valid} loading={busy}
              onClick={() => {
                if (dialog === 'approve') onAct({ action: 'APPROVE', handoverPointId: pointId, reason: text.trim() });
                if (dialog === 'reject') onAct({ action: 'REJECT', reason: text.trim() });
                if (dialog === 'info') onAct({ action: 'REQUEST_INFO', note: text.trim() });
                close();
              }}>
              Confirm
            </Button>
          </>
        }
      >
        <div className="stack">
          {dialog === 'approve' && (
            <Field label="Handover collection point" required hint="Where the owner will collect the document.">
              {(p) => <Select {...p} value={pointId} placeholder="Choose…" onChange={(e) => setPointId(e.target.value)}
                options={(points.data ?? []).map((x) => ({ value: x.id, label: x.name }))} />}
            </Field>
          )}
          <Field label={dialog === 'info' ? 'Message to the owner' : 'Reason'} required
            hint={dialog === 'info' ? 'Sent to the owner. At least 10 characters.' : 'Recorded on the case. At least 10 characters.'}>
            {(p) => <TextArea {...p} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />}
          </Field>
        </div>
      </Modal>
    </Card>
  );
}

function HandoverActions({ r, busy, onAct }: { r: RecoveryRequestDetail; busy: boolean; onAct: (a: RecoveryAction) => void }) {
  const { can } = useAuth();
  const [code, setCode] = useState('');
  const [check, setCheck] = useState<IdentityCheck | ''>('');
  const [confirmed, setConfirmed] = useState(false);

  if (r.status !== 'APPROVED') return null;

  if (r.custody === 'WITH_FINDER') {
    return (
      <Card title="Waiting for the document" subtitle="The finder still holds it and has been asked to bring it here.">
        {can('custody:receive') && (
          <Button icon="check" loading={busy} onClick={() => onAct({ action: 'CONFIRM_CUSTODY' })}>Confirm document received</Button>
        )}
      </Card>
    );
  }

  const locked = r.pickupFailedAttempts >= 5;
  return (
    <Card title="Hand over to the owner" subtitle="Ask for the 6-digit code the owner received by SMS, then check their identity in person.">
      {env.useMockApi && r.demoPickupCode && (
        <Alert tone="info" title="Demo only">The owner's pickup code is <strong className="mono">{r.demoPickupCode}</strong>. The real system never shows it to staff.</Alert>
      )}
      {locked ? (
        <Alert tone="critical" title="Pickup locked">Too many wrong codes. A reviewer must re-issue the code.</Alert>
      ) : (
        <form className="stack" onSubmit={(e) => {
          e.preventDefault();
          onAct({ action: 'COMPLETE_HANDOVER', pickupCode: code, identityCheck: check as IdentityCheck });
          setCode('');
        }}>
          <Field label="Pickup code" required hint={r.pickupFailedAttempts ? `${5 - r.pickupFailedAttempts} attempts left` : '6 digits'}>
            {(p) => <TextInput {...p} inputMode="numeric" autoComplete="off" maxLength={6} className="input input--code" value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />}
          </Field>
          <fieldset className="radio-group">
            <legend className="field__label">Identity check <span className="field__required" aria-hidden="true">*</span></legend>
            {(Object.keys(IDENTITY_CHECKS) as IdentityCheck[]).map((k) => (
              <label key={k} className="radio">
                <input type="radio" name="identity" value={k} checked={check === k} onChange={() => setCheck(k)} />
                <span>{IDENTITY_CHECKS[k]}</span>
              </label>
            ))}
          </fieldset>
          <label className="checkbox">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span>I have seen the owner in person and I am handing the document over now.</span>
          </label>
          <Button type="submit" icon="handover" loading={busy} disabled={code.length !== 6 || !check || !confirmed}>Complete handover</Button>
        </form>
      )}
    </Card>
  );
}
