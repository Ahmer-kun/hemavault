import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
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
import { createOrganization, listOrganizations, updateOrganization } from '../../lib/api/admin';
import { errorMessage, fieldErrorsFrom } from '../../lib/api/client';
import type { OrganizationView } from '../../lib/api/types';
import { formatDateTime, humanize } from '../../lib/format';
import { useAuth } from '../auth/useAuth';

const PAGE_SIZE = 20;

function statusTone(status: string) {
  return status === 'ACTIVE' ? ('success' as const) : ('neutral' as const);
}

export function OrganizationsPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState<OrganizationView | 'new' | null>(null);

  const query = useQuery({
    queryKey: ['organizations', 'list', offset],
    queryFn: () => listOrganizations({ limit: PAGE_SIZE, offset }),
  });

  const canManage = can('organization.manage');

  return (
    <div>
      <PageHeader
        title="Organizations"
        description="Tenant organizations that own facilities, staff memberships, and operational data."
        actions={
          canManage ? <Button onClick={() => setEditing('new')}>New organization</Button> : null
        }
      />

      <Card>
        <CardBody padded={false}>
          {query.isPending ? <LoadingState label="Loading organizations..." /> : null}
          {query.isError ? (
            <ErrorState
              title="Organizations could not be loaded"
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : null}
          {query.data ? (
            <DataTable<OrganizationView>
              caption="Organizations visible to you"
              columns={[
                {
                  header: 'Organization',
                  cell: (organization) => (
                    <div>
                      <p className="font-medium text-ink">{organization.name}</p>
                      <p className="text-xs text-ink-muted">{organization.code}</p>
                    </div>
                  ),
                },
                {
                  header: 'Contact',
                  cell: (organization) => (
                    <div className="text-xs text-ink">
                      <p>{organization.contactEmail ?? 'No email recorded'}</p>
                      <p className="text-ink-muted">
                        {organization.contactPhone ?? 'No phone recorded'}
                      </p>
                    </div>
                  ),
                },
                {
                  header: 'Location',
                  cell: (organization) =>
                    [organization.city, organization.region, organization.country]
                      .filter(Boolean)
                      .join(', ') || '—',
                },
                {
                  header: 'Status',
                  cell: (organization) => (
                    <StatusBadge
                      label={humanize(organization.status)}
                      tone={statusTone(organization.status)}
                    />
                  ),
                },
                {
                  header: 'Updated',
                  cell: (organization) => (
                    <span className="text-xs text-ink-muted">
                      {formatDateTime(organization.updatedAt)}
                    </span>
                  ),
                },
                ...(canManage
                  ? [
                      {
                        header: 'Actions',
                        cell: (organization: OrganizationView) => (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setEditing(organization)}
                          >
                            Edit
                          </Button>
                        ),
                      },
                    ]
                  : []),
              ]}
              rows={query.data.items}
              getRowKey={(organization) => organization.id}
              emptyTitle="No organizations found"
              emptyDescription="Organizations are created by platform administrators."
              emptyAction={
                canManage ? (
                  <Button onClick={() => setEditing('new')}>Create organization</Button>
                ) : null
              }
              footer={
                query.data.total > 0 ? (
                  <Pagination
                    label="Organization pagination"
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

      <OrganizationDialog
        target={editing}
        onClose={() => setEditing(null)}
        onSaved={(organization, created) => {
          setEditing(null);
          notify({
            title: created ? 'Organization created' : 'Organization updated',
            description: organization.name,
            tone: 'success',
          });
          void queryClient.invalidateQueries({ queryKey: ['organizations'] });
          void queryClient.invalidateQueries({ queryKey: ['facilities'] });
        }}
      />
    </div>
  );
}

function OrganizationDialog({
  target,
  onClose,
  onSaved,
}: {
  target: OrganizationView | 'new' | null;
  onClose: () => void;
  onSaved: (organization: OrganizationView, created: boolean) => void;
}) {
  const open = target !== null;
  const editing = target && target !== 'new' ? target : null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit organization' : 'Create organization'}
      description="Codes are immutable identifiers used in audit trails and facility references."
      size="lg"
    >
      {target ? (
        <OrganizationForm
          key={editing?.id ?? 'new'}
          organization={editing}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Modal>
  );
}

function OrganizationForm({
  organization,
  onClose,
  onSaved,
}: {
  organization: OrganizationView | null;
  onClose: () => void;
  onSaved: (organization: OrganizationView, created: boolean) => void;
}) {
  const [name, setName] = useState(organization?.name ?? '');
  const [code, setCode] = useState(organization?.code ?? '');
  const [contactEmail, setContactEmail] = useState(organization?.contactEmail ?? '');
  const [contactPhone, setContactPhone] = useState(organization?.contactPhone ?? '');
  const [city, setCity] = useState(organization?.city ?? '');
  const [region, setRegion] = useState(organization?.region ?? '');
  const [country, setCountry] = useState(organization?.country ?? '');
  const [status, setStatus] = useState(organization?.status ?? 'ACTIVE');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: () => {
      if (organization) {
        return updateOrganization(organization.id, {
          name: name.trim(),
          status,
          contactEmail: contactEmail.trim() || null,
          contactPhone: contactPhone.trim() || null,
          city: city.trim() || null,
          region: region.trim() || null,
          country: country.trim() || null,
        });
      }
      return createOrganization({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        ...(contactEmail.trim() ? { contactEmail: contactEmail.trim() } : {}),
        ...(contactPhone.trim() ? { contactPhone: contactPhone.trim() } : {}),
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(region.trim() ? { region: region.trim() } : {}),
        ...(country.trim() ? { country: country.trim() } : {}),
      });
    },
    onSuccess: (result) => onSaved(result, organization === null),
    onError: (error) => {
      const fieldErrors = fieldErrorsFrom(error);
      setErrors(Object.keys(fieldErrors).length > 0 ? fieldErrors : { _form: errorMessage(error) });
    },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'An organization name is required.';
    if (!organization && !/^[A-Z0-9_-]{2,40}$/i.test(code.trim())) {
      next.code = 'Use 2–40 letters, digits, underscores, or dashes.';
    }
    if (contactEmail.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail.trim())) {
      next.contactEmail = 'Enter a valid email address.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    mutation.mutate();
  }

  return (
    <form id="organization-form" onSubmit={onSubmit} noValidate className="space-y-4">
      {errors._form ? (
        <Alert tone="danger" title="Organization could not be saved">
          {errors._form}
        </Alert>
      ) : null}
      <TextField
        label="Name"
        required
        maxLength={200}
        value={name}
        error={errors.name}
        onChange={(event) => setName(event.target.value)}
      />
      {organization ? (
        <SelectField
          label="Status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </SelectField>
      ) : (
        <TextField
          label="Code"
          required
          maxLength={40}
          value={code}
          error={errors.code}
          hint="2–40 characters; letters, digits, underscores, or dashes. Cannot be changed later."
          onChange={(event) => setCode(event.target.value.toUpperCase())}
        />
      )}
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
      {mutation.isError && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" title="Organization could not be saved">
          {errorMessage(mutation.error)}
        </Alert>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" busy={mutation.isPending} loadingLabel="Saving...">
          {organization ? 'Save changes' : 'Create organization'}
        </Button>
      </div>
    </form>
  );
}
