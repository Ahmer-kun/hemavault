import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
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
  checkInDonation,
  collectDonation,
  getDonation,
  rejectDonation,
  releaseDonation,
  screenDonation,
} from '../../lib/api/donations';
import {
  BLOOD_GROUPS,
  bloodGroupLabel,
  donationStateTone,
  formatDate,
  formatDateTime,
  humanize,
} from '../../lib/format';
import { Can } from '../auth/guards';

type DialogKind =
  'check-in' | 'collect' | 'screen-start' | 'screen-pass' | 'reject' | 'release' | null;

export function DonationDetailPage() {
  const { donationId = '' } = useParams();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [volumeMl, setVolumeMl] = useState('450');
  const [bloodGroup, setBloodGroup] = useState('O_POS');
  const [screeningNotes, setScreeningNotes] = useState('');
  const [reasonCode, setReasonCode] = useState('');
  const [reasonNote, setReasonNote] = useState('');

  const query = useQuery({
    queryKey: ['donations', 'detail', donationId],
    queryFn: () => getDonation(donationId),
    enabled: donationId.length > 0,
  });

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ['donations'] });
    void queryClient.invalidateQueries({ queryKey: ['inventory'] });
    void queryClient.invalidateQueries({ queryKey: ['analytics'] });
  }

  const checkIn = useMutation({
    mutationFn: () => checkInDonation(donationId),
    onSuccess: () => {
      notify({ title: 'Donor checked in', tone: 'success' });
      setDialog(null);
      invalidate();
    },
  });

  const collect = useMutation({
    mutationFn: () =>
      collectDonation(donationId, {
        volumeMl: Number.parseInt(volumeMl, 10),
        bloodGroup,
      }),
    onSuccess: () => {
      notify({
        title: 'Donation collected',
        description: 'The donation is ready for screening.',
        tone: 'success',
      });
      setDialog(null);
      invalidate();
    },
  });

  const startScreening = useMutation({
    mutationFn: () =>
      screenDonation(donationId, { bloodGroup, notes: screeningNotes.trim() || undefined }),
    onSuccess: () => {
      notify({ title: 'Screening started', tone: 'success' });
      setDialog(null);
      invalidate();
    },
  });

  const passScreening = useMutation({
    mutationFn: () => screenDonation(donationId, { decision: 'PASS' }),
    onSuccess: () => {
      notify({
        title: 'Screening passed',
        description: 'The donation is now quarantined.',
        tone: 'success',
      });
      setDialog(null);
      invalidate();
    },
  });

  const reject = useMutation({
    mutationFn: () =>
      rejectDonation(donationId, {
        reasonCode: reasonCode.trim().toUpperCase(),
        reasonNote: reasonNote.trim() || undefined,
      }),
    onSuccess: () => {
      notify({ title: 'Donation rejected', tone: 'success' });
      setDialog(null);
      invalidate();
    },
  });

  const release = useMutation({
    mutationFn: () => releaseDonation(donationId),
    onSuccess: () => {
      notify({
        title: 'Donation released',
        description: 'Inventory units were created for this donation.',
        tone: 'success',
      });
      setDialog(null);
      invalidate();
    },
  });

  const error =
    checkIn.error ??
    collect.error ??
    startScreening.error ??
    passScreening.error ??
    reject.error ??
    release.error;
  const busy =
    checkIn.isPending ||
    collect.isPending ||
    startScreening.isPending ||
    passScreening.isPending ||
    reject.isPending ||
    release.isPending;

  if (query.isPending) return <LoadingState label="Loading donation…" />;
  if (query.isError) {
    return (
      <ErrorState
        title="Donation could not be loaded"
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!query.data) return null;

  const donation = query.data;
  const volumeInvalid =
    !Number.isInteger(Number.parseInt(volumeMl, 10)) ||
    Number.parseInt(volumeMl, 10) < 100 ||
    Number.parseInt(volumeMl, 10) > 1000;
  const reasonInvalid = !/^[A-Z0-9_-]{2,40}$/i.test(reasonCode.trim());

  return (
    <div>
      <PageHeader
        title={`Donation ${donation.publicCode}`}
        description={`${donation.facility.name} · ${donation.donor?.name ?? 'Donor not linked'}`}
        breadcrumbs={[{ label: 'Donations', to: '/donations' }, { label: donation.publicCode }]}
        actions={
          <>
            <Can permission="donation.update">
              <Button
                variant="secondary"
                onClick={() => setDialog('check-in')}
                disabled={donation.state !== 'SCHEDULED'}
              >
                Check in donor
              </Button>
            </Can>
            <Can permission="donation.update">
              <Button
                variant="secondary"
                onClick={() => setDialog('collect')}
                disabled={donation.state !== 'CHECKED_IN'}
              >
                Record collection
              </Button>
            </Can>
            <Can permission="donation.screen">
              <Button
                variant="secondary"
                onClick={() => setDialog('screen-start')}
                disabled={donation.state !== 'COLLECTED'}
              >
                Start screening
              </Button>
            </Can>
            <Can permission="donation.screen">
              <Button
                onClick={() => setDialog('screen-pass')}
                disabled={donation.state !== 'SCREENING'}
              >
                Pass screening
              </Button>
            </Can>
            <Can permission="donation.release">
              <Button
                onClick={() => setDialog('release')}
                disabled={donation.state !== 'QUARANTINED'}
              >
                Release to inventory
              </Button>
            </Can>
            <Can permission="donation.reject">
              <Button
                variant="danger"
                onClick={() => setDialog('reject')}
                disabled={!['SCREENING', 'QUARANTINED'].includes(donation.state)}
              >
                Reject donation
              </Button>
            </Can>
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
          <CardHeader title="Donation record" />
          <CardBody>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  State
                </dt>
                <dd className="mt-1">
                  <StatusBadge
                    label={humanize(donation.state)}
                    tone={donationStateTone(donation.state)}
                  />
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Blood group
                </dt>
                <dd className="mt-1">
                  {donation.bloodGroup ? (
                    <Badge tone="neutral">{bloodGroupLabel(donation.bloodGroup)}</Badge>
                  ) : (
                    <span className="text-sm text-ink-muted">Recorded at collection</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Donor
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {donation.donor ? (
                    <Link
                      to={`/donors/${donation.donor.id}`}
                      className="font-medium text-brand-800 underline"
                    >
                      {donation.donor.name} ({donation.donor.publicCode})
                    </Link>
                  ) : (
                    'Not linked'
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Facility
                </dt>
                <dd className="mt-1 text-sm text-ink">{donation.facility.name}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Scheduled
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDateTime(donation.scheduledFor)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Checked in
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDateTime(donation.checkedInAt)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Collected
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDateTime(donation.collectedAt)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Volume
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {donation.volumeMl ? `${donation.volumeMl} mL` : 'Not recorded'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Campaign
                </dt>
                <dd className="mt-1 text-sm text-ink">
                  {donation.campaign?.name ?? 'Not part of a campaign'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Created
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatDate(donation.createdAt)}</dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Screening" level={3} />
          <CardBody>
            {donation.screening ? (
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-ink-muted">Result</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {humanize(donation.screening.result)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-ink-muted">Blood group</dt>
                  <dd className="mt-0.5 text-ink">
                    {bloodGroupLabel(donation.screening.bloodGroup)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-ink-muted">Completed</dt>
                  <dd className="mt-0.5 text-ink">
                    {formatDateTime(donation.screening.completedAt)}
                  </dd>
                </div>
                {donation.screening.notes ? (
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-ink-muted">Notes</dt>
                    <dd className="mt-0.5 whitespace-pre-wrap text-ink">
                      {donation.screening.notes}
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="text-sm text-ink-muted">
                No screening record yet. Screening begins after collection and records the confirmed
                blood group.
              </p>
            )}
          </CardBody>
        </Card>
      </div>

      <p className="mt-4 text-sm">
        <Link to="/donations" className="font-medium text-brand-800 underline">
          Back to donations
        </Link>
      </p>

      <ConfirmDialog
        open={dialog === 'check-in'}
        onClose={() => setDialog(null)}
        onConfirm={() => checkIn.mutate()}
        title="Check in this donor?"
        description="This records the donor's arrival and moves the donation to checked in. It does not start collection."
        confirmLabel="Check in donor"
        busy={checkIn.isPending}
        error={checkIn.error ? errorMessage(checkIn.error) : null}
      />

      <Modal
        open={dialog === 'collect'}
        onClose={() => setDialog(null)}
        title="Record collection"
        description="Volume and confirmed blood group are required to continue the donation workflow."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              onClick={() => collect.mutate()}
              busy={collect.isPending}
              loadingLabel="Recording…"
              disabled={volumeInvalid || !bloodGroup}
            >
              Record collection
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <TextField
            label="Volume (mL)"
            type="number"
            min={100}
            max={1000}
            step={1}
            required
            value={volumeMl}
            error={volumeInvalid ? 'Enter a whole number between 100 and 1000 mL.' : undefined}
            onChange={(event) => setVolumeMl(event.target.value)}
          />
          <SelectField
            label="Blood group"
            required
            value={bloodGroup}
            onChange={(event) => setBloodGroup(event.target.value)}
          >
            {BLOOD_GROUPS.map((group) => (
              <option key={group} value={group}>
                {bloodGroupLabel(group)}
              </option>
            ))}
          </SelectField>
          {collect.error ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {errorMessage(collect.error)}
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={dialog === 'screen-start'}
        onClose={() => setDialog(null)}
        title="Start screening"
        description="Confirm the blood group and record any screening notes. This moves the donation to screening."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              onClick={() => startScreening.mutate()}
              busy={startScreening.isPending}
              loadingLabel="Starting…"
              disabled={!bloodGroup}
            >
              Start screening
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <SelectField
            label="Confirmed blood group"
            required
            value={bloodGroup}
            onChange={(event) => setBloodGroup(event.target.value)}
          >
            {BLOOD_GROUPS.map((group) => (
              <option key={group} value={group}>
                {bloodGroupLabel(group)}
              </option>
            ))}
          </SelectField>
          <TextareaField
            label="Screening notes"
            hint="Do not record unnecessary personal data."
            value={screeningNotes}
            onChange={(event) => setScreeningNotes(event.target.value)}
          />
          {startScreening.error ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {errorMessage(startScreening.error)}
            </p>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={dialog === 'screen-pass'}
        onClose={() => setDialog(null)}
        onConfirm={() => passScreening.mutate()}
        title="Pass screening?"
        description="This records a passing screening result and moves the donation into quarantine. Release to inventory is a separate step."
        confirmLabel="Pass screening"
        busy={passScreening.isPending}
        error={passScreening.error ? errorMessage(passScreening.error) : null}
      />

      <Modal
        open={dialog === 'reject'}
        onClose={() => setDialog(null)}
        title="Reject donation"
        description="Rejection is terminal. Use an approved reason code; the note is optional."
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
              loadingLabel="Rejecting…"
              disabled={reasonInvalid}
            >
              Reject donation
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <TextField
            label="Reason code"
            required
            hint="2–40 characters: letters, numbers, underscore, or hyphen (for example DEFERRAL or INFECTIOUS_RISK)."
            value={reasonCode}
            error={
              reasonCode.length > 0 && reasonInvalid
                ? 'Use 2–40 characters: A–Z, 0–9, _ or -.'
                : undefined
            }
            onChange={(event) => setReasonCode(event.target.value.toUpperCase())}
          />
          <TextareaField
            label="Reason note"
            value={reasonNote}
            onChange={(event) => setReasonNote(event.target.value)}
          />
          {reject.error ? (
            <p role="alert" className="text-sm font-medium text-red-700">
              {errorMessage(reject.error)}
            </p>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={dialog === 'release'}
        onClose={() => setDialog(null)}
        onConfirm={() => release.mutate()}
        title="Release donation to inventory?"
        description="Release creates the component inventory units for this donation in the same transaction. This cannot be undone."
        confirmLabel="Release donation"
        busy={release.isPending}
        error={release.error ? errorMessage(release.error) : null}
      >
        <Alert tone="warning">
          Only release donations that have completed all required screening. Inventory units become
          available for matching after release.
        </Alert>
      </ConfirmDialog>
    </div>
  );
}
