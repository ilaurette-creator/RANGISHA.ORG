// Contract between the citizen web app and the Rangisha Flask API (/api/v1).
// Citizens never receive another person's data, and never receive full numbers,
// names or dates of birth back from the server: only masked values.

export type DocumentTypeCode =
  | 'NATIONAL_ID' | 'PASSPORT' | 'DRIVING_LICENCE' | 'HEALTH_INSURANCE' | 'BIRTH_CERTIFICATE'
  | 'STUDENT_CARD' | 'WORK_ID' | 'BANK_CARD' | 'OTHER';

export interface ApiErrorBody { status: number; code: string; message: string; fields?: Record<string, string> }

// ---------- auth (phone OTP)
/** Saved as users.preferred_language: SMS messages (including the code itself) are sent in it. */
export type Language = 'rw' | 'en';
export interface OtpRequestInput { phone: string; privacyConsent: boolean; privacyNoticeVersion: string; language: Language }
export interface OtpChallenge { challengeId: string; phoneMasked: string; expiresInSeconds: number; resendAfterSeconds: number }
export interface OtpVerifyInput { challengeId: string; code: string }
export interface Citizen { id: string; phoneMasked: string; operator: 'MTN' | 'AIRTEL'; language: Language }
export interface PreferencesInput { language: Language }
export interface SessionResponse { accessToken: string; expiresInSeconds: number; user: Citizen }

// ---------- public
export interface CollectionPoint {
  id: string; code: string; name: string; type: 'POLICE_STATION' | 'SECTOR_OFFICE';
  districtId: number; address: string; hours: string;
}
export interface PublicStats {
  documentsReturned: number; collectionPoints: number; districtsCovered: number; medianDaysToReturn: number;
  /** True when the figures are sample data (demo mode). */
  sample: boolean;
}

// ---------- lost reports
export type LostStatus = 'OPEN' | 'POSSIBLE_MATCH' | 'RECOVERY_REQUESTED' | 'RECOVERED' | 'CLOSED' | 'EXPIRED';
export interface LostReportInput {
  documentType: DocumentTypeCode;
  documentNumber?: string;      // bank cards: last 4 only
  holderName: string;
  dateOfBirth?: string;         // YYYY-MM-DD
  lostFrom: string;
  lostTo: string;
  districtId?: number;
  circumstances?: string;       // ≤ 300 characters, no ID numbers
}
export interface ConfirmedMatch {
  matchId: string;
  foundReference: string;
  foundOn: string;
  collectionPoint: Pick<CollectionPoint, 'id' | 'name' | 'address' | 'hours'>;
}
export type RecoveryStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'INFO_REQUESTED' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
export interface RecoverySummary {
  id: string;
  reference: string;
  status: RecoveryStatus;
  submittedAt: string;
  /** Only when APPROVED: where and until when to collect. The pickup code itself is sent by SMS only. */
  pickup?: { collectionPoint: Pick<CollectionPoint, 'name' | 'address' | 'hours'>; codeSentTo: string; expiresAt: string };
  message?: string;             // e.g. what extra information the reviewer needs, or why it was refused
}
export interface LostReportSummary {
  id: string;
  reference: string;
  documentType: DocumentTypeCode;
  numberMasked: string | null;
  lostFrom: string;
  lostTo: string;
  districtId: number | null;
  status: LostStatus;
  createdAt: string;
  expiresAt: string;
  match: ConfirmedMatch | null;   // only ever a match a reviewer has CONFIRMED
  recovery: RecoverySummary | null;
}

// ---------- found submissions
export type FoundStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'AVAILABLE' | 'MATCHED' | 'RECOVERY_REQUESTED'
  | 'RETURNED' | 'REJECTED' | 'TRANSFERRED';
export interface FoundSubmissionInput {
  documentType: DocumentTypeCode;
  documentNumber?: string;
  holderName: string;
  dateOfBirth?: string;
  foundOn: string;
  districtId: number;
  whereFound?: string;          // ≤ 200 characters
  collectionPointId: string;
}
export interface FoundSubmissionSummary {
  id: string;
  reference: string;
  documentType: DocumentTypeCode;
  foundOn: string;
  districtId: number;
  collectionPoint: Pick<CollectionPoint, 'id' | 'name' | 'address' | 'hours'>;
  status: FoundStatus;
  photos: { front: boolean; back: boolean };
  handedIn: boolean;
  createdAt: string;
}
export interface ImageUploadResult {
  id: string; side: 'FRONT' | 'BACK'; scanStatus: 'CLEAN' | 'PENDING'; width: number; height: number; possibleDuplicate: boolean;
}

// ---------- recovery requests
export interface RecoveryRequestInput {
  lostReportId: string;
  matchId: string;
  /** Checked against the document by a reviewer; never shown back. */
  answers: { dateOfBirth?: string; numberLast4?: string; distinguishingDetail?: string };
}
