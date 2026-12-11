import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onUnauthorized, refreshSession, tokenStore } from '@/api/client';
import { api } from '@/api/endpoints';
import type { Citizen, SessionResponse } from '@/api/types';
import { queryClient } from '@/app/queryClient';

interface AuthState {
  user: Citizen | null;
  ready: boolean;
  signIn: (s: SessionResponse) => void;
  signOut: () => Promise<void>;
}
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Citizen | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    refreshSession().then((s) => { if (alive) { setUser(s?.user ?? null); setReady(true); } });
    const off = onUnauthorized(() => { tokenStore.set(null); setUser(null); queryClient.clear(); });
    return () => { alive = false; off(); };
  }, []);

  const signIn = useCallback((s: SessionResponse) => { tokenStore.set(s.accessToken); setUser(s.user); }, []);
  const signOut = useCallback(async () => {
    try { await api.logout(); } catch { /* signing out locally anyway */ }
    tokenStore.set(null);
    setUser(null);
    queryClient.clear();
  }, []);

  const value = useMemo(() => ({ user, ready, signIn, signOut }), [user, ready, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
