import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog, Modal } from '../../components/ui/Dialog';
import { SelectField, TextField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { useToast } from '../../components/ui/useToast';
import {
  addFacilityMember,
  getFacility,
  listFacilityMembers,
  listUsers,
  removeFacilityMember,
  updateFacility,
} from '../../lib/api/admin';
import { errorMessage, fieldErrorsFrom } from '../../lib/api/client';
import type { FacilityMembershipView, FacilityView, UserListItem } from '../../lib/api/types';
import { formatDateTime, humanize } from '../../lib/format';
import { useAuth } from '../auth/useAuth';

const PAGE_SIZE = 25;
const FACILITY_TYPES = ['BLOOD_BANK', 'LABORATORY', 'HOSPITAL', 'MOBILE_DONATION', 'OTHER'];
const FACILITY_ROLES = ['FACILITY_MANAGER', 'LAB_STAFF', 'HOSPITAL_STAFF', 'DONOR'];

function statusTone(status: string) {
  if (status === 'ACTIVE') return 'success' as const;
  if (status === 'PENDING') return 'warning' as const;
  return 'neutral' as const;
}

export function FacilityDetailPage() {
  const { facilityId = '' } = useParams();
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [memberOffset, setMemberOffset] = useState(0);
  const [removing, setRemoving] = useState<FacilityMembershipView | null>(null);

  const facility = useQuery({
    queryKey: ['facilities', 'detail', facilityId],
    queryFn: () => getFacility(facilityId),
    enabled: facilityId.length > 0,
  });

  const members = useQuery({
    queryKey: ['facilities', 'members', facilityId, memberOffset],
    queryFn: () => listFacilityMembers(facilityId, { limit: PAGE_SIZE, offset: memberOffset }),
    enabled: facilityId.length > 0,
  });

  const remove = useMutation({
    mutationFn: (memberId: string) => removeFacilityMember(facilityId, memberId),
    onSuccess: () => {
      notify({ title: 'Membership removed', tone: 'success' });
      setRemoving(null);
      void queryClient.invalidateQueries({ queryKey: ['facilities', 'members', facilityId] });
    },
    onError: (error) =>
      notify({
        title: 'Membership could not be removed',
        description: errorMessage(error),
        tone: 'error',
      }),
  });

  if (facility.isPending) return <LoadingState label="Loading facility..." />;

  if (facility.isError || !facility.data) {
    return (
      <div>
        <PageHeader
          title="Facility"
          breadcrumbs={[{ label: 'Facilities', to: '/admin/facilities' }, { label: 'Not found' }]}
        />
        <ErrorState
          title="Facility could not be loaded"
          message={facility.isError ? errorMessage(facility.error) : 'The facility was not found.'}
          onRetry={() => void facility.refetch()}
        />
      </div>
    );
  }

  const data = facility.data;
  const canEdit = can('facility.manage');
  const canManageMembers = can('facility.manage_members');
  const canSearchUsers = can('user.read');

  return (
    <div>
      <PageHeader
        title={data.name}
        description={
          <span>
            {data.organization.name} · {humanize(data.type)} · Code {data.code}
          </span>
        }
        breadcrumbs={[{ label: 'Facilities', to: '/admin/facilities' }, { label: data.name }]}
        actions={
          canEdit ? (
            <Button variant="secondary" onClick={() => setEditOpen(true)}>
              Edit facility
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Facility profile"
            actions={<StatusBadge label={humanize(data.status)} tone={statusTone(data.status)} />}
          />
          <CardBody>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Organization
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{data.organization.name}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Type
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{humanize(data.type)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Contact
                </dt>
                <dd className="mt-0.5 text-sm text-ink">
                  {data.contactEmail ?? 'No email recorded'}
                </dd>
                <dd className="text-sm text-ink-muted">
                  {data.contactPhone ?? 'No phone recorded'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Address
                </dt>
                <dd className="mt-0.5 text-sm text-ink">
                  {[
                    data.addressLine1,
                    data.addressLine2,
                    data.city,
                    data.region,
                    data.postalCode,
                    data.country,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Not recorded'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Created
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{formatDateTime(data.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Updated
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{formatDateTime(data.updatedAt)}</dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Members"
            description="Facility-scoped roles. Global administrators do not need a membership."
            actions={
              canManageMembers ? (
                <Button size="sm" onClick={() => setAddOpen(true)}>
                  Add member
                </Button>
              ) : (
                <Badge tone="neutral">{members.data?.total ?? 0}</Badge>
              )
            }
          />
          <CardBody padded={false}>
            {members.isPending ? <LoadingState label="Loading members..." /> : null}
            {members.isError ? (
              <ErrorState
                title="Members could not be loaded"
                message={errorMessage(members.error)}
                onRetry={() => void members.refetch()}
              />
            ) : null}
            {members.data && members.data.items.length === 0 ? (
              <EmptyState
                title="No members yet"
                description="Add facility staff so they can operate within this facility's scope."
                icon="users"
              />
            ) : null}
            {members.data && members.data.items.length > 0 ? (
              <ul className="divide-y divide-line">
                {members.data.items.map((member) => (
                  <li
                    key={member.id}
                    className="flex flex-wrap items-start justify-between gap-2 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{member.name ?? member.email}</p>
                      <p className="text-xs text-ink-muted">{member.email}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge tone="info">{humanize(member.roleCode)}</Badge>
                        <Badge tone={member.status === 'ACTIVE' ? 'success' : 'neutral'}>
                          {humanize(member.status)}
                        </Badge>
                      </div>
                    </div>
                    {canManageMembers ? (
                      <Button variant="ghost" size="sm" onClick={() => setRemoving(member)}>
                        Remove
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {members.data && members.data.total > PAGE_SIZE ? (
              <Pagination
                label="Member pagination"
                total={members.data.total}
                limit={PAGE_SIZE}
                offset={memberOffset}
                onChange={setMemberOffset}
              />
            ) : null}
          </CardBody>
        </Card>
      </div>

      <Link
        to="/admin/facilities"
        className="mt-4 inline-flex text-sm font-medium text-brand-800 underline"
      >
        Back to facilities
      </Link>

      <EditFacilityDialog
        key={data.updatedAt}
        open={editOpen}
        facility={data}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          notify({ title: 'Facility updated', tone: 'success' });
          void queryClient.invalidateQueries({ queryKey: ['facilities'] });
        }}
      />

      <AddMemberDialog
        open={addOpen}
        facilityId={facilityId}
        canSearchUsers={canSearchUsers}
        onClose={() => setAddOpen(false)}
        onAdded={(membership) => {
          setAddOpen(false);
          notify({
            title: 'Member added',
            description: `${membership.name ?? membership.email} · ${humanize(membership.roleCode)}`,
            tone: 'success',
          });
          void queryClient.invalidateQueries({ queryKey: ['facilities', 'members', facilityId] });
        }}
      />

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) remove.mutate(removing.id);
        }}
        title="Remove facility membership?"
        description={
          removing
            ? `${removing.name ?? removing.email} will lose the ${humanize(removing.roleCode)} role at this facility. Their user account is not deleted.`
            : ''
        }
        confirmLabel="Remove member"
        tone="danger"
        busy={remove.isPending}
      />
    </div>
  );
}

function EditFacilityDialog({
  open,
  facility,
  onClose,
  onSaved,
}: {
  open: boolean;
  facility: FacilityView;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(facility.name);
  const [type, setType] = useState(facility.type);
  const [status, setStatus] = useState(facility.status);
  const [contactEmail, setContactEmail] = useState(facility.contactEmail ?? '');
  const [contactPhone, setContactPhone] = useState(facility.contactPhone ?? '');
  const [city, setCity] = useState(facility.city ?? '');
  const [region, setRegion] = useState(facility.region ?? '');
  const [country, setCountry] = useState(facility.country ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const update = useMutation({
    mutationFn: () =>
      updateFacility(facility.id, {
        name: name.trim(),
        type,
        status,
        contactEmail: contactEmail.trim() || null,
        contactPhone: contactPhone.trim() || null,
        city: city.trim() || null,
        region: region.trim() || null,
        country: country.trim() || null,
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
    if (!name.trim()) next.name = 'A facility name is required.';
    if (contactEmail.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail.trim())) {
      next.contactEmail = 'Enter a valid email address.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    update.mutate();
  }

  return (
    <Modal open={open} onClose={onClose} title="Edit facility" size="lg">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {errors._form ? (
          <Alert tone="danger" title="Facility could not be updated">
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
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Type" value={type} onChange={(event) => setType(event.target.value)}>
            {FACILITY_TYPES.map((value) => (
              <option key={value} value={value}>
                {humanize(value)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="PENDING">Pending</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </SelectField>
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
          <Button variant="secondary" onClick={onClose} disabled={update.isPending}>
            Cancel
          </Button>
          <Button type="submit" busy={update.isPending} loadingLabel="Saving...">
            Save changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function AddMemberDialog({
  open,
  facilityId,
  canSearchUsers,
  onClose,
  onAdded,
}: {
  open: boolean;
  facilityId: string;
  canSearchUsers: boolean;
  onClose: () => void;
  onAdded: (membership: FacilityMembershipView) => void;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<UserListItem | null>(null);
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState('LAB_STAFF');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const users = useQuery({
    queryKey: ['users', 'lookup', search],
    queryFn: () => listUsers({ search, limit: 6 }),
    enabled: open && canSearchUsers && search.trim().length >= 2,
  });

  const add = useMutation({
    mutationFn: () =>
      addFacilityMember(facilityId, { userId: selected?.id ?? userId.trim(), role }),
    onSuccess: (result) => {
      setSearch('');
      setSelected(null);
      setUserId('');
      setRole('LAB_STAFF');
      setErrors({});
      onAdded(result.membership);
    },
    onError: (error) => {
      const fieldErrors = fieldErrorsFrom(error);
      setErrors(Object.keys(fieldErrors).length > 0 ? fieldErrors : { _form: errorMessage(error) });
    },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!selected && !userId.trim()) next.userId = 'Choose a user or enter their user ID.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    add.mutate();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add facility member"
      description="The user must already have an active account. Membership grants a facility-scoped role; it does not create an account."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {errors._form ? (
          <Alert tone="danger" title="Member could not be added">
            {errors._form}
          </Alert>
        ) : null}
        {canSearchUsers ? (
          <div>
            <TextField
              label="Find user"
              type="search"
              value={search}
              hint="Search by name or email. Requires the platform user directory permission."
              onChange={(event) => {
                setSearch(event.target.value);
                setSelected(null);
              }}
            />
            {users.data && users.data.items.length > 0 ? (
              <ul className="mt-2 divide-y divide-line rounded-control border border-line">
                {users.data.items.map((user) => (
                  <li key={user.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(user);
                        setUserId(user.id);
                      }}
                      aria-pressed={selected?.id === user.id}
                      className={[
                        'flex min-h-11 w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm',
                        selected?.id === user.id ? 'bg-brand-50' : 'hover:bg-canvas',
                      ].join(' ')}
                    >
                      <span className="font-medium text-ink">{user.name ?? user.email}</span>
                      <span className="text-xs text-ink-muted">{user.email}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {selected ? (
              <p className="mt-2 text-sm text-ink">
                Selected: <span className="font-medium">{selected.name ?? selected.email}</span>
              </p>
            ) : null}
          </div>
        ) : (
          <TextField
            label="User ID"
            required
            value={userId}
            error={errors.userId}
            hint="Your role cannot search the user directory, so enter the target user's identifier."
            onChange={(event) => setUserId(event.target.value)}
          />
        )}
        <SelectField
          label="Facility role"
          value={role}
          onChange={(event) => setRole(event.target.value)}
        >
          {FACILITY_ROLES.map((value) => (
            <option key={value} value={value}>
              {humanize(value)}
            </option>
          ))}
        </SelectField>
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <Button variant="secondary" onClick={onClose} disabled={add.isPending}>
            Cancel
          </Button>
          <Button type="submit" busy={add.isPending} loadingLabel="Adding...">
            Add member
          </Button>
        </div>
      </form>
    </Modal>
  );
}
