import { describe, expect, it } from 'vitest';
import { maskPhone, normaliseRwandaPhone, operatorOf } from './phone';
import { dateOfBirthError, documentNumberError, freeTextError, holderNameError, pastDateError } from './validation';
import { addDays, todayKigali } from './format';

describe('phone', () => {
  it.each([
    ['0788 123 456', '+250788123456'], ['+250 72 345 6789', '+250723456789'], ['250791234567', '+250791234567'],
    ['00250 73-123-4567', '+250731234567'], ['788123456', '+250788123456'],
  ])('normalises %s', (input, out) => expect(normaliseRwandaPhone(input)).toBe(out));

  it.each(['0758123456', '07881234', '+254712345678', 'abc', ''])('rejects %s', (input) =>
    expect(normaliseRwandaPhone(input)).toBeNull());

  it('detects operator and masks', () => {
    expect(operatorOf('+250788123456')).toBe('MTN');
    expect(operatorOf('+250731234567')).toBe('AIRTEL');
    expect(maskPhone('+250788123456')).toBe('+250 78* *** *56');
  });
});

describe('document numbers', () => {
  it('accepts a 16-digit national ID with spaces', () => expect(documentNumberError('NATIONAL_ID', '1 1990 8 0012345 6 78')).toBeUndefined());
  it('rejects a short national ID', () => expect(documentNumberError('NATIONAL_ID', '12345')).toMatch(/16 digits/));
  it('refuses a full bank card number', () => expect(documentNumberError('BANK_CARD', '4111 1111 1111 1111')).toMatch(/Never share/));
  it('accepts last 4 of a bank card', () => expect(documentNumberError('BANK_CARD', '1111')).toBeUndefined());
  it('optional when empty', () => expect(documentNumberError('PASSPORT', '')).toBeUndefined());
});

describe('other fields', () => {
  it('needs two names', () => {
    expect(holderNameError('Uwase')).toBeTruthy();
    expect(holderNameError('Uwase Marie')).toBeUndefined();
    expect(holderNameError('Uwase 123')).toBeTruthy();
  });
  it('checks dates', () => {
    const today = todayKigali();
    expect(dateOfBirthError(addDays(today, 1))).toBeTruthy();
    expect(pastDateError(addDays(today, 1), 'the date')).toMatch(/future/);
    expect(pastDateError(addDays(today, -400), 'the date')).toMatch(/last/);
    expect(pastDateError(today, 'the date')).toBeUndefined();
  });
  it('keeps numbers out of free text', () => {
    expect(freeTextError('Near the bus stop in Nyabugogo', 200)).toBeUndefined();
    expect(freeTextError('my ID is 1199080012345678', 200)).toBeTruthy();
    expect(freeTextError('call 0788 123 456', 200)).toBeTruthy();
  });
});
