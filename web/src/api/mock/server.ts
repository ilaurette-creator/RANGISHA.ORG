// In-browser mock of the Rangisha citizen API, for development and demos only.
// It follows the same rules the real server must follow:
//   - phone OTP sign-in with attempt limits; every /me request needs a token,
//   - citizens only ever see their own reports, with masked values,
//   - a match is shown to an owner only after a reviewer has confirmed it,
//   - the pickup code is "sent by SMS" and never returned by the API.
// All data is fictional. Nothing here is a security boundary.

import type {
  CollectionPoint, Language, PreferencesInput, FoundSubmissionInput, FoundSubmissionSummary, LostReportInput,
  LostReportSummary, OtpRequestInput, OtpVerifyInput, RecoveryRequestInput, RecoverySummary,
} from '@/api/types';
import type { TransportRequest, TransportResponse } from '@/api/client';
import { maskPhone, normaliseRwandaPhone, operatorOf } from '@/lib/phone';
import { docType } from '@/lib/reference';
import { addDays, todayKigali } from '@/lib/format';
import {
  dateOfBirthError, documentNumberError, freeTextError, holderNameError, normaliseDocumentNumber, pastDateError,
} from '@/lib/validation';

export const DEMO_OTP = '246810';
export const DEMO_PHONE = '0788 123 456';
const STORE_KEY = 'rangisha.web.mock.v1';
const MIN = 60_000;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string>) { super(message); }
}

// ------------------------------------------------------------------ data
const POINTS: CollectionPoint[] = [
  ['cp-01', 'RNP-NYR', 'Nyarugenge Police Station', 'POLICE_STATION', 11, 'KN 3 Rd, Nyarugenge', 'Open 24 hours'],
  ['cp-02', 'SEC-NYM', 'Nyamirambo Sector Office', 'SECTOR_OFFICE', 11, 'KN 2 Ave, Nyamirambo', 'Mon–Fri 7:00–17:00'],
  ['cp-03', 'RNP-RMR', 'Remera Police Station', 'POLICE_STATION', 12, 'KG 11 Ave, Remera', 'Open 24 hours'],
  ['cp-04', 'SEC-KMH', 'Kimihurura Sector Office', 'SECTOR_OFFICE', 12, 'KG 7 Ave, Kimihurura', 'Mon–Fri 7:00–17:00'],
  ['cp-05', 'RNP-KCK', 'Kicukiro Police Station', 'POLICE_STATION', 13, 'KK 15 Rd, Kicukiro', 'Open 24 hours'],
  ['cp-06', 'SEC-GKD', 'Gikondo Sector Office', 'SECTOR_OFFICE', 13, 'KK 31 Ave, Gikondo', 'Mon–Fri 7:00–17:00'],
  ['cp-07', 'RNP-HYE', 'Huye Police Station', 'POLICE_STATION', 24, 'Main road, Ngoma, Huye', 'Open 24 hours'],
  ['cp-08', 'SEC-MHG', 'Nyamabuye Sector Office', 'SECTOR_OFFICE', 27, 'Muhanga town centre', 'Mon–Fri 7:00–17:00'],
  ['cp-09', 'RNP-RBV', 'Rubavu Police Station', 'POLICE_STATION', 33, 'Gisenyi, Rubavu', 'Open 24 hours'],
  ['cp-10', 'SEC-KRG', 'Bwishyura Sector Office', 'SECTOR_OFFICE', 31, 'Karongi town centre', 'Mon–Fri 7:00–17:00'],
  ['cp-11', 'RNP-MSZ', 'Musanze Police Station', 'POLICE_STATION', 43, 'Muhoza, Musanze', 'Open 24 hours'],
  ['cp-12', 'SEC-GCM', 'Byumba Sector Office', 'SECTOR_OFFICE', 45, 'Byumba, Gicumbi', 'Mon–Fri 7:00–17:00'],
  ['cp-13', 'RNP-RWM', 'Rwamagana Police Station', 'POLICE_STATION', 51, 'Rwamagana town centre', 'Open 24 hours'],
  ['cp-14', 'SEC-NYG', 'Nyagatare Sector Office', 'SECTOR_OFFICE', 52, 'Nyagatare town centre', 'Mon–Fri 7:00–17:00'],
  ['cp-15', 'RNP-BGS', 'Nyamata Police Station', 'POLICE_STATION', 57, 'Nyamata, Bugesera', 'Open 24 hours'],
].map(([id, code, name, type, districtId, address, hours]) => ({
  id: id as string, code: code as string, name: name as string, type: type as CollectionPoint['type'],
  districtId: districtId as number, address: address as string, hours: hours as string,
}));

interface DbLost { summary: LostReportSummary; ownerId: string; numberKey: string | null; recoveryAt?: number }
interface DbFound { summary: FoundSubmissionSummary; finderId: string }
interface Db {
  citizens: Record<string, { id: string; phone: string; language?: Language }>;          // by E.164 phone
  lost: DbLost[];
  found: DbFound[];
  seq: number;
}
interface Challenge { id: string; phone: string; expiresAt: number; attempts: number; language: Language }

const challenges = new Map<string, Challenge>();
const otpRequests = new Map<string, number[]>();
const tokens = new Map<string, { citizenId: string; expiresAt: number }>();

function uid(prefix = ''): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return prefix + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
function point(id: string) { const p = POINTS.find((x) => x.id === id); return p && { id: p.id, name: p.name, address: p.address, hours: p.hours }; }

function seed(): Db {
  const demoPhone = normaliseRwandaPhone(DEMO_PHONE)!;
  const demoId = 'cit-demo';
  const today = todayKigali();
  const now = new Date().toISOString();
  return {
    seq: 4310,
    citizens: { [demoPhone]: { id: demoId, phone: demoPhone } },
    lost: [
      {
        ownerId: demoId, numberKey: 'NATIONAL_ID:1199080012345678',
        summary: {
          id: 'lr-demo-1', reference: 'LR-26-004211', documentType: 'NATIONAL_ID', numberMasked: '•••• 5678',
          lostFrom: addDays(today, -9), lostTo: addDays(today, -8), districtId: 11, status: 'POSSIBLE_MATCH',
          createdAt: addDays(today, -8), expiresAt: addDays(today, 175),
          match: { matchId: 'm-demo-1', foundReference: 'FD-26-003987', foundOn: addDays(today, -7), collectionPoint: point('cp-01')! },
          recovery: null,
        },
      },
      {
        ownerId: demoId, numberKey: null,
        summary: {
          id: 'lr-demo-2', reference: 'LR-26-001502', documentType: 'STUDENT_CARD', numberMasked: null,
          lostFrom: addDays(today, -80), lostTo: addDays(today, -80), districtId: 24, status: 'RECOVERED',
          createdAt: addDays(today, -80), expiresAt: addDays(today, 100), match: null,
          recovery: { id: 'rr-demo-0', reference: 'RR-26-000877', status: 'COMPLETED', submittedAt: addDays(today, -74) },
        },
      },
    ],
    found: [
      {
        finderId: demoId,
        summary: {
          id: 'fd-demo-1', reference: 'FD-26-004190', documentType: 'DRIVING_LICENCE', foundOn: addDays(today, -2), districtId: 12,
          collectionPoint: point('cp-03')!, status: 'UNDER_REVIEW', photos: { front: true, back: true }, handedIn: true, createdAt: now,
        },
      },
    ],
  };
}

let db: Db = load();
function load(): Db {
  try { const raw = sessionStorage.getItem(STORE_KEY); if (raw) return JSON.parse(raw) as Db; } catch { /* ignore */ }
  return seed();
}
function save() { try { sessionStorage.setItem(STORE_KEY, JSON.stringify(db)); } catch { /* ignore */ } }

export function resetMock() { db = seed(); challenges.clear(); otpRequests.clear(); tokens.clear(); try { sessionStorage.removeItem(STORE_KEY); sessionStorage.removeItem(`${STORE_KEY}.refresh`); } catch { /* ignore */ } }

// ------------------------------------------------------------------ helpers
function reference(prefix: string) { db.seq += Math.floor(Math.random() * 7) + 1; return `${prefix}-26-${String(db.seq).padStart(6, '0')}`; }
function citizenFromToken(headers: Record<string, string>) {
  const t = headers.Authorization?.replace(/^Bearer /, '');
  const s = t ? tokens.get(t) : undefined;
  if (!s || s.expiresAt < Date.now()) throw new HttpError(401, 'UNAUTHORIZED', 'Please sign in again.');
  const c = Object.values(db.citizens).find((x) => x.id === s.citizenId);
  if (!c) throw new HttpError(401, 'UNAUTHORIZED', 'Please sign in again.');
  return c;
}
function session(c: { id: string; phone: string; language?: Language }) {
  const accessToken = uid('tok_');
  tokens.set(accessToken, { citizenId: c.id, expiresAt: Date.now() + 15 * MIN });
  try { sessionStorage.setItem(`${STORE_KEY}.refresh`, c.id); } catch { /* ignore */ }
  return { accessToken, expiresInSeconds: 900, user: { id: c.id, phoneMasked: maskPhone(c.phone), operator: operatorOf(c.phone)!, language: c.language ?? 'rw' } };
}
function bodyOf<T>(req: TransportRequest): T {
  if (req.body && typeof req.body === 'object' && !(req.body instanceof FormData)) return req.body as T;
  throw new HttpError(400, 'BAD_REQUEST', 'Invalid request.');
}
function fieldErrors(fields: Record<string, string | undefined>) {
  const out = Object.fromEntries(Object.entries(fields).filter(([, v]) => v)) as Record<string, string>;
  if (Object.keys(out).length) throw new HttpError(422, 'VALIDATION', 'Please correct the highlighted fields.', out);
}
function mask(raw?: string) {
  const n = normaliseDocumentNumber(raw ?? '');
  return n ? `•••• ${n.slice(-4)}` : null;
}

/** Simulates the reviewers working on a recovery request (demo only). */
function advanceRecoveries() {
  const now = Date.now();
  for (const l of db.lost) {
    const r = l.summary.recovery;
    if (!r || !l.recoveryAt) continue;
    if (r.status === 'SUBMITTED' && now - l.recoveryAt > 5000) r.status = 'UNDER_REVIEW';
    if (r.status === 'UNDER_REVIEW' && now - l.recoveryAt > 12000 && l.summary.match) {
      const c = Object.values(db.citizens).find((x) => x.id === l.ownerId)!;
      r.status = 'APPROVED';
      r.pickup = { collectionPoint: l.summary.match.collectionPoint, codeSentTo: maskPhone(c.phone), expiresAt: addDays(todayKigali(), 7) };
    }
  }
  save();
}

// ------------------------------------------------------------------ routes
type Handler = (req: TransportRequest, params: string[]) => unknown;
const routes: [string, RegExp, Handler][] = [
  ['POST', /^\/auth\/otp\/request$/, (req) => {
    const b = bodyOf<OtpRequestInput>(req);
    const phone = normaliseRwandaPhone(b.phone ?? '');
    if (!phone) throw new HttpError(422, 'VALIDATION', 'Enter a Rwandan MTN or Airtel number.', { phone: 'PHONE_INVALID' });
    if (!b.privacyConsent) throw new HttpError(422, 'VALIDATION', 'Please accept the privacy notice.', { privacyConsent: 'CONSENT_REQUIRED' });
    const recent = (otpRequests.get(phone) ?? []).filter((t) => t > Date.now() - 10 * MIN);
    if (recent.length >= 3) throw new HttpError(429, 'TOO_MANY_CODES', 'Too many codes requested. Wait 10 minutes and try again.');
    otpRequests.set(phone, [...recent, Date.now()]);
    const ch: Challenge = { id: uid('otp_'), phone, expiresAt: Date.now() + 5 * MIN, attempts: 0, language: b.language === 'en' ? 'en' : 'rw' };
    challenges.set(ch.id, ch);
    return { challengeId: ch.id, phoneMasked: maskPhone(phone), expiresInSeconds: 300, resendAfterSeconds: 30 };
  }],
  ['POST', /^\/auth\/otp\/verify$/, (req) => {
    const b = bodyOf<OtpVerifyInput>(req);
    const ch = challenges.get(b.challengeId);
    if (!ch || ch.expiresAt < Date.now()) throw new HttpError(410, 'CODE_EXPIRED', 'This code has expired. Request a new one.');
    ch.attempts += 1;
    if (ch.attempts > 5) { challenges.delete(ch.id); throw new HttpError(429, 'TOO_MANY_ATTEMPTS', 'Too many wrong codes. Request a new one.'); }
    if (b.code !== DEMO_OTP) throw new HttpError(422, 'WRONG_CODE', `That code is not right. ${5 - ch.attempts} tries left.`);
    challenges.delete(ch.id);
    db.citizens[ch.phone] ??= { id: uid('cit_'), phone: ch.phone };
    db.citizens[ch.phone]!.language = ch.language;        // SMS go out in the language used to sign in
    save();
    return session(db.citizens[ch.phone]!);
  }],
  ['POST', /^\/auth\/refresh$/, () => {
    let id: string | null = null;
    try { id = sessionStorage.getItem(`${STORE_KEY}.refresh`); } catch { /* ignore */ }
    const c = id && Object.values(db.citizens).find((x) => x.id === id);
    if (!c) throw new HttpError(401, 'UNAUTHORIZED', 'Not signed in.');
    return session(c);
  }],
  ['POST', /^\/auth\/logout$/, (req) => {
    const t = req.headers.Authorization?.replace(/^Bearer /, '');
    if (t) tokens.delete(t);
    try { sessionStorage.removeItem(`${STORE_KEY}.refresh`); } catch { /* ignore */ }
    return null;
  }],

  ['PATCH', /^\/me\/preferences$/, (req) => {
    const c = citizenFromToken(req.headers);
    const b = bodyOf<PreferencesInput>(req);
    if (b.language !== 'rw' && b.language !== 'en') throw new HttpError(422, 'VALIDATION', 'Unknown language.', { language: 'ERROR' });
    c.language = b.language;
    save();
    return session(c).user;
  }],

  ['GET', /^\/public\/stats$/, () => ({ documentsReturned: 1284, collectionPoints: POINTS.length, districtsCovered: 12, medianDaysToReturn: 6, sample: true })],
  ['GET', /^\/public\/collection-points$/, (req) => {
    const d = Number(req.query.get('districtId'));
    return d ? POINTS.filter((p) => p.districtId === d) : POINTS;
  }],

  ['GET', /^\/me\/lost-reports$/, (req) => {
    const c = citizenFromToken(req.headers);
    advanceRecoveries();
    return db.lost.filter((l) => l.ownerId === c.id).map((l) => l.summary).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }],
  ['POST', /^\/me\/lost-reports$/, (req) => {
    const c = citizenFromToken(req.headers);
    const b = bodyOf<LostReportInput>(req);
    if (!b.documentType || !docType(b.documentType)) throw new HttpError(422, 'VALIDATION', 'Choose a document type.', { documentType: 'DOC_TYPE_REQUIRED' });
    fieldErrors({
      documentNumber: documentNumberError(b.documentType, b.documentNumber),
      holderName: holderNameError(b.holderName ?? ''),
      dateOfBirth: dateOfBirthError(b.dateOfBirth),
      lostFrom: pastDateError(b.lostFrom),
      lostTo: pastDateError(b.lostTo) ?? (b.lostTo < b.lostFrom ? 'DATE_ORDER' : undefined),
      circumstances: freeTextError(b.circumstances, 300),
    });
    const n = normaliseDocumentNumber(b.documentNumber ?? '');
    const numberKey = n ? `${b.documentType}:${n}` : null;
    if (numberKey && db.lost.some((l) => l.ownerId === c.id && l.numberKey === numberKey && ['OPEN', 'POSSIBLE_MATCH', 'RECOVERY_REQUESTED'].includes(l.summary.status))) {
      throw new HttpError(409, 'ALREADY_REPORTED', 'You already have an active report for this document.');
    }
    const summary: LostReportSummary = {
      id: uid('lr_'), reference: reference('LR'), documentType: b.documentType, numberMasked: mask(b.documentNumber),
      lostFrom: b.lostFrom, lostTo: b.lostTo, districtId: b.districtId ?? null, status: 'OPEN',
      createdAt: new Date().toISOString(), expiresAt: addDays(todayKigali(), 183), match: null, recovery: null,
    };
    db.lost.push({ summary, ownerId: c.id, numberKey });
    save();
    return summary;
  }],
  ['POST', /^\/me\/lost-reports\/([\w-]+)\/close$/, (req, [id]) => {
    const c = citizenFromToken(req.headers);
    const l = db.lost.find((x) => x.summary.id === id && x.ownerId === c.id);
    if (!l) throw new HttpError(404, 'NOT_FOUND', 'Report not found.');
    if (!['OPEN', 'POSSIBLE_MATCH'].includes(l.summary.status)) throw new HttpError(409, 'INVALID_STATE', 'This report can no longer be closed here.');
    l.summary.status = 'CLOSED';
    save();
    return l.summary;
  }],

  ['GET', /^\/me\/found-documents$/, (req) => {
    const c = citizenFromToken(req.headers);
    return db.found.filter((f) => f.finderId === c.id).map((f) => f.summary).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }],
  ['POST', /^\/me\/found-documents$/, (req) => {
    const c = citizenFromToken(req.headers);
    const b = bodyOf<FoundSubmissionInput>(req);
    const cp = point(b.collectionPointId);
    fieldErrors({
      documentNumber: documentNumberError(b.documentType, b.documentNumber),
      holderName: holderNameError(b.holderName ?? ''),
      dateOfBirth: dateOfBirthError(b.dateOfBirth),
      foundOn: pastDateError(b.foundOn, 90),
      districtId: b.districtId ? undefined : 'DISTRICT_REQUIRED',
      whereFound: freeTextError(b.whereFound, 200),
      collectionPointId: cp ? undefined : 'POINT_REQUIRED',
    });
    const summary: FoundSubmissionSummary = {
      id: uid('fd_'), reference: reference('FD'), documentType: b.documentType, foundOn: b.foundOn, districtId: b.districtId,
      collectionPoint: cp!, status: 'SUBMITTED', photos: { front: false, back: false }, handedIn: false, createdAt: new Date().toISOString(),
    };
    db.found.push({ summary, finderId: c.id });
    save();
    return summary;
  }],
  ['POST', /^\/found-documents\/([\w-]+)\/images$/, (req, [id]) => {
    const c = citizenFromToken(req.headers);
    const f = db.found.find((x) => x.summary.id === id && x.finderId === c.id);
    if (!f) throw new HttpError(404, 'NOT_FOUND', 'Document not found.');
    const form = req.body as FormData;
    const side = form.get('side');
    const file = form.get('file');
    if (side !== 'FRONT' && side !== 'BACK') throw new HttpError(422, 'INVALID_SIDE', 'side must be FRONT or BACK.');
    if (!(file instanceof File)) throw new HttpError(422, 'FILE_REQUIRED', 'Attach a photo.');
    if (file.size > 8 * 1024 * 1024) throw new HttpError(413, 'FILE_TOO_LARGE', 'The photo is larger than 8 MB.');
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) throw new HttpError(422, 'UNSUPPORTED_TYPE', 'Only JPEG, PNG, WebP or HEIC photos are accepted.');
    const key = side === 'FRONT' ? 'front' : 'back';
    if (f.summary.photos[key]) throw new HttpError(409, 'SIDE_EXISTS', 'A photo of this side has already been uploaded.');
    f.summary.photos[key] = true;
    if (key === 'front' && f.summary.status === 'SUBMITTED') f.summary.status = 'UNDER_REVIEW';
    save();
    return { id: uid('img_'), side, scanStatus: 'CLEAN', width: 1600, height: 1010, possibleDuplicate: false };
  }],

  ['POST', /^\/me\/recovery-requests$/, (req) => {
    const c = citizenFromToken(req.headers);
    const b = bodyOf<RecoveryRequestInput>(req);
    const l = db.lost.find((x) => x.summary.id === b.lostReportId && x.ownerId === c.id);
    if (!l || !l.summary.match || l.summary.match.matchId !== b.matchId) throw new HttpError(404, 'NOT_FOUND', 'Match not found.');
    if (l.summary.recovery && !['REJECTED'].includes(l.summary.recovery.status)) throw new HttpError(409, 'ALREADY_REQUESTED', 'You have already asked to recover this document.');
    const a = b.answers ?? {};
    fieldErrors({
      dateOfBirth: docType(l.summary.documentType).hasDob ? (a.dateOfBirth ? dateOfBirthError(a.dateOfBirth) : 'DOB_REQUIRED') : undefined,
      numberLast4: a.numberLast4 && !/^[A-Za-z0-9]{4}$/.test(a.numberLast4) ? 'LAST4_EXACT' : undefined,
      distinguishingDetail: freeTextError(a.distinguishingDetail, 200),
    });
    const r: RecoverySummary = { id: uid('rr_'), reference: reference('RR'), status: 'SUBMITTED', submittedAt: new Date().toISOString() };
    l.summary.recovery = r;
    l.summary.status = 'RECOVERY_REQUESTED';
    l.recoveryAt = Date.now();
    save();
    return r;
  }],
];

/** Like a real network: the page gets its own copy, never the mock's live objects. */
function copy<T>(v: T): T { return v === null ? v : JSON.parse(JSON.stringify(v)) as T; }

// Kinyarwanda names and hours for the demo collection points (the real API words these from its database).
const HOURS_RW: Record<string, string> = { 'Open 24 hours': 'Amasaha 24 kuri 24', 'Mon–Fri 7:00–17:00': 'Kuwa Mbere–Kuwa Gatanu 7:00–17:00' };
function nameRw(name: string): string {
  const police = /^(.+) Police Station$/.exec(name);
  if (police) return `Sitasiyo ya Polisi ya ${police[1]}`;
  const sector = /^(.+) Sector Office$/.exec(name);
  return sector ? `Ibiro by’Umurenge wa ${sector[1]}` : name;
}
/** Rewrites every collection point found in a response (lists, matches, pickups) into Kinyarwanda. */
function localise(value: unknown, lang: string): unknown {
  if (!lang.startsWith('rw') || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => localise(v, lang));
  const o = value as Record<string, unknown>;
  for (const [k, v] of Object.entries(o)) o[k] = localise(v, lang);
  if (typeof o.name === 'string' && typeof o.hours === 'string' && POINTS.some((p) => p.name === o.name)) {
    o.name = nameRw(o.name);
    o.hours = HOURS_RW[o.hours] ?? o.hours;
  }
  return o;
}

export async function handleMockRequest(req: TransportRequest): Promise<TransportResponse> {
  try {
    for (const [method, re, handler] of routes) {
      const m = req.method === method ? re.exec(req.path) : null;
      if (m) return { status: req.method === 'POST' && /\/(lost-reports|found-documents|recovery-requests|images)$/.test(req.path) ? 201 : 200, data: localise(copy(handler(req, m.slice(1)) ?? null), req.headers['Accept-Language'] ?? 'en') };
    }
    throw new HttpError(404, 'NOT_FOUND', 'Not found.');
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, data: { status: e.status, code: e.code, message: e.message, fields: e.fields } };
    return { status: 500, data: { status: 500, code: 'INTERNAL', message: 'Something went wrong.' } };
  }
}
