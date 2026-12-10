/**
 * Masking helpers. The API already masks data; these exist for the mock API
 * (which plays the server's role) and for defence in depth in the UI.
 */

/** "1199080012345678" → "•••• •••• •••• 5678" (last 4 only). */
export function maskDocNumber(value: string | null | undefined): string | null {
  if (!value) return null;
  const clean = value.replace(/[\s-]/g, '');
  const last4 = clean.slice(-4);
  return `•••• ${last4}`;
}

/** "Marie Uwase" → "M. U****" — initial of first word, first letter of the last. */
export function maskName(value: string | null | undefined): string | null {
  if (!value) return null;
  const words = value.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const first = words[0]!;
  const last = words[words.length - 1]!;
  if (words.length === 1) return `${first[0]!.toUpperCase()}${'*'.repeat(4)}`;
  return `${first[0]!.toUpperCase()}. ${last[0]!.toUpperCase()}${'*'.repeat(4)}`;
}

/** "1990-05-01" → "••/••/1990" (year only). */
export function maskDob(value: string | null | undefined): string | null {
  if (!value) return null;
  return `••/••/${value.slice(0, 4)}`;
}
