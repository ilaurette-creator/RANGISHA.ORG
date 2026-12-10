import { describe, expect, it } from 'vitest';
import type { Permission, RoleCode } from '@/api/types';
import { ROLE_PERMISSIONS, roleHas } from '@/config/permissions';

const ROLES: RoleCode[] = ['SUPER_ADMIN', 'DOCUMENT_REVIEWER', 'DOCUMENT_UPLOADER'];

describe('role permissions', () => {
  it('every role can see the dashboard and track recoveries', () => {
    for (const r of ROLES) {
      expect(roleHas(r, 'dashboard:view')).toBe(true);
      expect(roleHas(r, 'recovery:view')).toBe(true);
    }
  });

  it('Super Admin manages accounts but cannot see document contents or decide cases (separation of duties)', () => {
    const forbidden: Permission[] = ['image:view_original', 'pii:view_decrypted', 'found:review', 'recovery:decide', 'found:create', 'handover:complete'];
    for (const p of forbidden) expect(roleHas('SUPER_ADMIN', p)).toBe(false);
    expect(roleHas('SUPER_ADMIN', 'users:manage')).toBe(true);
    expect(roleHas('SUPER_ADMIN', 'audit:read')).toBe(true);
  });

  it('Document Reviewer verifies and decides, but cannot manage users or upload', () => {
    for (const p of ['found:review', 'image:view_original', 'pii:view_decrypted', 'recovery:decide'] as Permission[]) {
      expect(roleHas('DOCUMENT_REVIEWER', p)).toBe(true);
    }
    for (const p of ['users:manage', 'audit:read', 'found:create', 'handover:complete'] as Permission[]) {
      expect(roleHas('DOCUMENT_REVIEWER', p)).toBe(false);
    }
  });

  it('Document Uploader registers and hands over, but never sees lost reports, originals or personal data', () => {
    for (const p of ['found:create', 'custody:receive', 'handover:complete'] as Permission[]) {
      expect(roleHas('DOCUMENT_UPLOADER', p)).toBe(true);
    }
    for (const p of ['lost:view', 'image:view_original', 'pii:view_decrypted', 'found:review', 'recovery:decide', 'users:manage'] as Permission[]) {
      expect(roleHas('DOCUMENT_UPLOADER', p)).toBe(false);
    }
  });

  it('no permission is held by every role except the shared read ones', () => {
    const shared = new Set<Permission>(['dashboard:view', 'recovery:view', 'found:view', 'submissions:view']);
    const all = new Set(ROLES.flatMap((r) => ROLE_PERMISSIONS[r]));
    for (const p of all) {
      if (ROLES.every((r) => roleHas(r, p))) expect(shared.has(p)).toBe(true);
    }
  });
});
