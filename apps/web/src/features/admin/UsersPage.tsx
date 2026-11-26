import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Alert } from '../../components/ui/Alert';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { DataTable } from '../../components/ui/DataTable';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { SelectField, TextField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { useToast } from '../../components/ui/useToast';
import { assignGlobalRole, listUsers, removeGlobalRole } from '../../lib/api/admin';
import { errorMessage } from '../../lib/api/client';
import type { UserListItem } from '../../lib/api/types';
import { formatDateTime, humanize } from '../../lib/format';
import { useAuth } from '../auth/useAuth';

const PAGE_SIZE = 25;
const GLOBAL_ROLES = ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'AUDITOR'];

export function UsersPage() {
  const { can, me } = useAuth();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<{ userId: string; role: string; email: string } | null>(
    null,
  );

  const query = useQuery({
    queryKey: ['users', 'list', search, offset],
    queryFn: () => listUsers({ search: search || undefined, limit: PAGE_SIZE, offset }),
  });

  const canManageRoles = can('user.manage_roles');

  const assign = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) =>
      assignGlobalRole(userId, role),
    onSuccess: (_result, variables) => {
      notify({ title: `Role ${humanize(variables.role)} assigned`, tone: 'success' });
      setRoleDrafts((current) => {
        const next = { ...current };
        delete next[variables.userId];
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (error) =>
      notify({
        title: 'Role could not be assigned',
        description: errorMessage(error),
        tone: 'error',
      }),
  });

  const remove = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) =>
      removeGlobalRole(userId, role),
    onSuccess: (_result, variables) => {
      notify({ title: `Role ${humanize(variables.role)} removed`, tone: 'success' });
      setRemoving(null);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (error) =>
      notify({
        title: 'Role could not be removed',
        description: errorMessage(error),
        tone: 'error',
      }),
  });

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchInput.trim());
    setOffset(0);
  }

  return (
    <div>
      <PageHeader
        title="Platform users"
        description="Accounts and global roles. Facility-scoped memberships are managed from each facility page."
      />

      <Card>
        <CardBody>
          <form onSubmit={onSearch} className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1">
              <TextField
                label="Search users"
                type="search"
                value={searchInput}
                hint="Matches name or email. Leave blank to list all accounts."
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary">
              Search
            </Button>
            {search ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setSearchInput('');
                  setOffset(0);
                }}
              >
                Clear
              </Button>
            ) : null}
          </form>
          {query.isError ? (
            <div className="mt-3">
              <Alert tone="danger" title="User search failed">
                {errorMessage(query.error)}
              </Alert>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card className="mt-4">
        <CardBody padded={false}>
          {query.isPending ? <LoadingState label="Loading users..." /> : null}
          {query.isError ? (
            <ErrorState
              title="Users could not be loaded"
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : null}
          {query.data ? (
            <DataTable<UserListItem>
              caption="Platform users"
              columns={[
                {
                  header: 'User',
                  cell: (user) => (
                    <div>
                      <p className="font-medium text-ink">
                        {user.name ?? 'Unnamed user'}
                        {me?.user.id === user.id ? (
                          <span className="ml-1 text-xs text-ink-muted">(you)</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-ink-muted">{user.email}</p>
                    </div>
                  ),
                },
                {
                  header: 'Status',
                  cell: (user) => (
                    <StatusBadge
                      label={humanize(user.status)}
                      tone={user.status === 'ACTIVE' ? 'success' : 'neutral'}
                    />
                  ),
                },
                {
                  header: 'Global roles',
                  cell: (user) =>
                    user.globalRoles.length === 0 ? (
                      <span className="text-xs text-ink-muted">None</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {user.globalRoles.map((role) => (
                          <span key={role} className="inline-flex items-center gap-1">
                            <Badge tone="info">{humanize(role)}</Badge>
                            {canManageRoles ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setRemoving({ userId: user.id, role, email: user.email })
                                }
                                className="min-h-8 rounded px-1 text-xs font-medium text-red-800 underline hover:bg-red-50"
                                aria-label={`Remove ${humanize(role)} role from ${user.email}`}
                                disabled={remove.isPending}
                              >
                                Remove
                              </button>
                            ) : null}
                          </span>
                        ))}
                      </div>
                    ),
                },
                {
                  header: 'Created',
                  cell: (user) => (
                    <span className="text-xs text-ink-muted">{formatDateTime(user.createdAt)}</span>
                  ),
                },
                ...(canManageRoles
                  ? [
                      {
                        header: 'Assign role',
                        cell: (user: UserListItem) => {
                          const available = GLOBAL_ROLES.filter(
                            (role) => !user.globalRoles.includes(role),
                          );
                          if (available.length === 0) {
                            return <span className="text-xs text-ink-muted">All assigned</span>;
                          }
                          const draft = roleDrafts[user.id] ?? available[0] ?? '';
                          return (
                            <div className="flex flex-wrap items-end gap-2">
                              <SelectField
                                label={`Role for ${user.email}`}
                                labelHidden
                                value={draft}
                                onChange={(event) =>
                                  setRoleDrafts((current) => ({
                                    ...current,
                                    [user.id]: event.target.value,
                                  }))
                                }
                              >
                                {available.map((role) => (
                                  <option key={role} value={role}>
                                    {humanize(role)}
                                  </option>
                                ))}
                              </SelectField>
                              <Button
                                size="sm"
                                variant="secondary"
                                busy={assign.isPending && assign.variables?.userId === user.id}
                                onClick={() => assign.mutate({ userId: user.id, role: draft })}
                              >
                                Assign
                              </Button>
                            </div>
                          );
                        },
                      },
                    ]
                  : []),
              ]}
              rows={query.data.items}
              getRowKey={(user) => user.id}
              emptyTitle="No users match this search"
              emptyDescription="Adjust the search term, or clear it to list all accounts."
              footer={
                query.data.total > 0 ? (
                  <Pagination
                    label="User pagination"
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

      <p className="mt-3 text-xs text-ink-muted">
        Account suspension and profile corrections are not exposed by the current API surface;
        raising this in the backend roadmap is preferable to a non-functional control.
      </p>

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) remove.mutate({ userId: removing.userId, role: removing.role });
        }}
        title="Remove global role?"
        description={
          removing
            ? `${removing.email} will lose the ${humanize(removing.role)} global role. Existing audit records are unaffected.`
            : ''
        }
        confirmLabel="Remove role"
        tone="danger"
        busy={remove.isPending}
        error={remove.isError ? errorMessage(remove.error) : null}
      />
    </div>
  );
}
