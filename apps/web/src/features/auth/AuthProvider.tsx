import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useToast } from '../../components/ui/useToast';
import {
  fetchMe,
  login as loginRequest,
  logout as logoutRequest,
  logoutAll as logoutAllRequest,
} from '../../lib/api/auth';
import { ApiError, AUTH_UNAUTHORIZED_EVENT } from '../../lib/api/client';
import type { MeView } from '../../lib/api/types';
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context';

const SESSION_CHECK_ERROR = "We couldn't verify your session. Check your connection and try again.";
const SESSION_CHECK_TIMEOUT = 'The session check took too long. Please try again.';
const SESSION_CHECK_NETWORK_ERROR =
  'The service could not be reached. Check your connection and try again.';

function isUnauthorizedError(error: unknown): boolean {
  return error instanceof ApiError && (error.isUnauthorized || error.status === 401);
}

/**
 * Only fixed, client-authored copy is exposed to the UI. Server messages, response
 * bodies, and exception text can contain sensitive details and are never forwarded.
 */
function safeSessionErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'REQUEST_TIMEOUT') return SESSION_CHECK_TIMEOUT;
    if (error.code === 'NETWORK_ERROR') return SESSION_CHECK_NETWORK_ERROR;
  }
  return SESSION_CHECK_ERROR;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [me, setMe] = useState<MeView | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const meRef = useRef<MeView | null>(null);
  meRef.current = me;
  const sessionRequestRef = useRef(0);
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const loadSession = useCallback(async (trackBusy: boolean) => {
    const requestId = ++sessionRequestRef.current;
    if (trackBusy) setIsRetrying(true);
    try {
      const profile = await fetchMe();
      if (requestId !== sessionRequestRef.current) return;
      setMe(profile);
      setAuthError(null);
      setStatus('authenticated');
    } catch (error) {
      if (requestId !== sessionRequestRef.current) return;
      setMe(null);
      if (isUnauthorizedError(error)) {
        setAuthError(null);
        setStatus('anonymous');
      } else {
        setAuthError(safeSessionErrorMessage(error));
        setStatus('error');
      }
      throw error;
    } finally {
      if (requestId === sessionRequestRef.current && trackBusy) setIsRetrying(false);
    }
  }, []);

  useEffect(() => {
    void loadSession(false).catch(() => undefined);
    return () => {
      sessionRequestRef.current += 1;
    };
  }, [loadSession]);

  useEffect(() => {
    function onUnauthorized() {
      const wasSignedIn = meRef.current !== null;
      sessionRequestRef.current += 1;
      setMe(null);
      setAuthError(null);
      setIsRetrying(false);
      setStatus('anonymous');
      if (wasSignedIn) {
        queryClient.clear();
        notify({
          title: 'Your session has expired',
          description: 'Sign in again to continue where you left off.',
          tone: 'error',
        });
      }
    }
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized);
  }, [notify, queryClient]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await loginRequest(email, password);
      await loadSession(false);
    },
    [loadSession],
  );

  const signOut = useCallback(
    async (options?: { allSessions?: boolean }) => {
      try {
        if (options?.allSessions) await logoutAllRequest();
        else await logoutRequest();
      } catch {
        notify({
          title: 'Signed out locally',
          description:
            'The server could not be reached to end the session. The cookie will expire on its own.',
          tone: 'error',
        });
      } finally {
        sessionRequestRef.current += 1;
        setMe(null);
        setAuthError(null);
        setIsRetrying(false);
        setStatus('anonymous');
        queryClient.clear();
      }
    },
    [notify, queryClient],
  );

  const refresh = useCallback(() => loadSession(true), [loadSession]);

  const retry = useCallback(async () => {
    try {
      await loadSession(true);
    } catch {
      // The error state has already been updated with safe retry copy.
      return;
    }
  }, [loadSession]);

  const value = useMemo<AuthContextValue>(() => {
    const permissions = new Set(me?.effectivePermissions ?? []);
    return {
      status,
      me,
      authError,
      isRetrying,
      can: (permission) => permissions.has(permission),
      canAny: (list) => list.some((permission) => permissions.has(permission)),
      hasRole: (role) => (me?.globalRoles ?? []).includes(role),
      signIn,
      signOut,
      refresh,
      retry,
    };
  }, [status, me, authError, isRetrying, signIn, signOut, refresh, retry]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
