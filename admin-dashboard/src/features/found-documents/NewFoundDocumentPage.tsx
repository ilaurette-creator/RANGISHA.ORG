import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { foundApi, referenceApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import type { DocumentTypeCode } from '@/api/types';
import { useAuth } from '@/auth/useAuth';
import { env } from '@/config/env';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Select, TextArea, TextInput, optionsFrom } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { DOCUMENT_TYPE_LABELS, RWANDA_DISTRICTS } from '@/lib/labels';

const MAX_BYTES = 8 * 1024 * 1024;
const ACCEPT = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];

const NUMBER_HINTS: Partial<Record<DocumentTypeCode, string>> = {
  NATIONAL_ID: '16 digits. Spaces are ignored.',
  BANK_CARD: 'Only the LAST 4 digits. Never enter a full card number.',
  PASSPORT: 'As printed on the data page.',
};

type Errors = Partial<Record<'documentType' | 'docNumber' | 'holderName' | 'foundOn' | 'district' | 'front' | 'back' | 'custody', string>>;

function todayKigali(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kigali' }).format(new Date());
}

function fileError(file: File | null): string | undefined {
  if (!file) return undefined;
  if (!ACCEPT.includes(file.type)) return 'Use a JPEG, PNG, WebP or HEIC photo.';
  if (file.size > MAX_BYTES) return 'The photo must be 8 MB or smaller.';
  return undefined;
}

export function NewFoundDocumentPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const points = useQuery({ queryKey: qk.collectionPoints, queryFn: referenceApi.collectionPoints, staleTime: Infinity });
  const point = points.data?.find((p) => p.id === user?.collectionPointId);

  const [form, setForm] = useState({
    documentType: '' as DocumentTypeCode | '',
    docNumber: '',
    holderName: '',
    dateOfBirth: '',
    foundOn: todayKigali(),
    district: '',
    locationNote: '',
  });
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [custodyConfirmed, setCustodyConfirmed] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const district = form.district || point?.district || '';

  const create = useMutation({
    mutationFn: foundApi.create,
    onSuccess: (doc) => {
      void queryClient.invalidateQueries({ queryKey: qk.found.all });
      void queryClient.invalidateQueries({ queryKey: qk.dashboard });
      toast.show(`Logged as ${doc.referenceCode}. It will be scanned and sent for review.`);
      navigate('/submissions');
    },
  });

  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  const validate = (): Errors => {
    const e: Errors = {};
    const number = form.docNumber.replace(/[\s-]/g, '');
    if (!form.documentType) e.documentType = 'Choose the document type.';
    if (!number && !form.holderName.trim()) e.docNumber = 'Enter the document number or the name on the document.';
    if (form.documentType === 'NATIONAL_ID' && number && !/^\d{16}$/.test(number)) e.docNumber = 'A National ID number has 16 digits.';
    if (form.documentType === 'BANK_CARD' && number && !/^\d{4}$/.test(number)) e.docNumber = 'Enter only the last 4 digits of the card.';
    if (!form.foundOn) e.foundOn = 'Enter the date it was found.';
    else if (form.foundOn > todayKigali()) e.foundOn = 'The date cannot be in the future.';
    if (!district) e.district = 'Choose the district.';
    if (!front) e.front = 'A photo of the front is required.';
    e.front ??= fileError(front);
    const backErr = fileError(back);
    if (backErr) e.back = backErr;
    if (!custodyConfirmed) e.custody = 'Confirm the document is in your custody.';
    return Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as Errors;
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    create.mutate({
      documentType: form.documentType as DocumentTypeCode,
      docNumber: form.docNumber.replace(/[\s-]/g, ''),
      holderName: form.holderName.trim(),
      dateOfBirth: form.dateOfBirth,
      foundOn: form.foundOn,
      district,
      locationNote: form.locationNote.trim(),
      images: [
        { purpose: 'DOCUMENT_FRONT', file: front! },
        ...(back ? [{ purpose: 'DOCUMENT_BACK' as const, file: back }] : []),
      ],
    });
  };

  return (
    <>
      <PageHeader
        title="Log a found document"
        description="For documents handed in at your collection point. A reviewer verifies every submission before it can be matched."
        back={{ to: '/found-documents', label: 'Found documents' }}
      />
      <form onSubmit={submit} noValidate className="form-layout">
        <Card title="Document details">
          <div className="form-grid">
            <Field label="Document type" required error={errors.documentType}>
              {(p) => (
                <Select {...p} value={form.documentType} placeholder="Choose…" options={optionsFrom(DOCUMENT_TYPE_LABELS)}
                  onChange={(e) => update('documentType', e.target.value as DocumentTypeCode)} />
              )}
            </Field>
            <Field label={form.documentType === 'BANK_CARD' ? 'Last 4 digits' : 'Document number'} error={errors.docNumber}
              hint={(form.documentType && NUMBER_HINTS[form.documentType]) || 'As printed. Leave empty if it is not readable.'}>
              {(p) => (
                <TextInput {...p} value={form.docNumber} autoComplete="off" spellCheck={false} className="input mono"
                  maxLength={form.documentType === 'BANK_CARD' ? 4 : 24} onChange={(e) => update('docNumber', e.target.value)} />
              )}
            </Field>
            <Field label="Name on the document" hint="Exactly as printed.">
              {(p) => <TextInput {...p} value={form.holderName} maxLength={120} autoComplete="off" onChange={(e) => update('holderName', e.target.value)} />}
            </Field>
            <Field label="Date of birth on the document" hint="If printed on it.">
              {(p) => <TextInput {...p} type="date" value={form.dateOfBirth} max={todayKigali()} onChange={(e) => update('dateOfBirth', e.target.value)} />}
            </Field>
          </div>
        </Card>

        <Card title="Where and when it was found">
          <div className="form-grid">
            <Field label="Date found" required error={errors.foundOn}>
              {(p) => <TextInput {...p} type="date" value={form.foundOn} max={todayKigali()} onChange={(e) => update('foundOn', e.target.value)} />}
            </Field>
            <Field label="District" required error={errors.district}>
              {(p) => (
                <Select {...p} value={district} placeholder="Choose…" options={RWANDA_DISTRICTS.map((d) => ({ value: d, label: d }))}
                  onChange={(e) => update('district', e.target.value)} />
              )}
            </Field>
            <div className="form-grid__wide">
              <Field label="Place" hint="General place only, e.g. “taxi-bus stop near the market”. No names or phone numbers.">
                {(p) => <TextArea {...p} value={form.locationNote} maxLength={300} onChange={(e) => update('locationNote', e.target.value)} />}
              </Field>
            </div>
          </div>
        </Card>

        <Card title="Photos" subtitle="Photographed on the counter, flat, with nothing else in view">
          {env.useMockApi && (
            <Alert tone="warning" title="Demo mode: do not upload real documents">
              Files are checked for type and size, then discarded. A specimen image is shown in their place.
            </Alert>
          )}
          <div className="form-grid">
            <FilePicker label="Front" required file={front} onChange={setFront} error={errors.front} />
            <FilePicker label="Back" file={back} onChange={setBack} error={errors.back} />
          </div>
          <p className="muted small">
            <Icon name="lock" size={14} /> Photos are uploaded straight to private storage, scanned for malware and stripped of location data.
            They are never shown in a preview here.
          </p>
        </Card>

        <Card>
          <label className={`checkbox ${errors.custody ? 'checkbox--error' : ''}`}>
            <input type="checkbox" checked={custodyConfirmed} onChange={(e) => setCustodyConfirmed(e.target.checked)} />
            <span>The physical document is now held at <strong>{point?.name ?? 'my collection point'}</strong> and stored securely.</span>
          </label>
          {errors.custody && <p className="field__error" role="alert">{errors.custody}</p>}
          {create.error && (
            <Alert tone="critical">{create.error instanceof ApiError ? create.error.message : 'Could not save. Please try again.'}</Alert>
          )}
          <div className="form-actions">
            <Button variant="ghost" onClick={() => navigate(-1)}>Cancel</Button>
            <Button type="submit" icon="upload" loading={create.isPending}>Submit for review</Button>
          </div>
        </Card>
      </form>
    </>
  );
}

function FilePicker({ label, required, file, onChange, error }: {
  label: string; required?: boolean; file: File | null; onChange: (f: File | null) => void; error?: string;
}) {
  return (
    <Field label={`${label} photo`} required={required} error={error} hint="JPEG, PNG, WebP or HEIC · max 8 MB">
      {(p) => (
        <div className="file-picker">
          <input {...p} type="file" accept={ACCEPT.join(',')} onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
          {file && (
            <p className="file-picker__chosen">
              <Icon name="image" size={16} /> {file.name.slice(0, 40)} · {(file.size / 1024 / 1024).toFixed(1)} MB
            </p>
          )}
        </div>
      )}
    </Field>
  );
}
