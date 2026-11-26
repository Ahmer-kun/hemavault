import { createContext } from 'react';
import type { MeView } from '../../lib/api/types';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'error';

export interface AuthContextValue {
  status: AuthStatus;
  me: MeView | null;
  /** Safe, fixed-copy message for a failed session bootstrap; never server-supplied text. */
  authError: string | null;
  /** True while a retry/bootstrap refresh is in flight. */
  isRetrying: boolean;
  can: (permission: string) => boolean;
  canAny: (permissions: readonly string[]) => boolean;
  hasRole: (role: string) => boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: (options?: { allSessions?: boolean }) => Promise<void>;
  /** Re-checks the session and rejects on failure so callers can handle it. */
  refresh: () => Promise<void>;
  /** Re-checks the session and absorbs failure because the error state is already displayed. */
  retry: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
