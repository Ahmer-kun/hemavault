import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Dialog';
import { SelectField, TextField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { useToast } from '../../components/ui/useToast';
import { createFacility, listFacilities, listOrganizations } from '../../lib/api/admin';
import { errorMessage, fieldErrorsFrom } from '../../lib/api/client';
import type { FacilityView } from '../../lib/api/types';
import { formatDateTime, humanize } from '../../lib/format';
import { useAuth } from '../auth/useAuth';

const PAGE_SIZE = 20;

const FACILITY_TYPES = ['BLOOD_BANK', 'LABORATORY', 'HOSPITAL', 'MOBILE_DONATION', 'OTHER'];

function facilityStatusTone(status: string) {
  if (status === 'ACTIVE') return 'success' as const;
  if (status === 'PENDING') return 'warning' as const;
  return 'neutral' as const;
}

export function FacilitiesPage() {
  const { can, canAny } = useAuth();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [offset, setOffset] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);

  const query = useQuery({
    queryKey: ['facilities', 'list', offset],
    queryFn: () => listFacilities({ limit: PAGE_SIZE, offset }),
  });

  const canCreate = canAny(['organization.manage', 'facility.manage']);

  return (
    <div>
      <PageHeader
        title="Facilities"
        description="Blood banks, laboratories, hospitals, and mobile collection sites. Facility membership controls operational scope."
        actions={
          canCreate ? <Button onClick={() => setCreateOpen(true)}>New facility</Button> : null
        }
      />

      <Card>
        <CardBody padded={false}>
          {query.isPending ? <LoadingState label="Loading facilities..." /> : null}
          {query.isError ? (
            <ErrorState
              title="Facilities could not be loaded"
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : null}
          {query.data ? (
            <DataTable<FacilityView>
              caption="Facilities visible to you"
              columns={[
                {
                  header: 'Facility',
                  cell: (facility) => (
                    <div>
                      <Link
                        to={`/admin/facilities/${facility.id}`}
                        className="font-medium text-brand-800 underline-offset-2 hover:underline"
                      >
                        {facility.name}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        {facility.code} · {facility.organization.name}
                      </p>
                    </div>
                  ),
                },
                { header: 'Type', cell: (facility) => humanize(facility.type) },
                {
                  header: 'Location',
                  cell: (facility) =>
                    [facility.city, facility.region, facility.country].filter(Boolean).join(', ') ||
                    '—',
                },
                {
                  header: 'Status',
                  cell: (facility) => (
                    <StatusBadge
                      label={humanize(facility.status)}
                      tone={facilityStatusTone(facility.status)}
                    />
                  ),
                },
                {
                  header: 'Updated',
                  cell: (facility) => (
                    <span className="text-xs text-ink-muted">
                      {formatDateTime(facility.updatedAt)}
                    </span>
                  ),
                },
                {
                  header: 'Actions',
                  cell: (facility) => (
                    <Link
                      to={`/admin/facilities/${facility.id}`}
                      className="text-sm font-medium text-brand-800 underline"
                    >
                      Open
                    </Link>
                  ),
                },
              ]}
              rows={query.data.items}
              getRowKey={(facility) => facility.id}
              emptyTitle="No facilities found"
              emptyDescription="Facilities are created by platform administrators under an organization."
              footer={
                query.data.total > 0 ? (
                  <Pagination
                    label="Facility pagination"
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

      {canCreate && can('organization.read') ? (
        <CreateFacilityDialog
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreated={(facility) => {
            setCreateOpen(false);
            notify({ title: 'Facility created', description: facility.name, tone: 'success' });
            void queryClient.invalidateQueries({ queryKey: ['facilities'] });
          }}
        />
      ) : createOpen ? (
        <Alert tone="warning" title="Organization directory required">
          Creating a facility requires permission to read the organization directory.
        </Alert>
      ) : null}
    </div>
  );
}

function CreateFacilityDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (facility: FacilityView) => void;
}) {
  const organizations = useQuery({
    queryKey: ['organizations', 'options'],
    queryFn: () => listOrganizations({ limit: 100 }),
    enabled: open,
  });
  const [organizationId, setOrganizationId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState('BLOOD_BANK');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [city, setCity] = useState('');
  const [region, setRegion] = useState('');
  const [country, setCountry] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const create = useMutation({
    mutationFn: () =>
      createFacility({
        organizationId,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        type,
        ...(contactEmail.trim() ? { contactEmail: contactEmail.trim() } : {}),
        ...(contactPhone.trim() ? { contactPhone: contactPhone.trim() } : {}),
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(region.trim() ? { region: region.trim() } : {}),
        ...(country.trim() ? { country: country.trim() } : {}),
      }),
    onSuccess: (facility) => {
      setOrganizationId('');
      setCode('');
      setName('');
      setContactEmail('');
      setContactPhone('');
      setCity('');
      setRegion('');
      setCountry('');
      setErrors({});
      onCreated(facility);
    },
    onError: (error) => {
      const fieldErrors = fieldErrorsFrom(error);
      setErrors(Object.keys(fieldErrors).length > 0 ? fieldErrors : { _form: errorMessage(error) });
    },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!organizationId) next.organizationId = 'Choose the owning organization.';
    if (!/^[A-Z0-9_-]{2,40}$/i.test(code.trim())) {
      next.code = 'Use 2–40 letters, digits, underscores, or dashes.';
    }
    if (!name.trim()) next.name = 'A facility name is required.';
    if (contactEmail.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail.trim())) {
      next.contactEmail = 'Enter a valid email address.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    create.mutate();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create facility"
      description="Facilities belong to an organization and start with pending status unless an administrator activates them."
      size="lg"
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {errors._form ? (
          <Alert tone="danger" title="Facility could not be created">
            {errors._form}
          </Alert>
        ) : null}
        {organizations.isError ? (
          <Alert tone="danger" title="Organizations unavailable">
            {errorMessage(organizations.error)}
          </Alert>
        ) : null}
        <SelectField
          label="Organization"
          required
          value={organizationId}
          error={errors.organizationId}
          onChange={(event) => setOrganizationId(event.target.value)}
        >
          <option value="">
            {organizations.isPending ? 'Loading organizations...' : 'Select an organization'}
          </option>
          {(organizations.data?.items ?? []).map((organization) => (
            <option key={organization.id} value={organization.id}>
              {organization.name} ({organization.code})
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Code"
            required
            maxLength={40}
            value={code}
            error={errors.code}
            hint="2–40 characters; uppercase recommended."
            onChange={(event) => setCode(event.target.value.toUpperCase())}
          />
          <SelectField label="Type" value={type} onChange={(event) => setType(event.target.value)}>
            {FACILITY_TYPES.map((value) => (
              <option key={value} value={value}>
                {humanize(value)}
              </option>
            ))}
          </SelectField>
        </div>
        <TextField
          label="Name"
          required
          maxLength={200}
          value={name}
          error={errors.name}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Contact email"
            type="email"
            value={contactEmail}
            error={errors.contactEmail}
            onChange={(event) => setContactEmail(event.target.value)}
          />
          <TextField
            label="Contact phone"
            maxLength={40}
            value={contactPhone}
            error={errors.contactPhone}
            onChange={(event) => setContactPhone(event.target.value)}
          />
          <TextField
            label="City"
            maxLength={100}
            value={city}
            error={errors.city}
            onChange={(event) => setCity(event.target.value)}
          />
          <TextField
            label="Region"
            maxLength={100}
            value={region}
            error={errors.region}
            onChange={(event) => setRegion(event.target.value)}
          />
          <TextField
            label="Country"
            maxLength={100}
            value={country}
            error={errors.country}
            onChange={(event) => setCountry(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            Cancel
          </Button>
          <Button type="submit" busy={create.isPending} loadingLabel="Creating...">
            Create facility
          </Button>
        </div>
      </form>
    </Modal>
  );
}
