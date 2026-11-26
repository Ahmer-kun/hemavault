import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader, StatCard } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Dialog';
import { SelectField, TextField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { useToast } from '../../components/ui/useToast';
import { errorMessage } from '../../lib/api/client';
import { getMyDonorProfile, listMyDonations, updateMyDonorProfile } from '../../lib/api/donors';
import type { DonorDonationView } from '../../lib/api/types';
import {
  BLOOD_GROUPS,
  bloodGroupLabel,
  donationStateTone,
  formatDate,
  formatDateTime,
  humanize,
  toDateInputValue,
} from '../../lib/format';

const PAGE_SIZE = 10;

export function MyDonorPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [offset, setOffset] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');

  const profile = useQuery({
    queryKey: ['donors', 'me'],
    queryFn: getMyDonorProfile,
  });

  const donations = useQuery({
    queryKey: ['donors', 'me', 'donations', offset],
    queryFn: () => listMyDonations({ limit: PAGE_SIZE, offset }),
  });

  useEffect(() => {
    if (!profile.data) return;
    setName(profile.data.name);
    setDateOfBirth(toDateInputValue(profile.data.dateOfBirth));
    setBloodGroup(profile.data.bloodGroup ?? '');
  }, [profile.data]);

  const save = useMutation({
    mutationFn: () =>
      updateMyDonorProfile({
        name: name.trim(),
        dateOfBirth: dateOfBirth ? new Date(`${dateOfBirth}T00:00:00Z`).toISOString() : null,
        bloodGroup: bloodGroup || null,
      }),
    onSuccess: () => {
      notify({ title: 'Your donor profile was updated', tone: 'success' });
      setEditOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['donors', 'me'] });
    },
  });

  if (profile.isPending) return <LoadingState label="Loading your donor profile..." />;
  if (profile.isError) {
    return (
      <ErrorState
        title="Your donor profile could not be loaded"
        message={errorMessage(profile.error)}
        onRetry={() => void profile.refetch()}
      />
    );
  }
  if (!profile.data) return null;

  const donor = profile.data;
  const completed = donations.data?.items.filter((item) => item.state === 'RELEASED').length ?? 0;
  const upcoming =
    donations.data?.items.filter((item) => ['SCHEDULED', 'CHECKED_IN'].includes(item.state))
      .length ?? 0;
  const nameInvalid = name.trim().length === 0 || name.trim().length > 200;

  return (
    <div>
      <PageHeader
        title="My donations"
        description="Your donor profile and donation history. Staff at the donating facility manage clinical records."
        actions={
          <Button variant="secondary" onClick={() => setEditOpen(true)}>
            Edit my profile
          </Button>
        }
      />

      <dl className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Blood group" value={bloodGroupLabel(donor.bloodGroup)} />
        <StatCard label="Donation records" value={donations.data?.total ?? 0} />
        <StatCard label="Released donations" value={completed} tone="success" />
        <StatCard
          label="Upcoming visits"
          value={upcoming}
          tone={upcoming > 0 ? 'info' : 'neutral'}
        />
      </dl>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title="Donor profile" />
          <CardBody>
            <dl className="space-y-4">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Donor code
                </dt>
                <dd className="mt-1 font-mono text-sm text-ink">{donor.publicCode}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">Name</dt>
                <dd className="mt-1 text-sm text-ink">{donor.name}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Date of birth
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDate(donor.dateOfBirth)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Blood group
                </dt>
                <dd className="mt-1">
                  {donor.bloodGroup ? (
                    <Badge tone="neutral">{bloodGroupLabel(donor.bloodGroup)}</Badge>
                  ) : (
                    <span className="text-sm text-ink-muted">Not recorded</span>
                  )}
                </dd>
              </div>
            </dl>
            <div className="mt-4">
              <Alert tone="info" title="Clinical records stay with staff">
                Deferrals and screening decisions are managed by authorised facility staff. Contact
                the donating facility if you have questions about your eligibility.
              </Alert>
            </div>
          </CardBody>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader
            title="Donation history"
            description="Visits at facilities where your record is linked."
            actions={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void donations.refetch()}
                busy={donations.isFetching}
                loadingLabel="Refreshing..."
              >
                Refresh
              </Button>
            }
          />
          <CardBody padded={false}>
            {donations.isPending ? <LoadingState /> : null}
            {donations.isError ? (
              <ErrorState
                message={errorMessage(donations.error)}
                onRetry={() => void donations.refetch()}
              />
            ) : null}
            {donations.data && donations.data.items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-semibold text-ink">No donations recorded yet</p>
                <p className="mt-1 text-sm text-ink-muted">
                  Browse donation campaigns to book your first visit.
                </p>
                <Link
                  to="/campaigns"
                  className="mt-3 inline-flex min-h-11 items-center rounded-control bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-800"
                >
                  Browse campaigns
                </Link>
              </div>
            ) : null}
            {donations.data && donations.data.items.length > 0 ? (
              <>
                <DonationList items={donations.data.items} />
                {donations.data.total > PAGE_SIZE ? (
                  <Pagination
                    label="My donation pagination"
                    total={donations.data.total}
                    limit={PAGE_SIZE}
                    offset={offset}
                    onChange={setOffset}
                  />
                ) : null}
              </>
            ) : null}
          </CardBody>
        </Card>
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit my donor profile"
        description="You can update your name, date of birth, and blood group. Facility staff validate clinical records."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditOpen(false)}
              disabled={save.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={() => save.mutate()}
              busy={save.isPending}
              loadingLabel="Saving..."
              disabled={nameInvalid}
            >
              Save profile
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <TextField
            label="Name"
            required
            value={name}
            error={name.length > 0 && nameInvalid ? 'Enter a name of 1-200 characters.' : undefined}
            onChange={(event) => setName(event.target.value)}
          />
          <TextField
            label="Date of birth"
            type="date"
            value={dateOfBirth}
            onChange={(event) => setDateOfBirth(event.target.value)}
          />
          <SelectField
            label="Blood group"
            value={bloodGroup}
            onChange={(event) => setBloodGroup(event.target.value)}
          >
            <option value="">Not recorded</option>
            {BLOOD_GROUPS.map((group) => (
              <option key={group} value={group}>
                {bloodGroupLabel(group)}
              </option>
            ))}
          </SelectField>
          {save.error ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {errorMessage(save.error)}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}

function DonationList({ items }: { items: DonorDonationView[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((donation) => (
        <li
          key={donation.id}
          className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">{donation.publicCode}</p>
            <p className="mt-0.5 text-xs text-ink-muted">
              {formatDateTime(donation.scheduledFor)}
              {donation.facility ? ` - ${donation.facility.name}` : ''}
              {donation.campaignName ? ` - ${donation.campaignName}` : ''}
            </p>
            {donation.volumeMl ? (
              <p className="mt-0.5 text-xs text-ink-muted">{donation.volumeMl} mL collected</p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {donation.bloodGroup ? (
              <Badge tone="neutral">{bloodGroupLabel(donation.bloodGroup)}</Badge>
            ) : null}
            <StatusBadge
              label={humanize(donation.state)}
              tone={donationStateTone(donation.state)}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
