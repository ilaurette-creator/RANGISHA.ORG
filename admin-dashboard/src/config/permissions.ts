import type { Permission, RoleCode } from '@/api/types';

/**
 * Role → permission matrix. Single source of truth for the UI.
 *
 * The UI uses it only to decide what to SHOW. Every permission is enforced
 * again by the API (and, for critical actions, by the database). Hiding a
 * button is never the security control.
 *
 * Separation of duties:
 * - Super Admin manages people and settings but cannot open document images,
 *   reveal personal data or decide recovery requests.
 * - Document Reviewer verifies submissions and decides recovery requests.
 * - Document Uploader (collection-point staff) logs found documents, keeps
 *   custody and completes handovers — at their own collection point only.
 */
export const ROLE_PERMISSIONS: Record<RoleCode, readonly Permission[]> = {
  SUPER_ADMIN: [
    'dashboard:view',
    'lost:view',
    'found:view',
    'submissions:view',
    'recovery:view',
    'users:manage',
    'audit:read',
  ],
  DOCUMENT_REVIEWER: [
    'dashboard:view',
    'lost:view',
    'found:view',
    'submissions:view',
    'found:review',
    'image:view_original',
    'pii:view_decrypted',
    'recovery:view',
    'recovery:decide',
  ],
  DOCUMENT_UPLOADER: [
    'dashboard:view',
    'found:view',
    'found:create',
    'submissions:view',
    'recovery:view',
    'custody:receive',
    'handover:complete',
  ],
};

export const ROLE_LABELS: Record<RoleCode, string> = {
  SUPER_ADMIN: 'Super Admin',
  DOCUMENT_REVIEWER: 'Document Reviewer',
  DOCUMENT_UPLOADER: 'Document Uploader',
};

export const ROLE_DESCRIPTIONS: Record<RoleCode, string> = {
  SUPER_ADMIN: 'Manages staff accounts and reads the audit log. Cannot view document images or decide recovery requests.',
  DOCUMENT_REVIEWER: 'Verifies found documents and decides recovery requests. Can view originals (audited).',
  DOCUMENT_UPLOADER: 'Collection-point staff: logs found documents, keeps custody and hands documents back to owners.',
};

/** Roles that must be attached to exactly one collection point. */
export const ROLE_REQUIRES_COLLECTION_POINT: Record<RoleCode, boolean> = {
  SUPER_ADMIN: false,
  DOCUMENT_REVIEWER: false,
  DOCUMENT_UPLOADER: true,
};

export function permissionsFor(role: RoleCode): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function roleHas(role: RoleCode, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
