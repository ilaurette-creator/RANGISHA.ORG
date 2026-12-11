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
import { addDays, todayKigali } from '@/lib/format';
import { useI18n } from '@/i18n/I18nProvider';
import { districtName, docType } from '@/lib/reference';
import {
  dateOfBirthError, documentNumberError, freeTextError, holderNameError, normaliseDocumentNumber, pastDateError,
} from '@/lib/validation';
import { PageBand } from '@/features/shared/PageBand';
import { DistrictSelect, DocTypeChoices, DocumentDetails, type DetailsValue } from '@/features/shared/DocumentFields';
import { PhotoSlot } from './PhotoPicker';

interface Form extends DetailsValue {
  documentType: DocumentTypeCode | ''; foundOn: string; districtId: number | ''; whereFound: string; collectionPointId: string;
}

export function ReportFoundPage() {
  const { t, formatDate, problem, errorText } = useI18n();
  const F = t.found;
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
    if (s === 0 && !form.documentType) e.documentType = 'DOC_TYPE_REQUIRED';
    if (s === 1 && form.documentType) {
      e.holderName = holderNameError(form.holderName);
      e.documentNumber = documentNumberError(form.documentType, form.documentNumber);
      e.dateOfBirth = dateOfBirthError(form.dateOfBirth);
    }
    if (s === 2) {
      e.foundOn = pastDateError(form.foundOn, 90);
      e.districtId = form.districtId ? undefined : 'DISTRICT_REQUIRED';
      e.whereFound = freeTextError(form.whereFound, 200);
    }
    if (s === 3) e.front = front ? undefined : 'PHOTO_FRONT_REQUIRED';
    if (s === 4) e.collectionPointId = form.collectionPointId ? undefined : 'POINT_REQUIRED';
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
      setSending(F.saving);
      const created = await api.createFoundSubmission({
        documentType: form.documentType as DocumentTypeCode, documentNumber: form.documentNumber || undefined,
        holderName: form.holderName.trim(), dateOfBirth: form.dateOfBirth || undefined, foundOn: form.foundOn,
        districtId: form.districtId as number, whereFound: form.whereFound.trim() || undefined, collectionPointId: form.collectionPointId,
      });
      setSending(F.uploadingFront);
      await api.uploadImage(created.id, 'FRONT', front!);
      if (back) { setSending(F.uploadingBack); await api.uploadImage(created.id, 'BACK', back); }
      await qc.invalidateQueries({ queryKey: ['me'] });
      setDone({ ...created, photos: { front: true, back: !!back } });
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      setFailure(errorText(e));
    } finally { setSending(null); }
  }

  if (done) return <FoundSuccess sub={done} />;
  const info = form.documentType ? docType(form.documentType) : null;
  const point = choosable.find((p) => p.id === form.collectionPointId) ?? allPoints.data?.find((p) => p.id === form.collectionPointId);

  return (
    <>
      <PageBand eyebrow={F.eyebrow} title={F.title} art={<HandoverArt />} lead={F.lead} />
      <div className="container page layout-aside">
        <div className="card card--pad">
          <Stepper steps={F.steps} current={step} />
          <div key={step} className="form-panel step-enter">
            {step === 0 && <DocTypeChoices value={form.documentType} onChange={(documentType) => set({ documentType })} error={errors.documentType} />}

            {step === 1 && form.documentType && (
              <>
                <h2 className="form-title">{F.detailsTitle}</h2>
                <DocumentDetails mode="found" type={form.documentType} value={form} onChange={set} errors={errors} />
              </>
            )}

            {step === 2 && (
              <>
                <h2 className="form-title">{F.whereTitle}</h2>
                <Field label={F.date} error={errors.foundOn}>
                  <input className="input" type="date" max={today} min={addDays(today, -90)} value={form.foundOn} onChange={(e) => set({ foundOn: e.target.value })} />
                </Field>
                <DistrictSelect label={F.district} value={form.districtId} error={errors.districtId}
                                onChange={(districtId) => set({ districtId, collectionPointId: '' })} />
                <Field label={F.where} optional error={errors.whereFound} hint={F.whereHint}>
                  <input className="input" maxLength={200} value={form.whereFound} onChange={(e) => set({ whereFound: e.target.value })} />
                </Field>
              </>
            )}

            {step === 3 && (
              <>
                <h2 className="form-title">{F.photosTitle}</h2>
                <p className="muted">{F.photosHint}</p>
                <div className="photos">
                  <PhotoSlot label={t.photo.front} required file={front} onChange={(f, err) => { setFront(f); setErrors(err ? { front: err } : {}); }} />
                  <PhotoSlot label={t.photo.back} file={back} onChange={(f, err) => { setBack(f); setErrors(err ? { back: err } : {}); }} />
                </div>
                {(errors.front || errors.back) && <p className="field__error" role="alert">{problem(errors.front ?? errors.back)}</p>}
                <Alert tone="info" title={F.photosPrivateTitle}>{F.photosPrivate}</Alert>
              </>
            )}

            {step === 4 && info && (
              <>
                <h2 className="form-title">{F.handInTitle}</h2>
                <p className="muted">{F.handInHint(form.districtId ? districtName(form.districtId as number) : null)}</p>
                <fieldset>
                  <legend className="sr-only">{F.pointLegend}</legend>
                  <div className="point-choices">
                    {choosable.map((p) => (
                      <label key={p.id} className="choice choice--row">
                        <input type="radio" name="cp" value={p.id} checked={form.collectionPointId === p.id} onChange={() => set({ collectionPointId: p.id })} />
                        <span className="choice__icon"><Icon name={p.type === 'POLICE_STATION' ? 'building' : 'landmark'} /></span>
                        <span><strong>{p.name}</strong><span className="small muted"> · {p.address} · {p.hours}</span></span>
                      </label>
                    ))}
                  </div>
                  {!points.data?.length && points.isFetched && <p className="small muted" style={{ marginTop: 8 }}>{F.noPointInDistrict}</p>}
                </fieldset>
                {errors.collectionPointId && <p className="field__error" role="alert">{problem(errors.collectionPointId)}</p>}

                <dl className="review">
                  <dt>{F.review.document}</dt><dd>{t.docs[info.code].name}</dd>
                  <dt>{F.review.name}</dt><dd>{form.holderName}</dd>
                  <dt>{t.docs[info.code].numberLabel}</dt><dd className="mono">{form.documentNumber ? `•••• ${normaliseDocumentNumber(form.documentNumber).slice(-4)}` : t.common.notGiven}</dd>
                  <dt>{F.review.found}</dt><dd>{formatDate(form.foundOn)}, {districtName(form.districtId as number)}</dd>
                  <dt>{F.review.photos}</dt><dd>{F.photosValue(!!back)}</dd>
                  {point && <><dt>{F.review.handIn}</dt><dd>{point.name}</dd></>}
                </dl>
                {failure && <Alert tone="bad">{failure}</Alert>}
                {sending && <div className="loading" role="status"><span className="spinner" />{sending}</div>}
              </>
            )}

            <div className={`form-actions${step === 0 ? ' form-actions--end' : ''}`}>
              {step > 0 && <Button variant="outline" onClick={prev} disabled={!!sending}>{t.common.back}</Button>}
              {step < 4
                ? <Button variant="green" onClick={next} arrow>{t.common.continue}</Button>
                : <Button variant="green" loading={!!sending} onClick={send}>{F.send}</Button>}
            </div>
          </div>
        </div>
        <aside className="aside-sticky">
          <div className="card card--pad tip tip--green">
            <h3>{F.tip1Title}</h3>
            <p className="small">{F.tip1}</p>
          </div>
          <div className="card card--pad tip">
            <h3>{F.tip2Title}</h3>
            <p className="small">{F.tip2}</p>
          </div>
        </aside>
      </div>
    </>
  );
}

function FoundSuccess({ sub }: { sub: FoundSubmissionSummary }) {
  const { t } = useI18n();
  const F = t.found;
  return (
    <div className="container page narrow center success">
      <SuccessMark />
      <h1 className="page-title">{F.successTitle}</h1>
      <p className="lead">{F.successLead(<span className="ref">{sub.reference}</span>)}</p>
      <div className="card card--pad handin">
        <span className="choice__icon"><Icon name="building" /></span>
        <div>
          <strong>{sub.collectionPoint.name}</strong>
          <p className="small muted">{sub.collectionPoint.address} · {sub.collectionPoint.hours}</p>
        </div>
      </div>
      <ul className="success__list">
        {F.success.map((line) => <li key={line}>{line}</li>)}
      </ul>
      <div className="hero__ctas" style={{ justifyContent: 'center' }}>
        <ButtonLink to="/my" variant="green" arrow>{F.seeSubmissions}</ButtonLink>
        <ButtonLink to="/" variant="outline">{t.common.backHome}</ButtonLink>
      </div>
    </div>
  );
}
