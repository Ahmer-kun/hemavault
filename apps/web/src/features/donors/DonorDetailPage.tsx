import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Dialog';
import { SelectField, TextField, TextareaField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { Tabs, TabPanel } from '../../components/ui/Tabs';
import { useToast } from '../../components/ui/useToast';
import { errorMessage } from '../../lib/api/client';
import {
  createDeferral,
  getDonor,
  listDonorDeferrals,
  listDonorDonations,
  resolveDeferral,
  updateDonor,
} from '../../lib/api/donors';
import type { DeferralView, DonorDonationView } from '../../lib/api/types';
import {
  BLOOD_GROUPS,
  bloodGroupLabel,
  donationStateTone,
  formatDate,
  formatDateTime,
  humanize,
  toDateInputValue,
} from '../../lib/format';
import { useAuth } from '../auth/useAuth';
import { Can } from '../auth/guards';

const DONATION_PAGE_SIZE = 10;

export function DonorDetailPage() {
  const { donorId = '' } = useParams();
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [tab, setTab] = useState('donations');
  const [donationOffset, setDonationOffset] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [deferralOpen, setDeferralOpen] = useState(false);
  const [resolving, setResolving] = useState<DeferralView | null>(null);
  const [name, setName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [reasonCode, setReasonCode] = useState('');
  const [reasonNote, setReasonNote] = useState('');
  const [deferralExpiry, setDeferralExpiry] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');

  const donor = useQuery({
    queryKey: ['donors', 'detail', donorId],
    queryFn: () => getDonor(donorId),
    enabled: donorId.length > 0,
  });

  useEffect(() => {
    if (!donor.data) return;
    setName(donor.data.name);
    setDateOfBirth(toDateInputValue(donor.data.dateOfBirth));
    setBloodGroup(donor.data.bloodGroup ?? '');
  }, [donor.data]);

  const donations = useQuery({
    queryKey: ['donors', 'detail', donorId, 'donations', donationOffset],
    queryFn: () =>
      listDonorDonations(donorId, { limit: DONATION_PAGE_SIZE, offset: donationOffset }),
    enabled: donorId.length > 0 && can('donation.read'),
  });

  const deferrals = useQuery({
    queryKey: ['donors', 'detail', donorId, 'deferrals'],
    queryFn: () => listDonorDeferrals(donorId),
    enabled: donorId.length > 0,
  });

  function invalidateDonor() {
    void queryClient.invalidateQueries({ queryKey: ['donors'] });
  }

  const saveProfile = useMutation({
    mutationFn: () =>
      updateDonor(donorId, {
        name: name.trim(),
        dateOfBirth: dateOfBirth ? new Date(`${dateOfBirth}T00:00:00Z`).toISOString() : null,
        bloodGroup: bloodGroup || null,
      }),
    onSuccess: () => {
      notify({ title: 'Donor profile updated', tone: 'success' });
      setEditOpen(false);
      invalidateDonor();
    },
  });

  const addDeferral = useMutation({
    mutationFn: () =>
      createDeferral(donorId, {
        reasonCode: reasonCode.trim().toUpperCase(),
        reasonNote: reasonNote.trim() || undefined,
        expiresAt: deferralExpiry
          ? new Date(`${deferralExpiry}T00:00:00Z`).toISOString()
          : undefined,
      }),
    onSuccess: () => {
      notify({ title: 'Deferral recorded', tone: 'success' });
      setDeferralOpen(false);
      setReasonCode('');
      setReasonNote('');
      setDeferralExpiry('');
      invalidateDonor();
    },
  });

  const resolve = useMutation({
    mutationFn: () =>
      resolveDeferral(donorId, resolving?.id ?? '', resolutionNote.trim() || undefined),
    onSuccess: () => {
      notify({ title: 'Deferral resolved', tone: 'success' });
      setResolving(null);
      setResolutionNote('');
      invalidateDonor();
    },
  });

  if (donor.isPending) return <LoadingState label="Loading donor..." />;
  if (donor.isError) {
    return (
      <ErrorState
        title="Donor could not be loaded"
        message={errorMessage(donor.error)}
        onRetry={() => void donor.refetch()}
      />
    );
  }
  if (!donor.data) return null;

  const profile = donor.data;
  const nameInvalid = name.trim().length === 0 || name.trim().length > 200;
  const deferralCodeInvalid = !/^[A-Z0-9_-]{2,40}$/i.test(reasonCode.trim());

  return (
    <div>
      <PageHeader
        title={profile.name}
        description={`Donor ${profile.publicCode} - registered ${formatDate(profile.createdAt)}`}
        breadcrumbs={[{ label: 'Donors', to: '/donors' }, { label: profile.name }]}
        actions={
          <Can permission="donor.update">
            <Button variant="secondary" onClick={() => setEditOpen(true)}>
              Edit profile
            </Button>
          </Can>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-1">
          <CardHeader title="Profile" />
          <CardBody>
            <dl className="space-y-4">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Blood group
                </dt>
                <dd className="mt-1">
                  {profile.bloodGroup ? (
                    <Badge tone="neutral">{bloodGroupLabel(profile.bloodGroup)}</Badge>
                  ) : (
                    <span className="text-sm text-ink-muted">Not recorded</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Date of birth
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDate(profile.dateOfBirth)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Donor code
                </dt>
                <dd className="mt-1 font-mono text-sm text-ink">{profile.publicCode}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Last updated
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDateTime(profile.updatedAt)}</dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <div className="xl:col-span-2">
          <Card>
            <Tabs
              label="Donor record sections"
              idPrefix="donor-detail"
              activeId={tab}
              onChange={setTab}
              items={[
                { id: 'donations', label: 'Donation history' },
                { id: 'deferrals', label: 'Deferrals' },
              ]}
            />
            <TabPanel id="donations" activeId={tab} idPrefix="donor-detail">
              <CardBody padded={false}>
                {!can('donation.read') ? (
                  <div className="p-4">
                    <Alert tone="info">
                      You do not have permission to view donation history for this donor.
                    </Alert>
                  </div>
                ) : null}
                {donations.isPending && can('donation.read') ? <LoadingState /> : null}
                {donations.isError && can('donation.read') ? (
                  <ErrorState
                    message={errorMessage(donations.error)}
                    onRetry={() => void donations.refetch()}
                  />
                ) : null}
                {donations.data ? (
                  <>
                    <DonationHistory items={donations.data.items} />
                    {donations.data.total > DONATION_PAGE_SIZE ? (
                      <Pagination
                        label="Donation history pagination"
                        total={donations.data.total}
                        limit={DONATION_PAGE_SIZE}
                        offset={donationOffset}
                        onChange={setDonationOffset}
                      />
                    ) : null}
                  </>
                ) : null}
              </CardBody>
            </TabPanel>

            <TabPanel id="deferrals" activeId={tab} idPrefix="donor-detail">
              <CardBody padded={false}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                  <p className="text-sm text-ink-muted">
                    An active deferral must be resolved before the donor can book or donate again.
                  </p>
                  <Can permission="donor.update">
                    <Button size="sm" onClick={() => setDeferralOpen(true)}>
                      Record deferral
                    </Button>
                  </Can>
                </div>
                {deferrals.isPending ? <LoadingState /> : null}
                {deferrals.isError ? (
                  <ErrorState
                    message={errorMessage(deferrals.error)}
                    onRetry={() => void deferrals.refetch()}
                  />
                ) : null}
                {deferrals.data && deferrals.data.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <p className="text-sm font-semibold text-ink">No deferrals recorded</p>
                    <p className="mt-1 text-sm text-ink-muted">
                      This donor has no deferral history.
                    </p>
                  </div>
                ) : null}
                {deferrals.data && deferrals.data.length > 0 ? (
                  <ul className="divide-y divide-line">
                    {deferrals.data.map((deferral) => (
                      <li
                        key={deferral.id}
                        className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium text-ink">
                              {humanize(deferral.reasonCode)}
                            </p>
                            <StatusBadge
                              label={
                                deferral.active
                                  ? 'Active'
                                  : deferral.resolvedAt
                                    ? 'Resolved'
                                    : 'Expired'
                              }
                              tone={deferral.active ? 'warning' : 'neutral'}
                            />
                          </div>
                          {deferral.reasonNote ? (
                            <p className="mt-1 text-sm text-ink-muted">{deferral.reasonNote}</p>
                          ) : null}
                          <p className="mt-1 text-xs text-ink-muted">
                            Effective {formatDate(deferral.effectiveAt)}
                            {deferral.expiresAt
                              ? ` - expires ${formatDate(deferral.expiresAt)}`
                              : ' - no expiry'}
                            {deferral.resolvedAt
                              ? ` - resolved ${formatDate(deferral.resolvedAt)}`
                              : ''}
                          </p>
                        </div>
                        {deferral.active ? (
                          <Can permission="donor.update">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setResolving(deferral)}
                            >
                              Resolve
                            </Button>
                          </Can>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </CardBody>
            </TabPanel>
          </Card>
        </div>
      </div>

      <p className="mt-4 text-sm">
        <Link to="/donors" className="font-medium text-brand-800 underline">
          Back to donors
        </Link>
      </p>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit donor profile"
        description="Changes are audited. Do not record more personal data than operational needs require."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditOpen(false)}
              disabled={saveProfile.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={() => saveProfile.mutate()}
              busy={saveProfile.isPending}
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
            hint="Leave empty if not recorded."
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
          {saveProfile.error ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {errorMessage(saveProfile.error)}
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={deferralOpen}
        onClose={() => setDeferralOpen(false)}
        title="Record a deferral"
        description="Deferrals block campaign booking and are visible to staff managing this donor."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeferralOpen(false)}
              disabled={addDeferral.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={() => addDeferral.mutate()}
              busy={addDeferral.isPending}
              loadingLabel="Recording..."
              disabled={deferralCodeInvalid}
            >
              Record deferral
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <TextField
            label="Reason code"
            required
            hint="2-40 characters: letters, numbers, underscore, or hyphen."
            value={reasonCode}
            error={
              reasonCode.length > 0 && deferralCodeInvalid
                ? 'Use 2-40 characters: A-Z, 0-9, _ or -.'
                : undefined
            }
            onChange={(event) => setReasonCode(event.target.value.toUpperCase())}
          />
          <TextareaField
            label="Reason note"
            hint="Optional operational context. Avoid unnecessary clinical or personal detail."
            value={reasonNote}
            onChange={(event) => setReasonNote(event.target.value)}
          />
          <TextField
            label="Expires on"
            type="date"
            hint="Leave empty for an indefinite deferral. Staff can resolve it later."
            value={deferralExpiry}
            onChange={(event) => setDeferralExpiry(event.target.value)}
          />
          {addDeferral.error ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {errorMessage(addDeferral.error)}
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={resolving !== null}
        onClose={() => setResolving(null)}
        title="Resolve deferral"
        description="Resolving removes the active restriction. The deferral record remains in history."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setResolving(null)}
              disabled={resolve.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={() => resolve.mutate()}
              busy={resolve.isPending}
              loadingLabel="Resolving..."
            >
              Resolve deferral
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <TextareaField
            label="Resolution note"
            hint="Optional. Record the operational basis for resolving this deferral."
            value={resolutionNote}
            onChange={(event) => setResolutionNote(event.target.value)}
          />
          {resolve.error ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {errorMessage(resolve.error)}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}

function DonationHistory({ items }: { items: DonorDonationView[] }) {
  if (items.length === 0) {
    return (
      <div className="px-4 py-8 text-center">
        <p className="text-sm font-semibold text-ink">No donations recorded</p>
        <p className="mt-1 text-sm text-ink-muted">
          Donation history appears here after a visit is scheduled.
        </p>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <caption className="sr-only">Donation history</caption>
        <thead>
          <tr className="border-b border-line bg-canvas/60">
            <th
              scope="col"
              className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
            >
              Donation
            </th>
            <th
              scope="col"
              className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
            >
              Scheduled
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
              Facility
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((donation) => (
            <tr key={donation.id} className="border-b border-line last:border-b-0">
              <td className="px-4 py-2.5">
                <Link
                  to={`/donations/${donation.id}`}
                  className="font-medium text-brand-800 underline-offset-2 hover:underline"
                >
                  {donation.publicCode}
                </Link>
                {donation.volumeMl ? (
                  <p className="text-xs text-ink-muted">{donation.volumeMl} mL</p>
                ) : null}
              </td>
              <td className="px-4 py-2.5 text-ink">{formatDateTime(donation.scheduledFor)}</td>
              <td className="px-4 py-2.5">
                <StatusBadge
                  label={humanize(donation.state)}
                  tone={donationStateTone(donation.state)}
                />
              </td>
              <td className="px-4 py-2.5 text-ink">
                {donation.facility?.name ?? <span className="text-ink-muted">Not recorded</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
