import type { DocumentTypeCode } from '@/api/types';
import type { IconName } from '@/components/ui/Icon';

export interface DocumentTypeInfo {
  code: DocumentTypeCode; name: string; nameRw: string; icon: IconName; blurb: string;
  numberLabel: string; numberHint: string; numberPattern?: RegExp; lastFourOnly?: boolean; hasDob: boolean;
}

export const DOCUMENT_TYPES: DocumentTypeInfo[] = [
  { code: 'NATIONAL_ID', name: 'National ID', nameRw: 'Indangamuntu', icon: 'idCard', blurb: 'Indangamuntu, the 16-digit national identity card.',
    numberLabel: 'ID number', numberHint: '16 digits, printed on the front.', numberPattern: /^\d{16}$/, hasDob: true },
  { code: 'PASSPORT', name: 'Passport', nameRw: 'Pasiporo', icon: 'passport', blurb: 'Rwandan or foreign passports. Checked by two reviewers.',
    numberLabel: 'Passport number', numberHint: '6–9 letters and digits.', numberPattern: /^[A-Z0-9]{6,9}$/, hasDob: true },
  { code: 'DRIVING_LICENCE', name: 'Driving licence', nameRw: 'Uruhushya rwo gutwara', icon: 'car', blurb: 'Issued by the Rwanda National Police.',
    numberLabel: 'Licence number', numberHint: 'As printed on the licence.', hasDob: true },
  { code: 'HEALTH_INSURANCE', name: 'Health insurance card', nameRw: "Ikarita y'ubwishingizi", icon: 'health', blurb: 'RSSB, Mutuelle de santé and private insurers.',
    numberLabel: 'Card number', numberHint: 'As printed on the card.', hasDob: true },
  { code: 'BIRTH_CERTIFICATE', name: 'Birth certificate', nameRw: "Icyemezo cy'amavuko", icon: 'scroll', blurb: 'Issued by the civil registry at the sector.',
    numberLabel: 'Certificate number', numberHint: 'If there is one.', hasDob: true },
  { code: 'STUDENT_CARD', name: 'Student card', nameRw: "Ikarita y'umunyeshuri", icon: 'cap', blurb: 'School and university cards.',
    numberLabel: 'Student number', numberHint: 'As printed on the card.', hasDob: false },
  { code: 'WORK_ID', name: 'Work ID card', nameRw: "Ikarita y'akazi", icon: 'briefcase', blurb: 'Staff cards from employers.',
    numberLabel: 'Staff number', numberHint: 'As printed on the card.', hasDob: false },
  { code: 'BANK_CARD', name: 'Bank card', nameRw: 'Ikarita ya banki', icon: 'creditCard', blurb: 'Only the last 4 digits, never the full card number.',
    numberLabel: 'Last 4 digits', numberHint: 'Only the last 4 digits. Never type the full card number.', numberPattern: /^\d{4}$/, lastFourOnly: true, hasDob: false },
  { code: 'OTHER', name: 'Other document', nameRw: 'Indi nyandiko', icon: 'file', blurb: 'Certificates, permits and other personal documents.',
    numberLabel: 'Document number', numberHint: 'If there is one.', hasDob: false },
];

export const docType = (code: DocumentTypeCode) => DOCUMENT_TYPES.find((d) => d.code === code)!;

export const PROVINCES = [
  { id: 1, name: 'Kigali City' }, { id: 2, name: 'Southern Province' }, { id: 3, name: 'Western Province' },
  { id: 4, name: 'Northern Province' }, { id: 5, name: 'Eastern Province' },
];

export const DISTRICTS: { id: number; provinceId: number; name: string }[] = [
  [11, 1, 'Nyarugenge'], [12, 1, 'Gasabo'], [13, 1, 'Kicukiro'],
  [21, 2, 'Nyanza'], [22, 2, 'Gisagara'], [23, 2, 'Nyaruguru'], [24, 2, 'Huye'], [25, 2, 'Nyamagabe'], [26, 2, 'Ruhango'], [27, 2, 'Muhanga'], [28, 2, 'Kamonyi'],
  [31, 3, 'Karongi'], [32, 3, 'Rutsiro'], [33, 3, 'Rubavu'], [34, 3, 'Nyabihu'], [35, 3, 'Ngororero'], [36, 3, 'Rusizi'], [37, 3, 'Nyamasheke'],
  [41, 4, 'Rulindo'], [42, 4, 'Gakenke'], [43, 4, 'Musanze'], [44, 4, 'Burera'], [45, 4, 'Gicumbi'],
  [51, 5, 'Rwamagana'], [52, 5, 'Nyagatare'], [53, 5, 'Gatsibo'], [54, 5, 'Kayonza'], [55, 5, 'Kirehe'], [56, 5, 'Ngoma'], [57, 5, 'Bugesera'],
].map(([id, provinceId, name]) => ({ id: id as number, provinceId: provinceId as number, name: name as string }));

export const districtName = (id: number | null | undefined) => DISTRICTS.find((d) => d.id === id)?.name ?? '—';
