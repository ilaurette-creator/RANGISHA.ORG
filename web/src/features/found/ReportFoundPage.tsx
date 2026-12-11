import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { api } from '@/api/endpoints';
import type { DocumentTypeCode, FoundSubmissionSummary } from '@/api/types';
import { Alert } from '@/components/ui/Alert';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Stepper } from '@/components/ui/Stepper';
import { HandoverArt, SuccessMark } from '@/illustrations/SmallArt';
import { addDays, formatDate, todayKigali } from '@/lib/format';
import { districtName, docType } from '@/lib/reference';
import {
  dateOfBirthError, documentNumberError, freeTextError, holderNameError, normaliseDocumentNumber, pastDateError,
} from '@/lib/validation';
import { PageBand } from '@/features/shared/PageBand';
import { DistrictSelect, DocTypeChoices, DocumentDetails, type DetailsValue } from '@/features/shared/DocumentFields';
import { PhotoSlot } from './PhotoPicker';

const STEPS = ['Document', 'Details', 'Where', 'Photos', 'Hand in'];

interface Form extends DetailsValue {
  documentType: DocumentTypeCode | ''; foundOn: string; districtId: number | ''; whereFound: string; collectionPointId: string;
}

export function ReportFoundPage() {
  const today = todayKigali();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>({ documentType: '', documentNumber: '', holderName: '', dateOfBirth: '', foundOn: today, districtId: '', whereFound: '', collectionPointId: '' });
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<FoundSubmissionSummary | null>(null);
  const set = (v: Partial<Form>) => setForm((f) => ({ ...f, ...v }));

  const points = useQuery({ queryKey: ['points', form.districtId || 0], queryFn: () => api.collectionPoints(form.districtId || undefined), enabled: step >= 2 });
  const allPoints = useQuery({ queryKey: ['points', 0], queryFn: () => api.collectionPoints(), enabled: step >= 2 });
  const choosable = points.data?.length ? points.data : allPoints.data ?? [];

  function validate(s: number) {
    const e: Record<string, string | undefined> = {};
    if (s === 0 && !form.documentType) e.documentType = 'Choose the type of document.';
    if (s === 1 && form.documentType) {
      e.holderName = holderNameError(form.holderName);
      e.documentNumber = documentNumberError(form.documentType, form.documentNumber);
      e.dateOfBirth = dateOfBirthError(form.dateOfBirth);
    }
    if (s === 2) {
      e.foundOn = pastDateError(form.foundOn, 'the date you found it', 90);
      e.districtId = form.districtId ? undefined : 'Choose the district where you found it.';
      e.whereFound = freeTextError(form.whereFound, 200);
    }
    if (s === 3) e.front = front ? undefined : 'A photo of the front is needed so a reviewer can check the document.';
    if (s === 4) e.collectionPointId = form.collectionPointId ? undefined : 'Choose where you will hand it in.';
    const clean = Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as Record<string, string>;
    setErrors(clean);
    return !Object.keys(clean).length;
  }
  const next = () => { if (validate(step)) setStep((s) => s + 1); };
  const prev = () => { setErrors({}); setStep((s) => s - 1); };

  async function send() {
    if (!validate(4)) return;
    setFailure(null);
    try {
      setSending('Saving your report…');
      const created = await api.createFoundSubmission({
        documentType: form.documentType as DocumentTypeCode, documentNumber: form.documentNumber || undefined,
        holderName: form.holderName.trim(), dateOfBirth: form.dateOfBirth || undefined, foundOn: form.foundOn,
        districtId: form.districtId as number, whereFound: form.whereFound.trim() || undefined, collectionPointId: form.collectionPointId,
      });
      setSending('Uploading the front photo securely…');
      await api.uploadImage(created.id, 'FRONT', front!);
      if (back) { setSending('Uploading the back photo securely…'); await api.uploadImage(created.id, 'BACK', back); }
      await qc.invalidateQueries({ queryKey: ['me'] });
      setDone({ ...created, photos: { front: true, back: !!back } });
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      setFailure(e instanceof Error ? e.message : 'Something went wrong.');
    } finally { setSending(null); }
  }

  if (done) return <FoundSuccess sub={done} />;
  const info = form.documentType ? docType(form.documentType) : null;
  const point = choosable.find((p) => p.id === form.collectionPointId) ?? allPoints.data?.find((p) => p.id === form.collectionPointId);

  return (
    <>
      <PageBand eyebrow="I found a document" title="Hand in a found document" art={<HandoverArt />}
                lead="Thank you for helping. Tell us about the document, add two photos, and hand it in at a collection point near you." />
      <div className="container page layout-aside">
        <div className="card card--pad">
          <Stepper steps={STEPS} current={step} />
          <div key={step} className="form-panel step-enter">
            {step === 0 && <DocTypeChoices value={form.documentType} onChange={(documentType) => set({ documentType })} error={errors.documentType} />}

            {step === 1 && form.documentType && (
              <>
                <h2 className="form-title">What does the document say?</h2>
                <DocumentDetails mode="found" type={form.documentType} value={form} onChange={set} errors={errors} />
              </>
            )}

            {step === 2 && (
              <>
                <h2 className="form-title">Where and when did you find it?</h2>
                <Field label="Date found" error={errors.foundOn}>
                  <input className="input" type="date" max={today} min={addDays(today, -90)} value={form.foundOn} onChange={(e) => set({ foundOn: e.target.value })} />
                </Field>
                <DistrictSelect label="District" value={form.districtId} error={errors.districtId}
                                onChange={(districtId) => set({ districtId, collectionPointId: '' })} />
                <Field label="Where exactly?" optional error={errors.whereFound} hint="For example: “on a bench at the Kimironko bus park”. No numbers, please.">
                  <input className="input" maxLength={200} value={form.whereFound} onChange={(e) => set({ whereFound: e.target.value })} />
                </Field>
              </>
            )}

            {step === 3 && (
              <>
                <h2 className="form-title">Photos of the document</h2>
                <p className="muted">Lay it flat in good light. Make sure all the text is readable and nothing is covered.</p>
                <div className="photos">
                  <PhotoSlot label="Front" required file={front} onChange={(f, err) => { setFront(f); setErrors(err ? { front: err } : {}); }} />
                  <PhotoSlot label="Back" file={back} onChange={(f, err) => { setBack(f); setErrors(err ? { back: err } : {}); }} />
                </div>
                {(errors.front || errors.back) && <p className="field__error" role="alert">{errors.front ?? errors.back}</p>}
                <Alert tone="info" title="Your photos stay private">
                  They are checked for viruses, cleaned of hidden data such as GPS location, and stored in Rwanda. Only trained reviewers can open them.
                </Alert>
              </>
            )}

            {step === 4 && info && (
              <>
                <h2 className="form-title">Where will you hand it in?</h2>
                <p className="muted">Choose a partner police station or sector office{form.districtId ? ` in or near ${districtName(form.districtId as number)}` : ''}.</p>
                <fieldset>
                  <legend className="sr-only">Collection point</legend>
                  <div className="point-choices">
                    {choosable.map((p) => (
                      <label key={p.id} className="choice choice--row">
                        <input type="radio" name="cp" value={p.id} checked={form.collectionPointId === p.id} onChange={() => set({ collectionPointId: p.id })} />
                        <span className="choice__icon"><Icon name={p.type === 'POLICE_STATION' ? 'building' : 'landmark'} /></span>
                        <span><strong>{p.name}</strong><span className="small muted"> · {p.address} · {p.hours}</span></span>
                      </label>
                    ))}
                  </div>
                  {!points.data?.length && points.isFetched && <p className="small muted" style={{ marginTop: 8 }}>No collection point in this district yet, so here are all of them.</p>}
                </fieldset>
                {errors.collectionPointId && <p className="field__error" role="alert">{errors.collectionPointId}</p>}

                <dl className="review">
                  <dt>Document</dt><dd>{info.name}</dd>
                  <dt>Name on it</dt><dd>{form.holderName}</dd>
                  <dt>{info.numberLabel}</dt><dd className="mono">{form.documentNumber ? `•••• ${normaliseDocumentNumber(form.documentNumber).slice(-4)}` : 'Not given'}</dd>
                  <dt>Found</dt><dd>{formatDate(form.foundOn)}, {districtName(form.districtId as number)}</dd>
                  <dt>Photos</dt><dd>Front{back ? ' and back' : ''}</dd>
                  {point && <><dt>Hand in at</dt><dd>{point.name}</dd></>}
                </dl>
                {failure && <Alert tone="bad">{failure}</Alert>}
                {sending && <div className="loading" role="status"><span className="spinner" />{sending}</div>}
              </>
            )}

            <div className={`form-actions${step === 0 ? ' form-actions--end' : ''}`}>
              {step > 0 && <Button variant="outline" onClick={prev} disabled={!!sending}>Back</Button>}
              {step < 4
                ? <Button variant="green" onClick={next} arrow>Continue</Button>
                : <Button variant="green" loading={!!sending} onClick={send}>Send and get my reference</Button>}
            </div>
          </div>
        </div>
        <aside className="aside-sticky">
          <div className="card card--pad tip tip--green">
            <h3>Keep the document safe</h3>
            <p className="small">Don&apos;t post photos of it on social media, and don&apos;t give it to someone who says it is theirs. Hand it in so the owner can prove it.</p>
          </div>
          <div className="card card--pad tip">
            <h3>No rewards, no fees</h3>
            <p className="small">Rangisha never asks finders or owners for money. Thank you for doing the right thing.</p>
          </div>
        </aside>
      </div>
    </>
  );
}

function FoundSuccess({ sub }: { sub: FoundSubmissionSummary }) {
  return (
    <div className="container page narrow center success">
      <SuccessMark />
      <h1 className="page-title">Thank you! One last step</h1>
      <p className="lead">Your reference is <span className="ref">{sub.reference}</span>. Please hand the document in at:</p>
      <div className="card card--pad handin">
        <span className="choice__icon"><Icon name="building" /></span>
        <div>
          <strong>{sub.collectionPoint.name}</strong>
          <p className="small muted">{sub.collectionPoint.address} · {sub.collectionPoint.hours}</p>
        </div>
      </div>
      <ul className="success__list">
        <li>Show your reference so they can log it in safe custody.</li>
        <li>A reviewer will check your photos, usually within a day.</li>
        <li>We will text you when the owner gets it back.</li>
      </ul>
      <div className="hero__ctas" style={{ justifyContent: 'center' }}>
        <ButtonLink to="/my" variant="green" arrow>See my submissions</ButtonLink>
        <ButtonLink to="/" variant="outline">Back to home</ButtonLink>
      </div>
    </div>
  );
}
