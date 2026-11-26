import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ConfirmDialog, Modal } from '../components/ui/Dialog';
import { Icon } from '../components/ui/Icon';
import { listNotifications } from '../lib/api/notifications';
import { primaryRoleLabel } from '../lib/session';
import { useAuth } from '../features/auth/useAuth';
import { useNotificationStream } from '../features/notifications/useNotificationStream';
import { NAV_SECTIONS, type NavItem } from './navigation';

function initials(me: { name: string | null; email: string } | null): string {
  if (!me) return '?';
  if (me.name && me.name.trim().length > 0) {
    return me.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  }
  return me.email.charAt(0).toUpperCase();
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { canAny } = useAuth();
  return (
    <nav aria-label="Main navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {NAV_SECTIONS.map((section) => {
        const items = section.items.filter((item) => !item.anyOf || canAny(item.anyOf));
        if (items.length === 0) return null;
        return (
          <div key={section.label}>
            <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {section.label}
            </p>
            <ul className="space-y-0.5">
              {items.map((item: NavItem) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      [
                        'flex min-h-11 items-center gap-2.5 rounded-control px-2.5 py-2 text-sm font-medium',
                        isActive
                          ? 'bg-brand-50 text-brand-900'
                          : 'text-ink-muted hover:bg-canvas hover:text-ink',
                      ].join(' ')
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          name={item.icon}
                          size={18}
                          className={isActive ? 'text-brand-700' : ''}
                        />
                        <span>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      to="/"
      className="flex min-h-11 items-center gap-2 rounded-control px-2 text-ink"
      aria-label="Hemavault home"
    >
      <span
        aria-hidden="true"
        className="grid size-9 place-items-center rounded-panel bg-brand-700 text-base font-bold text-white"
      >
        H
      </span>
      {compact ? null : <span className="text-base font-semibold tracking-tight">Hemavault</span>}
    </Link>
  );
}

function AccountMenu() {
  const { me, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function handleSignOut(allSessions: boolean) {
    setBusy(true);
    setOpen(false);
    if (allSessions) setLogoutAllOpen(false);
    await signOut({ allSessions });
    setBusy(false);
    navigate('/sign-in', { replace: true });
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-11 items-center gap-2 rounded-control border border-line bg-surface px-2 py-1.5 text-sm hover:bg-canvas"
      >
        <span
          aria-hidden="true"
          className="grid size-8 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-900"
        >
          {initials(me?.user ?? null)}
        </span>
        <span className="hidden max-w-32 truncate font-medium text-ink sm:block">
          {me?.user.name ?? me?.user.email}
        </span>
        <Icon name="chevron-down" size={16} className="text-ink-muted" />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Account menu"
          className="absolute right-0 z-40 mt-1 w-64 rounded-panel border border-line bg-surface p-1 shadow-panel"
        >
          <div className="border-b border-line px-3 py-2">
            <p className="truncate text-sm font-semibold text-ink">
              {me?.user.name ?? 'Signed in'}
            </p>
            <p className="truncate text-xs text-ink-muted">{me?.user.email}</p>
            <p className="mt-1 text-xs text-ink-muted">{primaryRoleLabel(me)}</p>
          </div>
          <Link
            role="menuitem"
            to="/profile"
            onClick={() => setOpen(false)}
            className="flex min-h-10 items-center gap-2 rounded-control px-3 py-2 text-sm text-ink hover:bg-canvas"
          >
            <Icon name="profile" size={16} />
            Profile settings
          </Link>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => void handleSignOut(false)}
            className="flex min-h-10 w-full items-center gap-2 rounded-control px-3 py-2 text-left text-sm text-ink hover:bg-canvas disabled:opacity-60"
          >
            <Icon name="logout" size={16} />
            Sign out
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              setOpen(false);
              setLogoutAllOpen(true);
            }}
            className="flex min-h-10 w-full items-center gap-2 rounded-control px-3 py-2 text-left text-sm text-red-800 hover:bg-red-50 disabled:opacity-60"
          >
            <Icon name="logout" size={16} />
            Sign out of all sessions
          </button>
        </div>
      ) : null}
      <ConfirmDialog
        open={logoutAllOpen}
        onClose={() => setLogoutAllOpen(false)}
        onConfirm={() => void handleSignOut(true)}
        title="Sign out of all sessions?"
        description="This revokes every active session for your account on all devices and browsers. You will need to sign in again everywhere."
        confirmLabel="Sign out everywhere"
        tone="danger"
        busy={busy}
      />
    </div>
  );
}

export function AppShell() {
  const { me, can } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const unread = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => listNotifications({ unreadOnly: true, limit: 1 }),
    enabled: can('notification.read'),
    staleTime: 30_000,
  });

  useNotificationStream(can('notification.read'));
  const unreadCount = unread.data?.unreadCount ?? 0;

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[16rem_1fr]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:shadow-panel"
      >
        Skip to main content
      </a>

      <aside className="hidden border-r border-line bg-surface lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="border-b border-line px-3 py-3">
          <Brand />
        </div>
        <NavList />
        <div className="border-t border-line px-3 py-3">
          <Link
            to="/system"
            className="flex min-h-10 items-center gap-2 rounded-control px-2.5 py-2 text-xs text-ink-muted hover:bg-canvas hover:text-ink"
          >
            <Icon name="system" size={16} />
            System status
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-surface/95 px-3 py-2 backdrop-blur sm:px-5">
          <Button
            variant="ghost"
            size="sm"
            className="lg:hidden"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
          >
            <Icon name="menu" size={20} />
          </Button>
          <div className="lg:hidden">
            <Brand compact />
          </div>
          <span className="hidden text-sm text-ink-muted lg:block">
            Facility operations workspace
          </span>
          <div className="ml-auto flex items-center gap-2">
            {can('notification.read') ? (
              <Link
                to="/notifications"
                className="relative flex min-h-11 min-w-11 items-center justify-center rounded-control text-ink hover:bg-canvas"
                aria-label={
                  unreadCount > 0
                    ? `Notifications, ${unreadCount} unread`
                    : 'Notifications, none unread'
                }
              >
                <Icon name="notifications" size={20} />
                {unreadCount > 0 ? (
                  <Badge
                    tone="critical"
                    className="absolute -right-1 -top-1 px-1.5 py-0 text-[10px]"
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Badge>
                ) : null}
              </Link>
            ) : null}
            <AccountMenu />
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
        >
          <Outlet />
        </main>

        <footer className="border-t border-line px-4 py-4 text-xs text-ink-muted sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <p>Hemavault operations workspace — development build</p>
            <Link to="/system" className="rounded underline hover:text-ink">
              System status
            </Link>
          </div>
        </footer>
      </div>

      <Modal
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title="Navigation"
        placement="start"
      >
        <div className="-mx-4 -my-4 sm:-mx-5">
          <div className="px-3 pt-3">
            <Brand />
            <p className="mt-1 px-2 text-xs text-ink-muted">{me?.user.email}</p>
          </div>
          <NavList onNavigate={() => setMobileOpen(false)} />
          <div className="border-t border-line px-3 py-3">
            <Link
              to="/system"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-10 items-center gap-2 rounded-control px-2.5 py-2 text-sm text-ink-muted hover:bg-canvas hover:text-ink"
            >
              <Icon name="system" size={16} />
              System status
            </Link>
          </div>
        </div>
      </Modal>
    </div>
  );
}
