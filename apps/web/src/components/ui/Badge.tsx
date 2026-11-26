import type { ReactNode } from 'react';

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'critical';

const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-800 border-slate-300',
  info: 'bg-sky-50 text-sky-900 border-sky-300',
  success: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  warning: 'bg-amber-50 text-amber-900 border-amber-400',
  danger: 'bg-red-50 text-red-900 border-red-300',
  critical: 'bg-red-700 text-white border-red-800',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold',
        TONE_CLASSES[tone],
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </span>
  );
}

/**
 * Status pills always pair colour with the status text, so state is never
 * communicated by colour alone (WCAG 1.4.1).
 */
export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  return <Badge tone={tone}>{label}</Badge>;
}
