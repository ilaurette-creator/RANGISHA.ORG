import { describe, expect, it } from 'vitest';
import { maskDob, maskDocNumber, maskName } from '@/lib/mask';

describe('masking', () => {
  it('keeps only the last 4 characters of a document number', () => {
    const masked = maskDocNumber('0199080012345678');
    expect(masked).toMatch(/5678$/);
    expect(masked).not.toContain('01990800');
  });
  it('reduces names to an initial and a hidden family name', () => {
    const masked = maskName('Marie Uwase')!;
    expect(masked).not.toContain('Marie');
    expect(masked).not.toContain('Uwase');
  });
  it('keeps only the year of a date of birth', () => {
    expect(maskDob('1990-03-14')).not.toContain('03');
    expect(maskDob('1990-03-14')).toContain('1990');
  });
  it('passes empty values through', () => {
    expect(maskDocNumber(null)).toBeNull();
    expect(maskName(undefined)).toBeNull();
  });
});
