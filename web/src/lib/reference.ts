import type { DocumentTypeCode } from '@/api/types';
import type { IconName } from '@/components/ui/Icon';

/** Non-text facts about each document type. Names, blurbs and hints are in src/i18n (t.docs). */
export interface DocumentTypeInfo {
  code: DocumentTypeCode; icon: IconName; numberPattern?: RegExp; lastFourOnly?: boolean; hasDob: boolean;
}

export const DOCUMENT_TYPES: DocumentTypeInfo[] = [
  { code: 'NATIONAL_ID', icon: 'idCard', numberPattern: /^\d{16}$/, hasDob: true },
  { code: 'PASSPORT', icon: 'passport', numberPattern: /^[A-Z0-9]{6,9}$/, hasDob: true },
  { code: 'DRIVING_LICENCE', icon: 'car', hasDob: true },
  { code: 'HEALTH_INSURANCE', icon: 'health', hasDob: true },
  { code: 'BIRTH_CERTIFICATE', icon: 'scroll', hasDob: true },
  { code: 'STUDENT_CARD', icon: 'cap', hasDob: false },
  { code: 'WORK_ID', icon: 'briefcase', hasDob: false },
  { code: 'BANK_CARD', icon: 'creditCard', numberPattern: /^\d{4}$/, lastFourOnly: true, hasDob: false },
  { code: 'OTHER', icon: 'file', hasDob: false },
];

export const docType = (code: DocumentTypeCode) => DOCUMENT_TYPES.find((d) => d.code === code)!;

/** Province ids; names are in t.provinces. */
export const PROVINCES = [1, 2, 3, 4, 5].map((id) => ({ id }));

export const DISTRICTS: { id: number; provinceId: number; name: string }[] = [
  [11, 1, 'Nyarugenge'], [12, 1, 'Gasabo'], [13, 1, 'Kicukiro'],
  [21, 2, 'Nyanza'], [22, 2, 'Gisagara'], [23, 2, 'Nyaruguru'], [24, 2, 'Huye'], [25, 2, 'Nyamagabe'], [26, 2, 'Ruhango'], [27, 2, 'Muhanga'], [28, 2, 'Kamonyi'],
  [31, 3, 'Karongi'], [32, 3, 'Rutsiro'], [33, 3, 'Rubavu'], [34, 3, 'Nyabihu'], [35, 3, 'Ngororero'], [36, 3, 'Rusizi'], [37, 3, 'Nyamasheke'],
  [41, 4, 'Rulindo'], [42, 4, 'Gakenke'], [43, 4, 'Musanze'], [44, 4, 'Burera'], [45, 4, 'Gicumbi'],
  [51, 5, 'Rwamagana'], [52, 5, 'Nyagatare'], [53, 5, 'Gatsibo'], [54, 5, 'Kayonza'], [55, 5, 'Kirehe'], [56, 5, 'Ngoma'], [57, 5, 'Bugesera'],
].map(([id, provinceId, name]) => ({ id: id as number, provinceId: provinceId as number, name: name as string }));

export const districtName = (id: number | null | undefined) => DISTRICTS.find((d) => d.id === id)?.name ?? '—';
