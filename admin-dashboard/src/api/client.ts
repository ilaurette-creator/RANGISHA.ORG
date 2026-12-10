import { env } from '@/config/env';
import type { ApiErrorBody, SessionResponse } from './types';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

// ------------------------------------------------------------------ token store
// The access token lives in module memory only: never localStorage/sessionStorage,
// so an XSS payload cannot lift a long-lived credential from storage. After a page
// reload the session is restored through POST /auth/refresh, which relies on the
// httpOnly, Secure, SameSite=Strict refresh cookie set by the API.
let accessToken: string | null = null;
const unauthorizedListeners = new Set<() => void>();

export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => { accessToken = token; },
};

/** Called when the session cannot be refreshed (the auth layer signs the user out). */
export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

// ------------------------------------------------------------------ transports
interface TransportRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body?: unknown;
  headers: Record<string, string>;
}
interface TransportResponse { status: number; data: unknown }

function readCookie(name: string): string | null {
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

async function fetchTransport(req: TransportRequest): Promise<TransportResponse> {
  const qs = req.query.toString();
  const headers: Record<string, string> = { Accept: 'application/json', ...req.headers };
  // CSRF: double-submit token for the cookie-authenticated endpoints (refresh/logout).
  const csrf = readCookie('rangisha_csrf');
  if (csrf) headers['X-CSRF-Token'] = csrf;
  let body: BodyInit | undefined;
  if (req.body instanceof FormData) body = req.body; // browser sets the multipart boundary
  else if (req.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(req.body);
  }
  let res: Response;
  try {
    res = await fetch(`${env.apiBaseUrl}${req.path}${qs ? `?${qs}` : ''}`, {
      method: req.method,
      headers,
      body,
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
    });
  } catch {
    return { status: 0, data: { status: 0, code: 'NETWORK', message: 'Cannot reach the server. Check your connection.' } };
  }
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  return { status: res.status, data };
}

async function mockTransport(req: TransportRequest): Promise<TransportResponse> {
  const { handleMockRequest } = await import('./mock/server');
  if (import.meta.env.MODE !== 'test') {
    await new Promise((r) => setTimeout(r, 150 + Math.random() * 250)); // realistic latency
  }
  return handleMockRequest({ ...req, body: req.body });
}

// `import.meta.env.VITE_USE_MOCK_API` is replaced at build time, so a production
// build with the mock disabled drops the mock code path entirely.
const transport = import.meta.env.VITE_USE_MOCK_API === 'false' ? fetchTransport : mockTransport;

// ------------------------------------------------------------------ request
let refreshInFlight: Promise<boolean> | null = null;

/** Single-flight refresh: concurrent 401s share one refresh call. */
export function refreshSession(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    const res = await transport({ method: 'POST', path: '/auth/refresh', query: new URLSearchParams(), headers: {} });
    if (res.status === 200) {
      lastRefreshedSession = res.data as SessionResponse;
      tokenStore.set(lastRefreshedSession.accessToken);
      return true;
    }
    tokenStore.set(null);
    return false;
  })().finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

let lastRefreshedSession: SessionResponse | null = null;
/** The session returned by the most recent successful refresh (used on page load). */
export function takeRefreshedSession(): SessionResponse | null {
  const s = lastRefreshedSession;
  lastRefreshedSession = null;
  return s;
}

type QueryValue = string | number | null | undefined;

export interface RequestOptions {
  query?: Record<string, QueryValue>;
  body?: unknown;
  /** Do not try to refresh on 401 (used by the auth endpoints themselves). */
  skipRefresh?: boolean;
}

export async function request<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, opts: RequestOptions = {}): Promise<T> {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
  }
  const send = () => {
    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
    return transport({ method, path, query, body: opts.body, headers });
  };

  let res = await send();
  if (res.status === 401 && !opts.skipRefresh) {
    if (await refreshSession()) res = await send();
    if (res.status === 401) unauthorizedListeners.forEach((l) => l());
  }
  if (res.status >= 400 || res.status === 0) {
    const body = (res.data ?? {}) as Partial<ApiErrorBody>;
    throw new ApiError(res.status, body.code ?? 'ERROR', body.message ?? 'Something went wrong. Please try again.');
  }
  return res.data as T;
}
