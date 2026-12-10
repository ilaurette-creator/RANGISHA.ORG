function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  // Compared inline so Vite can replace it at build time and drop demo-only code.
  useMockApi: import.meta.env.VITE_USE_MOCK_API !== 'false',
  idleTimeoutMinutes: positiveInt(import.meta.env.VITE_IDLE_TIMEOUT_MINUTES, 15),
  /** Warn this many seconds before the idle sign-out. */
  idleWarningSeconds: 120,
  isProductionBuild: import.meta.env.PROD,
} as const;
