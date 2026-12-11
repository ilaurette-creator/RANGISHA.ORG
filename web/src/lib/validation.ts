import type { DocumentTypeCode } from '@/api/types';
import { docType } from './reference';
import { addDays, todayKigali } from './format';

export type Errors<T> = Partial<Record<keyof T, string>>;

export function normaliseDocumentNumber(value: string): string {
  return value.toUpperCase().replace(/[\s\-./]/g, '');
}

/** Number checks per document type. Bank cards: last 4 digits only, never a full card number. */
export function documentNumberError(type: DocumentTypeCode, raw: string | undefined): string | undefined {
  const value = normaliseDocumentNumber(raw ?? '');
  if (!value) return undefined;
  const info = docType(type);
  if (info.lastFourOnly) {
    if (/^\d{12,19}$/.test(value)) return 'Please type only the last 4 digits. Never share a full card number.';
    if (!/^\d{4}$/.test(value)) return 'Type the last 4 digits only.';
    return undefined;
  }
  if (value.length > 30 || !/^[A-Z0-9]+$/.test(value)) return 'Use letters and digits only.';
  if (info.numberPattern && !info.numberPattern.test(value)) return `That doesn't look like a ${info.name.toLowerCase()} number. ${info.numberHint}`;
  return undefined;
}

export function holderNameError(name: string): string | undefined {
  const words = name.trim().split(/\s+/).filter((w) => w.length >= 2);
  if (!name.trim()) return 'Type the name as written on the document.';
  if (/\d/.test(name)) return 'Names should not contain digits.';
  if (words.length < 2) return 'Type at least two names (for example, family name and first name).';
  if (name.length > 120) return 'That name is too long.';
  return undefined;
}

export function dateOfBirthError(dob: string | undefined): string | undefined {
  if (!dob) return undefined;
  const today = todayKigali();
  if (dob > today) return 'The date of birth cannot be in the future.';
  if (dob < '1900-01-01') return 'Please check the year.';
  return undefined;
}

export function pastDateError(date: string, label: string, maxDaysAgo = 365): string | undefined {
  if (!date) return `Choose ${label}.`;
  const today = todayKigali();
  if (date > today) return `${label[0]!.toUpperCase()}${label.slice(1)} cannot be in the future.`;
  if (date < addDays(today, -maxDaysAgo)) return `Rangisha only handles documents from the last ${Math.round(maxDaysAgo / 30)} months.`;
  return undefined;
}

/** Free-text notes must not be used to type ID or card numbers (they are not hashed or protected like the number field). */
export function freeTextError(text: string | undefined, max: number): string | undefined {
  if (!text) return undefined;
  if (text.length > max) return `Keep it under ${max} characters.`;
  if (/\d{6,}/.test(text.replace(/[\s-]/g, ''))) return 'Please don\'t type document or phone numbers here.';
  return undefined;
}
