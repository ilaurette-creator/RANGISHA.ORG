import { request } from './client';
import type {
  CollectionPoint, FoundSubmissionInput, FoundSubmissionSummary, ImageUploadResult, LostReportInput, LostReportSummary,
  Citizen, OtpChallenge, OtpRequestInput, OtpVerifyInput, PreferencesInput, PublicStats, RecoveryRequestInput, RecoverySummary, SessionResponse,
} from './types';

export const api = {
  // auth
  requestOtp: (body: OtpRequestInput) => request<OtpChallenge>('POST', '/auth/otp/request', { body, skipRefresh: true }),
  verifyOtp: (body: OtpVerifyInput) => request<SessionResponse>('POST', '/auth/otp/verify', { body, skipRefresh: true }),
  logout: () => request<void>('POST', '/auth/logout', { skipRefresh: true }),
  updatePreferences: (body: PreferencesInput) => request<Citizen>('PATCH', '/me/preferences', { body }),

  // public
  stats: () => request<PublicStats>('GET', '/public/stats'),
  collectionPoints: (districtId?: number) => request<CollectionPoint[]>('GET', '/public/collection-points', { query: { districtId } }),

  // lost reports (owner)
  myLostReports: () => request<LostReportSummary[]>('GET', '/me/lost-reports'),
  createLostReport: (body: LostReportInput) => request<LostReportSummary>('POST', '/me/lost-reports', { body }),
  closeLostReport: (id: string) => request<LostReportSummary>('POST', `/me/lost-reports/${id}/close`),

  // found submissions (finder)
  myFoundSubmissions: () => request<FoundSubmissionSummary[]>('GET', '/me/found-documents'),
  createFoundSubmission: (body: FoundSubmissionInput) => request<FoundSubmissionSummary>('POST', '/me/found-documents', { body }),
  uploadImage: (foundId: string, side: 'FRONT' | 'BACK', file: File) => {
    const form = new FormData();
    form.set('side', side);
    form.set('file', file);
    return request<ImageUploadResult>('POST', `/found-documents/${foundId}/images`, { body: form });
  },

  // recovery requests (owner)
  createRecoveryRequest: (body: RecoveryRequestInput) => request<RecoverySummary>('POST', '/me/recovery-requests', { body }),
};
