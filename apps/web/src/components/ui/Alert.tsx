import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

const TONE_STYLES: Record<AlertTone, { wrapper: string; icon: IconName }> = {
  info: { wrapper: 'border-sky-300 bg-sky-50 text-sky-950', icon: 'info' },
  success: { wrapper: 'border-emerald-300 bg-emerald-50 text-emerald-950', icon: 'check' },
  warning: { wrapper: 'border-amber-400 bg-amber-50 text-amber-950', icon: 'alert' },
  danger: { wrapper: 'border-red-300 bg-red-50 text-red-950', icon: 'alert' },
};

export function Alert({
  tone = 'info',
  title,
  children,
  actions,
}: {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const styles = TONE_STYLES[tone];
  const role = tone === 'danger' ? 'alert' : 'status';
  return (
    <div className={`rounded-control border p-4 text-sm ${styles.wrapper}`} role={role}>
      <div className="flex items-start gap-2.5">
        <Icon name={styles.icon} size={18} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          {title ? <p className="font-semibold">{title}</p> : null}
          {children ? <div className={title ? 'mt-1' : ''}>{children}</div> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
