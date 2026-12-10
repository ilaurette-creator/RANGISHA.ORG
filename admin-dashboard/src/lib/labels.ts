import type {
  Custody, DocumentTypeCode, FoundStatus, IdentityCheck, LostStatus, RecoveryStatus,
  RejectionReason, RevealReason, StaffStatus,
} from '@/api/types';

export type Tone = 'neutral' | 'info' | 'good' | 'warning' | 'serious' | 'critical';

export const DOCUMENT_TYPE_LABELS: Record<DocumentTypeCode, string> = {
  NATIONAL_ID: 'National ID',
  PASSPORT: 'Passport',
  DRIVING_LICENCE: 'Driving licence',
  HEALTH_INSURANCE: 'Health insurance card',
  BIRTH_CERTIFICATE: 'Birth certificate',
  STUDENT_CARD: 'Student card',
  BANK_CARD: 'Bank card',
  OTHER: 'Other document',
};

export const DOCUMENT_TYPES = Object.keys(DOCUMENT_TYPE_LABELS) as DocumentTypeCode[];

interface StatusMeta { label: string; tone: Tone }

export const LOST_STATUS: Record<LostStatus, StatusMeta> = {
  OPEN: { label: 'Open', tone: 'info' },
  POSSIBLE_MATCH: { label: 'Possible match', tone: 'warning' },
  RECOVERY_REQUESTED: { label: 'Recovery requested', tone: 'warning' },
  RECOVERED: { label: 'Recovered', tone: 'good' },
  CLOSED: { label: 'Closed', tone: 'neutral' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
};

export const FOUND_STATUS: Record<FoundStatus, StatusMeta> = {
  SUBMITTED: { label: 'Scanning', tone: 'neutral' },
  UNDER_REVIEW: { label: 'Awaiting review', tone: 'warning' },
  AVAILABLE: { label: 'Available', tone: 'info' },
  MATCHED: { label: 'Matched', tone: 'info' },
  RECOVERY_REQUESTED: { label: 'Recovery requested', tone: 'warning' },
  AWAITING_HANDOVER: { label: 'Awaiting handover', tone: 'serious' },
  RETURNED: { label: 'Returned', tone: 'good' },
  REJECTED: { label: 'Rejected', tone: 'critical' },
  TRANSFERRED_TO_AUTHORITY: { label: 'Transferred', tone: 'neutral' },
};

export const RECOVERY_STATUS: Record<RecoveryStatus, StatusMeta> = {
  SUBMITTED: { label: 'Submitted', tone: 'neutral' },
  UNDER_REVIEW: { label: 'Under review', tone: 'warning' },
  INFO_REQUESTED: { label: 'Info requested', tone: 'warning' },
  APPROVED: { label: 'Approved – awaiting pickup', tone: 'info' },
  COMPLETED: { label: 'Handed over', tone: 'good' },
  REJECTED: { label: 'Rejected', tone: 'critical' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
};

export const STAFF_STATUS: Record<StaffStatus, StatusMeta> = {
  INVITED: { label: 'Invited', tone: 'info' },
  ACTIVE: { label: 'Active', tone: 'good' },
  SUSPENDED: { label: 'Suspended', tone: 'serious' },
  REVOKED: { label: 'Revoked', tone: 'critical' },
};

export const CUSTODY_LABELS: Record<Custody, string> = {
  WITH_FINDER: 'With finder',
  AT_COLLECTION_POINT: 'At collection point',
  RETURNED_TO_OWNER: 'Returned to owner',
  TRANSFERRED_TO_AUTHORITY: 'Transferred to issuer',
};

export const REJECTION_REASONS: Record<RejectionReason, string> = {
  NOT_A_DOCUMENT: 'Not an identity document',
  ILLEGIBLE: 'Image illegible',
  DUPLICATE: 'Duplicate submission',
  ABUSIVE: 'Abusive or inappropriate content',
  OTHER: 'Other (explain in note)',
};

export const REVEAL_REASONS: Record<RevealReason, string> = {
  VERIFY_SUBMISSION: 'Verify a found-document submission',
  VERIFY_RECOVERY_REQUEST: 'Verify a recovery request',
  RESOLVE_DISPUTE: 'Resolve a dispute or complaint',
};

export const IDENTITY_CHECKS: Record<IdentityCheck, string> = {
  PHOTO_ON_DOCUMENT: 'Face matches the photo on the document',
  OTHER_OFFICIAL_ID: 'Another official ID was presented',
  OFFICER_KNOWN_IDENTITY: 'Identity known to the officer (recorded)',
};

export const RWANDA_DISTRICTS = [
  'Nyarugenge', 'Gasabo', 'Kicukiro',
  'Nyanza', 'Gisagara', 'Nyaruguru', 'Huye', 'Nyamagabe', 'Ruhango', 'Muhanga', 'Kamonyi',
  'Karongi', 'Rutsiro', 'Rubavu', 'Nyabihu', 'Ngororero', 'Rusizi', 'Nyamasheke',
  'Rulindo', 'Gakenke', 'Musanze', 'Burera', 'Gicumbi',
  'Rwamagana', 'Nyagatare', 'Gatsibo', 'Kayonza', 'Kirehe', 'Ngoma', 'Bugesera',
] as const;
