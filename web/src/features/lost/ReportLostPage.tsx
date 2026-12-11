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
import { addDays, todayKigali } from '@/lib/format';
import { useI18n } from '@/i18n/I18nProvider';
import { districtName, docType } from '@/lib/reference';
import {
  dateOfBirthError, documentNumberError, freeTextError, holderNameError, normaliseDocumentNumber, pastDateError,
} from '@/lib/validation';
import { PageBand } from '@/features/shared/PageBand';
import { DistrictSelect, DocTypeChoices, DocumentDetails, type DetailsValue } from '@/features/shared/DocumentFields';

interface Form extends DetailsValue { documentType: DocumentTypeCode | ''; lostFrom: string; lostTo: string; districtId: number | ''; circumstances: string }

export function ReportLostPage() {
  const { t, formatDate, formatRange, errorText } = useI18n();
  const L = t.lost;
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
    if (s === 0 && !form.documentType) e.documentType = 'DOC_TYPE_REQUIRED';
    if (s === 1 && form.documentType) {
      e.holderName = holderNameError(form.holderName);
      e.documentNumber = documentNumberError(form.documentType, form.documentNumber);
      e.dateOfBirth = dateOfBirthError(form.dateOfBirth);
    }
    if (s === 2) {
      e.lostFrom = pastDateError(form.lostFrom);
      e.lostTo = pastDateError(form.lostTo) ?? (form.lostTo < form.lostFrom ? 'DATE_ORDER' : undefined);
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
      <PageBand eyebrow={L.eyebrow} title={L.title} art={<SearchArt />} lead={L.lead} />
      <div className="container page layout-aside">
        <div className="card card--pad">
          <Stepper steps={L.steps} current={step} />
          <div key={step} className="form-panel step-enter">
            {step === 0 && <DocTypeChoices value={form.documentType} onChange={(documentType) => set({ documentType })} error={errors.documentType} />}

            {step === 1 && form.documentType && (
              <>
                <h2 className="form-title">{L.aboutTitle}</h2>
                <DocumentDetails mode="lost" type={form.documentType} value={form} onChange={set} errors={errors} />
              </>
            )}

            {step === 2 && (
              <>
                <h2 className="form-title">{L.whenTitle}</h2>
                <p className="muted">{L.whenHint}</p>
                <div className="grid-2">
                  <Field label={L.from} error={errors.lostFrom}><input className="input" type="date" max={today} value={form.lostFrom} onChange={(e) => set({ lostFrom: e.target.value })} /></Field>
                  <Field label={L.to} error={errors.lostTo}><input className="input" type="date" max={today} value={form.lostTo} onChange={(e) => set({ lostTo: e.target.value })} /></Field>
                </div>
                <DistrictSelect label={L.district} optional value={form.districtId} onChange={(districtId) => set({ districtId })}
                                hint={L.districtHint} />
                <Field label={L.circumstances} optional error={errors.circumstances} hint={L.circumstancesHint}>
                  <textarea className="textarea" maxLength={300} value={form.circumstances} onChange={(e) => set({ circumstances: e.target.value })} />
                </Field>
              </>
            )}

            {step === 3 && info && (
              <>
                <h2 className="form-title">{L.checkTitle}</h2>
                <dl className="review">
                  <dt>{L.review.document}</dt><dd>{t.docs[info.code].name}</dd>
                  <dt>{L.review.name}</dt><dd>{form.holderName}</dd>
                  <dt>{t.docs[info.code].numberLabel}</dt><dd className="mono">{form.documentNumber ? `•••• ${normaliseDocumentNumber(form.documentNumber).slice(-4)}` : t.common.notGiven}</dd>
                  {info.hasDob && <><dt>{L.review.dob}</dt><dd>{form.dateOfBirth ? formatDate(form.dateOfBirth) : t.common.notGiven}</dd></>}
                  <dt>{L.review.lost}</dt><dd>{formatRange(form.lostFrom, form.lostTo)}</dd>
                  <dt>{L.review.district}</dt><dd>{form.districtId ? districtName(form.districtId) : t.common.notSure}</dd>
                </dl>
                {!form.documentNumber && !form.dateOfBirth && (
                  <Alert tone="warn" title={L.moreDetailTitle}>{L.moreDetail}</Alert>
                )}
                <Alert tone="info">{L.activeFor}</Alert>
                {submit.error && <Alert tone="bad">{errorText(submit.error)}</Alert>}
              </>
            )}

            <div className={`form-actions${step === 0 ? ' form-actions--end' : ''}`}>
              {step > 0 && <Button variant="outline" onClick={back}>{t.common.back}</Button>}
              {step < 3
                ? <Button onClick={next} arrow>{t.common.continue}</Button>
                : <Button loading={submit.isPending} onClick={() => submit.mutate({
                    documentType: form.documentType as DocumentTypeCode,
                    documentNumber: form.documentNumber || undefined, holderName: form.holderName.trim(),
                    dateOfBirth: form.dateOfBirth || undefined, lostFrom: form.lostFrom, lostTo: form.lostTo,
                    districtId: form.districtId || undefined, circumstances: form.circumstances.trim() || undefined,
                  })}>{L.send}</Button>}
            </div>
          </div>
        </div>
        <aside className="aside-sticky">
          <div className="card card--pad tip">
            <h3>{L.tip1Title}</h3>
            <p className="small">{L.tip1}</p>
          </div>
          <div className="card card--pad tip tip--green">
            <h3>{L.tip2Title}</h3>
            <p className="small">{L.tip2}</p>
          </div>
        </aside>
      </div>
    </>
  );
}

function LostSuccess({ report }: { report: LostReportSummary }) {
  const { t, formatDate } = useI18n();
  const L = t.lost;
  return (
    <div className="container page narrow center success">
      <SuccessMark />
      <h1 className="page-title">{L.successTitle}</h1>
      <p className="lead">{L.successLead(<span className="ref">{report.reference}</span>)}</p>
      <ul className="success__list">
        {L.success.map((line) => <li key={line}>{line}</li>)}
        <li>{L.activeUntil(formatDate(report.expiresAt))}</li>
      </ul>
      <div className="hero__ctas" style={{ justifyContent: 'center' }}>
        <ButtonLink to="/my" arrow>{L.seeReports}</ButtonLink>
        <ButtonLink to="/" variant="outline">{t.common.backHome}</ButtonLink>
      </div>
    </div>
  );
}
