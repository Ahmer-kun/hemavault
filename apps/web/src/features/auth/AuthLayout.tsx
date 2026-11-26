import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-canvas">
      <a
        href="#auth-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:shadow-panel"
      >
        Skip to content
      </a>
      <div className="mx-auto grid min-h-screen max-w-5xl items-center gap-8 px-4 py-10 lg:grid-cols-[1fr_1.1fr] lg:px-8">
        <aside className="hidden lg:block" aria-label="About Hemavault">
          <Link to="/" className="inline-flex items-center gap-2 text-brand-800">
            <span
              aria-hidden="true"
              className="grid size-10 place-items-center rounded-panel bg-brand-700 text-lg font-bold text-white"
            >
              H
            </span>
            <span className="text-lg font-semibold tracking-tight text-ink">Hemavault</span>
          </Link>
          <h2 className="mt-8 text-3xl font-semibold tracking-tight text-ink">
            Blood operations, traceable end to end.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-muted">
            Donor intake, screening, discrete unit inventory, request fulfilment, inter-facility
            transfers, and audit-ready reporting in one operational workspace.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-ink-muted">
            <li className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-1 size-1.5 shrink-0 rounded-full bg-brand-600"
              />
              Server-authorised actions with scoped permissions.
            </li>
            <li className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-1 size-1.5 shrink-0 rounded-full bg-brand-600"
              />
              Immutable inventory movements and FEFO-aware allocation.
            </li>
            <li className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-1 size-1.5 shrink-0 rounded-full bg-brand-600"
              />
              Human review remains responsible for clinical decisions.
            </li>
          </ul>
        </aside>

        <main id="auth-main" className="mx-auto w-full max-w-md">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <span
              aria-hidden="true"
              className="grid size-9 place-items-center rounded-panel bg-brand-700 text-base font-bold text-white"
            >
              H
            </span>
            <span className="text-lg font-semibold tracking-tight text-ink">Hemavault</span>
          </div>
          <div className="rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-7">
            <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
            {subtitle ? <p className="mt-1 text-sm text-ink-muted">{subtitle}</p> : null}
            <div className="mt-5">{children}</div>
          </div>
          {footer ? <div className="mt-4 text-center text-sm text-ink-muted">{footer}</div> : null}
        </main>
      </div>
    </div>
  );
}
