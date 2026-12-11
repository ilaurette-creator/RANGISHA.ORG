import { beforeEach, describe, expect, it } from 'vitest';
import { DEMO_OTP, DEMO_PHONE, handleMockRequest, resetMock } from './server';

async function call(method: string, path: string, body?: unknown, token?: string) {
  return handleMockRequest({ method, path, query: new URLSearchParams(), body, headers: token ? { Authorization: `Bearer ${token}` } : {} });
}
async function signIn(phone = DEMO_PHONE) {
  const ch = (await call('POST', '/auth/otp/request', { phone, privacyConsent: true, privacyNoticeVersion: '2026-12' })).data as { challengeId: string };
  const s = (await call('POST', '/auth/otp/verify', { challengeId: ch.challengeId, code: DEMO_OTP })).data as { accessToken: string };
  return s.accessToken;
}

describe('mock citizen API', () => {
  beforeEach(() => resetMock());

  it('requires sign-in for personal data', async () => {
    expect((await call('GET', '/me/lost-reports')).status).toBe(401);
  });

  it('rejects a wrong code and limits attempts', async () => {
    const ch = (await call('POST', '/auth/otp/request', { phone: DEMO_PHONE, privacyConsent: true })).data as { challengeId: string };
    for (let i = 0; i < 5; i++) expect((await call('POST', '/auth/otp/verify', { challengeId: ch.challengeId, code: '000000' })).status).toBe(422);
    expect((await call('POST', '/auth/otp/verify', { challengeId: ch.challengeId, code: DEMO_OTP })).status).toBe(429);
  });

  it('only shows a citizen their own reports, masked', async () => {
    const other = await signIn('0722 000 111');
    expect((await call('GET', '/me/lost-reports', undefined, other)).data).toEqual([]);
    const demo = await signIn();
    const reports = (await call('GET', '/me/lost-reports', undefined, demo)).data as { numberMasked: string }[];
    expect(reports.length).toBe(2);
    expect(JSON.stringify(reports)).not.toMatch(/1199080012345678/);
  });

  it('refuses a full bank card number', async () => {
    const t = await signIn();
    const r = await call('POST', '/me/lost-reports', { documentType: 'BANK_CARD', documentNumber: '4111111111111111', holderName: 'Uwase Marie', lostFrom: '2026-12-01', lostTo: '2026-12-01' }, t);
    expect(r.status).toBe(422);
    // Field errors are codes, so the page can word them in Kinyarwanda or English.
    expect((r.data as { fields: Record<string, string> }).fields.documentNumber).toBe('NUMBER_FULL_CARD');
  });

  it('answers in Kinyarwanda when asked (Accept-Language)', async () => {
    const rw = await handleMockRequest({ method: 'GET', path: '/public/collection-points', query: new URLSearchParams(), headers: { 'Accept-Language': 'rw' } });
    const names = (rw.data as { name: string; hours: string }[]).map((p) => p.name);
    expect(names).toContain('Sitasiyo ya Polisi ya Nyarugenge');
    expect(names).toContain('Ibiro by’Umurenge wa Nyamirambo');
    const en = await call('GET', '/public/collection-points');
    expect((en.data as { name: string }[])[0]!.name).toBe('Nyarugenge Police Station');
  });

  it('saves the language chosen at sign-in and when it changes', async () => {
    const ch = (await call('POST', '/auth/otp/request', { phone: '0733 222 111', privacyConsent: true, language: 'en' })).data as { challengeId: string };
    const s = (await call('POST', '/auth/otp/verify', { challengeId: ch.challengeId, code: DEMO_OTP })).data as { accessToken: string; user: { language: string } };
    expect(s.user.language).toBe('en');
    const u = await call('PATCH', '/me/preferences', { language: 'rw' }, s.accessToken);
    expect((u.data as { language: string }).language).toBe('rw');
    expect((await call('PATCH', '/me/preferences', { language: 'fr' }, s.accessToken)).status).toBe(422);
  });

  it('lets the owner request recovery of a confirmed match', async () => {
    const t = await signIn();
    const [report] = (await call('GET', '/me/lost-reports', undefined, t)).data as { id: string; match: { matchId: string } }[];
    const r = await call('POST', '/me/recovery-requests', { lostReportId: report!.id, matchId: report!.match.matchId, answers: { dateOfBirth: '1990-05-01' } }, t);
    expect(r.status).toBe(201);
    const after = (await call('GET', '/me/lost-reports', undefined, t)).data as { id: string; status: string; recovery: unknown }[];
    expect(after.find((x) => x.id === report!.id)).toMatchObject({ status: 'RECOVERY_REQUESTED' });
  });
});
