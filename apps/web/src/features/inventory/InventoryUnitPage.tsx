import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog, Modal } from '../../components/ui/Dialog';
import { SelectField, TextField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { useToast } from '../../components/ui/useToast';
import { errorMessage } from '../../lib/api/client';
import {
  discardUnit,
  getUnit,
  quarantineUnit,
  reconcileUnit,
  moveUnit,
} from '../../lib/api/inventory';
import type { InventoryMovement, UnitState } from '../../lib/api/types';
import { allowedUnitTransitions, canMoveUnit } from '../../lib/domain/state-affordances';
import {
  bloodGroupLabel,
  daysUntil,
  formatDate,
  formatDateTime,
  humanize,
  unitStateTone,
} from '../../lib/format';
import { Can } from '../auth/guards';

const ALL_STATES: UnitState[] = [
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

type DialogKind = 'move' | 'reconcile' | 'discard' | 'quarantine' | null;

export function InventoryUnitPage() {
  const { unitId = '' } = useParams();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [target, setTarget] = useState<UnitState | ''>('');
  const [reason, setReason] = useState('');

  const query = useQuery({
    queryKey: ['inventory', 'unit', unitId],
    queryFn: () => getUnit(unitId),
    enabled: unitId.length > 0,
  });

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ['inventory'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics'] });
  }

  const move = useMutation({
    mutationFn: (input: { toState: UnitState; reason?: string }) => moveUnit(unitId, input),
    onSuccess: () => {
      notify({ title: 'Unit state updated', tone: 'success' });
      setDialog(null);
      invalidate();
    },
  });

  const reconcile = useMutation({
    mutationFn: (input: { toState: UnitState; reason: string }) =>
      reconcileUnit({ unitId, ...input }),
    onSuccess: () => {
      notify({
        title: 'Reconciliation recorded',
        description: 'The correction is in the unit movement ledger.',
        tone: 'success',
      });
      setDialog(null);
      invalidate();
    },
  });

  const quarantine = useMutation({
    mutationFn: () => quarantineUnit(unitId),
    onSuccess: () => {
      notify({ title: 'Unit quarantined', tone: 'success' });
      setDialog(null);
      invalidate();
    },
  });

  const discard = useMutation({
    mutationFn: (discardReason: string) => discardUnit(unitId, discardReason),
    onSuccess: () => {
      notify({ title: 'Unit discarded', tone: 'success' });
      setDialog(null);
      invalidate();
    },
  });

  function closeDialog() {
    setDialog(null);
    setTarget('');
    setReason('');
    move.reset();
    reconcile.reset();
    quarantine.reset();
    discard.reset();
  }

  if (query.isPending) return <LoadingState label="Loading unit…" />;
  if (query.isError) {
    return (
      <ErrorState
        title="Unit could not be loaded"
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!query.data) return null;

  const unit = query.data;
  const transitions = allowedUnitTransitions(unit.state);
  const expiryDays = daysUntil(unit.expiresAt);
  const actionError = move.error ?? reconcile.error ?? quarantine.error ?? discard.error;
  const actionBusy =
    move.isPending || reconcile.isPending || quarantine.isPending || discard.isPending;

  return (
    <div>
      <PageHeader
        title={unit.publicCode}
        description={`${unit.componentType.name} · ${unit.facility.name}`}
        breadcrumbs={[{ label: 'Inventory', to: '/inventory' }, { label: unit.publicCode }]}
        actions={
          <>
            <Can permission="inventory.quarantine">
              <Button
                variant="secondary"
                onClick={() => setDialog('quarantine')}
                disabled={!canMoveUnit(unit.state, 'QUARANTINED')}
              >
                Quarantine
              </Button>
            </Can>
            <Can permission="inventory.move">
              <Button
                variant="secondary"
                onClick={() => {
                  setTarget(transitions[0] ?? '');
                  setDialog('move');
                }}
                disabled={transitions.length === 0}
              >
                Change state
              </Button>
            </Can>
            <Can permission="inventory.discard">
              <Button
                variant="danger"
                onClick={() => setDialog('discard')}
                disabled={!['QUARANTINED', 'AVAILABLE', 'RESERVED'].includes(unit.state)}
              >
                Discard
              </Button>
            </Can>
          </>
        }
      />

      {actionError ? (
        <div className="mb-4">
          <Alert tone="danger" title="The action did not complete">
            {errorMessage(actionError)}
          </Alert>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Unit details" />
          <CardBody>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  State
                </dt>
                <dd className="mt-1">
                  <StatusBadge label={humanize(unit.state)} tone={unitStateTone(unit.state)} />
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Blood group
                </dt>
                <dd className="mt-1 text-sm font-medium text-ink">
                  {bloodGroupLabel(unit.bloodGroup)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Component
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {unit.componentType.name}{' '}
                  <span className="text-ink-muted">({unit.componentType.category})</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Volume
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {unit.volumeMl ? `${unit.volumeMl} mL` : 'Not recorded'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Collected
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDate(unit.collectionAt)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Expires
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {formatDate(unit.expiresAt)}
                  {expiryDays !== null ? (
                    <span
                      className={
                        expiryDays < 0
                          ? 'ml-2 text-xs font-semibold text-red-700'
                          : 'ml-2 text-xs text-ink-muted'
                      }
                    >
                      (
                      {expiryDays < 0
                        ? `${Math.abs(expiryDays)} day(s) overdue`
                        : `${expiryDays} day(s) left`}
                      )
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Facility
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {unit.facility.name}{' '}
                  <span className="text-ink-muted">({unit.facility.code})</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Storage location
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {unit.storageLocation
                    ? `${unit.storageLocation.name} (${unit.storageLocation.code})`
                    : 'Unassigned'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Donation
                </dt>
                <dd className="mt-1 text-sm text-ink">{unit.donationId}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Last updated
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDateTime(unit.updatedAt)}</dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Administrative tools" level={3} />
          <CardBody className="space-y-3">
            <p className="text-sm text-ink-muted">
              Reconciliation writes an explicit correction movement. Use it only when the ledger and
              the physical unit disagree, and always record a reason.
            </p>
            <Can
              permission="inventory.reconcile"
              fallback={
                <p className="text-xs text-ink-muted">
                  Reconciliation requires the inventory reconciliation permission.
                </p>
              }
            >
              <Button
                variant="secondary"
                onClick={() => {
                  setTarget(unit.state);
                  setDialog('reconcile');
                }}
              >
                Reconcile unit state
              </Button>
            </Can>
            <p className="text-xs text-ink-muted">
              Reversal of an issued unit is a separate clinical/disposal workflow and is not
              available here.
            </p>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Movement ledger"
          description="Append-only history of state changes for this unit."
        />
        <CardBody padded={false}>
          <DataTable<InventoryMovement>
            caption="Unit movement history"
            columns={[
              {
                header: 'When',
                cell: (movement) => formatDateTime(movement.occurredAt),
              },
              {
                header: 'Movement',
                cell: (movement) => <Badge tone="neutral">{humanize(movement.movementType)}</Badge>,
              },
              {
                header: 'From',
                cell: (movement) => (movement.fromState ? humanize(movement.fromState) : '—'),
              },
              {
                header: 'To',
                cell: (movement) => (movement.toState ? humanize(movement.toState) : '—'),
              },
              {
                header: 'Reason',
                cell: (movement) => movement.reason ?? <span className="text-ink-muted">—</span>,
              },
            ]}
            rows={unit.movements ?? []}
            getRowKey={(movement) => movement.id}
            emptyTitle="No movements recorded"
            emptyDescription="The ledger is populated when the unit is received, reserved, issued, or corrected."
          />
        </CardBody>
      </Card>

      <p className="mt-4 text-sm">
        <Link to="/inventory" className="font-medium text-brand-800 underline">
          Back to inventory
        </Link>
      </p>

      <Modal
        open={dialog === 'move' || dialog === 'reconcile'}
        onClose={closeDialog}
        title={dialog === 'reconcile' ? 'Reconcile unit state' : 'Change unit state'}
        description={
          dialog === 'reconcile'
            ? 'Administrative correction. A reason is required and recorded in the ledger.'
            : 'Only transitions allowed by the inventory state machine are listed.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog} disabled={actionBusy}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!target) return;
                if (dialog === 'reconcile') {
                  if (reason.trim().length < 3) return;
                  reconcile.mutate({ toState: target, reason: reason.trim() });
                } else {
                  move.mutate({ toState: target, reason: reason.trim() || undefined });
                }
              }}
              busy={move.isPending || reconcile.isPending}
              loadingLabel="Applying…"
              disabled={!target || (dialog === 'reconcile' && reason.trim().length < 3)}
            >
              {dialog === 'reconcile' ? 'Record reconciliation' : 'Apply transition'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <SelectField
            label="Target state"
            value={target}
            onChange={(event) => setTarget(event.target.value as UnitState)}
          >
            <option value="">Select a state</option>
            {(dialog === 'reconcile' ? ALL_STATES : transitions).map((value) => (
              <option key={value} value={value}>
                {humanize(value)}
              </option>
            ))}
          </SelectField>
          <TextField
            label={dialog === 'reconcile' ? 'Reason (required)' : 'Reason (optional)'}
            hint="Visible in the audit trail and movement ledger."
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          {actionError ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {errorMessage(actionError)}
            </p>
          ) : null}
          <Alert tone="warning">
            Do not use reconciliation to bypass compatibility, quarantine, or issuance controls.
          </Alert>
        </div>
      </Modal>

      <ConfirmDialog
        open={dialog === 'quarantine'}
        onClose={closeDialog}
        onConfirm={() => quarantine.mutate()}
        title="Quarantine this unit?"
        description="Quarantined units cannot be reserved or issued. The change is recorded in the movement ledger."
        confirmLabel="Quarantine unit"
        tone="danger"
        busy={quarantine.isPending}
        error={quarantine.error ? errorMessage(quarantine.error) : null}
      />

      <Modal
        open={dialog === 'discard'}
        onClose={closeDialog}
        title="Discard this unit"
        description="Discarding is terminal. The unit can no longer be reserved or issued."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog} disabled={discard.isPending}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => discard.mutate(reason.trim())}
              busy={discard.isPending}
              loadingLabel="Discarding…"
              disabled={reason.trim().length < 3}
            >
              Discard unit
            </Button>
          </>
        }
      >
        <TextField
          label="Reason (required)"
          hint="Record why the unit cannot be used. This is audited."
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        {discard.error ? (
          <p role="alert" className="mt-2 text-sm font-medium text-red-700">
            {errorMessage(discard.error)}
          </p>
        ) : null}
      </Modal>

      <p className="mt-2 text-xs text-ink-muted">
        Unit state shown here is the recorded state. Expiry is also enforced when a unit is matched
        or reserved.
      </p>
    </div>
  );
}
