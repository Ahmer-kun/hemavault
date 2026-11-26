import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from './useAuth';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/States';
import { ForbiddenPage } from '../../app/pages/ForbiddenPage';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, authError, isRetrying, retry } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoadingState label="Restoring your session..." />
      </div>
    );
  }

  if (status === 'anonymous') {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to={`/sign-in?from=${encodeURIComponent(from)}`} replace />;
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-lg">
          <h1 className="sr-only">Session check unavailable</h1>
          <Alert
            tone="danger"
            title="We couldn't verify your session"
            actions={
              <Button
                size="sm"
                variant="secondary"
                busy={isRetrying}
                loadingLabel="Retrying..."
                onClick={() => {
                  void retry();
                }}
              >
                Retry
              </Button>
            }
          >
            {authError ?? "We couldn't verify your session. Check your connection and try again."}
          </Alert>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function RequirePermission({
  anyOf,
  children,
}: {
  anyOf: readonly string[];
  children: ReactNode;
}) {
  const { canAny } = useAuth();
  if (!canAny(anyOf)) return <ForbiddenPage />;
  return <>{children}</>;
}

export function Can({
  permission,
  anyOf,
  children,
  fallback = null,
}: {
  permission?: string;
  anyOf?: readonly string[];
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { can, canAny } = useAuth();
  const allowed = permission ? can(permission) : anyOf ? canAny(anyOf) : true;
  return <>{allowed ? children : fallback}</>;
}
