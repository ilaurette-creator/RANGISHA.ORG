import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { handleMockRequest, mockDb, resetMockServer } from '@/api/mock/server';
import { DEMO_PASSWORD, DEMO_PASSWORD_SHA256, DEMO_TOTP } from '@/api/mock/db';
import type { FoundDocumentSummary, LostDocumentSummary, Page, SessionResponse } from '@/api/types';

async function call(method: string, path: string, opts: { token?: string; body?: unknown; query?: Record<string, string> } = {}) {
  return handleMockRequest({
    method,
    path,
    query: new URLSearchParams(opts.query),
    body: opts.body,
    headers: opts.token ? { Authorization: `Bearer ${opts.token}` } : {},
  });
}

async function signIn(email: string): Promise<string> {
  const step1 = await call('POST', '/auth/login', { body: { email, password: DEMO_PASSWORD } });
  expect(step1.status).toBe(200);
  const { mfaToken } = step1.data as { mfaToken: string };
  const step2 = await call('POST', '/auth/mfa/verify', { body: { mfaToken, code: DEMO_TOTP } });
  expect(step2.status).toBe(200);
  return (step2.data as SessionResponse).accessToken;
}

const SUPER = 'super.admin@rangisha.test';
const REVIEWER = 'reviewer@rangisha.test';
const REVIEWER2 = 'reviewer2@rangisha.test';
const UPLOADER = 'uploader@rangisha.test';

beforeEach(() => {
  sessionStorage.clear();
  resetMockServer();
});

describe('mock API: authentication', () => {
  it('stores only a hash of the demo password', () => {
    expect(createHash('sha256').update(DEMO_PASSWORD).digest('hex')).toBe(DEMO_PASSWORD_SHA256);
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    const a = await call('POST', '/auth/login', { body: { email: SUPER, password: 'wrong-password' } });
    const b = await call('POST', '/auth/login', { body: { email: 'nobody@rangisha.test', password: 'wrong-password' } });
    expect(a.status).toBe(401);
    expect(a.data).toEqual(b.data);
  });

  it('locks the account after 5 failed attempts, even with the right password', async () => {
    for (let i = 0; i < 5; i++) await call('POST', '/auth/login', { body: { email: REVIEWER, password: 'nope-nope' } });
    const res = await call('POST', '/auth/login', { body: { email: REVIEWER, password: DEMO_PASSWORD } });
    expect(res.status).toBe(423);
  });

  it('requires the second factor', async () => {
    const step1 = await call('POST', '/auth/login', { body: { email: SUPER, password: DEMO_PASSWORD } });
    const { mfaToken } = step1.data as { mfaToken: string };
    const bad = await call('POST', '/auth/mfa/verify', { body: { mfaToken, code: '000000' } });
    expect(bad.status).toBe(401);
  });

  it('rejects requests without a valid token', async () => {
    expect((await call('GET', '/dashboard/stats')).status).toBe(401);
    expect((await call('GET', '/dashboard/stats', { token: 'forged' })).status).toBe(401);
  });
});

describe('mock API: role enforcement', () => {
  it('refuses lost reports to an uploader and records the attempt', async () => {
    const token = await signIn(UPLOADER);
    const res = await call('GET', '/lost-documents', { token });
    expect(res.status).toBe(403);
    expect(mockDb().audit.at(-1)?.action).toBe('access.denied');
  });

  it('does not let a Super Admin open original images or reveal personal data', async () => {
    const token = await signIn(SUPER);
    const found = mockDb().found.find((f) => f.images.length > 0)!;
    expect((await call('POST', `/images/${found.images[0]!.id}/view`, { token, body: { reason: 'VERIFY_SUBMISSION' } })).status).toBe(403);
    expect((await call('POST', `/found-documents/${found.id}/reveal`, { token, body: { reason: 'VERIFY_SUBMISSION' } })).status).toBe(403);
  });

  it('hides documents held at other collection points from an uploader (404, not 403)', async () => {
    const token = await signIn(UPLOADER);
    const me = mockDb().staff.find((s) => s.email === UPLOADER)!;
    const elsewhere = mockDb().found.find((f) => f.collectionPointId && f.collectionPointId !== me.collectionPointId)!;
    expect((await call('GET', `/found-documents/${elsewhere.id}`, { token })).status).toBe(404);
    const list = (await call('GET', '/found-documents', { token, query: { pageSize: '100' } })).data as Page<FoundDocumentSummary>;
    expect(list.items.length).toBeGreaterThan(0);
    expect(list.items.every((f) => f.collectionPointName === mockDb().points.find((p) => p.id === me.collectionPointId)!.name)).toBe(true);
  });

  it('only lets a Super Admin manage staff', async () => {
    const token = await signIn(REVIEWER);
    expect((await call('GET', '/staff', { token })).status).toBe(403);
    const admin = await signIn(SUPER);
    expect((await call('GET', '/staff', { token: admin })).status).toBe(200);
  });

  it('blocks a Super Admin from changing their own account', async () => {
    const token = await signIn(SUPER);
    const me = mockDb().staff.find((s) => s.email === SUPER)!;
    const res = await call('POST', `/staff/${me.id}/actions`, { token, body: { action: 'SUSPEND' } });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});

describe('mock API: personal data protection', () => {
  it('never returns full document numbers in lists', async () => {
    const token = await signIn(REVIEWER);
    const list = (await call('GET', '/lost-documents', { token, query: { pageSize: '100' } })).data as Page<LostDocumentSummary>;
    for (const item of list.items) {
      const full = mockDb().lost.find((l) => l.id === item.id)!.docNumber;
      // Bank cards only ever store the last 4 digits, which the mask also shows.
      if (full && full.length > 4) expect(JSON.stringify(item)).not.toContain(full);
      expect(JSON.stringify(item)).not.toContain(mockDb().lost.find((l) => l.id === item.id)!.holderName);
    }
  });

  it('reveals personal data only with a reason, and audits it', async () => {
    const token = await signIn(REVIEWER);
    const lost = mockDb().lost[0]!;
    expect((await call('POST', `/lost-documents/${lost.id}/reveal`, { token, body: {} })).status).toBe(422);
    const ok = await call('POST', `/lost-documents/${lost.id}/reveal`, { token, body: { reason: 'VERIFY_SUBMISSION' } });
    expect(ok.status).toBe(200);
    expect(mockDb().audit.at(-1)).toMatchObject({ action: 'pii.reveal', entityRef: lost.referenceCode });
  });

  it('serves only watermarked specimen images, never uploaded files', async () => {
    const token = await signIn(REVIEWER);
    const found = mockDb().found.find((f) => f.images.some((i) => i.scanStatus === 'CLEAN'))!;
    const img = found.images.find((i) => i.scanStatus === 'CLEAN')!;
    const res = await call('POST', `/images/${img.id}/view`, { token, body: { reason: 'VERIFY_SUBMISSION' } });
    const grant = res.data as { url: string; watermark: string };
    const svg = decodeURIComponent(grant.url.replace(/^data:image\/svg\+xml;charset=utf-8,/, ''));
    expect(svg).toContain('SPECIMEN');
    expect(grant.watermark).toContain('RGS-010');
  });
});

describe('mock API: four-eyes rules', () => {
  it('stops a reviewer from approving a claim on a document they published', async () => {
    const reviewer = mockDb().staff.find((s) => s.email === REVIEWER)!;
    const r = mockDb().recovery.find((x) => x.status === 'UNDER_REVIEW'
      && mockDb().found.find((f) => f.id === x.foundId)!.reviewedBy === reviewer.id)!;
    expect(r).toBeDefined();
    const f = mockDb().found.find((x) => x.id === r.foundId)!;
    const token = await signIn(REVIEWER);
    const res = await call('POST', `/recovery-requests/${r.id}/actions`, {
      token, body: { action: 'APPROVE', handoverPointId: f.collectionPointId ?? 'cp-hq', reason: 'Answers all match the document.' },
    });
    expect(res.status).toBe(409);
    expect((res.data as { code: string }).code).toBe('FOUR_EYES');
  });

  it('needs two different reviewers for a passport', async () => {
    const r = mockDb().recovery.find((x) => x.status === 'UNDER_REVIEW'
      && mockDb().found.find((f) => f.id === x.foundId)!.documentType === 'PASSPORT')!;
    expect(r).toBeDefined();
    const f = mockDb().found.find((x) => x.id === r.foundId)!;
    const publisher = mockDb().staff.find((s) => s.id === f.reviewedBy)!;
    const first = [REVIEWER, REVIEWER2].find((e) => e !== publisher.email)!;
    const body = { action: 'APPROVE', handoverPointId: f.collectionPointId ?? 'cp-hq', reason: 'Answers all match the document.' };

    const t1 = await signIn(first);
    const a1 = await call('POST', `/recovery-requests/${r.id}/actions`, { token: t1, body });
    expect(a1.status).toBe(200);
    expect((a1.data as { status: string }).status).toBe('UNDER_REVIEW');
    const again = await call('POST', `/recovery-requests/${r.id}/actions`, { token: t1, body });
    expect(again.status).toBe(409);
  });

  it('completes a handover only with the right pickup code', async () => {
    const uploader = mockDb().staff.find((s) => s.email === UPLOADER)!;
    const r = mockDb().recovery.find((x) => x.status === 'APPROVED' && x.handoverPointId === uploader.collectionPointId
      && mockDb().found.find((f) => f.id === x.foundId)!.custody === 'AT_COLLECTION_POINT')!;
    expect(r).toBeDefined();
    const token = await signIn(UPLOADER);
    const wrong = await call('POST', `/recovery-requests/${r.id}/actions`, { token, body: { action: 'COMPLETE_HANDOVER', pickupCode: r.pickupCode === '111111' ? '222222' : '111111', identityCheck: 'PHOTO_ON_DOCUMENT' } });
    expect(wrong.status).toBeGreaterThanOrEqual(400);
    const ok = await call('POST', `/recovery-requests/${r.id}/actions`, { token, body: { action: 'COMPLETE_HANDOVER', pickupCode: r.pickupCode, identityCheck: 'PHOTO_ON_DOCUMENT' } });
    expect(ok.status).toBe(200);
    expect((ok.data as { status: string }).status).toBe('COMPLETED');
  });
});
