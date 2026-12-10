import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { onUnauthorized, refreshSession, takeRefreshedSession, tokenStore } from '@/api/client';
import { authApi } from '@/api/endpoints';
import type { Permission, SessionResponse, StaffUser } from '@/api/types';
import { env } from '@/config/env';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { AuthContext, type AuthState, type SignOutReason } from './AuthContext';
import { useIdleTimer } from './useIdleTimer';

const CHANNEL_NAME = 'rangisha-admin-auth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [user, setUser] = useState<StaffUser | null>(null);
  const [permissions, setPermissions] = useState<ReadonlySet<Permission>>(new Set());
  const [signOutReason, setSignOutReason] = useState<SignOutReason | null>(null);
  const channel = useMemo(() => (typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME)), []);

  const applySession = useCallback((s: SessionResponse) => {
    tokenStore.set(s.accessToken);
    setUser(s.user);
    setPermissions(new Set(s.permissions));
    setSignOutReason(null);
    setStatus('signed-in');
  }, []);

  const clearLocal = useCallback((reason: SignOutReason) => {
    tokenStore.set(null);
    queryClient.clear(); // drop every cached record from memory
    setUser(null);
    setPermissions(new Set());
    setSignOutReason(reason);
    setStatus('signed-out');
  }, [queryClient]);

  const logout = useCallback(async (reason: SignOutReason = 'manual') => {
    try { await authApi.logout(); } catch { /* already invalid: sign out locally anyway */ }
    clearLocal(reason);
    channel?.postMessage({ type: 'logout', reason });
  }, [channel, clearLocal]);

  // Restore the session after a reload (refresh cookie), once.
  useEffect(() => {
    let cancelled = false;
    refreshSession().then((ok) => {
      if (cancelled) return;
      const s = ok ? takeRefreshedSession() : null;
      if (s) applySession(s);
      else setStatus('signed-out');
    });
    return () => { cancelled = true; };
  }, [applySession]);

  // A refresh failure anywhere signs the user out; so does sign-out in another tab.
  useEffect(() => onUnauthorized(() => clearLocal('expired')), [clearLocal]);
  useEffect(() => {
    if (!channel) return;
    const onMessage = (e: MessageEvent<{ type: string; reason?: SignOutReason }>) => {
      if (e.data?.type === 'logout') clearLocal(e.data.reason ?? 'manual');
    };
    channel.addEventListener('message', onMessage);
    return () => channel.removeEventListener('message', onMessage);
  }, [channel, clearLocal]);

  const idle = useIdleTimer({
    enabled: status === 'signed-in',
    timeoutMs: env.idleTimeoutMinutes * 60_000,
    warningMs: env.idleWarningSeconds * 1000,
    onIdle: () => void logout('idle'),
    channel,
  });

  const value = useMemo<AuthState>(() => ({
    status,
    user,
    permissions,
    signOutReason,
    startLogin: async (email, password) => (await authApi.login(email, password)).mfaToken,
    completeLogin: async (mfaToken, code) => applySession(await authApi.verifyMfa(mfaToken, code)),
    logout,
    can: (p) => permissions.has(p),
  }), [status, user, permissions, signOutReason, applySession, logout]);

  return (
    <AuthContext.Provider value={value}>
      {children}
      <Modal
        open={idle.secondsLeft !== null}
        title="Are you still there?"
        onClose={idle.stayActive}
        footer={
          <>
            <Button variant="ghost" onClick={() => void logout('manual')}>Sign out now</Button>
            <Button onClick={idle.stayActive}>Stay signed in</Button>
          </>
        }
      >
        <p>
          For security, you will be signed out in <strong>{idle.secondsLeft} seconds</strong> because there has been
          no activity.
        </p>
      </Modal>
    </AuthContext.Provider>
  );
}
