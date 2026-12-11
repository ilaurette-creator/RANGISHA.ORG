import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { api } from '@/api/endpoints';
import type { LostReportSummary } from '@/api/types';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { docType } from '@/lib/reference';
import { dateOfBirthError, freeTextError } from '@/lib/validation';

/** The owner answers questions only they should know. A reviewer checks the answers against the document. */
export function RecoveryForm({ report, onCancel }: { report: LostReportSummary; onCancel: () => void }) {
  const info = docType(report.documentType);
  const qc = useQueryClient();
  const [dob, setDob] = useState('');
  const [last4, setLast4] = useState('');
  const [detail, setDetail] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () => api.createRecoveryRequest({
      lostReportId: report.id, matchId: report.match!.matchId,
      answers: { dateOfBirth: dob || undefined, numberLast4: last4 || undefined, distinguishingDetail: detail.trim() || undefined },
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }),
    onError: (e) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); },
  });

  function submit() {
    const e: Record<string, string | undefined> = {
      dateOfBirth: info.hasDob ? (dob ? dateOfBirthError(dob) : 'Enter the date of birth on the document.') : undefined,
      numberLast4: last4 && !/^[A-Za-z0-9]{4}$/.test(last4) ? 'Type exactly 4 characters.' : undefined,
      distinguishingDetail: freeTextError(detail, 200),
    };
    const clean = Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as Record<string, string>;
    setErrors(clean);
    if (!Object.keys(clean).length) m.mutate();
  }

  return (
    <div className="recovery-form step-enter">
      <h4>Prove it is yours</h4>
      <p className="small muted">A reviewer compares your answers with the document. Wrong answers are recorded, so please answer carefully.</p>
      <div className="grid-2">
        {info.hasDob && (
          <Field label="Date of birth on the document" error={errors.dateOfBirth}>
            <input className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </Field>
        )}
        <Field label="Last 4 characters of the number" optional error={errors.numberLast4}>
          <input className="input mono" maxLength={4} autoComplete="off" value={last4} onChange={(e) => setLast4(e.target.value.toUpperCase())} />
        </Field>
      </div>
      <Field label="Something only the owner would know" optional error={errors.distinguishingDetail}
             hint="For example: the place of issue, a mark on the card, or what was in the same wallet.">
        <textarea className="textarea" maxLength={200} value={detail} onChange={(e) => setDetail(e.target.value)} />
      </Field>
      {m.error && !Object.keys(errors).length && <Alert tone="bad">{m.error.message}</Alert>}
      <div className="form-actions">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button loading={m.isPending} onClick={submit}>Send my request</Button>
      </div>
    </div>
  );
}
