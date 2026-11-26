import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog, Modal } from '../../components/ui/Dialog';
import { SelectField, TextField, TextareaField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { useToast } from '../../components/ui/useToast';
import { errorMessage } from '../../lib/api/client';
import {
  approveRequest,
  cancelIssuance,
  cancelRequest,
  cancelReservation,
  confirmIssuance,
  confirmReservation,
  createIssuance,
  createReservation,
  getRequest,
  getRequestMatches,
  listIssuances,
  listReservations,
  rejectRequest,
  releaseReservation,
  receiveIssuance,
  submitRequest,
  updateRequest,
} from '../../lib/api/requests';
import { listFacilities } from '../../lib/api/admin';
import type {
  IssuanceView,
  MatchLine,
  RequestStatus,
  RequestUrgency,
  ReservationView,
} from '../../lib/api/types';
import {
  bloodGroupLabel,
  formatDate,
  formatDateTime,
  humanize,
  requestStatusTone,
  requestUrgencyTone,
  toDateTimeInputValue,
} from '../../lib/format';
import { useAuth } from '../auth/useAuth';

const RESERVABLE: RequestStatus[] = ['APPROVED', 'RESERVED', 'PARTIALLY_FULFILLED'];
const ISSUABLE: RequestStatus[] = ['RESERVED', 'PARTIALLY_FULFILLED'];
const CANCELLABLE: RequestStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'RESERVED',
  'PARTIALLY_FULFILLED',
];
const URGENCIES: RequestUrgency[] = ['NORMAL', 'URGENT', 'EMERGENCY', 'CRITICAL'];

type DialogKind =
  | 'submit'
  | 'approve'
  | 'reject'
  | 'cancel'
  | 'edit'
  | 'reserve'
  | 'issue'
  | 'resolve-reservation'
  | 'cancel-reservation'
  | 'confirm-reservation'
  | null;

export function RequestDetailPage() {
  const { requestId = '' } = useParams();
  const { can, canAny } = useAuth();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [reason, setReason] = useState('');
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [activeReservation, setActiveReservation] = useState<ReservationView | null>(null);
  const [pendingIssuance, setPendingIssuance] = useState<IssuanceView | null>(null);
  const [destinationFacilityId, setDestinationFacilityId] = useState('');
  const [destinationReference, setDestinationReference] = useState('');
  const [urgency, setUrgency] = useState<RequestUrgency>('NORMAL');
  const [requiredByAt, setRequiredByAt] = useState('');
  const [patientReferenceCode, setPatientReferenceCode] = useState('');
  const [operationalNotes, setOperationalNotes] = useState('');

  const requestQuery = useQuery({
    queryKey: ['requests', 'detail', requestId],
    queryFn: () => getRequest(requestId),
    enabled: requestId.length > 0,
  });

  const request = requestQuery.data;
  const status = request?.status;

  const canReserve = canAny(['inventory.reserve', 'request.fulfill']);
  const canManageReservations = canAny(['inventory.reserve', 'inventory.release_reservation']);
  const canIssue = canAny(['inventory.issue', 'request.fulfill']);
  const canReceiveIssuance = canAny(['issuance.receive']);

  const matches = useQuery({
    queryKey: ['requests', 'detail', requestId, 'matches'],
    queryFn: () => getRequestMatches(requestId),
    enabled: Boolean(requestId) && canReserve && Boolean(status && RESERVABLE.includes(status)),
  });

  const reservations = useQuery({
    queryKey: ['requests', 'detail', requestId, 'reservations'],
    queryFn: () => listReservations(requestId),
    enabled: Boolean(requestId) && canAny(['request.read', 'inventory.read']),
  });

  const issuances = useQuery({
    queryKey: ['requests', 'detail', requestId, 'issuances'],
    queryFn: () => listIssuances(requestId),
    enabled: Boolean(requestId) && canAny(['request.read', 'inventory.read']),
  });

  const facilities = useQuery({
    queryKey: ['facilities', 'issuance-destinations'],
    queryFn: () => listFacilities({ limit: 100 }),
    enabled: canIssue,
  });

  useEffect(() => {
    if (!request) return;
    setUrgency(request.urgency);
    setRequiredByAt(toDateTimeInputValue(request.requiredByAt));
    setPatientReferenceCode(request.patientReferenceCode ?? '');
    setOperationalNotes(request.operationalNotes ?? '');
  }, [request]);

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: ['requests'] });
    void queryClient.invalidateQueries({ queryKey: ['inventory'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }

  const submit = useMutation({
    mutationFn: () => submitRequest(requestId),
    onSuccess: () => {
      notify({
        title: 'Request submitted',
        description: 'It is now queued for review.',
        tone: 'success',
      });
      setDialog(null);
      invalidateAll();
    },
  });

  const approve = useMutation({
    mutationFn: () => approveRequest(requestId),
    onSuccess: () => {
      notify({
        title: 'Request approved',
        description: 'Eligible inventory can now be reserved.',
        tone: 'success',
      });
      setDialog(null);
      invalidateAll();
    },
  });

  const reject = useMutation({
    mutationFn: () => rejectRequest(requestId, reason.trim()),
    onSuccess: () => {
      notify({ title: 'Request rejected', tone: 'success' });
      setDialog(null);
      setReason('');
      invalidateAll();
    },
  });

  const cancel = useMutation({
    mutationFn: () => cancelRequest(requestId, reason.trim() || undefined),
    onSuccess: () => {
      notify({ title: 'Request cancelled', tone: 'success' });
      setDialog(null);
      setReason('');
      invalidateAll();
    },
  });

  const edit = useMutation({
    mutationFn: () =>
      updateRequest(requestId, {
        urgency,
        requiredByAt: requiredByAt ? new Date(requiredByAt).toISOString() : undefined,
        patientReferenceCode: patientReferenceCode.trim(),
        operationalNotes: operationalNotes.trim(),
      }),
    onSuccess: () => {
      notify({ title: 'Draft updated', tone: 'success' });
      setDialog(null);
      invalidateAll();
    },
  });

  const reserve = useMutation({
    mutationFn: () => {
      const items = Object.entries(selected).flatMap(([requestLineId, unitIds]) =>
        unitIds.map((unitId) => ({ unitId, requestLineId })),
      );
      return createReservation(requestId, items);
    },
    onSuccess: (result) => {
      notify({
        title: result.idempotent ? 'Reservation already existed' : 'Reservation created',
        description: 'Reserved units are now held for this request.',
        tone: 'success',
      });
      setSelected({});
      setDialog(null);
      invalidateAll();
    },
  });

  const reservationAction = useMutation({
    mutationFn: async (input: {
      action: 'confirm' | 'release' | 'cancel';
      reservationId: string;
    }) => {
      if (input.action === 'confirm') return confirmReservation(input.reservationId);
      if (input.action === 'release')
        return releaseReservation(input.reservationId, reason.trim() || undefined);
      return cancelReservation(input.reservationId, reason.trim() || undefined);
    },
    onSuccess: () => {
      notify({ title: 'Reservation updated', tone: 'success' });
      setDialog(null);
      setActiveReservation(null);
      setReason('');
      invalidateAll();
    },
  });

  const issue = useMutation({
    mutationFn: (reservation: ReservationView) =>
      createIssuance(
        requestId,
        reservation.items.filter((item) => item.isActive).map((item) => item.id),
        {
          destinationFacilityId: destinationFacilityId || undefined,
          destinationReference: destinationReference.trim() || undefined,
        },
      ),
    onSuccess: () => {
      notify({
        title: 'Issuance created',
        description: 'Confirm the issuance to consume the reserved units.',
        tone: 'success',
      });
      setDialog(null);
      invalidateAll();
    },
  });

  const issuanceAction = useMutation({
    mutationFn: async (input: { action: 'confirm' | 'cancel'; issuance: IssuanceView }) => {
      if (input.action === 'confirm') return confirmIssuance(input.issuance.id);
      return cancelIssuance(input.issuance.id, reason.trim() || undefined);
    },
    onSuccess: () => {
      notify({ title: 'Issuance updated', tone: 'success' });
      setDialog(null);
      setReason('');
      invalidateAll();
    },
  });

  const receiptAction = useMutation({
    mutationFn: (issuance: IssuanceView) => receiveIssuance(issuance.id),
    onSuccess: () => {
      notify({ title: 'Issuance receipt recorded', tone: 'success' });
      invalidateAll();
    },
  });

  const actionError =
    submit.error ??
    approve.error ??
    reject.error ??
    cancel.error ??
    edit.error ??
    reserve.error ??
    reservationAction.error ??
    issue.error ??
    issuanceAction.error ??
    receiptAction.error;

  const busy =
    submit.isPending ||
    approve.isPending ||
    reject.isPending ||
    cancel.isPending ||
    edit.isPending ||
    reserve.isPending ||
    reservationAction.isPending ||
    issue.isPending ||
    issuanceAction.isPending ||
    receiptAction.isPending;

  if (requestQuery.isPending) return <LoadingState label="Loading request..." />;
  if (requestQuery.isError) {
    return (
      <ErrorState
        title="Request could not be loaded"
        message={errorMessage(requestQuery.error)}
        onRetry={() => void requestQuery.refetch()}
      />
    );
  }
  if (!request) return null;

  const selectedCount = Object.values(selected).reduce((sum, ids) => sum + ids.length, 0);
  const canSubmit =
    request.status === 'DRAFT' &&
    canAny(['request.self.create', 'request.approve', 'request.review']);
  const canApprove =
    ['SUBMITTED', 'UNDER_REVIEW'].includes(request.status) && can('request.approve');
  const canReject = ['SUBMITTED', 'UNDER_REVIEW'].includes(request.status) && can('request.reject');
  const canCancel =
    CANCELLABLE.includes(request.status) && canAny(['request.cancel', 'request.self.create']);
  const canEdit = request.status === 'DRAFT' && canAny(['request.self.create', 'request.approve']);
  const reasonInvalid = reject.isPending || cancel.isPending ? false : reason.trim().length < 3;

  return (
    <div>
      <PageHeader
        title={`Request ${request.publicCode}`}
        description={`${request.facility.name} - created ${formatDate(request.createdAt)}`}
        breadcrumbs={[{ label: 'Requests', to: '/requests' }, { label: request.publicCode }]}
        actions={
          <>
            {canEdit ? (
              <Button variant="secondary" onClick={() => setDialog('edit')}>
                Edit draft
              </Button>
            ) : null}
            {canSubmit ? (
              <Button onClick={() => setDialog('submit')}>Submit for review</Button>
            ) : null}
            {canApprove ? <Button onClick={() => setDialog('approve')}>Approve</Button> : null}
            {canReject ? (
              <Button variant="danger" onClick={() => setDialog('reject')}>
                Reject
              </Button>
            ) : null}
            {canCancel ? (
              <Button variant="ghost" onClick={() => setDialog('cancel')}>
                Cancel request
              </Button>
            ) : null}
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
          <CardHeader title="Request summary" />
          <CardBody>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Status
                </dt>
                <dd className="mt-1">
                  <StatusBadge
                    label={humanize(request.status)}
                    tone={requestStatusTone(request.status)}
                  />
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Urgency
                </dt>
                <dd className="mt-1">
                  <StatusBadge
                    label={humanize(request.urgency)}
                    tone={requestUrgencyTone(request.urgency)}
                  />
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Required by
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDateTime(request.requiredByAt)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Requested by
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {request.requestedBy?.name ?? request.requestedBy?.email ?? 'Unknown'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Patient reference
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {request.patientReferenceCode ?? 'Not recorded'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Submitted
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDateTime(request.submittedAt)}</dd>
              </div>
            </dl>
            {request.operationalNotes ? (
              <div className="mt-4 rounded-control border border-line bg-canvas/50 p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Operational notes
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink">
                  {request.operationalNotes}
                </p>
              </div>
            ) : null}
            {request.rejectionReason ? (
              <div className="mt-3">
                <Alert tone="danger" title="Rejection reason">
                  {request.rejectionReason}
                </Alert>
              </div>
            ) : null}
            {request.cancellationReason ? (
              <div className="mt-3">
                <Alert tone="warning" title="Cancellation reason">
                  {request.cancellationReason}
                </Alert>
              </div>
            ) : null}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Lifecycle" level={3} />
          <CardBody>
            <ol className="space-y-2 text-sm">
              <LifecycleRow label="Created" value={request.createdAt} done />
              <LifecycleRow label="Submitted" value={request.submittedAt} />
              <LifecycleRow label="Reviewed" value={request.reviewedAt} />
              <LifecycleRow label="Approved" value={request.approvedAt} />
              <LifecycleRow label="Fulfilled" value={request.fulfilledAt} />
              <LifecycleRow label="Rejected" value={request.rejectedAt} />
              <LifecycleRow label="Cancelled" value={request.cancelledAt} />
            </ol>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Request lines"
          description="Requested, reserved, and issued quantities are authoritative."
        />
        <CardBody padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <caption className="sr-only">Requested component lines</caption>
              <thead>
                <tr className="border-b border-line bg-canvas/60">
                  <th
                    scope="col"
                    className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Component
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Group
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Requested
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Reserved
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Issued
                  </th>
                </tr>
              </thead>
              <tbody>
                {request.lines.map((line) => (
                  <tr key={line.id} className="border-b border-line last:border-b-0">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-ink">{line.componentType.name}</p>
                      <p className="text-xs text-ink-muted">{line.componentType.code}</p>
                      {line.notes ? (
                        <p className="mt-1 text-xs text-ink-muted">{line.notes}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5">
                      {line.bloodGroupRequired ? (
                        <Badge tone="neutral">{bloodGroupLabel(line.bloodGroupRequired)}</Badge>
                      ) : (
                        <span className="text-xs text-ink-muted">Any compatible</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-ink">
                      {line.quantityRequested}
                    </td>
                    <td className="px-4 py-2.5 text-right text-ink">{line.quantityReserved}</td>
                    <td className="px-4 py-2.5 text-right text-ink">{line.quantityIssued}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {canReserve && status && RESERVABLE.includes(status) ? (
        <Card className="mt-4">
          <CardHeader
            title="Inventory matching"
            description="Candidates are produced by the server from the active compatibility policy. Ineligible units are never selectable."
            actions={
              <Button
                onClick={() => setDialog('reserve')}
                disabled={selectedCount === 0}
                busy={reserve.isPending}
                loadingLabel="Reserving..."
              >
                Reserve selected ({selectedCount})
              </Button>
            }
          />
          <CardBody>
            {matches.isPending ? <LoadingState label="Matching eligible inventory..." /> : null}
            {matches.isError ? (
              <ErrorState
                title="Matching could not be loaded"
                message={errorMessage(matches.error)}
                onRetry={() => void matches.refetch()}
              />
            ) : null}
            {matches.data ? (
              <>
                <Alert tone="info" title="Advisory matching">
                  {matches.data.advisoryNotice} Rule set {matches.data.ruleSet.code} v
                  {matches.data.ruleSet.version}. Authorised staff remain responsible for final
                  validation.
                </Alert>
                <div className="mt-4 space-y-5">
                  {matches.data.lines.map((line) => (
                    <MatchLineBlock
                      key={line.requestLineId}
                      line={line}
                      selected={selected[line.requestLineId] ?? []}
                      onToggle={(unitId) =>
                        setSelected((current) => {
                          const existing = current[line.requestLineId] ?? [];
                          const next = existing.includes(unitId)
                            ? existing.filter((id) => id !== unitId)
                            : existing.length < line.quantityNeeded
                              ? [...existing, unitId]
                              : existing;
                          return { ...current, [line.requestLineId]: next };
                        })
                      }
                    />
                  ))}
                </div>
              </>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      <Card className="mt-4">
        <CardHeader
          title="Reservations"
          description="Reserved units are held against this request until confirmed, released, or cancelled."
          actions={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void reservations.refetch()}
              busy={reservations.isFetching}
              loadingLabel="Refreshing..."
            >
              Refresh
            </Button>
          }
        />
        <CardBody padded={false}>
          {reservations.isPending ? <LoadingState /> : null}
          {reservations.isError ? (
            <ErrorState
              message={errorMessage(reservations.error)}
              onRetry={() => void reservations.refetch()}
            />
          ) : null}
          {reservations.data && reservations.data.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-semibold text-ink">No reservations</p>
              <p className="mt-1 text-sm text-ink-muted">
                Approve the request and select eligible units to create a reservation.
              </p>
            </div>
          ) : null}
          {reservations.data && reservations.data.length > 0 ? (
            <ul className="divide-y divide-line">
              {reservations.data.map((reservation) => {
                const activeItems = reservation.items.filter((item) => item.isActive);
                const confirmable = reservation.status === 'ACTIVE' && canManageReservations;
                const releasable =
                  (reservation.status === 'ACTIVE' || reservation.status === 'CONFIRMED') &&
                  canManageReservations;
                const cancellable = reservation.status === 'ACTIVE' && canManageReservations;
                const canCreateIssuance =
                  reservation.status === 'CONFIRMED' &&
                  activeItems.length > 0 &&
                  canIssue &&
                  status !== undefined &&
                  ISSUABLE.includes(status) &&
                  !(issuances.data ?? []).some(
                    (issuance) =>
                      issuance.reservation?.id === reservation.id &&
                      (issuance.status === 'CREATED' || issuance.status === 'CONFIRMED'),
                  );
                return (
                  <li key={reservation.id} className="px-4 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-mono text-sm font-semibold text-ink">
                            {reservation.id.slice(0, 8)}
                          </p>
                          <StatusBadge
                            label={humanize(reservation.status)}
                            tone={reservationTone(reservation.status)}
                          />
                          <Badge tone="neutral">{reservation.items.length} unit(s)</Badge>
                        </div>
                        <p className="mt-1 text-xs text-ink-muted">
                          Created {formatDateTime(reservation.createdAt)}
                          {reservation.expiresAt
                            ? ` - expires ${formatDateTime(reservation.expiresAt)}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {confirmable ? (
                          <Button
                            size="sm"
                            onClick={() => {
                              setActiveReservation(reservation);
                              setDialog('confirm-reservation');
                            }}
                          >
                            Confirm
                          </Button>
                        ) : null}
                        {canCreateIssuance ? (
                          <Button
                            size="sm"
                            onClick={() => {
                              const options = facilities.data?.items ?? [];
                              setDestinationFacilityId(
                                options.find((facility) => facility.id !== request?.facility.id)
                                  ?.id ??
                                  options[0]?.id ??
                                  '',
                              );
                              setDestinationReference('');
                              setActiveReservation(reservation);
                              setDialog('issue');
                            }}
                            busy={issue.isPending}
                          >
                            Create issuance
                          </Button>
                        ) : null}
                        {releasable ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setActiveReservation(reservation);
                              setDialog('resolve-reservation');
                            }}
                          >
                            Release
                          </Button>
                        ) : null}
                        {cancellable ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setActiveReservation(reservation);
                              setPendingIssuance(null);
                              setDialog('cancel-reservation');
                            }}
                          >
                            Cancel
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[32rem] text-left text-sm">
                        <caption className="sr-only">Units in this reservation</caption>
                        <thead>
                          <tr className="border-y border-line bg-canvas/40">
                            <th
                              scope="col"
                              className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                            >
                              Unit
                            </th>
                            <th
                              scope="col"
                              className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                            >
                              Group
                            </th>
                            <th
                              scope="col"
                              className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                            >
                              State
                            </th>
                            <th
                              scope="col"
                              className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                            >
                              Expires
                            </th>
                            <th
                              scope="col"
                              className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                            >
                              Active
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {reservation.items.map((item) => (
                            <tr key={item.id} className="border-b border-line last:border-b-0">
                              <td className="px-3 py-1.5">
                                <Link
                                  to={`/inventory/${item.unit.id}`}
                                  className="font-mono text-xs text-brand-800 underline-offset-2 hover:underline"
                                >
                                  {item.unit.publicCode}
                                </Link>
                              </td>
                              <td className="px-3 py-1.5">
                                {bloodGroupLabel(item.unit.bloodGroup)}
                              </td>
                              <td className="px-3 py-1.5 text-xs text-ink-muted">
                                {humanize(item.unit.state)}
                              </td>
                              <td className="px-3 py-1.5 text-xs text-ink-muted">
                                {formatDate(item.unit.expiresAt)}
                              </td>
                              <td className="px-3 py-1.5 text-xs text-ink-muted">
                                {item.isActive ? 'Yes' : 'No'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </CardBody>
      </Card>

      <Card className="mt-4">
        <CardHeader
          title="Issuances"
          description="Confirmed issuances consume reserved units and update fulfillment."
        />
        <CardBody padded={false}>
          {issuances.isPending ? <LoadingState /> : null}
          {issuances.isError ? (
            <ErrorState
              message={errorMessage(issuances.error)}
              onRetry={() => void issuances.refetch()}
            />
          ) : null}
          {issuances.data && issuances.data.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-semibold text-ink">No issuances</p>
              <p className="mt-1 text-sm text-ink-muted">
                Create an issuance from a confirmed reservation, then confirm it to issue the units.
              </p>
            </div>
          ) : null}
          {issuances.data && issuances.data.length > 0 ? (
            <ul className="divide-y divide-line">
              {issuances.data.map((issuance) => (
                <li
                  key={issuance.id}
                  className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-sm font-semibold text-ink">
                        {issuance.publicCode}
                      </p>
                      <StatusBadge
                        label={humanize(issuance.status)}
                        tone={issuanceTone(issuance.status)}
                      />
                      <Badge tone="neutral">{issuance.items.length} unit(s)</Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">
                      Created {formatDateTime(issuance.createdAt)}
                      {issuance.confirmedAt
                        ? ` - confirmed ${formatDateTime(issuance.confirmedAt)}`
                        : ''}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {issuance.items
                        .map((item) => item.unit.publicCode)
                        .slice(0, 6)
                        .join(', ')}
                      {issuance.items.length > 6 ? ` +${issuance.items.length - 6} more` : ''}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      Destination: {issuance.destinationFacility?.name ?? 'External pickup'}
                      {issuance.destinationReference ? ` - ${issuance.destinationReference}` : ''}
                    </p>
                    {issuance.handoffAt ? (
                      <p className="mt-1 text-xs text-ink-muted">
                        Handed off {formatDateTime(issuance.handoffAt)}
                      </p>
                    ) : null}
                    {issuance.receivedAt ? (
                      <p className="mt-1 text-xs text-ink-muted">
                        Received {formatDateTime(issuance.receivedAt)}
                        {issuance.receiptReference ? ` - ${issuance.receiptReference}` : ''}
                      </p>
                    ) : null}
                  </div>
                  {issuance.status === 'CREATED' && canIssue ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        onClick={() => issuanceAction.mutate({ action: 'confirm', issuance })}
                        busy={issuanceAction.isPending}
                      >
                        Confirm issuance
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setActiveReservation(null);
                          setReason('');
                          setPendingIssuance(issuance);
                          setDialog('cancel-reservation');
                        }}
                      >
                        Cancel issuance
                      </Button>
                    </div>
                  ) : null}
                  {issuance.status === 'CONFIRMED' &&
                  issuance.destinationFacilityId &&
                  canReceiveIssuance ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        onClick={() => receiptAction.mutate(issuance)}
                        busy={receiptAction.isPending}
                      >
                        Confirm receipt
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </CardBody>
      </Card>

      <p className="mt-4 text-sm">
        <Link to="/requests" className="font-medium text-brand-800 underline">
          Back to requests
        </Link>
      </p>

      <ConfirmDialog
        open={dialog === 'submit'}
        onClose={() => setDialog(null)}
        onConfirm={() => submit.mutate()}
        title="Submit this request for review?"
        description="Submitting locks the draft lines and places the request in the review queue."
        confirmLabel="Submit for review"
        busy={submit.isPending}
        error={submit.error ? errorMessage(submit.error) : null}
      />

      <ConfirmDialog
        open={dialog === 'approve'}
        onClose={() => setDialog(null)}
        onConfirm={() => approve.mutate()}
        title="Approve this request?"
        description="Approval allows eligible inventory to be reserved. The server validates the transition."
        confirmLabel="Approve request"
        busy={approve.isPending}
        error={approve.error ? errorMessage(approve.error) : null}
      />

      <Modal
        open={dialog === 'reject'}
        onClose={() => setDialog(null)}
        title="Reject request"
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
              Reject request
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

      <Modal
        open={dialog === 'cancel'}
        onClose={() => setDialog(null)}
        title="Cancel request"
        description="Cancellation is terminal for this request. A reason is optional but recommended."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>
              Keep request
            </Button>
            <Button
              variant="danger"
              onClick={() => cancel.mutate()}
              busy={cancel.isPending}
              loadingLabel="Cancelling..."
            >
              Cancel request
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

      <Modal
        open={dialog === 'edit'}
        onClose={() => setDialog(null)}
        title="Edit draft request"
        description="Draft metadata can be changed until the request is submitted. Lines stay unchanged."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => edit.mutate()} busy={edit.isPending} loadingLabel="Saving...">
              Save changes
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <SelectField
            label="Urgency"
            value={urgency}
            onChange={(event) => setUrgency(event.target.value as RequestUrgency)}
          >
            {URGENCIES.map((value) => (
              <option key={value} value={value}>
                {humanize(value)}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Required by"
            type="datetime-local"
            value={requiredByAt}
            onChange={(event) => setRequiredByAt(event.target.value)}
          />
          <TextField
            label="Patient reference code"
            maxLength={120}
            value={patientReferenceCode}
            onChange={(event) => setPatientReferenceCode(event.target.value)}
          />
          <TextareaField
            label="Operational notes"
            maxLength={2000}
            value={operationalNotes}
            onChange={(event) => setOperationalNotes(event.target.value)}
          />
          {edit.error ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {errorMessage(edit.error)}
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={dialog === 'issue'}
        onClose={() => {
          setDialog(null);
          setActiveReservation(null);
        }}
        title="Create issuance"
        description="Record the destination facility before units leave the available pool."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setDialog(null);
                setActiveReservation(null);
              }}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              onClick={() => activeReservation && issue.mutate(activeReservation)}
              disabled={!destinationFacilityId || facilities.isPending || facilities.isError}
              busy={issue.isPending}
              loadingLabel="Creating..."
            >
              Create issuance
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <SelectField
            label="Destination facility"
            value={destinationFacilityId}
            onChange={(event) => setDestinationFacilityId(event.target.value)}
            required
          >
            <option value="">Select a facility</option>
            {(facilities.data?.items ?? [])
              .filter((facility) => facility.id !== request?.facility.id)
              .map((facility) => (
                <option key={facility.id} value={facility.id}>
                  {facility.name}
                </option>
              ))}
          </SelectField>
          <TextField
            label="Pickup or carrier reference (optional)"
            value={destinationReference}
            onChange={(event) => setDestinationReference(event.target.value)}
            maxLength={200}
          />
          {facilities.isError ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              Destination facilities could not be loaded. Retry before creating an issuance.
            </p>
          ) : null}
          <Alert tone="warning">
            Confirmation records immutable ISSUED movements. Destination staff must confirm receipt
            separately; this action does not return units to available inventory.
          </Alert>
        </div>
      </Modal>

      <ConfirmDialog
        open={dialog === 'reserve'}
        onClose={() => setDialog(null)}
        onConfirm={() => reserve.mutate()}
        title="Reserve selected units?"
        description={`This holds ${selectedCount} unit(s) against the request. The server re-validates compatibility, state, and expiry.`}
        confirmLabel="Reserve units"
        busy={reserve.isPending}
        error={reserve.error ? errorMessage(reserve.error) : null}
      >
        <Alert tone="warning">
          Reservation does not issue or deliver components. An authorised person must confirm each
          issuance.
        </Alert>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'confirm-reservation'}
        onClose={() => {
          setDialog(null);
          setActiveReservation(null);
        }}
        onConfirm={() =>
          activeReservation &&
          reservationAction.mutate({ action: 'confirm', reservationId: activeReservation.id })
        }
        title="Confirm reservation?"
        description="Confirmation marks the reserved units as committed to this request and enables issuance."
        confirmLabel="Confirm reservation"
        busy={reservationAction.isPending}
        error={reservationAction.error ? errorMessage(reservationAction.error) : null}
      />

      <Modal
        open={dialog === 'resolve-reservation'}
        onClose={() => {
          setDialog(null);
          setActiveReservation(null);
          setReason('');
        }}
        title="Release reservation"
        description="Release returns the units to available inventory. Use a reason to support reconciliation."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setDialog(null);
                setActiveReservation(null);
                setReason('');
              }}
              disabled={reservationAction.isPending}
            >
              Keep reservation
            </Button>
            <Button
              onClick={() =>
                activeReservation &&
                reservationAction.mutate({ action: 'release', reservationId: activeReservation.id })
              }
              busy={reservationAction.isPending}
              loadingLabel="Releasing..."
            >
              Release units
            </Button>
          </>
        }
      >
        <TextareaField
          label="Release reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        {reservationAction.error ? (
          <p role="alert" className="mt-2 text-sm font-medium text-red-700">
            {errorMessage(reservationAction.error)}
          </p>
        ) : null}
      </Modal>

      <Modal
        open={dialog === 'cancel-reservation'}
        onClose={() => {
          setDialog(null);
          setActiveReservation(null);
          setPendingIssuance(null);
          setReason('');
        }}
        title={pendingIssuance ? 'Cancel issuance' : 'Cancel reservation'}
        description={
          pendingIssuance
            ? 'Cancelling an unconfirmed issuance releases its claim. This cannot be undone once confirmed.'
            : 'Cancelling releases the reservation claim. The record remains in history.'
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setDialog(null);
                setActiveReservation(null);
                setPendingIssuance(null);
                setReason('');
              }}
              disabled={busy}
            >
              Keep record
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (pendingIssuance) {
                  issuanceAction.mutate({ action: 'cancel', issuance: pendingIssuance });
                } else if (activeReservation) {
                  reservationAction.mutate({
                    action: 'cancel',
                    reservationId: activeReservation.id,
                  });
                }
              }}
              busy={reservationAction.isPending || issuanceAction.isPending}
              loadingLabel="Cancelling..."
            >
              {pendingIssuance ? 'Cancel issuance' : 'Cancel reservation'}
            </Button>
          </>
        }
      >
        <TextareaField
          label="Reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        {reservationAction.error || issuanceAction.error ? (
          <p role="alert" className="mt-2 text-sm font-medium text-red-700">
            {errorMessage(reservationAction.error ?? issuanceAction.error)}
          </p>
        ) : null}
      </Modal>
    </div>
  );
}

function LifecycleRow({
  label,
  value,
  done = false,
}: {
  label: string;
  value: string | null;
  done?: boolean;
}) {
  return (
    <li className="flex items-start justify-between gap-2">
      <span className={done || value ? 'font-medium text-ink' : 'text-ink-muted'}>{label}</span>
      <span className="text-right text-xs text-ink-muted">
        {value ? formatDateTime(value) : 'Not yet'}
      </span>
    </li>
  );
}

function MatchLineBlock({
  line,
  selected,
  onToggle,
}: {
  line: MatchLine;
  selected: string[];
  onToggle: (unitId: string) => void;
}) {
  const eligible = line.candidates.filter((candidate) => candidate.eligible);
  const ineligible = line.candidates.filter((candidate) => !candidate.eligible);

  return (
    <section
      aria-labelledby={`match-${line.requestLineId}`}
      className="rounded-panel border border-line"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <h3 id={`match-${line.requestLineId}`} className="text-sm font-semibold text-ink">
          {line.componentTypeCategory}{' '}
          {line.bloodGroupRequired ? `- ${bloodGroupLabel(line.bloodGroupRequired)}` : ''}
        </h3>
        <p className="text-xs text-ink-muted">
          Needed {line.quantityNeeded} - eligible {line.quantityEligible} - shortfall{' '}
          {line.shortfall}
        </p>
      </div>
      {eligible.length === 0 ? (
        <p className="px-3 py-4 text-sm text-ink-muted">
          No eligible units match this line under the active policy. Do not bypass compatibility or
          expiry rules.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {eligible.map((candidate) => {
            const checked = selected.includes(candidate.unitId);
            const disabled = !checked && selected.length >= line.quantityNeeded;
            return (
              <li key={candidate.unitId}>
                <label
                  className={[
                    'flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm',
                    disabled ? 'cursor-not-allowed opacity-60' : 'hover:bg-canvas/60',
                  ].join(' ')}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-5 rounded border-line accent-brand-700"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => onToggle(candidate.unitId)}
                    />
                    <span className="font-mono text-xs text-ink">{candidate.publicCode}</span>
                    <Badge tone="neutral">{bloodGroupLabel(candidate.bloodGroup)}</Badge>
                  </span>
                  <span className="text-xs text-ink-muted">
                    {candidate.effectiveState} - expires {formatDate(candidate.expiresAt)}
                    {candidate.fefoRank !== null ? ` - FEFO ${candidate.fefoRank}` : ''}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {ineligible.length > 0 ? (
        <details className="border-t border-line px-3 py-2 text-sm">
          <summary className="cursor-pointer text-xs font-medium text-ink-muted">
            {ineligible.length} ineligible candidate(s)
          </summary>
          <ul className="mt-2 space-y-1">
            {ineligible.slice(0, 20).map((candidate) => (
              <li key={candidate.unitId} className="text-xs text-ink-muted">
                <span className="font-mono">{candidate.publicCode}</span> -{' '}
                {candidate.exclusionReasons.length > 0
                  ? candidate.exclusionReasons.join(', ')
                  : 'Not eligible'}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

function reservationTone(
  status: ReservationView['status'],
): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'ACTIVE':
      return 'info';
    case 'CONFIRMED':
      return 'success';
    case 'CONVERTED_TO_ISSUANCE':
      return 'success';
    case 'EXPIRED':
      return 'warning';
    case 'RELEASED':
    case 'CANCELLED':
      return 'neutral';
    default:
      return 'neutral';
  }
}

function issuanceTone(
  status: IssuanceView['status'],
): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'CREATED':
      return 'info';
    case 'CONFIRMED':
      return 'success';
    case 'RECEIVED_BY_DESTINATION':
      return 'info';
    case 'CANCELLED':
      return 'neutral';
    default:
      return 'neutral';
  }
}
