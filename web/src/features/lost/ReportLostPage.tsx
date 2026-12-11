import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { api } from '@/api/endpoints';
import type { DocumentTypeCode, LostReportInput, LostReportSummary } from '@/api/types';
import { Alert } from '@/components/ui/Alert';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Stepper } from '@/components/ui/Stepper';
import { SearchArt, SuccessMark } from '@/illustrations/SmallArt';
import { addDays, formatDate, formatRange, todayKigali } from '@/lib/format';
import { districtName, docType } from '@/lib/reference';
import {
  dateOfBirthError, documentNumberError, freeTextError, holderNameError, normaliseDocumentNumber, pastDateError,
} from '@/lib/validation';
import { PageBand } from '@/features/shared/PageBand';
import { DistrictSelect, DocTypeChoices, DocumentDetails, type DetailsValue } from '@/features/shared/DocumentFields';

const STEPS = ['Document', 'Details', 'When and where', 'Check and send'];

interface Form extends DetailsValue { documentType: DocumentTypeCode | ''; lostFrom: string; lostTo: string; districtId: number | ''; circumstances: string }

export function ReportLostPage() {
  const today = todayKigali();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>({ documentType: '', documentNumber: '', holderName: '', dateOfBirth: '', lostFrom: addDays(today, -1), lostTo: today, districtId: '', circumstances: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const qc = useQueryClient();
  const set = (v: Partial<Form>) => setForm((f) => ({ ...f, ...v }));

  const submit = useMutation({
    mutationFn: (body: LostReportInput) => api.createLostReport(body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }),
    onError: (e) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); },
  });

  function validate(s: number): boolean {
    const e: Record<string, string | undefined> = {};
    if (s === 0 && !form.documentType) e.documentType = 'Choose the type of document.';
    if (s === 1 && form.documentType) {
      e.holderName = holderNameError(form.holderName);
      e.documentNumber = documentNumberError(form.documentType, form.documentNumber);
      e.dateOfBirth = dateOfBirthError(form.dateOfBirth);
    }
    if (s === 2) {
      e.lostFrom = pastDateError(form.lostFrom, 'the first possible date');
      e.lostTo = pastDateError(form.lostTo, 'the last possible date') ?? (form.lostTo < form.lostFrom ? 'This must be on or after the first date.' : undefined);
      e.circumstances = freeTextError(form.circumstances, 300);
    }
    const clean = Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as Record<string, string>;
    setErrors(clean);
    return Object.keys(clean).length === 0;
  }
  const next = () => { if (validate(step)) setStep((s) => s + 1); };
  const back = () => { setErrors({}); setStep((s) => s - 1); };

  if (submit.data) return <LostSuccess report={submit.data} />;

  const info = form.documentType ? docType(form.documentType) : null;
  return (
    <>
      <PageBand eyebrow="I lost a document" title="Report a lost document" art={<SearchArt />}
                lead="Tell us what you lost. We compare it in private with every document handed in, and text you when a reviewer confirms a possible match." />
      <div className="container page layout-aside">
        <div className="card card--pad">
          <Stepper steps={STEPS} current={step} />
          <div key={step} className="form-panel step-enter">
            {step === 0 && <DocTypeChoices value={form.documentType} onChange={(documentType) => set({ documentType })} error={errors.documentType} />}

            {step === 1 && form.documentType && (
              <>
                <h2 className="form-title">About the document</h2>
                <DocumentDetails mode="lost" type={form.documentType} value={form} onChange={set} errors={errors} />
              </>
            )}

            {step === 2 && (
              <>
                <h2 className="form-title">When and where did you lose it?</h2>
                <p className="muted">Not sure of the exact day? Give the range of days when it could have happened.</p>
                <div className="grid-2">
                  <Field label="From" error={errors.lostFrom}><input className="input" type="date" max={today} value={form.lostFrom} onChange={(e) => set({ lostFrom: e.target.value })} /></Field>
                  <Field label="To" error={errors.lostTo}><input className="input" type="date" max={today} value={form.lostTo} onChange={(e) => set({ lostTo: e.target.value })} /></Field>
                </div>
                <DistrictSelect label="District" optional value={form.districtId} onChange={(districtId) => set({ districtId })}
                                hint="Where you think you lost it. Leave it if you are not sure." />
                <Field label="Anything that could help?" optional error={errors.circumstances} hint="For example: “in a moto between Nyabugogo and Kimironko”. Please don’t type any numbers here.">
                  <textarea className="textarea" maxLength={300} value={form.circumstances} onChange={(e) => set({ circumstances: e.target.value })} />
                </Field>
              </>
            )}

            {step === 3 && info && (
              <>
                <h2 className="form-title">Check and send</h2>
                <dl className="review">
                  <dt>Document</dt><dd>{info.name}</dd>
                  <dt>Name on it</dt><dd>{form.holderName}</dd>
                  <dt>{info.numberLabel}</dt><dd className="mono">{form.documentNumber ? `•••• ${normaliseDocumentNumber(form.documentNumber).slice(-4)}` : 'Not given'}</dd>
                  {info.hasDob && <><dt>Date of birth</dt><dd>{form.dateOfBirth ? formatDate(form.dateOfBirth) : 'Not given'}</dd></>}
                  <dt>Lost</dt><dd>{formatRange(form.lostFrom, form.lostTo)}</dd>
                  <dt>District</dt><dd>{form.districtId ? districtName(form.districtId) : 'Not sure'}</dd>
                </dl>
                {!form.documentNumber && !form.dateOfBirth && (
                  <Alert tone="warn" title="Matching works best with more detail">Adding the number or the date of birth makes it much easier to find your document. You can go back and add them.</Alert>
                )}
                <Alert tone="info">Your report stays active for 6 months. We will text you before it expires so you can renew it.</Alert>
                {submit.error && <Alert tone="bad">{submit.error.message}</Alert>}
              </>
            )}

            <div className={`form-actions${step === 0 ? ' form-actions--end' : ''}`}>
              {step > 0 && <Button variant="outline" onClick={back}>Back</Button>}
              {step < 3
                ? <Button onClick={next} arrow>Continue</Button>
                : <Button loading={submit.isPending} onClick={() => submit.mutate({
                    documentType: form.documentType as DocumentTypeCode,
                    documentNumber: form.documentNumber || undefined, holderName: form.holderName.trim(),
                    dateOfBirth: form.dateOfBirth || undefined, lostFrom: form.lostFrom, lostTo: form.lostTo,
                    districtId: form.districtId || undefined, circumstances: form.circumstances.trim() || undefined,
                  })}>Send my report</Button>}
            </div>
          </div>
        </div>
        <aside className="aside-sticky">
          <div className="card card--pad tip">
            <h3>Also tell the issuing office</h3>
            <p className="small">For a lost national ID, you can still apply for a replacement at your sector. If your document is found, we will let you know.</p>
          </div>
          <div className="card card--pad tip tip--green">
            <h3>Never pay for a return</h3>
            <p className="small">Rangisha is free. If someone asks for money to give back your document, refuse and tell the police.</p>
          </div>
        </aside>
      </div>
    </>
  );
}

function LostSuccess({ report }: { report: LostReportSummary }) {
  return (
    <div className="container page narrow center success">
      <SuccessMark />
      <h1 className="page-title">We are searching for it</h1>
      <p className="lead">Your report <span className="ref">{report.reference}</span> is active. We compare it with every document handed in, every day.</p>
      <ul className="success__list">
        <li>We will send you an SMS as soon as a reviewer confirms a possible match.</li>
        <li>No one else can see your report, not even finders.</li>
        <li>It stays active until {formatDate(report.expiresAt)}, and you can renew it.</li>
      </ul>
      <div className="hero__ctas" style={{ justifyContent: 'center' }}>
        <ButtonLink to="/my" arrow>See my reports</ButtonLink>
        <ButtonLink to="/" variant="outline">Back to home</ButtonLink>
      </div>
    </div>
  );
}
