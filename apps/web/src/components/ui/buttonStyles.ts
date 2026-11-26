export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-700 text-white hover:bg-brand-800 active:bg-brand-900 border border-transparent',
  secondary: 'bg-surface text-ink border border-line hover:bg-canvas active:bg-brand-50',
  ghost: 'bg-transparent text-ink border border-transparent hover:bg-brand-50',
  danger: 'bg-red-700 text-white hover:bg-red-800 active:bg-red-900 border border-transparent',
};

const SIZE_CLASSES = {
  sm: 'min-h-9 px-3 py-1.5 text-sm gap-1.5',
  md: 'min-h-11 px-4 py-2 text-sm gap-2',
} as const;

export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: keyof typeof SIZE_CLASSES = 'md',
  extra = '',
): string {
  return [
    'inline-flex items-center justify-center rounded-control font-medium transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-60',
    SIZE_CLASSES[size],
    VARIANT_CLASSES[variant],
    extra,
  ]
    .filter(Boolean)
    .join(' ');
}
