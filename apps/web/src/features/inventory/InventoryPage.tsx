import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { buttonClass } from '../../components/ui/buttonStyles';
import { Card, CardBody, StatCard } from '../../components/ui/Card';
import { DataTable } from '../../components/ui/DataTable';
import { SelectField, TextField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { errorMessage } from '../../lib/api/client';
import { listUnits } from '../../lib/api/inventory';
import type { InventoryUnit, UnitState } from '../../lib/api/types';
import { bloodGroupLabel, daysUntil, formatDate, humanize, unitStateTone } from '../../lib/format';

const STATES: UnitState[] = [
  'COLLECTED',
  'QUARANTINED',
  'AVAILABLE',
  'RESERVED',
  'TRANSFER_PENDING',
  'IN_TRANSIT',
  'RECEIVED',
  'RECEIVED_BY_DESTINATION',
  'ISSUED',
  'EXPIRED',
  'DISCARDED',
  'RECALLED',
  'CLOSED',
  'USED',
];

export function InventoryPage() {
  const [search, setSearch] = useState('');
  const [state, setState] = useState<UnitState | ''>('');
  const [component, setComponent] = useState('');
  const [expiringOnly, setExpiringOnly] = useState(false);

  const query = useQuery({
    queryKey: ['inventory', 'units'],
    queryFn: () => listUnits(),
  });

  const units = useMemo(() => query.data ?? [], [query.data]);
  const components = useMemo(() => {
    const map = new Map<string, string>();
    for (const unit of units) map.set(unit.componentType.id, unit.componentType.name);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [units]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return units.filter((unit) => {
      if (state && unit.state !== state) return false;
      if (component && unit.componentType.id !== component) return false;
      if (expiringOnly) {
        const days = daysUntil(unit.expiresAt);
        if (days === null || days > 7 || unit.state !== 'AVAILABLE') return false;
      }
      if (!needle) return true;
      return [
        unit.publicCode,
        unit.componentType.name,
        unit.componentType.code,
        unit.facility.name,
        unit.facility.code,
        bloodGroupLabel(unit.bloodGroup),
        unit.storageLocation?.name ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [units, search, state, component, expiringOnly]);

  const available = units.filter((unit) => unit.state === 'AVAILABLE').length;
  const reserved = units.filter((unit) => unit.state === 'RESERVED').length;
  const quarantined = units.filter((unit) => unit.state === 'QUARANTINED').length;
  const expiring = units.filter((unit) => {
    const days = daysUntil(unit.expiresAt);
    return unit.state === 'AVAILABLE' && days !== null && days <= 7;
  }).length;

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Discrete blood component units within your facility scope. State is derived from the unit ledger; expired units are flagged by effective state."
        actions={
          <Button
            variant="secondary"
            onClick={() => void query.refetch()}
            busy={query.isFetching}
            loadingLabel="Refreshing…"
          >
            Refresh
          </Button>
        }
      />

      <dl className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Available" value={available} tone="success" />
        <StatCard label="Reserved" value={reserved} tone="info" />
        <StatCard label="Quarantined" value={quarantined} tone="warning" />
        <StatCard
          label="Expiring within 7 days"
          value={expiring}
          tone={expiring > 0 ? 'danger' : 'neutral'}
        />
      </dl>

      <Card>
        <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <TextField
            label="Search units"
            type="search"
            placeholder="Unit code, facility, group, location"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <SelectField
            label="State"
            value={state}
            onChange={(event) => setState(event.target.value as UnitState | '')}
          >
            <option value="">All states</option>
            {STATES.map((value) => (
              <option key={value} value={value}>
                {humanize(value)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Component"
            value={component}
            onChange={(event) => setComponent(event.target.value)}
          >
            <option value="">All components</option>
            {components.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
          <label className="flex min-h-11 items-end gap-2 pb-2 text-sm text-ink">
            <input
              type="checkbox"
              className="size-5 rounded border-line accent-brand-700"
              checked={expiringOnly}
              onChange={(event) => setExpiringOnly(event.target.checked)}
            />
            Expiring within 7 days
          </label>
        </CardBody>
      </Card>

      <Card className="mt-4">
        <CardBody padded={false}>
          {query.isPending ? <LoadingState label="Loading inventory…" /> : null}
          {query.isError ? (
            <ErrorState
              title="Inventory could not be loaded"
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : null}
          {query.data ? (
            <DataTable<InventoryUnit>
              caption="Blood component units"
              columns={[
                {
                  header: 'Unit',
                  cell: (unit) => (
                    <div>
                      <Link
                        to={`/inventory/${unit.id}`}
                        className="font-medium text-brand-800 underline-offset-2 hover:underline"
                      >
                        {unit.publicCode}
                      </Link>
                      <p className="text-xs text-ink-muted">{unit.facility.name}</p>
                    </div>
                  ),
                },
                {
                  header: 'Component',
                  cell: (unit) => (
                    <div>
                      <p>{unit.componentType.name}</p>
                      <p className="text-xs text-ink-muted">{unit.componentType.code}</p>
                    </div>
                  ),
                },
                {
                  header: 'Blood group',
                  cell: (unit) => <Badge tone="neutral">{bloodGroupLabel(unit.bloodGroup)}</Badge>,
                },
                {
                  header: 'State',
                  cell: (unit) => (
                    <StatusBadge label={humanize(unit.state)} tone={unitStateTone(unit.state)} />
                  ),
                },
                {
                  header: 'Expires',
                  cell: (unit) => {
                    const days = daysUntil(unit.expiresAt);
                    return (
                      <div>
                        <p>{formatDate(unit.expiresAt)}</p>
                        {days !== null ? (
                          <p
                            className={
                              days < 0
                                ? 'text-xs font-medium text-red-700'
                                : 'text-xs text-ink-muted'
                            }
                          >
                            {days < 0 ? `${Math.abs(days)} day(s) overdue` : `${days} day(s) left`}
                          </p>
                        ) : null}
                      </div>
                    );
                  },
                },
                {
                  header: 'Location',
                  cell: (unit) =>
                    unit.storageLocation?.name ?? (
                      <span className="text-ink-muted">Unassigned</span>
                    ),
                },
              ]}
              rows={filtered}
              getRowKey={(unit) => unit.id}
              emptyTitle="No units match these filters"
              emptyDescription="Clear the filters or refresh. Inventory appears once donations are released and processed."
              emptyAction={
                state || component || search || expiringOnly ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSearch('');
                      setState('');
                      setComponent('');
                      setExpiringOnly(false);
                    }}
                  >
                    Clear filters
                  </Button>
                ) : null
              }
            />
          ) : null}
        </CardBody>
      </Card>

      {filtered.length === 0 && units.length > 0 ? (
        <div className="mt-4">
          <EmptyState
            title="Nothing to show"
            description="All units are hidden by the active filters."
            icon="search"
            action={
              <Link
                to="/inventory"
                className={buttonClass('secondary', 'sm')}
                onClick={() => {
                  setSearch('');
                  setState('');
                  setComponent('');
                  setExpiringOnly(false);
                }}
              >
                Reset view
              </Link>
            }
          />
        </div>
      ) : null}
    </div>
  );
}
