import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader, StatCard } from '../../components/ui/Card';
import { DataTable } from '../../components/ui/DataTable';
import { SelectField, TextField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { TabPanel, Tabs, type TabItem } from '../../components/ui/Tabs';
import { useToast } from '../../components/ui/useToast';
import { errorMessage } from '../../lib/api/client';
import { downloadReport, fetchAnalyticsSummary, fetchExpiring } from '../../lib/api/reports';
import type { ExpiringUnitRow, InventoryComponentRow, ReportKind } from '../../lib/api/types';
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  humanize,
  unitStateTone,
} from '../../lib/format';
import { defaultReportRange, saveBlob } from '../../lib/utils';
import { useAuth } from '../auth/useAuth';
import { facilityLabel, useFacilityOptions } from '../shared/useFacilityOptions';

const EXPIRING_PAGE_SIZE = 25;

const TABS: TabItem[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'donations', label: 'Donations' },
  { id: 'requests', label: 'Requests' },
  { id: 'fulfilment', label: 'Fulfilment' },
  { id: 'expiring', label: 'Expiring units' },
  { id: 'exports', label: 'Exports' },
];

const EXPORTS: Array<{ kind: ReportKind; title: string; description: string }> = [
  {
    kind: 'donations',
    title: 'Donations',
    description:
      'Donation events in range with state, volume, and facility. Donor identifiers are minimised.',
  },
  {
    kind: 'inventory',
    title: 'Inventory units',
    description:
      'Discrete blood units with component, group, state, and expiry. Patient data is never included.',
  },
  {
    kind: 'requests',
    title: 'Blood requests',
    description:
      'Request lifecycle data with urgency and fulfilment counts. Patient reference codes are excluded.',
  },
  {
    kind: 'issuances',
    title: 'Issuances',
    description:
      'Confirmed and cancelled issuances with unit references, excluding destination free text.',
  },
  {
    kind: 'transfers',
    title: 'Transfers',
    description: 'Inter-facility transfer history and item counts without free-text notes.',
  },
];

function breakdownRows(values: Record<string, number>): Array<{ label: string; value: number }> {
  return Object.entries(values)
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

function BreakdownList({ title, values }: { title: string; values: Record<string, number> }) {
  const rows = breakdownRows(values);
  return (
    <Card>
      <CardHeader title={title} level={3} />
      <CardBody>
        {rows.length === 0 ? (
          <p className="text-sm text-ink-muted">No data in this range.</p>
        ) : (
          <ul className="space-y-1.5">
            {rows.map((row) => (
              <li key={row.label} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-ink-muted">{humanize(row.label)}</span>
                <span className="font-medium text-ink">{formatNumber(row.value)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

export function ReportsPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const facilities = useFacilityOptions();
  const defaults = defaultReportRange();
  const [facilityId, setFacilityId] = useState('');
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [endDate, setEndDate] = useState(defaults.endDate);
  const [activeTab, setActiveTab] = useState('overview');
  const [expiringOffset, setExpiringOffset] = useState(0);
  const [exporting, setExporting] = useState<ReportKind | null>(null);

  const filter = {
    facilityId: facilityId || undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  };

  const summary = useQuery({
    queryKey: ['analytics', 'summary', filter],
    queryFn: () => fetchAnalyticsSummary(filter),
  });

  const expiring = useQuery({
    queryKey: ['analytics', 'expiring', facilityId, expiringOffset],
    queryFn: () =>
      fetchExpiring({
        facilityId: facilityId || undefined,
        days: 30,
        limit: EXPIRING_PAGE_SIZE,
        offset: expiringOffset,
      }),
    enabled: can('inventory.read'),
  });

  async function exportReport(kind: ReportKind) {
    setExporting(kind);
    try {
      const result = await downloadReport(kind, filter);
      saveBlob(result.blob, result.fileName);
      notify({
        title: 'Export ready',
        description:
          result.rowCount === null
            ? `${result.fileName} downloaded.`
            : `${formatNumber(result.rowCount)} row(s) downloaded as ${result.fileName}.`,
        tone: 'success',
      });
    } catch (error) {
      notify({ title: 'Export failed', description: errorMessage(error), tone: 'error' });
    } finally {
      setExporting(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Reports and analytics"
        description="Scoped, read-only operational reporting. Figures are generated from recorded events; they are not clinical recommendations."
        actions={
          summary.data ? (
            <Badge tone="neutral">Generated {formatDateTime(summary.data.generatedAt)}</Badge>
          ) : null
        }
      />

      <Card>
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SelectField
              label="Facility"
              value={facilityId}
              onChange={(event) => {
                setFacilityId(event.target.value);
                setExpiringOffset(0);
              }}
              hint="Leave blank to use your full permitted scope."
            >
              <option value="">All permitted facilities</option>
              {facilities.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {facilityLabel(option)}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Start date"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
            <TextField
              label="End date"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
            <div className="flex items-end">
              <Button
                variant="secondary"
                onClick={() => {
                  const range = defaultReportRange();
                  setStartDate(range.startDate);
                  setEndDate(range.endDate);
                  setFacilityId('');
                  setExpiringOffset(0);
                }}
              >
                Reset filters
              </Button>
            </div>
          </div>
          <p className="mt-3 text-xs text-ink-muted">
            Ranges are inclusive and limited to 366 days. Date-only values are interpreted in UTC.
          </p>
        </CardBody>
      </Card>

      <div className="mt-4">
        <Card>
          <Tabs
            items={TABS}
            activeId={activeTab}
            onChange={setActiveTab}
            label="Report sections"
            idPrefix="reports"
          />

          {summary.isPending ? <LoadingState label="Generating analytics..." /> : null}
          {summary.isError ? (
            <ErrorState
              title="Analytics could not be generated"
              message={errorMessage(summary.error)}
              onRetry={() => void summary.refetch()}
            />
          ) : null}

          {summary.data ? (
            <>
              <TabPanel id="overview" activeId={activeTab} idPrefix="reports">
                <CardBody className="space-y-4">
                  <p className="text-sm text-ink-muted">
                    Scope:{' '}
                    <span className="font-medium text-ink">
                      {humanize(summary.data.scope.level)}
                    </span>{' '}
                    · Range {formatDate(summary.data.range.start)} to{' '}
                    {formatDate(summary.data.range.end)}
                  </p>
                  <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard
                      label="Available units"
                      value={formatNumber(summary.data.inventory.states.available)}
                    />
                    <StatCard
                      label="Quarantined units"
                      value={formatNumber(summary.data.inventory.states.quarantined)}
                      tone="warning"
                    />
                    <StatCard
                      label="Active reservations"
                      value={formatNumber(summary.data.inventory.activeReservationClaims)}
                      tone="info"
                    />
                    <StatCard
                      label="Expiring within window"
                      value={formatNumber(summary.data.inventory.expiration.expiringUnits)}
                      hint={`${summary.data.inventory.expiration.windowDays}-day window`}
                      tone="warning"
                    />
                    <StatCard
                      label="Donations in range"
                      value={formatNumber(summary.data.donations.totalDonations)}
                    />
                    <StatCard
                      label="Collection rate"
                      value={formatPercent(summary.data.donations.collectionRate)}
                      hint={`${formatNumber(summary.data.donations.releasedCount)} released`}
                      tone="success"
                    />
                    <StatCard
                      label="Requests in range"
                      value={formatNumber(summary.data.requests.totalRequests)}
                      hint={`${formatNumber(summary.data.requests.pending)} pending`}
                    />
                    <StatCard
                      label="Emergency escalations"
                      value={formatNumber(summary.data.requests.emergencyEscalations)}
                      tone={summary.data.requests.emergencyEscalations > 0 ? 'danger' : 'neutral'}
                    />
                  </dl>
                </CardBody>
              </TabPanel>

              <TabPanel id="inventory" activeId={activeTab} idPrefix="reports">
                <CardBody className="space-y-4">
                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                    {(
                      [
                        ['Available', summary.data.inventory.states.available],
                        ['Quarantined', summary.data.inventory.states.quarantined],
                        ['Reserved', summary.data.inventory.states.reserved],
                        ['In transit', summary.data.inventory.states.inTransit],
                        ['Issued', summary.data.inventory.states.issued],
                        ['Expired', summary.data.inventory.states.expired],
                        ['Discarded', summary.data.inventory.states.discarded],
                        ['Recalled', summary.data.inventory.states.recalled],
                        ['Other', summary.data.inventory.states.other],
                        ['Total', summary.data.inventory.states.total],
                      ] as const
                    ).map(([label, value]) => (
                      <StatCard key={label} label={label} value={formatNumber(value)} />
                    ))}
                  </dl>
                  <DataTable<InventoryComponentRow>
                    caption="Inventory by component type"
                    columns={[
                      {
                        header: 'Component',
                        cell: (row) => (
                          <div>
                            <p className="font-medium text-ink">{row.name}</p>
                            <p className="text-xs text-ink-muted">
                              {row.code} · {humanize(row.category)}
                            </p>
                          </div>
                        ),
                      },
                      {
                        header: 'Available',
                        align: 'right',
                        cell: (row) => formatNumber(row.available),
                      },
                      {
                        header: 'Quarantined',
                        align: 'right',
                        cell: (row) => formatNumber(row.quarantined),
                      },
                      {
                        header: 'Reserved',
                        align: 'right',
                        cell: (row) => formatNumber(row.reserved),
                      },
                      {
                        header: 'In transit',
                        align: 'right',
                        cell: (row) => formatNumber(row.inTransit),
                      },
                      { header: 'Issued', align: 'right', cell: (row) => formatNumber(row.issued) },
                      { header: 'Total', align: 'right', cell: (row) => formatNumber(row.total) },
                    ]}
                    rows={summary.data.inventory.components}
                    getRowKey={(row) => row.componentTypeId}
                    emptyTitle="No inventory data"
                    emptyDescription="No units exist in the selected scope yet."
                  />
                  <p className="text-xs text-ink-muted">
                    Snapshot captured {formatDateTime(summary.data.inventory.snapshotAt)}. Active
                    reservation claims:{' '}
                    {formatNumber(summary.data.inventory.activeReservationClaims)}.
                  </p>
                </CardBody>
              </TabPanel>

              <TabPanel id="donations" activeId={activeTab} idPrefix="reports">
                <CardBody className="space-y-4">
                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                    <StatCard
                      label="Donations"
                      value={formatNumber(summary.data.donations.totalDonations)}
                    />
                    <StatCard
                      label="Volume (ml)"
                      value={formatNumber(summary.data.donations.totalVolumeMl)}
                    />
                    <StatCard
                      label="Average volume"
                      value={formatNumber(summary.data.donations.averageVolumeMl)}
                      hint="ml per recorded collection"
                    />
                    <StatCard
                      label="Released"
                      value={formatNumber(summary.data.donations.releasedCount)}
                      tone="success"
                    />
                    <StatCard
                      label="Rejected"
                      value={formatNumber(summary.data.donations.rejectedCount)}
                      tone="danger"
                    />
                    <StatCard
                      label="Collection rate"
                      value={formatPercent(summary.data.donations.collectionRate)}
                      tone="info"
                    />
                  </dl>
                  <div className="grid gap-4 md:grid-cols-2">
                    <BreakdownList title="By state" values={summary.data.donations.byState} />
                    <BreakdownList
                      title="By blood group"
                      values={summary.data.donations.byBloodGroup}
                    />
                  </div>
                  <Card>
                    <CardHeader title="Weekly trend" level={3} />
                    <CardBody padded={false}>
                      <DataTable
                        caption="Weekly donation trend"
                        columns={[
                          { header: 'Week starting', cell: (row) => formatDate(row.weekStart) },
                          {
                            header: 'Donations',
                            align: 'right',
                            cell: (row) => formatNumber(row.donations),
                          },
                          {
                            header: 'Volume (ml)',
                            align: 'right',
                            cell: (row) => formatNumber(row.volumeMl),
                          },
                        ]}
                        rows={summary.data.donations.trends}
                        getRowKey={(row) => row.weekStart}
                        emptyTitle="No weekly trend data"
                      />
                    </CardBody>
                  </Card>
                </CardBody>
              </TabPanel>

              <TabPanel id="requests" activeId={activeTab} idPrefix="reports">
                <CardBody className="space-y-4">
                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                    <StatCard
                      label="Total requests"
                      value={formatNumber(summary.data.requests.totalRequests)}
                    />
                    <StatCard
                      label="Fulfilled"
                      value={formatNumber(summary.data.requests.fulfilled)}
                      tone="success"
                    />
                    <StatCard
                      label="Partially fulfilled"
                      value={formatNumber(summary.data.requests.partiallyFulfilled)}
                      tone="warning"
                    />
                    <StatCard
                      label="Pending"
                      value={formatNumber(summary.data.requests.pending)}
                      tone="info"
                    />
                    <StatCard
                      label="Cancelled"
                      value={formatNumber(summary.data.requests.cancelled)}
                    />
                    <StatCard
                      label="Avg. approval time"
                      value={
                        summary.data.requests.averageTimeToApprovalHours === null
                          ? '—'
                          : `${formatNumber(summary.data.requests.averageTimeToApprovalHours, { maximumFractionDigits: 1 })} h`
                      }
                    />
                  </dl>
                  <div className="grid gap-4 md:grid-cols-2">
                    <BreakdownList title="By status" values={summary.data.requests.byStatus} />
                    <BreakdownList title="By urgency" values={summary.data.requests.byUrgency} />
                  </div>
                  <p className="text-sm text-ink-muted">
                    Emergency escalations in range:{' '}
                    <span className="font-medium text-ink">
                      {formatNumber(summary.data.requests.emergencyEscalations)}
                    </span>
                    .
                  </p>
                </CardBody>
              </TabPanel>

              <TabPanel id="fulfilment" activeId={activeTab} idPrefix="reports">
                <CardBody className="space-y-4">
                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                    <StatCard
                      label="Issuances"
                      value={formatNumber(summary.data.fulfillment.issuances.totalIssuances)}
                    />
                    <StatCard
                      label="Confirmed units"
                      value={formatNumber(summary.data.fulfillment.issuances.confirmedUnits)}
                      tone="success"
                    />
                    <StatCard
                      label="Cancelled units"
                      value={formatNumber(summary.data.fulfillment.issuances.cancelledUnits)}
                      tone="warning"
                    />
                    <StatCard
                      label="Confirmation rate"
                      value={formatPercent(summary.data.fulfillment.issuances.confirmationRate)}
                      tone="info"
                    />
                    <StatCard
                      label="Duplicate unit refs"
                      value={formatNumber(
                        summary.data.fulfillment.issuances.duplicateUnitReferences,
                      )}
                      tone={
                        summary.data.fulfillment.issuances.duplicateUnitReferences > 0
                          ? 'danger'
                          : 'neutral'
                      }
                    />
                    <StatCard
                      label="Transfers"
                      value={formatNumber(summary.data.fulfillment.transfers.totalTransfers)}
                    />
                    <StatCard
                      label="Completed transfers"
                      value={formatNumber(summary.data.fulfillment.transfers.completedTransfers)}
                      tone="success"
                    />
                    <StatCard
                      label="In transit"
                      value={formatNumber(summary.data.fulfillment.transfers.inTransitTransfers)}
                      tone="info"
                    />
                    <StatCard
                      label="Rejected transfers"
                      value={formatNumber(summary.data.fulfillment.transfers.rejectedTransfers)}
                      tone="danger"
                    />
                    <StatCard
                      label="Cancelled transfers"
                      value={formatNumber(summary.data.fulfillment.transfers.cancelledTransfers)}
                    />
                  </dl>
                  <div className="grid gap-4 md:grid-cols-3">
                    <BreakdownList
                      title="Issuance states"
                      values={summary.data.fulfillment.issuances.byStatus}
                    />
                    <BreakdownList
                      title="Transfer states"
                      values={summary.data.fulfillment.transfers.byStatus}
                    />
                  </div>
                </CardBody>
              </TabPanel>
            </>
          ) : null}

          <TabPanel id="expiring" activeId={activeTab} idPrefix="reports">
            <CardBody className="space-y-3">
              {!can('inventory.read') ? (
                <p className="text-sm text-ink-muted">
                  Expiring-unit detail requires inventory read access.
                </p>
              ) : null}
              {expiring.isPending && can('inventory.read') ? (
                <LoadingState label="Loading expiring units..." />
              ) : null}
              {expiring.isError ? (
                <ErrorState
                  title="Expiring units could not be loaded"
                  message={errorMessage(expiring.error)}
                  onRetry={() => void expiring.refetch()}
                />
              ) : null}
              {expiring.data ? (
                <DataTable<ExpiringUnitRow>
                  caption="Units expiring within the next 30 days"
                  columns={[
                    {
                      header: 'Unit',
                      cell: (row) => (
                        <div>
                          <p className="font-medium text-ink">{row.publicCode}</p>
                          <p className="text-xs text-ink-muted">
                            {row.componentType.name} · {row.facility.code}
                          </p>
                        </div>
                      ),
                    },
                    { header: 'Expires', cell: (row) => formatDate(row.expiresAt) },
                    {
                      header: 'State',
                      cell: (row) => (
                        <Badge tone={unitStateTone(row.state)}>{humanize(row.state)}</Badge>
                      ),
                    },
                  ]}
                  rows={expiring.data.items}
                  getRowKey={(row) => row.id}
                  emptyTitle="No units expiring in the window"
                  emptyDescription="No eligible units expire within the next 30 days in this scope."
                  footer={
                    expiring.data.pagination.total > 0 ? (
                      <Pagination
                        label="Expiring unit pagination"
                        total={expiring.data.pagination.total}
                        limit={EXPIRING_PAGE_SIZE}
                        offset={expiringOffset}
                        onChange={setExpiringOffset}
                      />
                    ) : null
                  }
                />
              ) : null}
            </CardBody>
          </TabPanel>

          <TabPanel id="exports" activeId={activeTab} idPrefix="reports">
            <CardBody className="space-y-4">
              {!can('report.export') ? (
                <p className="text-sm text-ink-muted">
                  Your role can view analytics but cannot export CSV files.
                </p>
              ) : null}
              <ul className="divide-y divide-line rounded-control border border-line">
                {EXPORTS.map((entry) => (
                  <li
                    key={entry.kind}
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">{entry.title}</p>
                      <p className="mt-0.5 text-sm text-ink-muted">{entry.description}</p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!can('report.export') || exporting !== null}
                      busy={exporting === entry.kind}
                      loadingLabel="Preparing..."
                      onClick={() => void exportReport(entry.kind)}
                    >
                      Download CSV
                    </Button>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-ink-muted">
                Exports are capped at 10,000 rows per file. The current date filter applies to every
                export.
              </p>
            </CardBody>
          </TabPanel>
        </Card>
      </div>
    </div>
  );
}
