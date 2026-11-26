import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { TextField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../components/ui/useToast';
import { errorMessage, fieldErrorsFrom } from '../../lib/api/client';
import { createDonation } from '../../lib/api/donations';
import { listDonors } from '../../lib/api/donors';
import { formatDate } from '../../lib/format';
import { useFacilityOptions } from '../shared/useFacilityOptions';
import { useAuth } from '../auth/useAuth';

function defaultScheduledFor(): string {
  const date = new Date(Date.now() + 60 * 60_000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function ScheduleDonationPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { can } = useAuth();
  const facilities = useFacilityOptions();
  const [facilityId, setFacilityId] = useState('');
  const [donorReference, setDonorReference] = useState('');
  const [donorSearch, setDonorSearch] = useState('');
  const [scheduledFor, setScheduledFor] = useState(defaultScheduledFor());
  const [errors, setErrors] = useState<Record<string, string>>({});

  const donorQuery = useQuery({
    queryKey: ['donors', 'lookup', donorSearch],
    queryFn: () => listDonors({ search: donorSearch, limit: 6 }),
    enabled: can('donor.search') && donorSearch.trim().length >= 2,
  });

  const create = useMutation({
    mutationFn: () =>
      createDonation({
        facilityId,
        donorReference: donorReference.trim(),
        scheduledFor: new Date(scheduledFor).toISOString(),
      }),
    onSuccess: (donation) => {
      notify({ title: 'Donation scheduled', description: donation.publicCode, tone: 'success' });
      navigate(`/donations/${donation.id}`);
    },
    onError: (error) => {
      const fieldErrors = fieldErrorsFrom(error);
      setErrors(Object.keys(fieldErrors).length > 0 ? fieldErrors : { _form: errorMessage(error) });
    },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!facilityId) next.facilityId = 'Choose a facility.';
    if (!donorReference.trim()) next.donorReference = 'A donor public code is required.';
    if (!scheduledFor) next.scheduledFor = 'Choose the appointment date and time.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    create.mutate();
  }

  return (
    <div>
      <PageHeader
        title="Schedule a donation"
        description="Create a scheduled donation event for an existing donor profile. Screening and release happen afterwards in the donation workflow."
        breadcrumbs={[{ label: 'Donations', to: '/donations' }, { label: 'Schedule' }]}
      />

      <form onSubmit={onSubmit} noValidate className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Appointment details" />
          <CardBody className="space-y-4">
            {errors._form ? (
              <Alert tone="danger" title="Donation could not be scheduled">
                {errors._form}
              </Alert>
            ) : null}
            {facilities.isError ? (
              <Alert tone="danger" title="Facility list unavailable">
                Facilities could not be loaded. Try again shortly.
              </Alert>
            ) : null}
            <div>
              <label htmlFor="facility" className="block text-sm font-medium text-ink">
                Facility <span className="text-brand-700">*</span>
              </label>
              <select
                id="facility"
                className="mt-1.5 block w-full rounded-control border border-line bg-surface px-3 py-2 text-sm"
                value={facilityId}
                onChange={(event) => setFacilityId(event.target.value)}
                required
                aria-invalid={errors.facilityId ? true : undefined}
              >
                <option value="">
                  {facilities.isLoading ? 'Loading facilities…' : 'Select a facility'}
                </option>
                {facilities.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name} ({option.code})
                  </option>
                ))}
              </select>
              {errors.facilityId ? (
                <p className="mt-1 text-sm text-red-700">{errors.facilityId}</p>
              ) : null}
            </div>

            <div>
              <TextField
                label="Donor public code"
                hint="The donor profile must already exist. Search by name to find the public code."
                required
                value={donorReference}
                error={errors.donorReference ?? errors.donorProfileId}
                onChange={(event) => setDonorReference(event.target.value.toUpperCase())}
              />
              <div className="mt-2">
                <TextField
                  label="Find donor (optional)"
                  type="search"
                  hint="Search requires the donor search permission."
                  value={donorSearch}
                  onChange={(event) => setDonorSearch(event.target.value)}
                  disabled={!can('donor.search')}
                />
                {donorQuery.data && donorQuery.data.items.length > 0 ? (
                  <ul className="mt-2 divide-y divide-line rounded-control border border-line">
                    {donorQuery.data.items.map((donor) => (
                      <li key={donor.id}>
                        <button
                          type="button"
                          className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-canvas"
                          onClick={() => setDonorReference(donor.publicCode)}
                        >
                          <span>{donor.name}</span>
                          <span className="text-xs text-ink-muted">
                            {donor.publicCode} · {formatDate(donor.dateOfBirth)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>

            <TextField
              label="Scheduled for"
              type="datetime-local"
              required
              value={scheduledFor}
              error={errors.scheduledFor}
              onChange={(event) => setScheduledFor(event.target.value)}
            />
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Before you submit" level={3} />
            <CardBody className="space-y-2 text-sm text-ink-muted">
              <p>
                The donor must have an existing profile and must not be under an active deferral.
              </p>
              <p>Blood group and volume are recorded when the donation is collected, not now.</p>
              <p>
                Scheduling does not create inventory. Units are created only after screening and
                release.
              </p>
            </CardBody>
          </Card>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" busy={create.isPending} loadingLabel="Scheduling…">
              Schedule donation
            </Button>
            <Link to="/donations" className="inline-flex">
              <Button variant="secondary" type="button">
                Cancel
              </Button>
            </Link>
          </div>
        </div>
      </form>
    </div>
  );
}
