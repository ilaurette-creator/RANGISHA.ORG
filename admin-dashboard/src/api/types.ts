// Data contract between the dashboard and the Rangisha API (/api/v1).
// The mock API and the real Flask API both return exactly these shapes.
// Personal data arrives MASKED by default; full values only come from the
// audited "reveal" endpoints, and only for staff holding pii:view_decrypted.

export type RoleCode = 'SUPER_ADMIN' | 'DOCUMENT_REVIEWER' | 'DOCUMENT_UPLOADER';

export type Permission =
  | 'dashboard:view'
  | 'lost:view'
  | 'found:view'
  | 'found:create'
  | 'submissions:view'
  | 'found:review'
  | 'image:view_original'
  | 'pii:view_decrypted'
  | 'recovery:view'
  | 'recovery:decide'
  | 'custody:receive'
  | 'handover:complete'
  | 'users:manage'
  | 'audit:read';

export type DocumentTypeCode =
  | 'NATIONAL_ID'
  | 'PASSPORT'
  | 'DRIVING_LICENCE'
  | 'HEALTH_INSURANCE'
  | 'BIRTH_CERTIFICATE'
  | 'STUDENT_CARD'
  | 'BANK_CARD'
  | 'OTHER';

export type LostStatus = 'OPEN' | 'POSSIBLE_MATCH' | 'RECOVERY_REQUESTED' | 'RECOVERED' | 'CLOSED' | 'EXPIRED';

export type FoundStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'AVAILABLE'
  | 'MATCHED'
  | 'RECOVERY_REQUESTED'
  | 'AWAITING_HANDOVER'
  | 'RETURNED'
  | 'REJECTED'
  | 'TRANSFERRED_TO_AUTHORITY';

export type Custody = 'WITH_FINDER' | 'AT_COLLECTION_POINT' | 'RETURNED_TO_OWNER' | 'TRANSFERRED_TO_AUTHORITY';

export type RecoveryStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'INFO_REQUESTED'
  | 'APPROVED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';

export type StaffStatus = 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
export type ScanStatus = 'PENDING' | 'CLEAN' | 'INFECTED' | 'INVALID';
export type IdentityCheck = 'PHOTO_ON_DOCUMENT' | 'OTHER_OFFICIAL_ID' | 'OFFICER_KNOWN_IDENTITY';
export type RejectionReason = 'NOT_A_DOCUMENT' | 'ILLEGIBLE' | 'DUPLICATE' | 'ABUSIVE' | 'OTHER';
export type RevealReason = 'VERIFY_SUBMISSION' | 'VERIFY_RECOVERY_REQUEST' | 'RESOLVE_DISPUTE';

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiErrorBody {
  status: number;
  code: string;
  message: string;
}

// ---------------------------------------------------------------- auth / staff
export interface StaffUser {
  id: string;
  fullName: string;
  email: string;
  staffNumber: string;
  role: RoleCode;
  collectionPointId: string | null;
  status: StaffStatus;
  mfaEnrolled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface LoginStep1Response {
  mfaToken: string;          // short-lived, only usable for the TOTP step
}

export interface SessionResponse {
  accessToken: string;       // kept in memory only, never in localStorage
  expiresInSeconds: number;
  user: StaffUser;
  permissions: Permission[];
}

export interface CollectionPoint {
  id: string;
  code: string;
  name: string;
  type: 'POLICE_STATION' | 'SECTOR_OFFICE' | 'HQ';
  district: string;
}

// ---------------------------------------------------------------- documents
export interface TimelineEvent {
  at: string;
  label: string;
  actor?: string;            // staff number or "System" / "Citizen" — never a citizen's name
  tone?: 'neutral' | 'good' | 'warning' | 'critical';
}

export interface LostDocumentSummary {
  id: string;
  referenceCode: string;
  documentType: DocumentTypeCode;
  docNumberMasked: string | null;
  holderNameMasked: string;
  district: string | null;
  lostFrom: string;
  lostTo: string;
  status: LostStatus;
  matchCount: number;
  createdAt: string;
  expiresAt: string;
}

export interface LostDocumentDetail extends LostDocumentSummary {
  locationNote: string | null;
  policeCertificateRef: string | null;
  matchedFoundReferences: string[];
  timeline: TimelineEvent[];
}

export interface ImageMeta {
  id: string;
  purpose: 'DOCUMENT_FRONT' | 'DOCUMENT_BACK';
  scanStatus: ScanStatus;
  exifStripped: boolean;
  duplicateOf: string | null; // reference code of a submission with an identical image
}

export interface FoundDocumentSummary {
  id: string;
  referenceCode: string;
  documentType: DocumentTypeCode;
  docNumberMasked: string | null;
  holderNameMasked: string | null;
  district: string;
  foundOn: string;
  status: FoundStatus;
  custody: Custody;
  collectionPointId: string | null;
  collectionPointName: string | null;
  submittedVia: 'CITIZEN_APP' | 'COLLECTION_POINT';
  submittedByStaffNumber: string | null;
  reviewedByStaffNumber: string | null;
  imageCount: number;
  createdAt: string;
  availableUntil: string | null;
}

export interface FoundDocumentDetail extends FoundDocumentSummary {
  locationNote: string | null;
  holderDobMasked: string | null;
  images: ImageMeta[];
  rejectionReason: RejectionReason | null;
  reviewNote: string | null;
  matchedLostReferences: string[];
  timeline: TimelineEvent[];
}

/** Full values: only from POST .../reveal, which is permission-checked and audited. */
export interface RevealedFields {
  docNumber: string | null;
  holderName: string | null;
  dateOfBirth: string | null;
}

export interface ImageViewGrant {
  url: string;               // short-lived signed URL (60 s)
  expiresAt: string;
  watermark: string;         // burned into the image server-side as well
}

export interface NewFoundDocumentInput {
  documentType: DocumentTypeCode;
  docNumber: string;
  holderName: string;
  dateOfBirth: string;
  foundOn: string;
  district: string;
  locationNote: string;
  images: { purpose: 'DOCUMENT_FRONT' | 'DOCUMENT_BACK'; file: File }[];
}

export interface ReviewDecisionInput {
  decision: 'APPROVE' | 'REJECT';
  corrections?: Partial<{ documentType: DocumentTypeCode; district: string; foundOn: string }>;
  rejectionReason?: RejectionReason;
  note?: string;
}

export interface ReviewResult {
  document: FoundDocumentDetail;
  matchesFound: number;
}

// ---------------------------------------------------------------- recovery
export interface ChallengeChecks {
  number: boolean | null;    // null = not comparable (e.g. number illegible)
  dateOfBirth: boolean | null;
  name: boolean | null;
}

export interface RecoveryRequestSummary {
  id: string;
  referenceCode: string;
  foundDocumentId: string;
  foundReference: string;
  documentType: DocumentTypeCode;
  docNumberMasked: string | null;
  requesterNameMasked: string;
  status: RecoveryStatus;
  checks: ChallengeChecks;
  handoverPointId: string | null;
  handoverPointName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecoveryRequestDetail extends RecoveryRequestSummary {
  custody: Custody;
  policeCertificateRef: string | null;
  infoRequestNote: string | null;
  approvals: { staffNumber: string; at: string }[];
  approvalsRequired: number;
  decisionReason: string | null;
  pickupCodeExpiresAt: string | null;
  pickupFailedAttempts: number;
  handedOverAt: string | null;
  identityCheck: IdentityCheck | null;
  timeline: TimelineEvent[];
  /** Demo mode only: the SMS pickup code, so the handover flow can be tried. Never sent by the real API. */
  demoPickupCode?: string;
}

export type RecoveryAction =
  | { action: 'START_REVIEW' }
  | { action: 'REQUEST_INFO'; note: string }
  | { action: 'APPROVE'; handoverPointId: string; reason: string }
  | { action: 'REJECT'; reason: string }
  | { action: 'CONFIRM_CUSTODY' }
  | { action: 'COMPLETE_HANDOVER'; pickupCode: string; identityCheck: IdentityCheck };

// ---------------------------------------------------------------- dashboard
export interface WeeklyPoint {
  weekStart: string;
  found: number;
  returned: number;
}

export interface DashboardStats {
  scope: 'NATIONAL' | 'COLLECTION_POINT';
  scopeName: string;
  tiles: {
    key: string;
    label: string;
    value: number;
    unit?: '%';
    delta?: { value: number; period: string; upIsGood: boolean };
  }[];
  weekly: WeeklyPoint[];
  byType: { documentType: DocumentTypeCode; count: number }[];
  oldestPending: { id: string; referenceCode: string; documentType: DocumentTypeCode; createdAt: string }[];
  pickupsDue: { id: string; referenceCode: string; documentType: DocumentTypeCode; pickupCodeExpiresAt: string | null }[];
}

// ---------------------------------------------------------------- audit
export interface AuditEntry {
  id: number;
  at: string;
  actorStaffNumber: string | null;
  actorType: 'ADMIN' | 'SYSTEM';
  action: string;
  entityRef: string | null;
  ip: string | null;
}

export interface InviteStaffInput {
  fullName: string;
  email: string;
  role: RoleCode;
  collectionPointId: string | null;
}

export type StaffAction =
  | { action: 'CHANGE_ROLE'; role: RoleCode; collectionPointId: string | null }
  | { action: 'SUSPEND' }
  | { action: 'REACTIVATE' }
  | { action: 'RESET_MFA' }
  | { action: 'REVOKE' };
