import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog, Modal } from '../../components/ui/Dialog';
import { TextareaField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { useToast } from '../../components/ui/useToast';
import { errorMessage } from '../../lib/api/client';
import {
  approveTransfer,
  cancelTransfer,
  dispatchTransfer,
  getTransfer,
  packTransfer,
  receiveTransfer,
  rejectTransfer,
} from '../../lib/api/transfers';
import type { TransferStatus } from '../../lib/api/types';
import {
  bloodGroupLabel,
  formatDate,
  formatDateTime,
  humanize,
  transferStatusTone,
} from '../../lib/format';
import { useAuth } from '../auth/useAuth';

type DialogKind = 'approve' | 'reject' | 'pack' | 'dispatch' | 'receive' | 'cancel' | null;

const CANCELLABLE: TransferStatus[] = ['REQUESTED', 'APPROVED', 'PACKED'];

export function TransferDetailPage() {
  const { transferId = '' } = useParams();
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [reason, setReason] = useState('');

  const query = useQuery({
    queryKey: ['transfers', 'detail', transferId],
    queryFn: () => getTransfer(transferId),
    enabled: transferId.length > 0,
  });

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ['transfers'] });
    void queryClient.invalidateQueries({ queryKey: ['inventory'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }

  const approve = useMutation({
    mutationFn: () => approveTransfer(transferId),
    onSuccess: () => {
      notify({ title: 'Transfer approved', tone: 'success' });
      setDialog(null);
      invalidate();
    },
  });

  const reject = useMutation({
    mutationFn: () => rejectTransfer(transferId, reason.trim()),
    onSuccess: () => {
      notify({ title: 'Transfer rejected', tone: 'success' });
      setDialog(null);
      setReason('');
      invalidate();
    },
  });

  const pack = useMutation({
    mutationFn: () => packTransfer(transferId),
    onSuccess: () => {
      notify({ title: 'Transfer packed', tone: 'success' });
      setDialog(null);
      invalidate();
    },
  });

  const dispatch = useMutation({
    mutationFn: () => dispatchTransfer(transferId),
    onSuccess: () => {
      notify({
        title: 'Transfer dispatched',
        description: 'Units are now in transit to the destination facility.',
        tone: 'success',
      });
      setDialog(null);
      invalidate();
    },
  });

  const receive = useMutation({
    mutationFn: () => receiveTransfer(transferId),
    onSuccess: () => {
      notify({
        title: 'Transfer received',
        description: 'Units were received at the destination facility.',
        tone: 'success',
      });
      setDialog(null);
      invalidate();
    },
  });

  const cancel = useMutation({
    mutationFn: () => cancelTransfer(transferId, reason.trim() || undefined),
    onSuccess: () => {
      notify({ title: 'Transfer cancelled', tone: 'success' });
      setDialog(null);
      setReason('');
      invalidate();
    },
  });

  const error =
    approve.error ?? reject.error ?? pack.error ?? dispatch.error ?? receive.error ?? cancel.error;
  const busy =
    approve.isPending ||
    reject.isPending ||
    pack.isPending ||
    dispatch.isPending ||
    receive.isPending ||
    cancel.isPending;

  if (query.isPending) return <LoadingState label="Loading transfer..." />;
  if (query.isError) {
    return (
      <ErrorState
        title="Transfer could not be loaded"
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!query.data) return null;

  const transfer = query.data;
  const reasonInvalid = reason.trim().length < 3;

  return (
    <div>
      <PageHeader
        title={`Transfer ${transfer.publicCode}`}
        description={`${transfer.sourceFacility.name} to ${transfer.destinationFacility.name}`}
        breadcrumbs={[{ label: 'Transfers', to: '/transfers' }, { label: transfer.publicCode }]}
        actions={
          <>
            {transfer.status === 'REQUESTED' && can('transfer.approve') ? (
              <>
                <Button onClick={() => setDialog('approve')}>Approve transfer</Button>
                <Button variant="danger" onClick={() => setDialog('reject')}>
                  Reject
                </Button>
              </>
            ) : null}
            {transfer.status === 'APPROVED' && can('transfer.pack') ? (
              <Button onClick={() => setDialog('pack')}>Pack units</Button>
            ) : null}
            {transfer.status === 'PACKED' && can('transfer.dispatch') ? (
              <Button onClick={() => setDialog('dispatch')}>Dispatch transfer</Button>
            ) : null}
            {transfer.status === 'IN_TRANSIT' && can('transfer.receive') ? (
              <Button onClick={() => setDialog('receive')}>Receive transfer</Button>
            ) : null}
            {CANCELLABLE.includes(transfer.status) && can('transfer.cancel') ? (
              <Button variant="ghost" onClick={() => setDialog('cancel')}>
                Cancel transfer
              </Button>
            ) : null}
          </>
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="danger" title="The action did not complete">
            {errorMessage(error)}
          </Alert>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Transfer record" />
          <CardBody>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Status
                </dt>
                <dd className="mt-1">
                  <StatusBadge
                    label={humanize(transfer.status)}
                    tone={transferStatusTone(transfer.status)}
                  />
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Units
                </dt>
                <dd className="mt-1 text-sm text-ink">{transfer.items.length}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Source
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {transfer.sourceFacility.name} ({transfer.sourceFacility.code})
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Destination
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {transfer.destinationFacility.name} ({transfer.destinationFacility.code})
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Requested by
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {transfer.requestedBy?.name ?? transfer.requestedBy?.email ?? 'Unknown'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Requested
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDateTime(transfer.requestedAt)}</dd>
              </div>
            </dl>
            {transfer.notes ? (
              <div className="mt-4 rounded-control border border-line bg-canvas/50 p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Notes</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{transfer.notes}</p>
              </div>
            ) : null}
            {transfer.rejectionReason ? (
              <div className="mt-3">
                <Alert tone="danger" title="Rejection reason">
                  {transfer.rejectionReason}
                </Alert>
              </div>
            ) : null}
            {transfer.cancellationReason ? (
              <div className="mt-3">
                <Alert tone="warning" title="Cancellation reason">
                  {transfer.cancellationReason}
                </Alert>
              </div>
            ) : null}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Lifecycle" level={3} />
          <CardBody>
            <ol className="space-y-2 text-sm">
              <TimelineRow label="Requested" value={transfer.requestedAt} />
              <TimelineRow label="Approved" value={transfer.approvedAt} />
              <TimelineRow label="Packed" value={transfer.packedAt} />
              <TimelineRow label="Dispatched" value={transfer.dispatchedAt} />
              <TimelineRow label="In transit" value={transfer.inTransitAt} />
              <TimelineRow label="Received" value={transfer.receivedAt} />
              <TimelineRow label="Rejected" value={transfer.rejectedAt} />
              <TimelineRow label="Cancelled" value={transfer.cancelledAt} />
            </ol>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Units"
          description="Each unit remains traceable through the inventory ledger."
        />
        <CardBody padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[38rem] text-left text-sm">
              <caption className="sr-only">Units in this transfer</caption>
              <thead>
                <tr className="border-b border-line bg-canvas/60">
                  <th
                    scope="col"
                    className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Unit
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Group
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    State
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Expires
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Active
                  </th>
                </tr>
              </thead>
              <tbody>
                {transfer.items.map((item) => (
                  <tr key={item.id} className="border-b border-line last:border-b-0">
                    <td className="px-4 py-2.5">
                      <Link
                        to={`/inventory/${item.unit.id}`}
                        className="font-mono text-xs font-medium text-brand-800 underline-offset-2 hover:underline"
                      >
                        {item.unit.publicCode}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone="neutral">{bloodGroupLabel(item.unit.bloodGroup)}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-ink-muted">
                      {humanize(item.unit.state)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-ink-muted">
                      {formatDate(item.unit.expiresAt)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-ink-muted">
                      {item.isActive ? 'Yes' : 'No'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      <p className="mt-4 text-sm">
        <Link to="/transfers" className="font-medium text-brand-800 underline">
          Back to transfers
        </Link>
      </p>

      <ConfirmDialog
        open={dialog === 'approve'}
        onClose={() => setDialog(null)}
        onConfirm={() => approve.mutate()}
        title="Approve this transfer?"
        description="Approval allows the source facility to pack the units. The server validates the transition."
        confirmLabel="Approve transfer"
        busy={approve.isPending}
        error={approve.error ? errorMessage(approve.error) : null}
      />

      <Modal
        open={dialog === 'reject'}
        onClose={() => setDialog(null)}
        title="Reject transfer"
        description="Rejection is terminal. Record an operational reason of at least 3 characters."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => reject.mutate()}
              busy={reject.isPending}
              loadingLabel="Rejecting..."
              disabled={reasonInvalid}
            >
              Reject transfer
            </Button>
          </>
        }
      >
        <TextareaField
          label="Rejection reason"
          required
          value={reason}
          error={reason.length > 0 && reasonInvalid ? 'Use at least 3 characters.' : undefined}
          onChange={(event) => setReason(event.target.value)}
        />
        {reject.error ? (
          <p role="alert" className="mt-2 text-sm font-medium text-red-700">
            {errorMessage(reject.error)}
          </p>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={dialog === 'pack'}
        onClose={() => setDialog(null)}
        onConfirm={() => pack.mutate()}
        title="Mark transfer as packed?"
        description="Packing confirms the units are prepared for dispatch. No inventory state changes until dispatch."
        confirmLabel="Pack units"
        busy={pack.isPending}
        error={pack.error ? errorMessage(pack.error) : null}
      />

      <ConfirmDialog
        open={dialog === 'dispatch'}
        onClose={() => setDialog(null)}
        onConfirm={() => dispatch.mutate()}
        title="Dispatch this transfer?"
        description="Dispatch moves the units into transit to the destination facility. This cannot be undone."
        confirmLabel="Dispatch transfer"
        busy={dispatch.isPending}
        error={dispatch.error ? errorMessage(dispatch.error) : null}
      >
        <Alert tone="warning">
          Confirm the units and destination are correct before dispatch. In-transit units cannot be
          used for requests.
        </Alert>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'receive'}
        onClose={() => setDialog(null)}
        onConfirm={() => receive.mutate()}
        title="Receive this transfer?"
        description="Receiving records the units at the destination facility and closes the transfer."
        confirmLabel="Receive transfer"
        busy={receive.isPending}
        error={receive.error ? errorMessage(receive.error) : null}
      />

      <Modal
        open={dialog === 'cancel'}
        onClose={() => setDialog(null)}
        title="Cancel transfer"
        description="Cancelling releases the transfer claim on the units. A reason is optional but recommended."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>
              Keep transfer
            </Button>
            <Button
              variant="danger"
              onClick={() => cancel.mutate()}
              busy={cancel.isPending}
              loadingLabel="Cancelling..."
            >
              Cancel transfer
            </Button>
          </>
        }
      >
        <TextareaField
          label="Cancellation reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        {cancel.error ? (
          <p role="alert" className="mt-2 text-sm font-medium text-red-700">
            {errorMessage(cancel.error)}
          </p>
        ) : null}
      </Modal>
    </div>
  );
}

function TimelineRow({ label, value }: { label: string; value: string | null }) {
  return (
    <li className="flex items-start justify-between gap-2">
      <span className={value ? 'font-medium text-ink' : 'text-ink-muted'}>{label}</span>
      <span className="text-right text-xs text-ink-muted">
        {value ? formatDateTime(value) : 'Not yet'}
      </span>
    </li>
  );
}
