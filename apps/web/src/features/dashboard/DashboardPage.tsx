import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Card, CardBody, CardHeader, StatCard } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { PageHeader } from '../../components/ui/PageHeader';
import { buttonClass } from '../../components/ui/buttonStyles';
import { listDonations } from '../../lib/api/donations';
import { listUnits } from '../../lib/api/inventory';
import { listNotifications } from '../../lib/api/notifications';
import { fetchAnalyticsSummary } from '../../lib/api/reports';
import { listRequests } from '../../lib/api/requests';
import { listTransfers } from '../../lib/api/transfers';
import { errorMessage } from '../../lib/api/client';
import {
  formatDateTime,
  formatNumber,
  formatRelative,
  humanize,
  requestStatusTone,
  requestUrgencyTone,
} from '../../lib/format';
import { defaultReportRange } from '../../lib/utils';
import { primaryRoleLabel } from '../../lib/session';
import { useAuth } from '../auth/useAuth';

type FallbackTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

interface FallbackQuery<TData> {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  data: TData | undefined;
  refetch: () => Promise<unknown>;
}

function FallbackMetricCard<TData>({
  query,
  label,
  value,
  hint,
  tone,
  emptyTitle,
  emptyDescription,
}: {
  query: FallbackQuery<TData>;
  label: string;
  value: (data: TData) => number;
  hint: (data: TData) => string;
  tone?: (data: TData) => FallbackTone;
  emptyTitle: string;
  emptyDescription: string;
}) {
  const borderTone =
    query.data && !query.isPending && !query.isError
      ? (tone?.(query.data) ?? 'neutral')
      : 'neutral';
  const borderClasses = {
    neutral: 'border-line',
    info: 'border-sky-200',
    success: 'border-emerald-200',
    warning: 'border-amber-300',
    danger: 'border-red-300',
  }[borderTone];

  function content() {
    if (query.isPending) {
      return <LoadingState label={`Loading ${label.toLowerCase()}...`} />;
    }
    if (query.isError) {
      return (
        <ErrorState
          title={`${label} unavailable`}
          message={errorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      );
    }
    if (!query.data) {
      return <EmptyState title={emptyTitle} description={emptyDescription} />;
    }
    const count = value(query.data);
    if (count === 0) {
      return <EmptyState title={emptyTitle} description={emptyDescription} />;
    }
    return (
      <>
        <p className="mt-1 text-2xl font-semibold tracking-tight text-ink">{formatNumber(count)}</p>
        <p className="mt-1 text-xs text-ink-muted">{hint(query.data)}</p>
      </>
    );
  }

  return (
    <div className={`rounded-panel border bg-surface p-4 shadow-panel ${borderClasses}`}>
      <dt className="text-sm font-medium text-ink-muted">{label}</dt>
      <dd className="mt-1">{content()}</dd>
    </div>
  );
}

function QuickLink({ to, title, description }: { to: string; title: string; description: string }) {
  return (
    <Link
      to={to}
      className="rounded-panel border border-line bg-surface p-4 shadow-panel transition-colors hover:border-brand-300 hover:bg-brand-50/40"
    >
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 text-xs text-ink-muted">{description}</p>
    </Link>
  );
}

export function DashboardPage() {
  const { me, can } = useAuth();
  const range = defaultReportRange();

  const analytics = useQuery({
    queryKey: ['analytics', 'summary', range.startDate, range.endDate],
    queryFn: () => fetchAnalyticsSummary(range),
    enabled: can('report.read'),
  });

  const units = useQuery({
    queryKey: ['inventory', 'units', 'dashboard'],
    queryFn: () => listUnits(),
    enabled: can('inventory.read'),
  });

  const requestQueue = useQuery({
    queryKey: ['requests', 'dashboard', 'queue'],
    queryFn: () => listRequests({ status: 'SUBMITTED', limit: 5 }),
    enabled: can('request.read'),
  });

  const recentNotifications = useQuery({
    queryKey: ['notifications', 'dashboard'],
    queryFn: () => listNotifications({ limit: 5 }),
    enabled: can('notification.read'),
  });

  const donationCount = useQuery({
    queryKey: ['donations', 'dashboard', 'count'],
    queryFn: () => listDonations({ limit: 1 }),
    enabled: can('donation.read'),
  });

  const transferCount = useQuery({
    queryKey: ['transfers', 'dashboard', 'count'],
    queryFn: () => listTransfers({ limit: 1 }),
    enabled: can('transfer.read'),
  });

  const quickLinks = [
    can('request.self.create')
      ? {
          to: '/requests/new',
          title: 'New blood request',
          description: 'Raise a request with component lines and urgency.',
        }
      : null,
    can('donation.create')
      ? {
          to: '/donations/new',
          title: 'Schedule a donation',
          description: 'Book a donor appointment at one of your facilities.',
        }
      : null,
    can('request.approve') || can('request.review')
      ? {
          to: '/requests',
          title: 'Review request queue',
          description: 'Approve, reject, or fulfil pending requests.',
        }
      : null,
    can('inventory.read')
      ? {
          to: '/inventory',
          title: 'Inspect inventory',
          description: 'Check available units, quarantine, and expiry risk.',
        }
      : null,
    can('donor.self.read')
      ? {
          to: '/my-donations',
          title: 'My donations',
          description: 'View your donor profile and donation history.',
        }
      : null,
  ].filter((item): item is { to: string; title: string; description: string } => item !== null);

  return (
    <div>
      <PageHeader
        title={`Welcome${me?.user.name ? `, ${me.user.name.split(' ')[0]}` : ''}`}
        description={
          <span>
            Signed in as {primaryRoleLabel(me)}.{' '}
            {me?.memberships.length
              ? `Facility access: ${me.memberships.length} assignment${me.memberships.length === 1 ? '' : 's'}.`
              : 'Your role is platform-wide.'}
          </span>
        }
        actions={
          can('request.self.create') ? (
            <Link to="/requests/new" className={buttonClass('primary', 'md')}>
              New request
            </Link>
          ) : null
        }
      />

      {can('report.read') ? (
        <section aria-labelledby="operational-summary" className="mb-6">
          <h2
            id="operational-summary"
            className="text-sm font-semibold uppercase tracking-wide text-ink-muted"
          >
            Operational summary (last 30 days)
          </h2>
          {analytics.isPending ? <LoadingState label="Loading analytics…" /> : null}
          {analytics.isError ? (
            <ErrorState
              title="Analytics could not be loaded"
              message={errorMessage(analytics.error)}
              onRetry={() => void analytics.refetch()}
            />
          ) : null}
          {analytics.data ? (
            <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Available units"
                value={formatNumber(analytics.data.inventory.states.available)}
                hint={`${formatNumber(analytics.data.inventory.expiration.expiringUnits)} expiring within ${analytics.data.inventory.expiration.windowDays} days`}
                tone={analytics.data.inventory.expiration.expiringUnits > 0 ? 'warning' : 'success'}
              />
              <StatCard
                label="Active reservations"
                value={formatNumber(analytics.data.inventory.activeReservationClaims)}
                hint="Units claimed against approved requests"
              />
              <StatCard
                label="Requests pending"
                value={formatNumber(
                  (analytics.data.requests.byStatus.SUBMITTED ?? 0) +
                    (analytics.data.requests.byStatus.UNDER_REVIEW ?? 0) +
                    (analytics.data.requests.byStatus.APPROVED ?? 0),
                )}
                hint={`${formatNumber(analytics.data.requests.totalRequests)} requests in range`}
                tone="info"
              />
              <StatCard
                label="Donations collected"
                value={formatNumber(analytics.data.donations.totalDonations)}
                hint={`${formatNumber(analytics.data.donations.totalVolumeMl)} mL recorded`}
                tone="success"
              />
            </dl>
          ) : null}
        </section>
      ) : null}

      {!can('report.read') ? (
        <dl className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {can('request.read') ? (
            <FallbackMetricCard
              query={requestQueue}
              label="Requests awaiting review"
              value={(data) => data.total}
              hint={() => 'Submitted and visible to you'}
              tone={(data) => (data.total > 0 ? 'warning' : 'neutral')}
              emptyTitle="No requests awaiting review"
              emptyDescription="Submitted requests in your scope will appear here."
            />
          ) : null}
          {can('inventory.read') ? (
            <FallbackMetricCard
              query={units}
              label="Available units"
              value={(data) => data.filter((unit) => unit.state === 'AVAILABLE').length}
              hint={(data) =>
                `${data.filter((unit) => unit.state === 'AVAILABLE' && new Date(unit.expiresAt).getTime() - Date.now() < 7 * 86_400_000).length} expiring within 7 days`
              }
              tone={(data) =>
                data.some(
                  (unit) =>
                    unit.state === 'AVAILABLE' &&
                    new Date(unit.expiresAt).getTime() - Date.now() < 7 * 86_400_000,
                )
                  ? 'warning'
                  : 'success'
              }
              emptyTitle="No inventory metrics available"
              emptyDescription="Units in your scope will be counted here."
            />
          ) : null}
          {can('donation.read') ? (
            <FallbackMetricCard
              query={donationCount}
              label="Donation records"
              value={(data) => data.total}
              hint={() => 'Visible in your scope'}
              emptyTitle="No donation records"
              emptyDescription="Recorded donations in your scope will appear here."
            />
          ) : null}
          {can('transfer.read') ? (
            <FallbackMetricCard
              query={transferCount}
              label="Transfer records"
              value={(data) => data.total}
              hint={() => 'Visible in your scope'}
              emptyTitle="No transfer records"
              emptyDescription="Transfers in your scope will appear here."
            />
          ) : null}
        </dl>
      ) : null}

      {quickLinks.length > 0 ? (
        <section aria-labelledby="quick-actions" className="mb-6">
          <h2
            id="quick-actions"
            className="text-sm font-semibold uppercase tracking-wide text-ink-muted"
          >
            Quick actions
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {quickLinks.map((link) => (
              <QuickLink key={link.to} {...link} />
            ))}
          </div>
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {can('request.read') ? (
          <Card>
            <CardHeader
              title="Requests awaiting review"
              description="Submitted requests within your service scope."
              actions={
                <Link to="/requests" className={buttonClass('secondary', 'sm')}>
                  View all
                </Link>
              }
            />
            <CardBody padded={false}>
              {requestQueue.isPending ? <LoadingState /> : null}
              {requestQueue.isError ? (
                <ErrorState
                  message={errorMessage(requestQueue.error)}
                  onRetry={() => void requestQueue.refetch()}
                />
              ) : null}
              {requestQueue.data && requestQueue.data.items.length === 0 ? (
                <EmptyState title="No requests awaiting review" icon="check" />
              ) : null}
              {requestQueue.data && requestQueue.data.items.length > 0 ? (
                <ul className="divide-y divide-line">
                  {requestQueue.data.items.map((request) => (
                    <li key={request.id}>
                      <Link
                        to={`/requests/${request.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-canvas/60"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink">{request.publicCode}</p>
                          <p className="text-xs text-ink-muted">
                            {request.facility.name} ·{' '}
                            {formatRelative(request.submittedAt ?? request.createdAt)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge
                            label={humanize(request.urgency)}
                            tone={requestUrgencyTone(request.urgency)}
                          />
                          <StatusBadge
                            label={humanize(request.status)}
                            tone={requestStatusTone(request.status)}
                          />
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardBody>
          </Card>
        ) : null}

        {can('inventory.read') ? (
          <Card>
            <CardHeader
              title="Inventory attention"
              description="Available units expiring within seven days."
              actions={
                <Link to="/inventory" className={buttonClass('secondary', 'sm')}>
                  Open inventory
                </Link>
              }
            />
            <CardBody padded={false}>
              {units.isPending ? <LoadingState /> : null}
              {units.isError ? (
                <ErrorState
                  message={errorMessage(units.error)}
                  onRetry={() => void units.refetch()}
                />
              ) : null}
              {units.data ? (
                <ul className="divide-y divide-line">
                  {units.data
                    .filter((unit) => unit.state === 'AVAILABLE')
                    .filter(
                      (unit) => new Date(unit.expiresAt).getTime() - Date.now() < 7 * 86_400_000,
                    )
                    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
                    .slice(0, 6)
                    .map((unit) => (
                      <li key={unit.id}>
                        <Link
                          to={`/inventory/${unit.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-canvas/60"
                        >
                          <div>
                            <p className="text-sm font-medium text-ink">{unit.publicCode}</p>
                            <p className="text-xs text-ink-muted">
                              {unit.componentType.name} · {unit.facility.name}
                            </p>
                          </div>
                          <Badge tone="warning">Expires {formatDateTime(unit.expiresAt)}</Badge>
                        </Link>
                      </li>
                    ))}
                </ul>
              ) : null}
              {units.data &&
              units.data.filter(
                (unit) =>
                  unit.state === 'AVAILABLE' &&
                  new Date(unit.expiresAt).getTime() - Date.now() < 7 * 86_400_000,
              ).length === 0 ? (
                <EmptyState title="No units expiring this week" icon="check" />
              ) : null}
            </CardBody>
          </Card>
        ) : null}

        {can('notification.read') ? (
          <Card>
            <CardHeader
              title="Recent notifications"
              description="Operational events addressed to you."
              actions={
                <Link to="/notifications" className={buttonClass('secondary', 'sm')}>
                  View all
                </Link>
              }
            />
            <CardBody padded={false}>
              {recentNotifications.isPending ? <LoadingState /> : null}
              {recentNotifications.isError ? (
                <ErrorState
                  message={errorMessage(recentNotifications.error)}
                  onRetry={() => void recentNotifications.refetch()}
                />
              ) : null}
              {recentNotifications.data && recentNotifications.data.items.length === 0 ? (
                <EmptyState title="No notifications yet" icon="notifications" />
              ) : null}
              {recentNotifications.data && recentNotifications.data.items.length > 0 ? (
                <ul className="divide-y divide-line">
                  {recentNotifications.data.items.map((notification) => (
                    <li key={notification.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-ink">{notification.title}</p>
                        {notification.readAt ? null : <Badge tone="info">Unread</Badge>}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">
                        {notification.body}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        {formatRelative(notification.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardBody>
          </Card>
        ) : null}

        {can('campaign.read') ? (
          <Card>
            <CardHeader
              title="Donor engagement"
              description="Campaigns you can view and register for."
              actions={
                <Link to="/campaigns" className={buttonClass('secondary', 'sm')}>
                  Browse campaigns
                </Link>
              }
            />
            <CardBody>
              <p className="text-sm text-ink-muted">
                Campaign availability depends on publication status and your facility access. Open
                the campaign list to see upcoming drives and registration status.
              </p>
            </CardBody>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
