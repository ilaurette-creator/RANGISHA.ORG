import { describe, expect, it } from 'vitest';
import { ApiError } from '@/api/client';
import { formatDate } from '@/lib/format';
import { en, type Messages } from './en';
import { rw } from './rw';
import { translateError, translateProblem } from './I18nProvider';

/** Walks both dictionaries side by side: same keys, same list lengths, no empty strings. */
function compare(a: unknown, b: unknown, path: string, out: string[]) {
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) { out.push(`${path}: list length differs`); return; }
    a.forEach((x, i) => compare(x, b[i], `${path}[${i}]`, out));
  } else if (a && typeof a === 'object' && !('$$typeof' in a)) {
    const bo = (b ?? {}) as Record<string, unknown>;
    for (const k of Object.keys(a)) if (!(k in bo)) out.push(`${path}.${k}: missing in rw`);
    for (const k of Object.keys(bo)) if (!(k in a)) out.push(`${path}.${k}: only in rw`);
    for (const [k, v] of Object.entries(a)) compare(v, bo[k], `${path}.${k}`, out);
  } else if (typeof a === 'string' && (typeof b !== 'string' || !b.trim())) {
    out.push(`${path}: empty or not text in rw`);
  }
}

describe('Kinyarwanda and English dictionaries', () => {
  it('have exactly the same shape', () => {
    const problems: string[] = [];
    compare(en, rw, 't', problems);
    expect(problems).toEqual([]);
  });

  it('translate every problem code the checks can return', () => {
    const codes = ['NUMBER_FULL_CARD', 'NUMBER_LAST4', 'NUMBER_CHARS', 'NUMBER_PATTERN:NATIONAL_ID', 'NAME_REQUIRED', 'NAME_DIGITS',
      'NAME_TWO_WORDS', 'NAME_TOO_LONG', 'DOB_FUTURE', 'DOB_YEAR', 'DOB_REQUIRED', 'DATE_REQUIRED', 'DATE_FUTURE', 'DATE_TOO_OLD:12',
      'DATE_ORDER', 'TEXT_TOO_LONG:300', 'TEXT_NUMBERS', 'DOC_TYPE_REQUIRED', 'DISTRICT_REQUIRED', 'POINT_REQUIRED',
      'PHOTO_FRONT_REQUIRED', 'PHOTO_TYPE', 'PHOTO_TOO_LARGE', 'PHOTO_TOO_SMALL', 'PHONE_INVALID', 'CONSENT_REQUIRED', 'CODE_FORMAT', 'LAST4_EXACT'];
    for (const t of [en, rw] as Messages[]) {
      for (const code of codes) {
        const text = translateProblem(t, code)!;
        expect(text, code).not.toBe(code);
        expect(text.length, code).toBeGreaterThan(5);
      }
    }
  });

  it('puts values into the sentence', () => {
    expect(translateProblem(en, 'TEXT_TOO_LONG:300')).toBe('Keep it under 300 characters.');
    expect(translateProblem(rw, 'TEXT_TOO_LONG:300')).toBe('Ntiharenze inyuguti 300.');
    expect(translateProblem(rw, 'NUMBER_PATTERN:NATIONAL_ID')).toContain('Imibare 16');
  });

  it('passes through text it does not know (e.g. a server sentence)', () => {
    expect(translateProblem(rw, 'Some server message')).toBe('Some server message');
    expect(translateProblem(rw, undefined)).toBeUndefined();
  });

  it('translates known API errors and falls back to the server message', () => {
    expect(translateError(rw, new ApiError(422, 'WRONG_CODE', 'That code is not right.'))).toBe(rw.apiErrors.WRONG_CODE);
    expect(translateError(rw, new ApiError(500, 'NEW_THING', 'Ubutumwa bwa seriveri'))).toBe('Ubutumwa bwa seriveri');
    expect(translateError(en, new Error('boom'))).toBe(en.apiErrors.ERROR);
  });
});

describe('dates', () => {
  it('uses Kinyarwanda month names', () => {
    expect(formatDate('2026-12-11', 'rw')).toBe('11 Ukuboza 2026');
    expect(formatDate('2026-01-05', 'rw')).toBe('5 Mutarama 2026');
    expect(formatDate('2026-12-11', 'en')).toBe('11 Dec 2026');
  });
});
