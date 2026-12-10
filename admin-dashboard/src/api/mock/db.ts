// In-memory "database" for the mock API: a realistic but entirely FICTIONAL
// data set. This module plays the role of the server + PostgreSQL: it holds the
// full (in production: encrypted) values, which never leave the mock server
// except through the audited reveal endpoint.
//
// Fictional-data safeguards:
// - People are random combinations of common given/family names (no real person).
// - National ID numbers start with "0" (real Rwandan NIDs never do); passport
//   numbers use the "ZZ" prefix. Phone numbers are never generated at all.
// - Emails use the reserved .test top-level domain.
// - Images are generated "SPECIMEN" drawings, never photos of real documents.

import type {
  ChallengeChecks, CollectionPoint, Custody, DocumentTypeCode, FoundStatus, IdentityCheck, LostStatus,
  RecoveryStatus, RejectionReason, StaffUser, TimelineEvent,
} from '@/api/types';
import { createRng, FAMILY_NAMES, GIVEN_NAMES, type Rng } from './random';

export interface DbStaff extends StaffUser {
  passwordSha256: string;      // mock only — the real API stores argon2id
  demoTotpCode: string;        // mock only — the real API verifies RFC 6238 TOTP
  failedLogins: number;
  lockedUntil: number | null;
}

export interface DbImage {
  id: string;
  purpose: 'DOCUMENT_FRONT' | 'DOCUMENT_BACK';
  scanStatus: 'PENDING' | 'CLEAN' | 'INFECTED' | 'INVALID';
  exifStripped: boolean;
  sha: string;
  seed: number;
}

export interface DbLost {
  id: string;
  referenceCode: string;
  documentType: DocumentTypeCode;
  docNumber: string | null;
  holderName: string;
  dob: string | null;
  district: string | null;
  lostFrom: string;
  lostTo: string;
  locationNote: string | null;
  policeCertificateRef: string | null;
  status: LostStatus;
  createdAt: string;
  expiresAt: string;
  timeline: TimelineEvent[];
}

export interface DbFound {
  id: string;
  referenceCode: string;
  documentType: DocumentTypeCode;
  docNumber: string | null;
  holderName: string | null;
  dob: string | null;
  district: string;
  foundOn: string;
  locationNote: string | null;
  status: FoundStatus;
  custody: Custody;
  collectionPointId: string | null;
  submittedVia: 'CITIZEN_APP' | 'COLLECTION_POINT';
  submittedBy: string | null;   // staff id
  reviewedBy: string | null;    // staff id
  rejectionReason: RejectionReason | null;
  reviewNote: string | null;
  images: DbImage[];
  createdAt: string;
  availableUntil: string | null;
  timeline: TimelineEvent[];
}

export interface DbRecovery {
  id: string;
  referenceCode: string;
  foundId: string;
  lostId: string | null;
  requesterName: string;
  status: RecoveryStatus;
  checks: ChallengeChecks;
  handoverPointId: string | null;
  policeCertificateRef: string | null;
  infoRequestNote: string | null;
  approvals: { staffId: string; at: string }[];
  decisionReason: string | null;
  pickupCode: string | null;
  pickupCodeExpiresAt: string | null;
  pickupFailedAttempts: number;
  handedOverAt: string | null;
  handedOverBy: string | null;
  identityCheck: IdentityCheck | null;
  createdAt: string;
  updatedAt: string;
  timeline: TimelineEvent[];
}

export interface DbAudit {
  id: number;
  at: string;
  actorStaffId: string | null;
  action: string;
  entityRef: string | null;
  ip: string | null;
}

export interface Db {
  points: CollectionPoint[];
  staff: DbStaff[];
  lost: DbLost[];
  found: DbFound[];
  matches: { lostId: string; foundId: string }[];
  recovery: DbRecovery[];
  audit: DbAudit[];
  seq: { lost: number; found: number; recovery: number; audit: number; staff: number };
}

// -------------------------------------------------------------------- constants
export const DEMO_PASSWORD = 'Rangisha#Demo2026';
export const DEMO_TOTP = '246810';
// SHA-256 of DEMO_PASSWORD (computed once; verified by a unit test).
export const DEMO_PASSWORD_SHA256 = 'c861cd89ad117f8af50555a44d4d05302c648c1879d9fd6a749a466dbb708e74';

const DAY = 86_400_000;
const HOUR = 3_600_000;

const POINTS: CollectionPoint[] = [
  { id: 'cp-nyarugenge', code: 'RNP-NYARUGENGE', name: 'Nyarugenge Police Station', type: 'POLICE_STATION', district: 'Nyarugenge' },
  { id: 'cp-remera', code: 'RNP-REMERA', name: 'Remera Police Station', type: 'POLICE_STATION', district: 'Gasabo' },
  { id: 'cp-kicukiro', code: 'RNP-KICUKIRO', name: 'Kicukiro Police Station', type: 'POLICE_STATION', district: 'Kicukiro' },
  { id: 'cp-kimironko', code: 'SEC-KIMIRONKO', name: 'Kimironko Sector Office', type: 'SECTOR_OFFICE', district: 'Gasabo' },
  { id: 'cp-ngoma-huye', code: 'SEC-NGOMA-HUYE', name: 'Ngoma Sector Office, Huye', type: 'SECTOR_OFFICE', district: 'Huye' },
  { id: 'cp-muhoza', code: 'RNP-MUHOZA', name: 'Muhoza Police Station', type: 'POLICE_STATION', district: 'Musanze' },
  { id: 'cp-gisenyi', code: 'SEC-GISENYI', name: 'Gisenyi Sector Office', type: 'SECTOR_OFFICE', district: 'Rubavu' },
  { id: 'cp-hq', code: 'HQ-KIGALI', name: 'Rangisha HQ, Kigali', type: 'HQ', district: 'Gasabo' },
];

const POINT_WEIGHTS: [string, number][] = [
  ['cp-nyarugenge', 30], ['cp-remera', 18], ['cp-kicukiro', 14], ['cp-kimironko', 10],
  ['cp-ngoma-huye', 10], ['cp-muhoza', 8], ['cp-gisenyi', 8], ['cp-hq', 2],
];

const TYPE_WEIGHTS: [DocumentTypeCode, number][] = [
  ['NATIONAL_ID', 46], ['DRIVING_LICENCE', 14], ['HEALTH_INSURANCE', 12], ['STUDENT_CARD', 10],
  ['BANK_CARD', 8], ['PASSPORT', 5], ['BIRTH_CERTIFICATE', 3], ['OTHER', 2],
];

const PLACES = [
  'Near the bus stop', 'Inside a moto-taxi', 'At the market entrance', 'On a bench outside the bank',
  'Near the stadium gate', 'In a taxi-bus', 'Outside a pharmacy', 'At a restaurant table', 'Near a school gate',
];

const STAFF_SEED: Omit<DbStaff, 'passwordSha256' | 'demoTotpCode' | 'failedLogins' | 'lockedUntil' | 'createdAt' | 'lastLoginAt'>[] = [
  { id: 'st-001', fullName: 'Aline Mutesi', email: 'super.admin@rangisha.test', staffNumber: 'RGS-001', role: 'SUPER_ADMIN', collectionPointId: null, status: 'ACTIVE', mfaEnrolled: true },
  { id: 'st-010', fullName: 'Eric Habimana', email: 'reviewer@rangisha.test', staffNumber: 'RGS-010', role: 'DOCUMENT_REVIEWER', collectionPointId: null, status: 'ACTIVE', mfaEnrolled: true },
  { id: 'st-011', fullName: 'Grace Uwimana', email: 'reviewer2@rangisha.test', staffNumber: 'RGS-011', role: 'DOCUMENT_REVIEWER', collectionPointId: null, status: 'ACTIVE', mfaEnrolled: true },
  { id: 'st-104', fullName: 'Patrick Nshimiyimana', email: 'uploader@rangisha.test', staffNumber: 'RNP-1042', role: 'DOCUMENT_UPLOADER', collectionPointId: 'cp-nyarugenge', status: 'ACTIVE', mfaEnrolled: true },
  { id: 'st-221', fullName: 'Diane Ingabire', email: 'diane.ingabire@rangisha.test', staffNumber: 'RNP-2213', role: 'DOCUMENT_UPLOADER', collectionPointId: 'cp-remera', status: 'ACTIVE', mfaEnrolled: true },
  { id: 'st-031', fullName: 'Olivier Manzi', email: 'olivier.manzi@rangisha.test', staffNumber: 'SEC-0310', role: 'DOCUMENT_UPLOADER', collectionPointId: 'cp-ngoma-huye', status: 'ACTIVE', mfaEnrolled: true },
  { id: 'st-330', fullName: 'Clarisse Umutoni', email: 'clarisse.umutoni@rangisha.test', staffNumber: 'RNP-3307', role: 'DOCUMENT_UPLOADER', collectionPointId: 'cp-muhoza', status: 'SUSPENDED', mfaEnrolled: true },
  { id: 'st-044', fullName: 'Esther Kayitesi', email: 'esther.kayitesi@rangisha.test', staffNumber: 'SEC-0441', role: 'DOCUMENT_UPLOADER', collectionPointId: 'cp-kimironko', status: 'ACTIVE', mfaEnrolled: true },
  { id: 'st-012', fullName: 'Samuel Gatete', email: 'samuel.gatete@rangisha.test', staffNumber: 'RGS-012', role: 'DOCUMENT_REVIEWER', collectionPointId: null, status: 'INVITED', mfaEnrolled: false },
  { id: 'st-002', fullName: 'Yves Bizimana', email: 'yves.bizimana@rangisha.test', staffNumber: 'RGS-002', role: 'SUPER_ADMIN', collectionPointId: null, status: 'ACTIVE', mfaEnrolled: true },
];

const REVIEWERS = ['st-010', 'st-011'];

// -------------------------------------------------------------------- helpers
const iso = (ms: number) => new Date(ms).toISOString();
const isoDate = (ms: number) => iso(ms).slice(0, 10);
const pad = (n: number, w = 7) => String(n).padStart(w, '0');

function docNumberFor(type: DocumentTypeCode, rng: Rng): string | null {
  switch (type) {
    case 'NATIONAL_ID': return `0${rng.digits(15)}`;
    case 'PASSPORT': return `ZZ${rng.digits(6)}`;
    case 'DRIVING_LICENCE': return `0${rng.digits(9)}`;
    case 'HEALTH_INSURANCE': return `0${rng.digits(9)}`;
    case 'STUDENT_CARD': return `STU${rng.digits(6)}`;
    case 'BANK_CARD': return rng.digits(4); // last 4 only, never the full card number
    case 'BIRTH_CERTIFICATE': return rng.chance(0.4) ? `0${rng.digits(7)}` : null;
    case 'OTHER': return null;
  }
}

function person(rng: Rng) {
  const year = rng.int(1962, 2007);
  const month = rng.int(1, 12);
  const day = rng.int(1, 28);
  return {
    name: `${rng.pick(GIVEN_NAMES)} ${rng.pick(FAMILY_NAMES)}`,
    dob: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

function staffNo(db: { staff: DbStaff[] }, id: string | null): string | undefined {
  return db.staff.find((s) => s.id === id)?.staffNumber;
}

// -------------------------------------------------------------------- seed
function pointById(id: string): CollectionPoint {
  const point = POINTS.find((p) => p.id === id);
  if (!point) throw new Error(`Unknown collection point ${id}`);
  return point;
}

export function createSeedDb(now: number = Date.now()): Db {
  const rng = createRng(20261210);
  const year = new Date(now).getUTCFullYear();

  const staff: DbStaff[] = STAFF_SEED.map((s, i) => ({
    ...s,
    passwordSha256: DEMO_PASSWORD_SHA256,
    demoTotpCode: DEMO_TOTP,
    failedLogins: 0,
    lockedUntil: null,
    createdAt: iso(now - (400 - i * 20) * DAY),
    lastLoginAt: s.status === 'ACTIVE' ? iso(now - rng.int(1, 72) * HOUR) : null,
  }));

  const db: Db = {
    points: POINTS,
    staff,
    lost: [],
    found: [],
    matches: [],
    recovery: [],
    audit: [],
    seq: { lost: 0, found: 0, recovery: 0, audit: 0, staff: staff.length },
  };

  // ---- lost reports
  const makeLost = (createdMs: number, status: LostStatus): DbLost => {
    const type = rng.weighted(TYPE_WEIGHTS);
    const p = person(rng);
    const lostTo = createdMs - rng.int(0, 2) * DAY;
    const lostFrom = lostTo - rng.int(0, 3) * DAY;
    const ref = `RGS-L-${year}-${pad(++db.seq.lost)}`;
    return {
      id: `lost-${pad(db.seq.lost, 4)}`,
      referenceCode: ref,
      documentType: type,
      docNumber: rng.chance(0.85) ? docNumberFor(type, rng) : null,
      holderName: p.name,
      dob: type === 'BANK_CARD' ? null : p.dob,
      district: rng.chance(0.9) ? pointById(rng.weighted(POINT_WEIGHTS)).district : null,
      lostFrom: isoDate(lostFrom),
      lostTo: isoDate(lostTo),
      locationNote: rng.chance(0.6) ? rng.pick(PLACES) : null,
      policeCertificateRef: rng.chance(0.3) ? `RNP/LC/${year}/${rng.digits(5)}` : null,
      status,
      createdAt: iso(createdMs),
      expiresAt: iso(createdMs + 183 * DAY),
      timeline: [{ at: iso(createdMs), label: 'Reported lost by owner', actor: 'Citizen' }],
    };
  };

  for (let i = 0; i < 150; i++) {
    const days = Math.floor(110 * Math.pow(rng.next(), 1.25));
    const created = now - days * DAY - rng.int(1, 20) * HOUR;
    db.lost.push(makeLost(created, rng.chance(0.07) ? 'CLOSED' : 'OPEN'));
  }
  for (let i = 0; i < 10; i++) {
    const created = now - rng.int(190, 230) * DAY;
    const l = makeLost(created, 'EXPIRED');
    l.timeline.push({ at: iso(created + 183 * DAY), label: 'Expired (not renewed)', actor: 'System' });
    db.lost.push(l);
  }
  for (const l of db.lost) {
    if (l.status === 'CLOSED') l.timeline.push({ at: iso(new Date(l.createdAt).getTime() + 5 * DAY), label: 'Closed by owner', actor: 'Citizen' });
  }

  // ---- found documents
  const unlinkedLost = db.lost.filter((l) => l.status === 'OPEN');
  const makeImages = (n: number, scan: DbImage['scanStatus']): DbImage[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `img-${rng.digits(8)}`,
      purpose: i === 0 ? 'DOCUMENT_FRONT' : 'DOCUMENT_BACK',
      scanStatus: scan,
      exifStripped: scan === 'CLEAN',
      sha: rng.digits(16),
      seed: rng.int(1, 9999),
    }));

  const makeFound = (createdMs: number): DbFound => {
    const pointId = rng.weighted(POINT_WEIGHTS);
    const point = pointById(pointId);
    const viaPoint = rng.chance(0.4);
    const uploader = db.staff.find((s) => s.collectionPointId === pointId && s.role === 'DOCUMENT_UPLOADER');
    const type = rng.weighted(TYPE_WEIGHTS);
    const p = person(rng);
    const ref = `RGS-F-${year}-${pad(++db.seq.found)}`;
    return {
      id: `found-${pad(db.seq.found, 4)}`,
      referenceCode: ref,
      documentType: type,
      docNumber: docNumberFor(type, rng),
      holderName: rng.chance(0.95) ? p.name : null,
      dob: type === 'BANK_CARD' || rng.chance(0.15) ? null : p.dob,
      district: point.district,
      foundOn: isoDate(createdMs - rng.int(0, 2) * DAY),
      locationNote: rng.chance(0.7) ? rng.pick(PLACES) : null,
      status: 'AVAILABLE',
      custody: viaPoint ? 'AT_COLLECTION_POINT' : rng.chance(0.6) ? 'AT_COLLECTION_POINT' : 'WITH_FINDER',
      collectionPointId: pointId,
      submittedVia: viaPoint && uploader ? 'COLLECTION_POINT' : 'CITIZEN_APP',
      submittedBy: viaPoint && uploader ? uploader.id : null,
      reviewedBy: null,
      rejectionReason: null,
      reviewNote: null,
      images: makeImages(rng.chance(0.55) ? 2 : 1, 'CLEAN'),
      createdAt: iso(createdMs),
      availableUntil: null,
      timeline: [],
    };
  };

  const linkTo = (f: DbFound, l: DbLost) => {
    f.documentType = l.documentType;
    f.docNumber = l.docNumber;
    f.holderName = l.holderName;
    f.dob = l.dob;
    db.matches.push({ lostId: l.id, foundId: f.id });
  };

  const addRecovery = (f: DbFound, l: DbLost | null, status: RecoveryStatus, genuine: boolean, startMs: number): DbRecovery => {
    const ref = `RGS-R-${year}-${pad(++db.seq.recovery)}`;
    const createdMs = Math.min(now - HOUR, startMs);
    const r: DbRecovery = {
      id: `rr-${pad(db.seq.recovery, 4)}`,
      referenceCode: ref,
      foundId: f.id,
      lostId: l?.id ?? null,
      requesterName: l?.holderName ?? person(rng).name,
      status,
      checks: genuine
        ? { number: f.docNumber ? true : null, dateOfBirth: f.dob ? (rng.chance(0.92) ? true : null) : null, name: true }
        : { number: f.docNumber ? false : null, dateOfBirth: false, name: rng.chance(0.3) },
      handoverPointId: null,
      policeCertificateRef: l?.policeCertificateRef ?? null,
      infoRequestNote: null,
      approvals: [],
      decisionReason: null,
      pickupCode: null,
      pickupCodeExpiresAt: null,
      pickupFailedAttempts: 0,
      handedOverAt: null,
      handedOverBy: null,
      identityCheck: null,
      createdAt: iso(createdMs),
      updatedAt: iso(createdMs),
      timeline: [{ at: iso(createdMs), label: 'Recovery requested; challenge questions answered', actor: 'Citizen' }],
    };
    db.recovery.push(r);
    return r;
  };

  for (let i = 0; i < 125; i++) {
    const days = Math.floor(84 * (1 - Math.sqrt(rng.next())));
    const created = now - days * DAY - rng.int(1, 20) * HOUR;
    const f = makeFound(created);
    const candidates = unlinkedLost.filter((l) => new Date(l.createdAt).getTime() < created + 2 * DAY);
    const linked = candidates.length > 0 && rng.chance(0.5)
      ? candidates.splice(rng.int(0, candidates.length - 1), 1)[0]!
      : null;
    if (linked) unlinkedLost.splice(unlinkedLost.indexOf(linked), 1);

    const reviewer = rng.pick(REVIEWERS);
    const reviewedMs = Math.min(now - HOUR, created + rng.int(2, 30) * HOUR);
    const submitted: TimelineEvent = {
      at: iso(created),
      label: f.submittedVia === 'COLLECTION_POINT' ? 'Logged at collection point' : 'Submitted by finder (app)',
      actor: f.submittedVia === 'COLLECTION_POINT' ? staffNo(db, f.submittedBy) : 'Citizen',
    };
    const scanned: TimelineEvent = { at: iso(created + 4 * 60_000), label: 'Images scanned clean, EXIF removed', actor: 'System' };
    f.timeline.push(submitted, scanned);

    if (!linked) {
      const status = rng.weighted<FoundStatus>([['UNDER_REVIEW', 13], ['AVAILABLE', 48], ['REJECTED', 7]]);
      f.status = status;
      if (status === 'UNDER_REVIEW') {
        const ageMs = rng.int(2, 100) * HOUR;
        f.createdAt = iso(now - ageMs);
        f.timeline = [{ ...submitted, at: f.createdAt }, { ...scanned, at: iso(now - ageMs + 4 * 60_000) }];
      } else {
        f.reviewedBy = reviewer;
        f.timeline.push({
          at: iso(reviewedMs),
          label: status === 'AVAILABLE' ? 'Verified and published' : 'Rejected after review',
          actor: staffNo(db, reviewer),
          tone: status === 'AVAILABLE' ? 'good' : 'critical',
        });
        if (status === 'AVAILABLE') f.availableUntil = iso(reviewedMs + 90 * DAY);
        if (status === 'REJECTED') {
          f.rejectionReason = rng.pick<RejectionReason>(['NOT_A_DOCUMENT', 'ILLEGIBLE', 'DUPLICATE']);
          f.custody = f.custody === 'AT_COLLECTION_POINT' ? 'AT_COLLECTION_POINT' : 'WITH_FINDER';
        }
      }
    } else {
      linkTo(f, linked);
      f.reviewedBy = reviewer;
      f.availableUntil = iso(reviewedMs + 90 * DAY);
      f.timeline.push(
        { at: iso(reviewedMs), label: 'Verified and published', actor: staffNo(db, reviewer), tone: 'good' },
        { at: iso(reviewedMs + 60_000), label: `Matched with lost report ${linked.referenceCode}`, actor: 'System' },
      );
      linked.timeline.push({ at: iso(reviewedMs + 60_000), label: `Possible match: ${f.referenceCode}`, actor: 'System', tone: 'warning' });

      const stage = rng.weighted<FoundStatus>([['MATCHED', 22], ['RECOVERY_REQUESTED', 20], ['AWAITING_HANDOVER', 15], ['RETURNED', 43]]);
      f.status = stage;
      linked.status = stage === 'MATCHED' ? 'POSSIBLE_MATCH' : stage === 'RETURNED' ? 'RECOVERED' : 'RECOVERY_REQUESTED';

      if (stage !== 'MATCHED') {
        const reqMs = reviewedMs + rng.int(3, 40) * HOUR;
        const rrStatus: RecoveryStatus =
          stage === 'RECOVERY_REQUESTED'
            ? rng.weighted<RecoveryStatus>([['SUBMITTED', 3], ['UNDER_REVIEW', 4], ['INFO_REQUESTED', 2]])
            : stage === 'AWAITING_HANDOVER' ? 'APPROVED' : 'COMPLETED';
        const r = addRecovery(f, linked, rrStatus, true, reqMs);
        r.handoverPointId = f.collectionPointId;
        const decider = REVIEWERS.find((id) => id !== reviewer)!;
        const decideMs = Math.min(now - 30 * 60_000, reqMs + rng.int(2, 30) * HOUR);
        if (rrStatus === 'UNDER_REVIEW' || rrStatus === 'INFO_REQUESTED') {
          r.timeline.push({ at: iso(decideMs), label: 'Review started', actor: staffNo(db, decider) });
        }
        if (rrStatus === 'INFO_REQUESTED') {
          r.infoRequestNote = 'Please upload the police loss certificate or another proof of identity.';
          r.timeline.push({ at: iso(decideMs + HOUR), label: 'More information requested', actor: staffNo(db, decider), tone: 'warning' });
        }
        if (rrStatus === 'APPROVED' || rrStatus === 'COMPLETED') {
          r.approvals = [{ staffId: decider, at: iso(decideMs) }];
          r.decisionReason = 'Document number and date of birth match the challenge answers.';
          r.timeline.push({ at: iso(decideMs), label: 'Approved; pickup code sent by SMS', actor: staffNo(db, decider), tone: 'good' });
          f.timeline.push({ at: iso(decideMs), label: `Recovery ${r.referenceCode} approved`, actor: staffNo(db, decider) });
        }
        if (rrStatus === 'APPROVED') {
          r.pickupCode = rng.digits(6);
          let issuedMs = decideMs;
          if (now - decideMs > 6 * DAY) {
            // Codes last 7 days; an older approval would have had its code re-issued.
            issuedMs = now - rng.int(1, 4) * DAY;
            r.timeline.push({ at: iso(issuedMs), label: 'Pickup code re-issued by SMS', actor: staffNo(db, decider) });
          }
          r.pickupCodeExpiresAt = iso(issuedMs + 7 * DAY);
          f.custody = rng.chance(0.75) ? 'AT_COLLECTION_POINT' : 'WITH_FINDER';
        }
        if (rrStatus === 'COMPLETED') {
          const handMs = Math.min(now - 10 * 60_000, decideMs + rng.int(4, 96) * HOUR);
          const agent = db.staff.find((s) => s.collectionPointId === f.collectionPointId && s.role === 'DOCUMENT_UPLOADER');
          r.handedOverAt = iso(handMs);
          r.handedOverBy = agent?.id ?? null;
          r.identityCheck = rng.weighted<IdentityCheck>([['PHOTO_ON_DOCUMENT', 8], ['OTHER_OFFICIAL_ID', 2]]);
          r.updatedAt = iso(handMs);
          r.timeline.push({ at: iso(handMs), label: 'Handed over to owner', actor: agent?.staffNumber ?? 'Agent', tone: 'good' });
          f.custody = 'RETURNED_TO_OWNER';
          f.timeline.push({ at: iso(handMs), label: 'Returned to owner', actor: agent?.staffNumber, tone: 'good' });
          linked.timeline.push({ at: iso(handMs), label: 'Recovered', actor: 'System', tone: 'good' });
        } else {
          r.updatedAt = r.timeline[r.timeline.length - 1]!.at;
        }
      }
    }
    db.found.push(f);
  }

  // A few fresh submissions still being scanned, and a few old transferred ones.
  for (let i = 0; i < 3; i++) {
    const f = makeFound(now - rng.int(3, 40) * 60_000);
    f.status = 'SUBMITTED';
    f.images = makeImages(f.images.length, 'PENDING');
    f.timeline = [{ at: f.createdAt, label: 'Submitted by finder (app)', actor: 'Citizen' }];
    f.submittedVia = 'CITIZEN_APP';
    f.submittedBy = null;
    db.found.push(f);
  }
  for (let i = 0; i < 6; i++) {
    const created = now - rng.int(100, 125) * DAY;
    const f = makeFound(created);
    const authority = f.documentType === 'PASSPORT' ? 'DGIE' : f.documentType === 'DRIVING_LICENCE' ? 'RNP' : 'NIDA';
    f.status = 'TRANSFERRED_TO_AUTHORITY';
    f.custody = 'TRANSFERRED_TO_AUTHORITY';
    f.reviewedBy = rng.pick(REVIEWERS);
    f.holderName = null; // purged after transfer
    f.dob = null;
    f.images = [];
    f.timeline = [
      { at: f.createdAt, label: 'Submitted', actor: 'Citizen' },
      { at: iso(created + 91 * DAY), label: `Unclaimed for 90 days; transferred to ${authority}`, actor: 'System' },
      { at: iso(created + 121 * DAY), label: 'Images and personal data purged (retention policy)', actor: 'System' },
    ];
    db.found.push(f);
  }

  // Rejected recovery attempts by someone who is not the owner (fraud attempts).
  db.found.filter((f) => f.status === 'AVAILABLE').slice(0, 6).forEach((f) => {
    const start = new Date(f.createdAt).getTime() + 3 * DAY;
    if (start > now) return;
    const r = addRecovery(f, null, 'REJECTED', false, start);
    const decider = rng.pick(REVIEWERS.filter((id) => id !== f.reviewedBy));
    const at = Math.min(now - HOUR, start + 20 * HOUR);
    r.decisionReason = 'Challenge answers do not match the document.';
    r.handoverPointId = f.collectionPointId;
    r.approvals = [];
    r.timeline.push({ at: iso(at), label: 'Rejected: ownership not proven', actor: staffNo(db, decider), tone: 'critical' });
    r.updatedAt = iso(at);
    void decider;
  });

  // ---- demo guarantees (so every role has something to do in the demo)
  // 1. The demo uploader's point has approved pickups, one still with the finder.
  const approved = db.recovery.filter((r) => r.status === 'APPROVED');
  approved.slice(0, 3).forEach((r, i) => {
    const f = db.found.find((x) => x.id === r.foundId)!;
    f.collectionPointId = 'cp-nyarugenge';
    f.district = 'Nyarugenge';
    f.custody = i === 1 ? 'WITH_FINDER' : 'AT_COLLECTION_POINT';
    r.handoverPointId = 'cp-nyarugenge';
  });
  // 2. A passport claim under review (needs two approvers), published by reviewer 2,
  //    and a claim on a document reviewer 1 published (four-eyes demo).
  const underReview = db.recovery.filter((r) => r.status === 'UNDER_REVIEW');
  const passportRr = underReview[0];
  if (passportRr) {
    const f = db.found.find((x) => x.id === passportRr.foundId)!;
    const l = db.lost.find((x) => x.id === passportRr.lostId);
    const number = `ZZ${rng.digits(6)}`;
    f.documentType = 'PASSPORT';
    f.docNumber = number;
    f.reviewedBy = 'st-011';
    if (l) { l.documentType = 'PASSPORT'; l.docNumber = number; }
  }
  const fourEyesRr = underReview[1];
  if (fourEyesRr) db.found.find((x) => x.id === fourEyesRr.foundId)!.reviewedBy = 'st-010';
  // 3. One pending submission carries an image identical to another submission.
  const pending = db.found.filter((f) => f.status === 'UNDER_REVIEW');
  if (pending.length >= 2) pending[1]!.images[0]!.sha = db.found.find((f) => f.status === 'REJECTED')?.images[0]?.sha ?? pending[0]!.images[0]!.sha;

  // ---- audit trail (recent privileged activity)
  const actions: [string, string][] = [
    ['auth.login', 'st-010'], ['found_document.approve', 'st-010'], ['image.view_original', 'st-010'],
    ['pii.reveal', 'st-011'], ['recovery_request.approve', 'st-011'], ['auth.login', 'st-104'],
    ['custody.receive', 'st-104'], ['handover.complete', 'st-104'], ['auth.login', 'st-001'],
    ['staff.invite', 'st-001'], ['found_document.reject', 'st-011'], ['auth.login_failed', ''],
  ];
  for (let i = 0; i < 64; i++) {
    const [action, actor] = rng.pick(actions);
    const entity = action.startsWith('found') || action.startsWith('image') || action.startsWith('custody')
      ? rng.pick(db.found).referenceCode
      : action.startsWith('recovery') || action.startsWith('handover') ? db.recovery[rng.int(0, db.recovery.length - 1)]?.referenceCode ?? null
      : action === 'staff.invite' ? 'RGS-012' : null;
    db.audit.push({
      id: ++db.seq.audit,
      at: iso(now - (64 - i) * 5 * HOUR - rng.int(0, 120) * 60_000),
      actorStaffId: actor || null,
      action,
      entityRef: entity,
      ip: `41.186.${rng.int(0, 60)}.${rng.int(2, 250)}`,
    });
  }

  return db;
}
