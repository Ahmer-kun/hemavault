import type { ReactNode } from 'react';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div
      className="flex items-center gap-3 p-6 text-sm text-ink-muted"
      role="status"
      aria-live="polite"
    >
      <Icon name="spinner" className="animate-spin motion-reduce:animate-none" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon = 'info',
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: IconName;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
      <span className="rounded-full bg-canvas p-2 text-ink-muted">
        <Icon name={icon} />
      </span>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description ? <p className="max-w-prose text-sm text-ink-muted">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  requestId,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  requestId?: string | null;
}) {
  return (
    <div className="p-4 sm:p-5" role="alert">
      <div className="flex items-start gap-3 rounded-control border border-red-300 bg-red-50 p-4 text-sm text-red-950">
        <Icon name="alert" size={20} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{title}</p>
          <p className="mt-1">{message}</p>
          {requestId ? (
            <p className="mt-2 font-mono text-xs text-red-800">Request ID: {requestId}</p>
          ) : null}
          {onRetry ? (
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Try again
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
