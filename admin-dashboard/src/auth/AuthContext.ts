import { createContext } from 'react';
import type { Permission, StaffUser } from '@/api/types';

export type SignOutReason = 'manual' | 'idle' | 'expired';

export interface AuthState {
  status: 'loading' | 'signed-out' | 'signed-in';
  user: StaffUser | null;
  permissions: ReadonlySet<Permission>;
  signOutReason: SignOutReason | null;
  /** Step 1: email + password. Resolves with a short-lived MFA token. */
  startLogin: (email: string, password: string) => Promise<string>;
  /** Step 2: TOTP code. Establishes the session. */
  completeLogin: (mfaToken: string, code: string) => Promise<void>;
  logout: (reason?: SignOutReason) => Promise<void>;
  can: (permission: Permission) => boolean;
}

export const AuthContext = createContext<AuthState | null>(null);
