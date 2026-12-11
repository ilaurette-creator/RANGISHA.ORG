/**
 * Rwandan mobile numbers: +250 7X XXX XXXX.
 * MTN: 078, 079 · Airtel: 072, 073.
 */
export type Operator = 'MTN' | 'AIRTEL';

export function normaliseRwandaPhone(input: string): string | null {
  let digits = input.replace(/[\s\-().]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('250')) digits = digits.slice(3);
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (!/^7[2389]\d{7}$/.test(digits)) return null;
  return `+250${digits}`;
}

export function operatorOf(e164: string): Operator | null {
  const prefix = e164.slice(4, 6);
  if (prefix === '78' || prefix === '79') return 'MTN';
  if (prefix === '72' || prefix === '73') return 'AIRTEL';
  return null;
}

/** +250 78* *** *56: enough for the owner to recognise, useless to anyone else. */
export function maskPhone(e164: string): string {
  const d = e164.slice(4);
  return `+250 ${d.slice(0, 2)}* *** *${d.slice(-2)}`;
}
