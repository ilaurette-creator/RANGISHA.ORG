export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  // Compared inline so Vite replaces it at build time and drops demo-only code.
  useMockApi: import.meta.env.VITE_USE_MOCK_API !== 'false',
  privacyNoticeVersion: '2026-12',
  maxPhotoBytes: 8 * 1024 * 1024,
} as const;
