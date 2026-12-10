// Typed API functions — one per endpoint. Components never call `request` directly.
import { request } from './client';
import type {
  AuditEntry, CollectionPoint, DashboardStats, FoundDocumentDetail, FoundDocumentSummary, ImageViewGrant,
  InviteStaffInput, LoginStep1Response, LostDocumentDetail, LostDocumentSummary, NewFoundDocumentInput, Page,
  RecoveryAction, RecoveryRequestDetail, RecoveryRequestSummary, RecoveryStatus, RevealedFields, RevealReason,
  ReviewDecisionInput, ReviewResult, SessionResponse, StaffAction, StaffUser,
} from './types';

export type ListQuery = Record<string, string | number | null | undefined>;

export const authApi = {
  login: (email: string, password: string) =>
    request<LoginStep1Response>('POST', '/auth/login', { body: { email, password }, skipRefresh: true }),
  verifyMfa: (mfaToken: string, code: string) =>
    request<SessionResponse>('POST', '/auth/mfa/verify', { body: { mfaToken, code }, skipRefresh: true }),
  logout: () => request<{ ok: true }>('POST', '/auth/logout', { skipRefresh: true }),
};

export const referenceApi = {
  collectionPoints: () => request<CollectionPoint[]>('GET', '/collection-points'),
};

export const dashboardApi = {
  stats: () => request<DashboardStats>('GET', '/dashboard/stats'),
};

export const lostApi = {
  list: (query: ListQuery) => request<Page<LostDocumentSummary>>('GET', '/lost-documents', { query }),
  get: (id: string) => request<LostDocumentDetail>('GET', `/lost-documents/${encodeURIComponent(id)}`),
  reveal: (id: string, reason: RevealReason) =>
    request<RevealedFields>('POST', `/lost-documents/${encodeURIComponent(id)}/reveal`, { body: { reason } }),
};

export const foundApi = {
  list: (query: ListQuery) => request<Page<FoundDocumentSummary>>('GET', '/found-documents', { query }),
  get: (id: string) => request<FoundDocumentDetail>('GET', `/found-documents/${encodeURIComponent(id)}`),
  create: (input: NewFoundDocumentInput) => {
    const form = new FormData();
    form.set('documentType', input.documentType);
    form.set('docNumber', input.docNumber);
    form.set('holderName', input.holderName);
    form.set('dateOfBirth', input.dateOfBirth);
    form.set('foundOn', input.foundOn);
    form.set('district', input.district);
    form.set('locationNote', input.locationNote);
    for (const img of input.images) form.set(img.purpose, img.file);
    return request<FoundDocumentDetail>('POST', '/found-documents', { body: form });
  },
  reveal: (id: string, reason: RevealReason) =>
    request<RevealedFields>('POST', `/found-documents/${encodeURIComponent(id)}/reveal`, { body: { reason } }),
  review: (id: string, input: ReviewDecisionInput) =>
    request<ReviewResult>('POST', `/found-documents/${encodeURIComponent(id)}/review`, { body: input }),
  submissions: (query: ListQuery) => request<Page<FoundDocumentSummary>>('GET', '/submissions', { query }),
  viewImage: (imageId: string, reason: RevealReason) =>
    request<ImageViewGrant>('POST', `/images/${encodeURIComponent(imageId)}/view`, { body: { reason } }),
};

export const recoveryApi = {
  list: (query: ListQuery) => request<Page<RecoveryRequestSummary>>('GET', '/recovery-requests', { query }),
  summary: () => request<Partial<Record<RecoveryStatus, number>>>('GET', '/recovery-requests/summary'),
  get: (id: string) => request<RecoveryRequestDetail>('GET', `/recovery-requests/${encodeURIComponent(id)}`),
  act: (id: string, action: RecoveryAction) =>
    request<RecoveryRequestDetail>('POST', `/recovery-requests/${encodeURIComponent(id)}/actions`, { body: action }),
};

export const staffApi = {
  list: (query: ListQuery) => request<Page<StaffUser>>('GET', '/staff', { query }),
  invite: (input: InviteStaffInput) => request<StaffUser>('POST', '/staff', { body: input }),
  act: (id: string, action: StaffAction) =>
    request<StaffUser>('POST', `/staff/${encodeURIComponent(id)}/actions`, { body: action }),
};

export const auditApi = {
  list: (query: ListQuery) => request<Page<AuditEntry>>('GET', '/audit-logs', { query }),
};
