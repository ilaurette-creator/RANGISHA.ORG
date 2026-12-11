import type { ApiErrorBody, SessionResponse } from './types';
import { env } from '@/config/env';
import { langStore } from '@/i18n/lang';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
  }
}

// The access token lives in memory only (never localStorage), so injected script
// cannot lift it from storage. After a reload, POST /auth/refresh restores the
// session from the API's httpOnly, Secure, SameSite=Strict refresh cookie.
let accessToken: string | null = null;
const unauthorizedListeners = new Set<() => void>();
export const tokenStore = { get: () => accessToken, set: (t: string | null) => { accessToken = t; } };
export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => { unauthorizedListeners.delete(listener); };
}

export interface TransportRequest { method: string; path: string; query: URLSearchParams; body?: unknown; headers: Record<string, string> }
export interface TransportResponse { status: number; data: unknown }

function readCookie(name: string): string | null {
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

async function fetchTransport(req: TransportRequest): Promise<TransportResponse> {
  const qs = req.query.toString();
  const headers: Record<string, string> = { Accept: 'application/json', ...req.headers };
  const csrf = readCookie('rangisha_csrf');          // double-submit token for cookie endpoints
  if (csrf) headers['X-CSRF-Token'] = csrf;
  let body: BodyInit | undefined;
  if (req.body instanceof FormData) body = req.body;
  else if (req.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(req.body); }
  let res: Response;
  try {
    res = await fetch(`${env.apiBaseUrl}${req.path}${qs ? `?${qs}` : ''}`, {
      method: req.method, headers, body, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    });
  } catch {
    return { status: 0, data: { status: 0, code: 'NETWORK', message: 'No connection. Check your internet and try again.' } };
  }
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  return { status: res.status, data };
}

async function mockTransport(req: TransportRequest): Promise<TransportResponse> {
  const { handleMockRequest } = await import('./mock/server');
  if (import.meta.env.MODE !== 'test') await new Promise((r) => setTimeout(r, 250 + Math.random() * 350));
  return handleMockRequest(req);
}

// Replaced at build time: the production build contains no mock code.
const transport = import.meta.env.VITE_USE_MOCK_API === 'false' ? fetchTransport : mockTransport;

let refreshInFlight: Promise<SessionResponse | null> | null = null;
export function refreshSession(): Promise<SessionResponse | null> {
  refreshInFlight ??= (async () => {
    const res = await transport({ method: 'POST', path: '/auth/refresh', query: new URLSearchParams(), headers: {} });
    if (res.status === 200) {
      const session = res.data as SessionResponse;
      tokenStore.set(session.accessToken);
      return session;
    }
    tokenStore.set(null);
    return null;
  })().finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

export interface RequestOptions { query?: Record<string, string | number | undefined>; body?: unknown; skipRefresh?: boolean }

export async function request<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, opts: RequestOptions = {}): Promise<T> {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== '') query.set(k, String(v));
  const send = () => {
    // The server words its own messages (and its SMS) in the reader's language.
    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest', 'Accept-Language': langStore.get() };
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
    const b = (res.data ?? {}) as Partial<ApiErrorBody>;
    throw new ApiError(res.status, b.code ?? 'ERROR', b.message ?? 'Something went wrong. Please try again.', b.fields);
  }
  return res.data as T;
}
