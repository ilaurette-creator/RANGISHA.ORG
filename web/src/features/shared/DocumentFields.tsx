import type { DocumentTypeCode } from '@/api/types';
import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { useI18n } from '@/i18n/I18nProvider';
import { DOCUMENT_TYPES, DISTRICTS, PROVINCES, docType } from '@/lib/reference';

export function DocTypeChoices({ value, onChange, error }: { value: DocumentTypeCode | ''; onChange: (v: DocumentTypeCode) => void; error?: string }) {
  const { t, problem } = useI18n();
  return (
    <fieldset>
      <legend className="field__label" style={{ marginBottom: 10 }}>{t.fields.docTypeLegend}</legend>
      <div className="choices">
        {DOCUMENT_TYPES.map((d) => (
          <label key={d.code} className="choice">
            <input type="radio" name="documentType" value={d.code} checked={value === d.code} onChange={() => onChange(d.code)} />
            <span className="choice__icon"><Icon name={d.icon} /></span>
            {t.docs[d.code].name}
          </label>
        ))}
      </div>
      {error && <p className="field__error" role="alert" style={{ marginTop: 8 }}>{problem(error)}</p>}
    </fieldset>
  );
}

export interface DetailsValue { documentNumber: string; holderName: string; dateOfBirth: string }

export function DocumentDetails({ type, value, onChange, errors, mode }: {
  type: DocumentTypeCode; value: DetailsValue; onChange: (v: Partial<DetailsValue>) => void;
  errors: Partial<Record<keyof DetailsValue, string>>; mode: 'lost' | 'found';
}) {
  const { t } = useI18n();
  const info = docType(type);
  const text = t.docs[type];
  return (
    <>
      <Field label={t.fields.holderName} error={errors.holderName}
             hint={mode === 'lost' ? t.fields.holderHintLost : t.fields.holderHintFound}>
        <input className="input" autoComplete={mode === 'lost' ? 'name' : 'off'} value={value.holderName} maxLength={120}
               onChange={(e) => onChange({ holderName: e.target.value })} />
      </Field>
      <Field label={text.numberLabel} optional error={errors.documentNumber} hint={text.numberHint}>
        <input className="input mono" inputMode={info.lastFourOnly || type === 'NATIONAL_ID' ? 'numeric' : 'text'} autoComplete="off"
               maxLength={info.lastFourOnly ? 4 : 40} value={value.documentNumber}
               onChange={(e) => onChange({ documentNumber: e.target.value })} />
      </Field>
      {info.hasDob && (
        <Field label={t.fields.dob} optional error={errors.dateOfBirth} hint={t.fields.dobHint}>
          <input className="input" type="date" value={value.dateOfBirth} onChange={(e) => onChange({ dateOfBirth: e.target.value })} />
        </Field>
      )}
    </>
  );
}

export function DistrictSelect({ value, onChange, label, optional, error, hint }: {
  value: number | ''; onChange: (v: number | '') => void; label: string; optional?: boolean; error?: string; hint?: string;
}) {
  const { t } = useI18n();
  return (
    <Field label={label} optional={optional} error={error} hint={hint}>
      <select className="select" value={value} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : '')}>
        <option value="">{optional ? t.fields.notSureDistrict : t.fields.chooseDistrict}</option>
        {PROVINCES.map((p) => (
          <optgroup key={p.id} label={t.provinces[p.id]}>
            {DISTRICTS.filter((d) => d.provinceId === p.id).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </optgroup>
        ))}
      </select>
    </Field>
  );
}
