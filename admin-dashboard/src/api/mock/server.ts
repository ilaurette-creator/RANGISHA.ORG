// Mock implementation of the Rangisha API, running inside the browser.
// It behaves like the real server is required to behave:
//   - authenticates every request (bearer token, 10-minute access tokens),
//   - enforces the role → permission matrix and collection-point scoping,
//   - returns masked personal data only, reveals full values only through an
//     audited endpoint, and never returns uploaded files,
//   - applies the business rules (state machine, four-eyes, pickup codes),
//   - writes an audit entry for every privileged action.
// Nothing here is a security boundary in production: it exists so the UI can
// be built and demonstrated without a backend and without real data.

import type {
  AuditEntry, DashboardStats, FoundDocumentDetail, FoundDocumentSummary, IdentityCheck, ImageViewGrant,
  InviteStaffInput, LostDocumentDetail, LostDocumentSummary, Page, Permission, RecoveryAction,
  RecoveryRequestDetail, RecoveryRequestSummary, RecoveryStatus, RejectionReason, RevealedFields,
  ReviewDecisionInput, ReviewResult, RoleCode, SessionResponse, StaffAction, StaffUser,
} from '@/api/types';
import { ROLE_PERMISSIONS, ROLE_REQUIRES_COLLECTION_POINT } from '@/config/permissions';
import { maskDob, maskDocNumber, maskName } from '@/lib/mask';
import { DOCUMENT_TYPES, IDENTITY_CHECKS, REJECTION_REASONS, REVEAL_REASONS, RWANDA_DISTRICTS } from '@/lib/labels';
import { createSeedDb, type Db, type DbFound, type DbLost, type DbRecovery, type DbStaff } from './db';
import { specimenSvg, svgToDataUrl } from './specimen';

export interface MockRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  headers: Record<string, string>;
}

export interface MockResponse {
  status: number;
  data: unknown;
}

class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const MIN = 60_000;
const ACCESS_TTL_MS = 10 * MIN;
const MFA_TTL_MS = 5 * MIN;
const LOCK_AFTER_FAILURES = 5;
const LOCK_MS = 15 * MIN;
const IMAGE_URL_TTL_MS = 60_000;
const REFRESH_LIFETIME_MS = 8 * 60 * MIN; // absolute staff session limit
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
// Simulates the server-side session store behind the httpOnly refresh cookie.
// Mock only: the real refresh token lives in an httpOnly cookie the page cannot read.
const REFRESH_STORE_KEY = 'rangisha.mock.refreshSession';
const CLIENT_IP = '41.186.10.25';

// ----------------------------------------------------------------- state
let db: Db = createSeedDb();
const sessions = new Map<string, { staffId: string; expiresAt: number }>();
const mfaTokens = new Map<string, { staffId: string; expiresAt: number }>();
const pendingTimers: ReturnType<typeof setTimeout>[] = [];

/** Reset all mock state (used by tests). */
export function resetMockServer(now?: number): void {
  db = createSeedDb(now);
  sessions.clear();
  mfaTokens.clear();
  pendingTimers.splice(0).forEach(clearTimeout);
  try { sessionStorage.removeItem(REFRESH_STORE_KEY); } catch { /* no storage */ }
}

/** Read-only access for tests. */
export function mockDb(): Db {
  return db;
}

// ----------------------------------------------------------------- helpers
function randomToken(bytes = 32): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const nowIso = () => new Date().toISOString();

function audit(actor: DbStaff | null, action: string, entityRef: string | null): void {
  db.audit.push({ id: ++db.seq.audit, at: nowIso(), actorStaffId: actor?.id ?? null, action, entityRef, ip: CLIENT_IP });
}

function str(value: unknown, field: string, { min = 1, max = 200 } = {}): string {
  if (typeof value !== 'string') throw new HttpError(422, 'VALIDATION_ERROR', `${field} is required.`);
  const v = value.trim();
  if (v.length < min) throw new HttpError(422, 'VALIDATION_ERROR', `${field} must be at least ${min} characters.`);
  if (v.length > max) throw new HttpError(422, 'VALIDATION_ERROR', `${field} must be at most ${max} characters.`);
  return v;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new HttpError(422, 'VALIDATION_ERROR', `${field} is not valid.`);
  }
  return value as T;
}

function obj(body: unknown): Record<string, unknown> {
  return body && typeof body === 'object' && !(body instanceof FormData) ? (body as Record<string, unknown>) : {};
}

function paginate<T>(items: T[], query: URLSearchParams): Page<T> {
  const page = Math.max(1, Number(query.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.get('pageSize')) || 20));
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize };
}

const staffNumber = (id: string | null | undefined) => db.staff.find((s) => s.id === id)?.staffNumber ?? null;
const pointName = (id: string | null | undefined) => db.points.find((p) => p.id === id)?.name ?? null;

function toStaffUser(s: DbStaff): StaffUser {
  const { passwordSha256: _p, demoTotpCode: _t, failedLogins: _f, lockedUntil: _l, ...user } = s;
  return user;
}

function killSessions(staffId: string): void {
  for (const [token, s] of sessions) if (s.staffId === staffId) sessions.delete(token);
}

// ----------------------------------------------------------------- scoping
function isUploader(staff: DbStaff): boolean {
  return staff.role === 'DOCUMENT_UPLOADER';
}

function canSeeFound(staff: DbStaff, f: DbFound): boolean {
  return !isUploader(staff) || f.collectionPointId === staff.collectionPointId;
}

function canSeeRecovery(staff: DbStaff, r: DbRecovery): boolean {
  return !isUploader(staff) || r.handoverPointId === staff.collectionPointId;
}

// Out-of-scope records answer 404, not 403, so their existence isn't revealed.
function getFound(staff: DbStaff, id: string): DbFound {
  const f = db.found.find((x) => x.id === id);
  if (!f || !canSeeFound(staff, f)) throw new HttpError(404, 'NOT_FOUND', 'Document not found.');
  return f;
}

function getLost(id: string): DbLost {
  const l = db.lost.find((x) => x.id === id);
  if (!l) throw new HttpError(404, 'NOT_FOUND', 'Report not found.');
  return l;
}

function getRecovery(staff: DbStaff, id: string): DbRecovery {
  const r = db.recovery.find((x) => x.id === id);
  if (!r || !canSeeRecovery(staff, r)) throw new HttpError(404, 'NOT_FOUND', 'Recovery request not found.');
  return r;
}

// ----------------------------------------------------------------- serializers (masking happens here)
function lostSummary(l: DbLost): LostDocumentSummary {
  return {
    id: l.id,
    referenceCode: l.referenceCode,
    documentType: l.documentType,
    docNumberMasked: maskDocNumber(l.docNumber),
    holderNameMasked: maskName(l.holderName) ?? '—',
    district: l.district,
    lostFrom: l.lostFrom,
    lostTo: l.lostTo,
    status: l.status,
    matchCount: db.matches.filter((m) => m.lostId === l.id).length,
    createdAt: l.createdAt,
    expiresAt: l.expiresAt,
  };
}

function lostDetail(l: DbLost): LostDocumentDetail {
  return {
    ...lostSummary(l),
    locationNote: l.locationNote,
    policeCertificateRef: l.policeCertificateRef,
    matchedFoundReferences: db.matches
      .filter((m) => m.lostId === l.id)
      .map((m) => db.found.find((f) => f.id === m.foundId)?.referenceCode)
      .filter((x): x is string => Boolean(x)),
    timeline: l.timeline,
  };
}

function foundSummary(f: DbFound): FoundDocumentSummary {
  return {
    id: f.id,
    referenceCode: f.referenceCode,
    documentType: f.documentType,
    docNumberMasked: maskDocNumber(f.docNumber),
    holderNameMasked: maskName(f.holderName),
    district: f.district,
    foundOn: f.foundOn,
    status: f.status,
    custody: f.custody,
    collectionPointId: f.collectionPointId,
    collectionPointName: pointName(f.collectionPointId),
    submittedVia: f.submittedVia,
    submittedByStaffNumber: staffNumber(f.submittedBy),
    reviewedByStaffNumber: staffNumber(f.reviewedBy),
    imageCount: f.images.length,
    createdAt: f.createdAt,
    availableUntil: f.availableUntil,
  };
}

function foundDetail(f: DbFound, viewer: DbStaff): FoundDocumentDetail {
  return {
    ...foundSummary(f),
    locationNote: f.locationNote,
    holderDobMasked: maskDob(f.dob),
    images: f.images.map((img) => ({
      id: img.id,
      purpose: img.purpose,
      scanStatus: img.scanStatus,
      exifStripped: img.exifStripped,
      duplicateOf:
        db.found.find((o) => o.id !== f.id && o.images.some((x) => x.sha === img.sha))?.referenceCode ?? null,
    })),
    rejectionReason: f.rejectionReason,
    reviewNote: f.reviewNote,
    // Collection-point staff never learn which lost report (i.e. which person) a document matches.
    matchedLostReferences: isUploader(viewer)
      ? []
      : db.matches
          .filter((m) => m.foundId === f.id)
          .map((m) => db.lost.find((l) => l.id === m.lostId)?.referenceCode)
          .filter((x): x is string => Boolean(x)),
    timeline: f.timeline,
  };
}

function recoverySummary(r: DbRecovery): RecoveryRequestSummary {
  const f = db.found.find((x) => x.id === r.foundId)!;
  return {
    id: r.id,
    referenceCode: r.referenceCode,
    foundDocumentId: f.id,
    foundReference: f.referenceCode,
    documentType: f.documentType,
    docNumberMasked: maskDocNumber(f.docNumber),
    requesterNameMasked: maskName(r.requesterName) ?? '—',
    status: r.status,
    checks: r.checks,
    handoverPointId: r.handoverPointId,
    handoverPointName: pointName(r.handoverPointId),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function recoveryDetail(r: DbRecovery, viewer: DbStaff): RecoveryRequestDetail {
  const f = db.found.find((x) => x.id === r.foundId)!;
  const canHandOver = ROLE_PERMISSIONS[viewer.role].includes('handover:complete');
  return {
    ...recoverySummary(r),
    custody: f.custody,
    policeCertificateRef: r.policeCertificateRef,
    infoRequestNote: r.infoRequestNote,
    approvals: r.approvals.map((a) => ({ staffNumber: staffNumber(a.staffId) ?? '—', at: a.at })),
    approvalsRequired: f.documentType === 'PASSPORT' ? 2 : 1,
    decisionReason: r.decisionReason,
    pickupCodeExpiresAt: r.pickupCodeExpiresAt,
    pickupFailedAttempts: r.pickupFailedAttempts,
    handedOverAt: r.handedOverAt,
    identityCheck: r.identityCheck,
    timeline: r.timeline,
    // DEMO ONLY — stands in for the code the owner received by SMS and reads out at the counter.
    ...(canHandOver && r.status === 'APPROVED' && r.pickupCode ? { demoPickupCode: r.pickupCode } : {}),
  };
}

// ----------------------------------------------------------------- routing
interface Ctx {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  staff: DbStaff;
}

interface Route {
  method: string;
  regex: RegExp;
  keys: string[];
  permission: Permission | null; // null = any signed-in staff
  isPublic: boolean;
  handler: (ctx: Ctx) => unknown;
}

const routes: Route[] = [];

function route(method: string, path: string, permission: Permission | null, handler: (ctx: Ctx) => unknown, isPublic = false) {
  const keys: string[] = [];
  const regex = new RegExp(
    `^${path.replace(/\//g, '\\/').replace(/:(\w+)/g, (_, k: string) => { keys.push(k); return '([^/]+)'; })}$`,
  );
  routes.push({ method, regex, keys, permission, isPublic, handler });
}

function requirePermission(staff: DbStaff, permission: Permission): void {
  if (!ROLE_PERMISSIONS[staff.role].includes(permission)) {
    audit(staff, 'access.denied', permission);
    throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to perform this action.');
  }
}

// ----------------------------------------------------------------- auth routes
route('POST', '/auth/login', null, async ({ body }) => {
  const b = obj(body);
  const email = str(b.email, 'Email', { max: 254 }).toLowerCase();
  const password = str(b.password, 'Password', { max: 256 });
  const staff = db.staff.find((s) => s.email === email);
  const invalid = new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');

  if (staff?.lockedUntil && staff.lockedUntil > Date.now()) {
    throw new HttpError(423, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again in 15 minutes or contact a Super Admin.');
  }
  if (!staff) {
    await sha256Hex(password); // same work as a real check: no timing difference for unknown emails
    audit(null, 'auth.login_failed', null);
    throw invalid;
  }
  if ((await sha256Hex(password)) !== staff.passwordSha256) {
    staff.failedLogins += 1;
    if (staff.failedLogins >= LOCK_AFTER_FAILURES) staff.lockedUntil = Date.now() + LOCK_MS;
    audit(staff, 'auth.login_failed', null);
    throw invalid;
  }
  if (staff.status === 'SUSPENDED' || staff.status === 'REVOKED') {
    throw new HttpError(403, 'ACCOUNT_DISABLED', 'This account is disabled. Contact a Super Admin.');
  }
  if (staff.status === 'INVITED' || !staff.mfaEnrolled) {
    throw new HttpError(403, 'MFA_SETUP_REQUIRED', 'Finish setting up two-step verification from your invitation email.');
  }
  const mfaToken = randomToken();
  mfaTokens.set(mfaToken, { staffId: staff.id, expiresAt: Date.now() + MFA_TTL_MS });
  return { mfaToken };
}, true);

function issueSession(staff: DbStaff): SessionResponse {
  const accessToken = randomToken();
  sessions.set(accessToken, { staffId: staff.id, expiresAt: Date.now() + ACCESS_TTL_MS });
  return {
    accessToken,
    expiresInSeconds: ACCESS_TTL_MS / 1000,
    user: toStaffUser(staff),
    permissions: [...ROLE_PERMISSIONS[staff.role]],
  };
}

route('POST', '/auth/mfa/verify', null, ({ body }) => {
  const b = obj(body);
  const pending = mfaTokens.get(String(b.mfaToken ?? ''));
  if (!pending || pending.expiresAt < Date.now()) {
    throw new HttpError(401, 'MFA_EXPIRED', 'Your sign-in session expired. Please start again.');
  }
  const staff = db.staff.find((s) => s.id === pending.staffId)!;
  const code = String(b.code ?? '');
  if (!/^\d{6}$/.test(code) || code !== staff.demoTotpCode) {
    staff.failedLogins += 1;
    if (staff.failedLogins >= LOCK_AFTER_FAILURES) {
      staff.lockedUntil = Date.now() + LOCK_MS;
      mfaTokens.delete(String(b.mfaToken));
    }
    audit(staff, 'auth.mfa_failed', null);
    throw new HttpError(401, 'INVALID_CODE', 'That code is not valid. Check your authenticator app.');
  }
  mfaTokens.delete(String(b.mfaToken));
  staff.failedLogins = 0;
  staff.lockedUntil = null;
  staff.lastLoginAt = nowIso();
  sessionStorage.setItem(REFRESH_STORE_KEY, JSON.stringify({ staffId: staff.id, expiresAt: Date.now() + REFRESH_LIFETIME_MS }));
  audit(staff, 'auth.login', null);
  return issueSession(staff);
}, true);

route('POST', '/auth/refresh', null, () => {
  const raw = sessionStorage.getItem(REFRESH_STORE_KEY);
  const stored = raw ? (JSON.parse(raw) as { staffId: string; expiresAt: number }) : null;
  const staff = stored && stored.expiresAt > Date.now() ? db.staff.find((s) => s.id === stored.staffId) : undefined;
  if (!staff || staff.status !== 'ACTIVE') {
    sessionStorage.removeItem(REFRESH_STORE_KEY);
    throw new HttpError(401, 'SESSION_EXPIRED', 'Please sign in again.');
  }
  return issueSession(staff);
}, true);

route('POST', '/auth/logout', null, ({ staff }) => {
  killSessions(staff.id);
  sessionStorage.removeItem(REFRESH_STORE_KEY);
  audit(staff, 'auth.logout', null);
  return { ok: true };
});

route('GET', '/auth/me', null, ({ staff }) => ({
  user: toStaffUser(staff),
  permissions: [...ROLE_PERMISSIONS[staff.role]],
}));

route('GET', '/collection-points', null, () => db.points);

// ----------------------------------------------------------------- dashboard
const DAY = 86_400_000;

function weekStart(ms: number): number {
  const d = new Date(ms);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
}

route('GET', '/dashboard/stats', 'dashboard:view', ({ staff }): DashboardStats => {
  const now = Date.now();
  const scoped = isUploader(staff);
  const found = db.found.filter((f) => canSeeFound(staff, f));
  const recovery = db.recovery.filter((r) => canSeeRecovery(staff, r));
  const completedIn = (from: number, to: number) =>
    recovery.filter((r) => r.status === 'COMPLETED' && r.handedOverAt
      && new Date(r.handedOverAt).getTime() >= from && new Date(r.handedOverAt).getTime() < to).length;
  const returned30 = completedIn(now - 30 * DAY, now + 1);
  const returnedPrev30 = completedIn(now - 60 * DAY, now - 30 * DAY);

  const thisWeek = weekStart(now);
  const weekly = Array.from({ length: 12 }, (_, i) => {
    const start = thisWeek - (11 - i) * 7 * DAY;
    const end = start + 7 * DAY;
    const inWeek = (iso: string | null) => iso !== null && new Date(iso).getTime() >= start && new Date(iso).getTime() < end;
    return {
      weekStart: new Date(start).toISOString(),
      found: found.filter((f) => inWeek(f.createdAt)).length,
      returned: recovery.filter((r) => r.status === 'COMPLETED' && inWeek(r.handedOverAt)).length,
    };
  });

  const last90 = found.filter((f) => new Date(f.createdAt).getTime() > now - 90 * DAY && f.status !== 'REJECTED');
  const byType = DOCUMENT_TYPES
    .map((t) => ({ documentType: t, count: last90.filter((f) => f.documentType === t).length }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);

  const published = last90.filter((f) => !['SUBMITTED', 'UNDER_REVIEW'].includes(f.status));
  const recoveryRate = published.length
    ? Math.round((published.filter((f) => f.status === 'RETURNED').length / published.length) * 100)
    : 0;

  const pending = found.filter((f) => f.status === 'UNDER_REVIEW' || f.status === 'SUBMITTED');
  const approved = recovery.filter((r) => r.status === 'APPROVED');
  const delta = { value: returned30 - returnedPrev30, period: 'previous 30 days', upIsGood: true };

  const tiles: DashboardStats['tiles'] = scoped
    ? [
        { key: 'in_custody', label: 'Documents in custody', value: found.filter((f) => f.custody === 'AT_COLLECTION_POINT' && !['RETURNED', 'TRANSFERRED_TO_AUTHORITY'].includes(f.status)).length },
        { key: 'pickups_due', label: 'Owners expected for pickup', value: approved.length },
        { key: 'returned_30d', label: 'Handed over, last 30 days', value: returned30, delta },
        { key: 'my_pending', label: 'Your submissions awaiting review', value: pending.length },
      ]
    : [
        { key: 'open_lost', label: 'Open lost reports', value: db.lost.filter((l) => ['OPEN', 'POSSIBLE_MATCH', 'RECOVERY_REQUESTED'].includes(l.status)).length },
        { key: 'awaiting_review', label: 'Submissions awaiting review', value: pending.length },
        { key: 'awaiting_handover', label: 'Approved, awaiting pickup', value: approved.length },
        { key: 'returned_30d', label: 'Returned, last 30 days', value: returned30, delta },
        { key: 'recovery_rate', label: 'Recovery rate, last 90 days', value: recoveryRate, unit: '%' },
      ];

  return {
    scope: scoped ? 'COLLECTION_POINT' : 'NATIONAL',
    scopeName: scoped ? pointName(staff.collectionPointId) ?? '' : 'All of Rwanda',
    tiles,
    weekly,
    byType,
    oldestPending: pending
      .filter((f) => f.status === 'UNDER_REVIEW')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(0, 5)
      .map((f) => ({ id: f.id, referenceCode: f.referenceCode, documentType: f.documentType, createdAt: f.createdAt })),
    pickupsDue: approved
      .sort((a, b) => (a.pickupCodeExpiresAt ?? '').localeCompare(b.pickupCodeExpiresAt ?? ''))
      .slice(0, 5)
      .map((r) => ({
        id: r.id,
        referenceCode: r.referenceCode,
        documentType: db.found.find((f) => f.id === r.foundId)!.documentType,
        pickupCodeExpiresAt: r.pickupCodeExpiresAt,
      })),
  };
});

// ----------------------------------------------------------------- lost documents
route('GET', '/lost-documents', 'lost:view', ({ query }) => {
  const status = query.get('status');
  const type = query.get('type');
  const district = query.get('district');
  const q = query.get('q')?.trim().toUpperCase();
  const items = db.lost
    .filter((l) => (!status || l.status === status) && (!type || l.documentType === type)
      && (!district || l.district === district) && (!q || l.referenceCode.includes(q)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(lostSummary);
  return paginate(items, query);
});

route('GET', '/lost-documents/:id', 'lost:view', ({ params }) => lostDetail(getLost(params.id!)));

route('POST', '/lost-documents/:id/reveal', 'pii:view_decrypted', ({ params, body, staff }): RevealedFields => {
  oneOf(obj(body).reason, Object.keys(REVEAL_REASONS), 'Reason');
  const l = getLost(params.id!);
  audit(staff, 'pii.reveal', l.referenceCode);
  return { docNumber: l.docNumber, holderName: l.holderName, dateOfBirth: l.dob };
});

// ----------------------------------------------------------------- found documents
route('GET', '/found-documents', 'found:view', ({ query, staff }) => {
  const status = query.get('status');
  const type = query.get('type');
  const district = query.get('district');
  const custody = query.get('custody');
  const q = query.get('q')?.trim().toUpperCase();
  const items = db.found
    .filter((f) => canSeeFound(staff, f))
    .filter((f) => (!status || f.status === status) && (!type || f.documentType === type)
      && (!district || f.district === district) && (!custody || f.custody === custody)
      && (!q || f.referenceCode.includes(q)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(foundSummary);
  return paginate(items, query);
});

route('GET', '/found-documents/:id', 'found:view', ({ params, staff }) => foundDetail(getFound(staff, params.id!), staff));

route('POST', '/found-documents', 'found:create', ({ body, staff }) => {
  if (!(body instanceof FormData)) throw new HttpError(400, 'BAD_REQUEST', 'Expected multipart form data.');
  const field = (k: string) => {
    const v = body.get(k);
    return typeof v === 'string' ? v.trim() : '';
  };
  const documentType = oneOf(field('documentType'), DOCUMENT_TYPES, 'Document type');
  const docNumber = field('docNumber').replace(/[\s-]/g, '').toUpperCase();
  const holderName = field('holderName');
  const dob = field('dateOfBirth');
  const foundOn = field('foundOn');
  const district = oneOf(field('district'), RWANDA_DISTRICTS, 'District');

  if (!docNumber && !holderName) throw new HttpError(422, 'VALIDATION_ERROR', 'Enter the document number or the name on the document.');
  if (documentType === 'NATIONAL_ID' && docNumber && !/^\d{16}$/.test(docNumber)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'A National ID number has 16 digits.');
  }
  if (documentType === 'BANK_CARD' && docNumber && !/^\d{4}$/.test(docNumber)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'For bank cards enter only the last 4 digits.');
  }
  if (holderName.length > 120) throw new HttpError(422, 'VALIDATION_ERROR', 'Name is too long.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(foundOn)) throw new HttpError(422, 'VALIDATION_ERROR', 'Date found is required.');
  const foundMs = new Date(`${foundOn}T00:00:00Z`).getTime();
  if (foundMs > Date.now() || foundMs < Date.now() - 60 * DAY) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Date found must be within the last 60 days.');
  }
  if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) throw new HttpError(422, 'VALIDATION_ERROR', 'Date of birth is not valid.');

  const files = (['DOCUMENT_FRONT', 'DOCUMENT_BACK'] as const)
    .map((purpose) => ({ purpose, file: body.get(purpose) }))
    .filter((x): x is { purpose: 'DOCUMENT_FRONT' | 'DOCUMENT_BACK'; file: File } => x.file instanceof File);
  if (!files.some((f) => f.purpose === 'DOCUMENT_FRONT')) throw new HttpError(422, 'VALIDATION_ERROR', 'A photo of the front is required.');
  for (const { file } of files) {
    if (!ALLOWED_MIME.includes(file.type)) throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Photos must be JPEG, PNG, WebP or HEIC.');
    if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, 'FILE_TOO_LARGE', 'Each photo must be 8 MB or smaller.');
  }
  // The file bytes are intentionally discarded: demo mode never stores or shows uploads.

  const year = new Date().getUTCFullYear();
  const id = `found-${String(++db.seq.found).padStart(4, '0')}`;
  const created = nowIso();
  const f: DbFound = {
    id,
    referenceCode: `RGS-F-${year}-${String(db.seq.found).padStart(7, '0')}`,
    documentType,
    docNumber: docNumber || null,
    holderName: holderName || null,
    dob: dob || null,
    district,
    foundOn,
    locationNote: field('locationNote').slice(0, 300) || null,
    status: 'SUBMITTED',
    custody: 'AT_COLLECTION_POINT',
    collectionPointId: staff.collectionPointId,
    submittedVia: 'COLLECTION_POINT',
    submittedBy: staff.id,
    reviewedBy: null,
    rejectionReason: null,
    reviewNote: null,
    images: files.map(({ purpose }) => ({
      id: `img-${randomToken(4)}`, purpose, scanStatus: 'PENDING', exifStripped: false, sha: randomToken(8), seed: Math.floor(Math.random() * 9999),
    })),
    createdAt: created,
    availableUntil: null,
    timeline: [{ at: created, label: 'Logged at collection point; document in custody', actor: staff.staffNumber }],
  };
  db.found.push(f);
  audit(staff, 'found_document.create', f.referenceCode);

  // Simulate the asynchronous malware scan + EXIF strip done by the Celery worker.
  pendingTimers.push(setTimeout(() => {
    f.images.forEach((img) => { img.scanStatus = 'CLEAN'; img.exifStripped = true; });
    f.status = 'UNDER_REVIEW';
    f.timeline.push({ at: nowIso(), label: 'Images scanned clean, EXIF removed', actor: 'System' });
  }, 4000));

  return foundDetail(f, staff);
});

route('POST', '/found-documents/:id/reveal', 'pii:view_decrypted', ({ params, body, staff }): RevealedFields => {
  oneOf(obj(body).reason, Object.keys(REVEAL_REASONS), 'Reason');
  const f = getFound(staff, params.id!);
  audit(staff, 'pii.reveal', f.referenceCode);
  return { docNumber: f.docNumber, holderName: f.holderName, dateOfBirth: f.dob };
});

route('POST', '/found-documents/:id/review', 'found:review', ({ params, body, staff }): ReviewResult => {
  const f = getFound(staff, params.id!);
  const input = obj(body) as Partial<ReviewDecisionInput>;
  if (f.status !== 'UNDER_REVIEW') throw new HttpError(409, 'INVALID_STATE', 'This submission is not awaiting review.');
  if (f.submittedBy === staff.id) throw new HttpError(409, 'FOUR_EYES', 'You cannot review a document you submitted.');
  const decision = oneOf(input.decision, ['APPROVE', 'REJECT'] as const, 'Decision');
  const at = nowIso();
  let matchesFound = 0;

  if (decision === 'APPROVE') {
    const c = input.corrections ?? {};
    if (c.documentType) f.documentType = oneOf(c.documentType, DOCUMENT_TYPES, 'Document type');
    if (c.district) f.district = oneOf(c.district, RWANDA_DISTRICTS, 'District');
    if (c.foundOn) f.foundOn = c.foundOn;
    f.status = 'AVAILABLE';
    f.reviewedBy = staff.id;
    f.availableUntil = new Date(Date.now() + 90 * DAY).toISOString();
    f.reviewNote = typeof input.note === 'string' ? input.note.slice(0, 500) || null : null;
    f.timeline.push({ at, label: 'Verified and published', actor: staff.staffNumber, tone: 'good' });
    audit(staff, 'found_document.approve', f.referenceCode);

    // Matching engine (exact number match on the blind index, same document type).
    if (f.docNumber) {
      const lostMatches = db.lost.filter((l) => l.documentType === f.documentType && l.docNumber === f.docNumber
        && (l.status === 'OPEN' || l.status === 'POSSIBLE_MATCH'));
      for (const l of lostMatches) {
        db.matches.push({ lostId: l.id, foundId: f.id });
        l.status = 'POSSIBLE_MATCH';
        l.timeline.push({ at, label: `Possible match: ${f.referenceCode}`, actor: 'System', tone: 'warning' });
        f.timeline.push({ at, label: `Matched with lost report ${l.referenceCode}`, actor: 'System' });
      }
      matchesFound = lostMatches.length;
      if (matchesFound > 0) f.status = 'MATCHED';
    }
  } else {
    const reason = oneOf(input.rejectionReason, Object.keys(REJECTION_REASONS) as RejectionReason[], 'Rejection reason');
    const note = typeof input.note === 'string' ? input.note.trim() : '';
    if (reason === 'OTHER' && note.length < 10) throw new HttpError(422, 'VALIDATION_ERROR', 'Explain the rejection in at least 10 characters.');
    f.status = 'REJECTED';
    f.reviewedBy = staff.id;
    f.rejectionReason = reason;
    f.reviewNote = note || null;
    f.timeline.push({ at, label: `Rejected: ${REJECTION_REASONS[reason]}`, actor: staff.staffNumber, tone: 'critical' });
    audit(staff, 'found_document.reject', f.referenceCode);
  }
  return { document: foundDetail(f, staff), matchesFound };
});

route('GET', '/submissions', 'submissions:view', ({ query, staff }) => {
  const status = query.get('status');
  const items = db.found
    .filter((f) => canSeeFound(staff, f) && (f.status === 'SUBMITTED' || f.status === 'UNDER_REVIEW'))
    .filter((f) => !status || f.status === status)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(foundSummary);
  return paginate(items, query);
});

route('POST', '/images/:id/view', 'image:view_original', ({ params, body, staff }): ImageViewGrant => {
  oneOf(obj(body).reason, Object.keys(REVEAL_REASONS), 'Reason');
  const f = db.found.find((x) => x.images.some((i) => i.id === params.id));
  const img = f?.images.find((i) => i.id === params.id);
  if (!f || !img || !canSeeFound(staff, f)) throw new HttpError(404, 'NOT_FOUND', 'Image not found.');
  if (img.scanStatus !== 'CLEAN') throw new HttpError(409, 'NOT_SCANNED', 'This image has not passed the security scan.');
  const at = new Date();
  const watermark = `${staff.staffNumber} · ${at.toISOString().slice(0, 16).replace('T', ' ')} UTC · CONFIDENTIAL`;
  audit(staff, 'image.view_original', f.referenceCode);
  return {
    url: svgToDataUrl(specimenSvg({ documentType: f.documentType, side: img.purpose, watermark, seed: img.seed })),
    expiresAt: new Date(at.getTime() + IMAGE_URL_TTL_MS).toISOString(),
    watermark,
  };
});

// ----------------------------------------------------------------- recovery
route('GET', '/recovery-requests', 'recovery:view', ({ query, staff }) => {
  const status = query.get('status');
  const q = query.get('q')?.trim().toUpperCase();
  const items = db.recovery
    .filter((r) => canSeeRecovery(staff, r) && (!status || r.status === status))
    .filter((r) => !q || r.referenceCode.includes(q) || db.found.find((f) => f.id === r.foundId)?.referenceCode.includes(q))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(recoverySummary);
  return paginate(items, query);
});

route('GET', '/recovery-requests/summary', 'recovery:view', ({ staff }) => {
  const counts = {} as Record<RecoveryStatus, number>;
  for (const r of db.recovery) if (canSeeRecovery(staff, r)) counts[r.status] = (counts[r.status] ?? 0) + 1;
  return counts;
});

route('GET', '/recovery-requests/:id', 'recovery:view', ({ params, staff }) => recoveryDetail(getRecovery(staff, params.id!), staff));

route('POST', '/recovery-requests/:id/actions', 'recovery:view', ({ params, body, staff }) => {
  const r = getRecovery(staff, params.id!);
  const f = db.found.find((x) => x.id === r.foundId)!;
  const l = r.lostId ? db.lost.find((x) => x.id === r.lostId) : undefined;
  const input = obj(body) as Partial<RecoveryAction> & Record<string, unknown>;
  const at = nowIso();
  const conflict = (msg: string) => new HttpError(409, 'INVALID_STATE', msg);
  const touch = (label: string, tone?: 'good' | 'warning' | 'critical') => {
    r.timeline.push({ at, label, actor: staff.staffNumber, ...(tone ? { tone } : {}) });
    r.updatedAt = at;
  };

  switch (input.action) {
    case 'START_REVIEW': {
      requirePermission(staff, 'recovery:decide');
      if (r.status !== 'SUBMITTED' && r.status !== 'INFO_REQUESTED') throw conflict('Review can only start on a new or answered request.');
      r.status = 'UNDER_REVIEW';
      touch('Review started');
      audit(staff, 'recovery_request.start_review', r.referenceCode);
      break;
    }
    case 'REQUEST_INFO': {
      requirePermission(staff, 'recovery:decide');
      if (r.status !== 'UNDER_REVIEW') throw conflict('Start the review first.');
      r.infoRequestNote = str(input.note, 'Note', { min: 10, max: 500 });
      r.status = 'INFO_REQUESTED';
      touch('More information requested', 'warning');
      audit(staff, 'recovery_request.request_info', r.referenceCode);
      break;
    }
    case 'APPROVE': {
      requirePermission(staff, 'recovery:decide');
      if (r.status !== 'UNDER_REVIEW') throw conflict('Only requests under review can be approved.');
      if (f.reviewedBy === staff.id) {
        throw new HttpError(409, 'FOUR_EYES', 'You published this document, so another reviewer must decide this request.');
      }
      if (r.approvals.some((a) => a.staffId === staff.id)) {
        throw new HttpError(409, 'FOUR_EYES', 'You have already approved. A second, different reviewer must approve.');
      }
      const reason = str(input.reason, 'Reason', { min: 10, max: 500 });
      const pointId = oneOf(input.handoverPointId, db.points.map((p) => p.id), 'Handover point');
      if (f.custody === 'AT_COLLECTION_POINT' && f.collectionPointId !== pointId) {
        throw new HttpError(409, 'WRONG_POINT', `The document is held at ${pointName(f.collectionPointId)}. Choose that point.`);
      }
      r.approvals.push({ staffId: staff.id, at });
      const required = f.documentType === 'PASSPORT' ? 2 : 1;
      if (r.approvals.length < required) {
        touch(`Approval ${r.approvals.length} of ${required} recorded`, 'good');
        audit(staff, 'recovery_request.approve_partial', r.referenceCode);
        break;
      }
      r.status = 'APPROVED';
      r.decisionReason = reason;
      r.handoverPointId = pointId;
      r.pickupCode = String(Math.floor(100000 + Math.random() * 900000));
      r.pickupCodeExpiresAt = new Date(Date.now() + 7 * DAY).toISOString();
      r.pickupFailedAttempts = 0;
      f.collectionPointId = pointId;
      f.status = 'AWAITING_HANDOVER';
      f.timeline.push({ at, label: `Recovery ${r.referenceCode} approved`, actor: staff.staffNumber });
      touch('Approved; pickup code sent to owner by SMS', 'good');
      audit(staff, 'recovery_request.approve', r.referenceCode);
      break;
    }
    case 'REJECT': {
      requirePermission(staff, 'recovery:decide');
      if (!['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'].includes(r.status)) throw conflict('This request is already decided.');
      r.decisionReason = str(input.reason, 'Reason', { min: 10, max: 500 });
      r.status = 'REJECTED';
      if (f.status === 'RECOVERY_REQUESTED') {
        f.status = db.matches.some((m) => m.foundId === f.id) ? 'MATCHED' : 'AVAILABLE';
      }
      if (l && l.status === 'RECOVERY_REQUESTED') l.status = 'OPEN';
      touch('Rejected: ownership not proven', 'critical');
      audit(staff, 'recovery_request.reject', r.referenceCode);
      break;
    }
    case 'CONFIRM_CUSTODY': {
      requirePermission(staff, 'custody:receive');
      if (r.status !== 'APPROVED') throw conflict('Only approved requests wait for a drop-off.');
      if (staff.collectionPointId !== r.handoverPointId) throw new HttpError(403, 'WRONG_POINT', 'This handover is at another collection point.');
      if (f.custody !== 'WITH_FINDER') throw conflict('The document is already at the collection point.');
      f.custody = 'AT_COLLECTION_POINT';
      f.timeline.push({ at, label: `Received at ${pointName(staff.collectionPointId)}`, actor: staff.staffNumber });
      touch('Document received at collection point');
      audit(staff, 'custody.receive', f.referenceCode);
      break;
    }
    case 'COMPLETE_HANDOVER': {
      requirePermission(staff, 'handover:complete');
      if (r.status !== 'APPROVED') throw conflict('This request is not awaiting pickup.');
      if (staff.collectionPointId !== r.handoverPointId) throw new HttpError(403, 'WRONG_POINT', 'This handover is at another collection point.');
      if (f.custody !== 'AT_COLLECTION_POINT') throw conflict('Confirm the document has been received at your point first.');
      if (r.pickupFailedAttempts >= 5) throw new HttpError(423, 'PICKUP_LOCKED', 'Too many wrong codes. A reviewer must re-issue the pickup code.');
      if (r.pickupCodeExpiresAt && r.pickupCodeExpiresAt < at) throw new HttpError(410, 'PICKUP_EXPIRED', 'The pickup code has expired.');
      const identityCheck = oneOf(input.identityCheck, Object.keys(IDENTITY_CHECKS) as IdentityCheck[], 'Identity check');
      if (String(input.pickupCode ?? '') !== r.pickupCode) {
        r.pickupFailedAttempts += 1;
        audit(staff, 'handover.code_failed', r.referenceCode);
        const left = 5 - r.pickupFailedAttempts;
        throw new HttpError(422, 'INVALID_PICKUP_CODE', `Pickup code is incorrect. ${left} attempt${left === 1 ? '' : 's'} left.`);
      }
      r.status = 'COMPLETED';
      r.pickupCode = null;
      r.handedOverAt = at;
      r.handedOverBy = staff.id;
      r.identityCheck = identityCheck;
      f.status = 'RETURNED';
      f.custody = 'RETURNED_TO_OWNER';
      f.timeline.push({ at, label: 'Returned to owner', actor: staff.staffNumber, tone: 'good' });
      if (l) {
        l.status = 'RECOVERED';
        l.timeline.push({ at, label: 'Recovered', actor: 'System', tone: 'good' });
      }
      touch('Handed over to owner', 'good');
      audit(staff, 'handover.complete', r.referenceCode);
      break;
    }
    default:
      throw new HttpError(422, 'VALIDATION_ERROR', 'Unknown action.');
  }
  return recoveryDetail(r, staff);
});

// ----------------------------------------------------------------- staff management
route('GET', '/staff', 'users:manage', ({ query }) => {
  const role = query.get('role');
  const status = query.get('status');
  const q = query.get('q')?.trim().toLowerCase();
  const items = db.staff
    .filter((s) => (!role || s.role === role) && (!status || s.status === status)
      && (!q || s.fullName.toLowerCase().includes(q) || s.email.includes(q) || s.staffNumber.toLowerCase().includes(q)))
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .map(toStaffUser);
  return paginate(items, query);
});

const ROLES = Object.keys(ROLE_PERMISSIONS) as RoleCode[];

function validatePoint(role: RoleCode, pointId: unknown): string | null {
  if (ROLE_REQUIRES_COLLECTION_POINT[role]) return oneOf(pointId, db.points.map((p) => p.id), 'Collection point');
  return null;
}

function isLastActiveSuperAdmin(target: DbStaff): boolean {
  return target.role === 'SUPER_ADMIN' && target.status === 'ACTIVE'
    && db.staff.filter((s) => s.role === 'SUPER_ADMIN' && s.status === 'ACTIVE').length === 1;
}

route('POST', '/staff', 'users:manage', ({ body, staff }) => {
  const b = obj(body) as Partial<InviteStaffInput>;
  const fullName = str(b.fullName, 'Full name', { min: 3, max: 120 });
  const email = str(b.email, 'Email', { max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(422, 'VALIDATION_ERROR', 'Email is not valid.');
  if (db.staff.some((s) => s.email === email)) throw new HttpError(409, 'EMAIL_TAKEN', 'A staff account with this email already exists.');
  const role = oneOf(b.role, ROLES, 'Role');
  const collectionPointId = validatePoint(role, b.collectionPointId);
  const n = ++db.seq.staff;
  const s: DbStaff = {
    id: `st-${randomToken(4)}`,
    fullName,
    email,
    staffNumber: role === 'DOCUMENT_UPLOADER' ? `CP-${String(4000 + n)}` : `RGS-${String(100 + n).padStart(3, '0')}`,
    role,
    collectionPointId,
    status: 'INVITED',
    mfaEnrolled: false,
    lastLoginAt: null,
    createdAt: nowIso(),
    passwordSha256: randomToken(), // unusable until the invitee sets a password
    demoTotpCode: randomToken(3),
    failedLogins: 0,
    lockedUntil: null,
  };
  db.staff.push(s);
  audit(staff, 'staff.invite', s.staffNumber);
  return toStaffUser(s);
});

route('POST', '/staff/:id/actions', 'users:manage', ({ params, body, staff }) => {
  const target = db.staff.find((s) => s.id === params.id);
  if (!target) throw new HttpError(404, 'NOT_FOUND', 'Staff member not found.');
  const input = obj(body) as Partial<StaffAction> & Record<string, unknown>;
  if (target.id === staff.id) {
    throw new HttpError(409, 'SELF_CHANGE', 'You cannot change your own account here. Ask another Super Admin.');
  }
  switch (input.action) {
    case 'CHANGE_ROLE': {
      const role = oneOf(input.role, ROLES, 'Role');
      if (role !== 'SUPER_ADMIN' && isLastActiveSuperAdmin(target)) {
        throw new HttpError(409, 'LAST_SUPER_ADMIN', 'At least one active Super Admin must remain.');
      }
      target.collectionPointId = validatePoint(role, input.collectionPointId);
      target.role = role;
      killSessions(target.id); // new permissions apply from the next sign-in
      audit(staff, 'staff.change_role', target.staffNumber);
      break;
    }
    case 'SUSPEND':
      if (target.status !== 'ACTIVE' && target.status !== 'INVITED') throw new HttpError(409, 'INVALID_STATE', 'Only active or invited accounts can be suspended.');
      if (isLastActiveSuperAdmin(target)) throw new HttpError(409, 'LAST_SUPER_ADMIN', 'At least one active Super Admin must remain.');
      target.status = 'SUSPENDED';
      killSessions(target.id);
      audit(staff, 'staff.suspend', target.staffNumber);
      break;
    case 'REACTIVATE':
      if (target.status !== 'SUSPENDED') throw new HttpError(409, 'INVALID_STATE', 'Only suspended accounts can be reactivated.');
      target.status = target.mfaEnrolled ? 'ACTIVE' : 'INVITED';
      audit(staff, 'staff.reactivate', target.staffNumber);
      break;
    case 'RESET_MFA':
      if (target.status === 'REVOKED') throw new HttpError(409, 'INVALID_STATE', 'This account is revoked.');
      if (isLastActiveSuperAdmin(target)) throw new HttpError(409, 'LAST_SUPER_ADMIN', 'At least one active Super Admin must remain.');
      target.mfaEnrolled = false;
      target.status = 'INVITED';
      killSessions(target.id);
      audit(staff, 'staff.reset_mfa', target.staffNumber);
      break;
    case 'REVOKE':
      if (isLastActiveSuperAdmin(target)) throw new HttpError(409, 'LAST_SUPER_ADMIN', 'At least one active Super Admin must remain.');
      target.status = 'REVOKED';
      killSessions(target.id);
      audit(staff, 'staff.revoke', target.staffNumber);
      break;
    default:
      throw new HttpError(422, 'VALIDATION_ERROR', 'Unknown action.');
  }
  return toStaffUser(target);
});

// ----------------------------------------------------------------- audit
route('GET', '/audit-logs', 'audit:read', ({ query }) => {
  const action = query.get('action');
  const q = query.get('q')?.trim().toUpperCase();
  const items: AuditEntry[] = db.audit
    .filter((a) => (!action || a.action.startsWith(action)) && (!q || (a.entityRef ?? '').toUpperCase().includes(q)
      || (staffNumber(a.actorStaffId) ?? '').toUpperCase().includes(q)))
    .sort((a, b) => b.id - a.id)
    .map((a) => ({
      id: a.id,
      at: a.at,
      actorStaffNumber: staffNumber(a.actorStaffId),
      actorType: a.actorStaffId ? 'ADMIN' : 'SYSTEM',
      action: a.action,
      entityRef: a.entityRef,
      ip: a.ip,
    }));
  return paginate(items, query);
});

// ----------------------------------------------------------------- dispatcher
export async function handleMockRequest(req: MockRequest): Promise<MockResponse> {
  try {
    const match = routes
      .map((r) => ({ r, m: r.method === req.method ? r.regex.exec(req.path) : null }))
      .find((x) => x.m);
    if (!match || !match.m) throw new HttpError(404, 'NOT_FOUND', 'Not found.');
    const { r, m } = match;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1]!)]));

    let staff: DbStaff | null = null;
    if (!r.isPublic) {
      const token = (req.headers.Authorization ?? '').replace(/^Bearer /, '');
      const session = sessions.get(token);
      if (!session || session.expiresAt < Date.now()) {
        sessions.delete(token);
        throw new HttpError(401, 'TOKEN_EXPIRED', 'Your session has expired.');
      }
      staff = db.staff.find((s) => s.id === session.staffId) ?? null;
      if (!staff || staff.status !== 'ACTIVE') throw new HttpError(401, 'TOKEN_EXPIRED', 'Your session has expired.');
      if (r.permission) requirePermission(staff, r.permission);
    }
    const data = await r.handler({ params, query: req.query, body: req.body, staff: staff as DbStaff });
    return { status: 200, data };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, data: { status: e.status, code: e.code, message: e.message } };
    console.error('[mock api] unexpected error', e);
    return { status: 500, data: { status: 500, code: 'INTERNAL', message: 'Something went wrong.' } };
  }
}
