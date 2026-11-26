import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Dialog';
import { SelectField, TextField, TextareaField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { useToast } from '../../components/ui/useToast';
import { errorMessage, fieldErrorsFrom } from '../../lib/api/client';
import { createCampaign, listCampaigns } from '../../lib/api/campaigns';
import type { CampaignView } from '../../lib/api/types';
import { campaignStatusToneValue, formatDateTime, humanize } from '../../lib/format';
import { useAuth } from '../auth/useAuth';
import { facilityLabel, useFacilityOptions } from '../shared/useFacilityOptions';

const PAGE_SIZE = 20;

function defaultStart(): string {
  const date = new Date(Date.now() + 7 * 86_400_000);
  date.setHours(9, 0, 0, 0);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function defaultEnd(): string {
  const date = new Date(Date.now() + 7 * 86_400_000);
  date.setHours(16, 0, 0, 0);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function CampaignsPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [offset, setOffset] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);

  const query = useQuery({
    queryKey: ['campaigns', 'list', offset],
    queryFn: () => listCampaigns({ limit: PAGE_SIZE, offset }),
  });

  return (
    <div>
      <PageHeader
        title="Donation campaigns"
        description="Blood drives and donor engagement events. Published campaigns accept self-service donor registrations, subject to capacity and deferral checks."
        actions={
          can('campaign.create') ? (
            <Button onClick={() => setCreateOpen(true)}>New campaign</Button>
          ) : null
        }
      />

      <Card>
        <CardBody padded={false}>
          {query.isPending ? <LoadingState label="Loading campaigns..." /> : null}
          {query.isError ? (
            <ErrorState
              title="Campaigns could not be loaded"
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : null}
          {query.data ? (
            <DataTable<CampaignView>
              caption="Donation campaigns"
              columns={[
                {
                  header: 'Campaign',
                  cell: (campaign) => (
                    <div>
                      <Link
                        to={`/campaigns/${campaign.id}`}
                        className="font-medium text-brand-800 underline-offset-2 hover:underline"
                      >
                        {campaign.name}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        {campaign.facility.name} ({campaign.facility.code})
                      </p>
                    </div>
                  ),
                },
                {
                  header: 'Window',
                  cell: (campaign) => (
                    <div className="text-xs text-ink">
                      <p>{formatDateTime(campaign.startsAt)}</p>
                      <p className="text-ink-muted">to {formatDateTime(campaign.endsAt)}</p>
                    </div>
                  ),
                },
                {
                  header: 'Registrations',
                  cell: (campaign) => (
                    <div className="text-xs text-ink">
                      <p className="font-medium">{campaign.registrationCount}</p>
                      <p className="text-ink-muted">
                        {campaign.capacity === null
                          ? 'No capacity limit'
                          : `of ${campaign.capacity} places`}
                      </p>
                    </div>
                  ),
                },
                {
                  header: 'Target units',
                  cell: (campaign) =>
                    campaign.targetUnits === null ? (
                      <span className="text-xs text-ink-muted">Not set</span>
                    ) : (
                      <span className="text-xs text-ink">{campaign.targetUnits}</span>
                    ),
                },
                {
                  header: 'Status',
                  cell: (campaign) => (
                    <StatusBadge
                      label={humanize(campaign.status)}
                      tone={campaignStatusToneValue(campaign.status)}
                    />
                  ),
                },
              ]}
              rows={query.data.items}
              getRowKey={(campaign) => campaign.id}
              emptyTitle="No campaigns found"
              emptyDescription={
                can('campaign.create')
                  ? 'Create a campaign to organise a blood drive. It stays in draft until you publish it.'
                  : 'Published blood drives will appear here when your facility schedules one.'
              }
              emptyAction={
                can('campaign.create') ? (
                  <Button onClick={() => setCreateOpen(true)}>Create campaign</Button>
                ) : null
              }
              footer={
                query.data.total > 0 ? (
                  <Pagination
                    label="Campaign pagination"
                    total={query.data.total}
                    limit={PAGE_SIZE}
                    offset={offset}
                    onChange={setOffset}
                  />
                ) : null
              }
            />
          ) : null}
        </CardBody>
      </Card>

      <CreateCampaignDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(campaign) => {
          setCreateOpen(false);
          notify({ title: 'Campaign created', description: campaign.name, tone: 'success' });
          void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
        }}
      />
    </div>
  );
}

export function CreateCampaignDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (campaign: CampaignView) => void;
}) {
  const facilities = useFacilityOptions();
  const [facilityId, setFacilityId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [startsAt, setStartsAt] = useState(defaultStart);
  const [endsAt, setEndsAt] = useState(defaultEnd);
  const [targetUnits, setTargetUnits] = useState('');
  const [capacity, setCapacity] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const create = useMutation({
    mutationFn: () =>
      createCampaign({
        facilityId,
        name: name.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(location.trim() ? { location: location.trim() } : {}),
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
        ...(targetUnits ? { targetUnits: Number(targetUnits) } : {}),
        ...(capacity ? { capacity: Number(capacity) } : {}),
      }),
    onSuccess: (campaign) => {
      setFacilityId('');
      setName('');
      setDescription('');
      setLocation('');
      setTargetUnits('');
      setCapacity('');
      setErrors({});
      onCreated(campaign);
    },
    onError: (error) => {
      const fieldErrors = fieldErrorsFrom(error);
      setErrors(Object.keys(fieldErrors).length > 0 ? fieldErrors : { _form: errorMessage(error) });
    },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!facilityId) next.facilityId = 'Choose the facility hosting the drive.';
    if (!name.trim()) next.name = 'A campaign name is required.';
    if (!startsAt) next.startsAt = 'Choose a start date and time.';
    if (!endsAt) next.endsAt = 'Choose an end date and time.';
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      next.endsAt = 'The campaign must end after it starts.';
    }
    if (targetUnits && !(Number(targetUnits) >= 1))
      next.targetUnits = 'Enter a whole number of units.';
    if (capacity && !(Number(capacity) >= 1)) next.capacity = 'Enter a whole number of places.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    create.mutate();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create campaign"
      description="Campaigns are created in draft. Publish when the schedule and capacity are confirmed."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-campaign-form"
            busy={create.isPending}
            loadingLabel="Creating..."
          >
            Create campaign
          </Button>
        </>
      }
    >
      <form id="create-campaign-form" onSubmit={onSubmit} noValidate className="space-y-4">
        {errors._form ? (
          <Alert tone="danger" title="Campaign could not be created">
            {errors._form}
          </Alert>
        ) : null}
        {facilities.isError ? (
          <Alert tone="danger" title="Facilities unavailable">
            The facility list could not be loaded. Try again shortly.
          </Alert>
        ) : null}
        <SelectField
          label="Facility"
          required
          value={facilityId}
          onChange={(event) => setFacilityId(event.target.value)}
          error={errors.facilityId}
          hint="You can only create campaigns for facilities where your role permits it."
        >
          <option value="">
            {facilities.isLoading ? 'Loading facilities...' : 'Select a facility'}
          </option>
          {facilities.options.map((option) => (
            <option key={option.id} value={option.id}>
              {facilityLabel(option)}
            </option>
          ))}
        </SelectField>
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
          hint="Optional. A hall, mobile unit stop, or address."
          onChange={(event) => setLocation(event.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Target units"
            type="number"
            min={1}
            max={100000}
            inputMode="numeric"
            value={targetUnits}
            error={errors.targetUnits}
            hint="Optional operational goal."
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
            hint="Optional. Limits confirmed registrations."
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
        <p className="text-xs text-ink-muted">
          Need to review the draft first? Create it now and open the campaign after saving.
        </p>
      </form>
    </Modal>
  );
}
