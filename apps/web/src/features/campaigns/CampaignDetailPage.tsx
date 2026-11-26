import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader, StatCard } from '../../components/ui/Card';
import { ConfirmDialog, Modal } from '../../components/ui/Dialog';
import { TextField, TextareaField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { useToast } from '../../components/ui/useToast';
import { errorMessage, fieldErrorsFrom } from '../../lib/api/client';
import {
  cancelCampaign,
  cancelCampaignRegistration,
  checkInCampaignRegistration,
  getCampaign,
  getMyCampaignRegistration,
  listCampaignRegistrations,
  publishCampaign,
  registerForCampaign,
  updateCampaign,
} from '../../lib/api/campaigns';
import type { CampaignView, RegistrationView } from '../../lib/api/types';
import {
  campaignStatusToneValue,
  formatDateTime,
  humanize,
  toDateTimeInputValue,
} from '../../lib/format';
import { useAuth } from '../auth/useAuth';

type PendingAction = 'publish' | 'cancel' | 'complete' | 'cancel-registration' | null;

function hasActiveRegistration(registration: RegistrationView | null): boolean {
  return registration !== null && registration.status !== 'CANCELLED';
}

function canCancelRegistration(registration: RegistrationView | null): boolean {
  return registration !== null && registration.status === 'CONFIRMED';
}

export function CampaignDetailPage() {
  const { campaignId = '' } = useParams();
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction>(null);

  const campaign = useQuery({
    queryKey: ['campaigns', 'detail', campaignId],
    queryFn: () => getCampaign(campaignId),
    enabled: campaignId.length > 0,
  });

  const myRegistration = useQuery({
    queryKey: ['campaigns', 'registrations', 'me', campaignId],
    queryFn: () => getMyCampaignRegistration(campaignId),
    enabled: campaignId.length > 0 && campaign.isSuccess,
  });

  const canManageRegistrations = can('campaign.manage_registrations');
  const registrations = useQuery({
    queryKey: ['campaigns', 'registrations', campaignId],
    queryFn: () => listCampaignRegistrations(campaignId),
    enabled: campaignId.length > 0 && campaign.isSuccess && canManageRegistrations,
  });

  function invalidateCampaign() {
    void queryClient.invalidateQueries({ queryKey: ['campaigns', 'detail', campaignId] });
    void queryClient.invalidateQueries({ queryKey: ['campaigns', 'list'] });
    void queryClient.invalidateQueries({ queryKey: ['campaigns', 'registrations'] });
  }

  const register = useMutation({
    mutationFn: () => registerForCampaign(campaignId),
    onSuccess: () => {
      notify({ title: 'Registration confirmed', tone: 'success' });
      invalidateCampaign();
    },
    onError: (error) =>
      notify({ title: 'Registration failed', description: errorMessage(error), tone: 'error' }),
  });

  const cancelRegistration = useMutation({
    mutationFn: (registrationId: string) => cancelCampaignRegistration(campaignId, registrationId),
    onSuccess: () => {
      notify({ title: 'Registration cancelled', tone: 'success' });
      setPending(null);
      invalidateCampaign();
    },
    onError: (error) =>
      notify({
        title: 'Registration could not be cancelled',
        description: errorMessage(error),
        tone: 'error',
      }),
  });

  const checkIn = useMutation({
    mutationFn: (donorReference: string) => checkInCampaignRegistration(campaignId, donorReference),
    onSuccess: (result) => {
      notify({
        title: 'Donor checked in',
        description: `${result.donor.name} is now checked in for this drive.`,
        tone: 'success',
      });
      invalidateCampaign();
    },
    onError: (error) =>
      notify({
        title: 'Check-in failed',
        description: errorMessage(error),
        tone: 'error',
      }),
  });

  const transition = useMutation({
    mutationFn: async (action: Exclude<PendingAction, null | 'cancel-registration'>) => {
      if (action === 'publish') return publishCampaign(campaignId);
      if (action === 'cancel') return cancelCampaign(campaignId);
      return updateCampaign(campaignId, { status: 'COMPLETED' });
    },
    onSuccess: (_result, action) => {
      notify({
        title:
          action === 'publish'
            ? 'Campaign published'
            : action === 'cancel'
              ? 'Campaign cancelled'
              : 'Campaign marked complete',
        tone: 'success',
      });
      setPending(null);
      invalidateCampaign();
    },
    onError: (error) => {
      notify({ title: 'Campaign action failed', description: errorMessage(error), tone: 'error' });
      setPending(null);
    },
  });

  if (campaign.isPending) {
    return <LoadingState label="Loading campaign..." />;
  }

  if (campaign.isError || !campaign.data) {
    return (
      <div>
        <PageHeader
          title="Campaign"
          breadcrumbs={[{ label: 'Campaigns', to: '/campaigns' }, { label: 'Not found' }]}
        />
        <ErrorState
          title="Campaign could not be loaded"
          message={campaign.isError ? errorMessage(campaign.error) : 'The campaign was not found.'}
          onRetry={() => void campaign.refetch()}
        />
      </div>
    );
  }

  const data = campaign.data;
  const registered = hasActiveRegistration(myRegistration.data ?? null);
  const cancellable = canCancelRegistration(myRegistration.data ?? null);
  const capacityReached = data.capacity !== null && data.registrationCount >= data.capacity;
  const windowClosed = new Date(data.endsAt).getTime() <= Date.now();
  const canRegister =
    data.status === 'PUBLISHED' && !windowClosed && !capacityReached && !registered;
  const canCheckInDonors =
    can('campaign.manage_registrations') &&
    can('donation.update') &&
    data.status === 'PUBLISHED' &&
    !windowClosed;
  const canEdit =
    can('campaign.update') && (data.status === 'DRAFT' || data.status === 'PUBLISHED');
  const canPublish = can('campaign.publish') && data.status === 'DRAFT';
  const canComplete = can('campaign.update') && data.status === 'PUBLISHED';
  const canCancelCampaign =
    can('campaign.cancel') && (data.status === 'DRAFT' || data.status === 'PUBLISHED');

  return (
    <div>
      <PageHeader
        title={data.name}
        description={
          <span>
            {data.facility.name} ({data.facility.code})
          </span>
        }
        breadcrumbs={[{ label: 'Campaigns', to: '/campaigns' }, { label: data.name }]}
        actions={
          <>
            {canEdit ? (
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                Edit details
              </Button>
            ) : null}
            {canPublish ? <Button onClick={() => setPending('publish')}>Publish</Button> : null}
            {canComplete ? (
              <Button variant="secondary" onClick={() => setPending('complete')}>
                Mark complete
              </Button>
            ) : null}
            {canCancelCampaign ? (
              <Button variant="danger" onClick={() => setPending('cancel')}>
                Cancel campaign
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader
            title="Campaign details"
            actions={
              <StatusBadge
                label={humanize(data.status)}
                tone={campaignStatusToneValue(data.status)}
              />
            }
          />
          <CardBody className="space-y-4">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Starts
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{formatDateTime(data.startsAt)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Ends
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{formatDateTime(data.endsAt)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Location
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{data.location ?? 'Not specified'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Target units
                </dt>
                <dd className="mt-0.5 text-sm text-ink">
                  {data.targetUnits === null ? 'Not set' : data.targetUnits}
                </dd>
              </div>
            </dl>
            {data.description ? (
              <div className="rounded-control border border-line bg-canvas/50 p-3 text-sm text-ink">
                {data.description}
              </div>
            ) : null}
            {data.status === 'DRAFT' ? (
              <Alert tone="info" title="Draft campaign">
                Donors cannot see or register for this campaign until it is published.
              </Alert>
            ) : null}
            {windowClosed && data.status === 'PUBLISHED' ? (
              <Alert tone="warning" title="Registration window closed">
                The scheduled end has passed. Mark the campaign complete once operations wrap up.
              </Alert>
            ) : null}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Registrations" level={3} />
            <CardBody className="space-y-3">
              <p className="text-3xl font-semibold tracking-tight text-ink">
                {data.registrationCount}
              </p>
              <p className="text-sm text-ink-muted">
                {data.capacity === null
                  ? 'No capacity limit is configured.'
                  : `${data.capacity} places configured. ${Math.max(data.capacity - data.registrationCount, 0)} remaining.`}
              </p>
              {data.capacity !== null && data.capacity > 0 ? (
                <div
                  role="progressbar"
                  aria-label="Registration capacity used"
                  aria-valuemin={0}
                  aria-valuemax={data.capacity}
                  aria-valuenow={Math.min(data.registrationCount, data.capacity)}
                  className="h-2 w-full overflow-hidden rounded-full bg-canvas"
                >
                  <div
                    className="h-full bg-brand-600"
                    style={{
                      width: `${Math.min((data.registrationCount / data.capacity) * 100, 100)}%`,
                    }}
                  />
                </div>
              ) : null}
              {myRegistration.isPending ? (
                <p className="text-sm text-ink-muted">Checking your registration...</p>
              ) : null}
              {myRegistration.isError ? (
                <Alert tone="warning" title="Registration status unavailable">
                  {errorMessage(myRegistration.error)}
                </Alert>
              ) : null}
              {myRegistration.data ? (
                <div className="rounded-control border border-line p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-ink">Your registration</span>
                    <Badge
                      tone={myRegistration.data.status === 'CANCELLED' ? 'neutral' : 'success'}
                    >
                      {humanize(myRegistration.data.status)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    Booked {formatDateTime(myRegistration.data.createdAt)}
                  </p>
                </div>
              ) : null}
              {canRegister ? (
                <Button
                  busy={register.isPending}
                  loadingLabel="Registering..."
                  onClick={() => register.mutate()}
                >
                  Register for this drive
                </Button>
              ) : null}
              {cancellable ? (
                <Button
                  variant="secondary"
                  onClick={() => setPending('cancel-registration')}
                  disabled={cancelRegistration.isPending}
                >
                  Cancel my registration
                </Button>
              ) : null}
              {data.status === 'PUBLISHED' && capacityReached ? (
                <Alert tone="warning" title="Campaign full">
                  All registration places are taken. Contact the organising facility if you need to
                  attend.
                </Alert>
              ) : null}
              {data.status === 'PUBLISHED' && windowClosed && !capacityReached ? (
                <p className="text-sm text-ink-muted">
                  Registration is closed because the drive window has ended.
                </p>
              ) : null}
            </CardBody>
          </Card>

          <dl className="grid grid-cols-2 gap-3">
            <StatCard label="Capacity" value={data.capacity ?? 'None'} />
            <StatCard label="Target units" value={data.targetUnits ?? 'Not set'} />
          </dl>
        </div>
      </div>

      {canManageRegistrations ? (
        <Card className="mt-4">
          <CardHeader
            title="Registered donors"
            description="Staff view of confirmed, checked-in, and cancelled registrations."
            actions={<Badge tone="neutral">{registrations.data?.length ?? 0}</Badge>}
          />
          <CardBody padded={false}>
            {registrations.isPending ? <LoadingState label="Loading registrations..." /> : null}
            {registrations.isError ? (
              <ErrorState
                title="Registrations could not be loaded"
                message={errorMessage(registrations.error)}
                onRetry={() => void registrations.refetch()}
              />
            ) : null}
            {registrations.data && registrations.data.length === 0 ? (
              <p className="px-4 py-6 text-sm text-ink-muted">No donors have registered yet.</p>
            ) : null}
            {registrations.data && registrations.data.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
                  <caption className="sr-only">Campaign registrations</caption>
                  <thead>
                    <tr className="border-b border-line bg-canvas/60">
                      <th scope="col" className="px-4 py-2 font-semibold text-ink">
                        Donor
                      </th>
                      <th scope="col" className="px-4 py-2 font-semibold text-ink">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-2 font-semibold text-ink">
                        Registered
                      </th>
                      <th scope="col" className="px-4 py-2 font-semibold text-ink">
                        Checked in
                      </th>
                      {canCheckInDonors ? (
                        <th scope="col" className="px-4 py-2 font-semibold text-ink">
                          Action
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {registrations.data.map((registration) => (
                      <tr key={registration.id}>
                        <td className="px-4 py-2">
                          <p className="font-medium text-ink">{registration.donor.name}</p>
                          <p className="text-xs text-ink-muted">{registration.donor.publicCode}</p>
                        </td>
                        <td className="px-4 py-2">
                          <Badge
                            tone={
                              registration.status === 'CANCELLED'
                                ? 'neutral'
                                : registration.status === 'CHECKED_IN'
                                  ? 'info'
                                  : 'success'
                            }
                          >
                            {humanize(registration.status)}
                          </Badge>
                        </td>
                        <td className="px-4 py-2 text-xs text-ink-muted">
                          {formatDateTime(registration.createdAt)}
                        </td>
                        <td className="px-4 py-2 text-xs text-ink-muted">
                          {registration.checkedInAt
                            ? formatDateTime(registration.checkedInAt)
                            : '—'}
                        </td>
                        {canCheckInDonors ? (
                          <td className="px-4 py-2">
                            {registration.status === 'CONFIRMED' ? (
                              <Button
                                size="sm"
                                aria-label={`Check in ${registration.donor.name}`}
                                onClick={() => checkIn.mutate(registration.donor.publicCode)}
                                busy={checkIn.isPending}
                                loadingLabel="Checking in..."
                              >
                                Check in
                              </Button>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      <EditCampaignDialog
        key={data.updatedAt}
        open={editOpen}
        campaign={data}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          notify({ title: 'Campaign updated', tone: 'success' });
          invalidateCampaign();
        }}
      />

      <ConfirmDialog
        open={pending === 'publish'}
        onClose={() => setPending(null)}
        onConfirm={() => transition.mutate('publish')}
        title="Publish this campaign?"
        description="Publishing makes the campaign visible to donors and opens self-service registration until capacity or the end time is reached."
        confirmLabel="Publish campaign"
        busy={transition.isPending}
      />

      <ConfirmDialog
        open={pending === 'complete'}
        onClose={() => setPending(null)}
        onConfirm={() => transition.mutate('complete')}
        title="Mark campaign complete?"
        description="Completed campaigns are closed to new registrations. This cannot be undone."
        confirmLabel="Mark complete"
        busy={transition.isPending}
      />

      <ConfirmDialog
        open={pending === 'cancel'}
        onClose={() => setPending(null)}
        onConfirm={() => transition.mutate('cancel')}
        title="Cancel this campaign?"
        description="Cancelling closes the campaign and prevents further registrations. Existing registrations remain on record."
        confirmLabel="Cancel campaign"
        tone="danger"
        busy={transition.isPending}
      />

      <ConfirmDialog
        open={pending === 'cancel-registration'}
        onClose={() => setPending(null)}
        onConfirm={() => {
          if (myRegistration.data) cancelRegistration.mutate(myRegistration.data.id);
        }}
        title="Cancel your registration?"
        description="You can register again later while places remain and the registration window is open."
        confirmLabel="Cancel registration"
        tone="danger"
        busy={cancelRegistration.isPending}
      />

      <Link
        to="/campaigns"
        className="mt-4 inline-flex text-sm font-medium text-brand-800 underline"
      >
        Back to campaigns
      </Link>
    </div>
  );
}

function EditCampaignDialog({
  open,
  campaign,
  onClose,
  onSaved,
}: {
  open: boolean;
  campaign: CampaignView;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(campaign.name);
  const [description, setDescription] = useState(campaign.description ?? '');
  const [location, setLocation] = useState(campaign.location ?? '');
  const [startsAt, setStartsAt] = useState(toDateTimeInputValue(campaign.startsAt));
  const [endsAt, setEndsAt] = useState(toDateTimeInputValue(campaign.endsAt));
  const [targetUnits, setTargetUnits] = useState(String(campaign.targetUnits ?? ''));
  const [capacity, setCapacity] = useState(String(campaign.capacity ?? ''));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const update = useMutation({
    mutationFn: () =>
      updateCampaign(campaign.id, {
        name: name.trim(),
        description: description.trim(),
        location: location.trim(),
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
        ...(targetUnits ? { targetUnits: Number(targetUnits) } : {}),
        ...(capacity ? { capacity: Number(capacity) } : {}),
      }),
    onSuccess: () => {
      setErrors({});
      onSaved();
    },
    onError: (error) => {
      const fieldErrors = fieldErrorsFrom(error);
      setErrors(Object.keys(fieldErrors).length > 0 ? fieldErrors : { _form: errorMessage(error) });
    },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'A campaign name is required.';
    if (!startsAt) next.startsAt = 'Choose a start date and time.';
    if (!endsAt) next.endsAt = 'Choose an end date and time.';
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      next.endsAt = 'The campaign must end after it starts.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    update.mutate();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit campaign"
      description="Changes apply immediately. Status changes are handled separately to keep the audit trail clear."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={update.isPending}>
            Close
          </Button>
          <Button
            type="submit"
            form={`edit-campaign-${campaign.id}`}
            busy={update.isPending}
            loadingLabel="Saving..."
          >
            Save changes
          </Button>
        </>
      }
    >
      <form
        id={`edit-campaign-${campaign.id}`}
        onSubmit={onSubmit}
        noValidate
        className="space-y-4"
      >
        {errors._form ? (
          <Alert tone="danger" title="Campaign could not be updated">
            {errors._form}
          </Alert>
        ) : null}
        <TextField
          label="Campaign name"
          required
          maxLength={120}
          value={name}
          error={errors.name}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Starts"
            type="datetime-local"
            required
            value={startsAt}
            error={errors.startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
          />
          <TextField
            label="Ends"
            type="datetime-local"
            required
            value={endsAt}
            error={errors.endsAt}
            onChange={(event) => setEndsAt(event.target.value)}
          />
        </div>
        <TextField
          label="Location"
          maxLength={200}
          value={location}
          error={errors.location}
          onChange={(event) => setLocation(event.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Target units"
            type="number"
            min={0}
            max={100000}
            inputMode="numeric"
            value={targetUnits}
            error={errors.targetUnits}
            hint="Leave blank to clear the target."
            onChange={(event) => setTargetUnits(event.target.value)}
          />
          <TextField
            label="Donor capacity"
            type="number"
            min={1}
            max={100000}
            inputMode="numeric"
            value={capacity}
            error={errors.capacity}
            hint="Leave blank to remove the capacity limit."
            onChange={(event) => setCapacity(event.target.value)}
          />
        </div>
        <TextareaField
          label="Description"
          maxLength={2000}
          value={description}
          error={errors.description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </form>
    </Modal>
  );
}
