import type { DocumentTypeCode } from '@/api/types';
import { docType } from './reference';
import { addDays, todayKigali } from './format';

export type Errors<T> = Partial<Record<keyof T, string>>;

// Every check returns a problem CODE, not a sentence, so the page can show it in the reader's
// language (see problems in src/i18n/en.tsx). Some codes carry a value after a colon,
// e.g. "TEXT_TOO_LONG:300". The API's field errors use the same codes.

export function normaliseDocumentNumber(value: string): string {
  return value.toUpperCase().replace(/[\s\-./]/g, '');
}

/** Number checks per document type. Bank cards: last 4 digits only, never a full card number. */
export function documentNumberError(type: DocumentTypeCode, raw: string | undefined): string | undefined {
  const value = normaliseDocumentNumber(raw ?? '');
  if (!value) return undefined;
  const info = docType(type);
  if (info.lastFourOnly) {
    if (/^\d{12,19}$/.test(value)) return 'NUMBER_FULL_CARD';
    if (!/^\d{4}$/.test(value)) return 'NUMBER_LAST4';
    return undefined;
  }
  if (value.length > 30 || !/^[A-Z0-9]+$/.test(value)) return 'NUMBER_CHARS';
  if (info.numberPattern && !info.numberPattern.test(value)) return `NUMBER_PATTERN:${type}`;
  return undefined;
}

export function holderNameError(name: string): string | undefined {
  const words = name.trim().split(/\s+/).filter((w) => w.length >= 2);
  if (!name.trim()) return 'NAME_REQUIRED';
  if (/\d/.test(name)) return 'NAME_DIGITS';
  if (words.length < 2) return 'NAME_TWO_WORDS';
  if (name.length > 120) return 'NAME_TOO_LONG';
  return undefined;
}

export function dateOfBirthError(dob: string | undefined): string | undefined {
  if (!dob) return undefined;
  const today = todayKigali();
  if (dob > today) return 'DOB_FUTURE';
  if (dob < '1900-01-01') return 'DOB_YEAR';
  return undefined;
}

export function pastDateError(date: string, maxDaysAgo = 365): string | undefined {
  if (!date) return 'DATE_REQUIRED';
  const today = todayKigali();
  if (date > today) return 'DATE_FUTURE';
  if (date < addDays(today, -maxDaysAgo)) return `DATE_TOO_OLD:${Math.round(maxDaysAgo / 30)}`;
  return undefined;
}

/** Free-text notes must not be used to type ID or card numbers (they are not hashed or protected like the number field). */
export function freeTextError(text: string | undefined, max: number): string | undefined {
  if (!text) return undefined;
  if (text.length > max) return `TEXT_TOO_LONG:${max}`;
  if (/\d{6,}/.test(text.replace(/[\s-]/g, ''))) return 'TEXT_NUMBERS';
  return undefined;
}
