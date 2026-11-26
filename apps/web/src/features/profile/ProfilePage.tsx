import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { TextField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../components/ui/useToast';
import { updateProfile } from '../../lib/api/auth';
import { errorMessage } from '../../lib/api/client';
import { formatDateTime, humanize } from '../../lib/format';
import { humanizeRole } from '../../lib/session';
import { useAuth } from '../auth/useAuth';

export function ProfilePage() {
  const { me, refresh, signOut } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState(me?.user.name ?? '');
  const [signOutAllOpen, setSignOutAllOpen] = useState(false);

  const save = useMutation({
    mutationFn: () => updateProfile(name.trim()),
    onSuccess: async () => {
      await refresh();
      notify({ title: 'Profile updated', tone: 'success' });
    },
    onError: (error) =>
      notify({
        title: 'Profile could not be updated',
        description: errorMessage(error),
        tone: 'error',
      }),
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim().length > 200) return;
    save.mutate();
  }

  if (!me) return null;

  const activeMemberships = me.memberships.filter((membership) => membership.status === 'ACTIVE');

  return (
    <div>
      <PageHeader
        title="Profile settings"
        description="Your account identity and facility access. Roles are assigned by platform or facility administrators."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Account"
            actions={
              <StatusBadge
                label={humanize(me.user.status)}
                tone={me.user.status === 'ACTIVE' ? 'success' : 'neutral'}
              />
            }
          />
          <CardBody>
            <form onSubmit={onSubmit} noValidate className="space-y-4">
              {save.isError ? (
                <Alert tone="danger" title="Profile could not be updated">
                  {errorMessage(save.error)}
                </Alert>
              ) : null}
              <TextField
                label="Display name"
                maxLength={200}
                value={name}
                hint="Shown in the workspace header and audit context. Leave blank to use your email."
                onChange={(event) => setName(event.target.value)}
              />
              <TextField
                label="Email address"
                value={me.user.email}
                readOnly
                disabled
                hint="Email changes are handled by an administrator to preserve verification integrity."
              />
              <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Account created
                  </dt>
                  <dd className="mt-0.5 text-sm text-ink">{formatDateTime(me.user.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Account status
                  </dt>
                  <dd className="mt-0.5 text-sm text-ink">{humanize(me.user.status)}</dd>
                </div>
              </dl>
              <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={save.isPending}
                  onClick={() => setName(me.user.name ?? '')}
                >
                  Reset
                </Button>
                <Button type="submit" busy={save.isPending} loadingLabel="Saving...">
                  Save profile
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Access"
            description="Global roles apply platform-wide. Facility roles apply only at the named facility."
          />
          <CardBody className="space-y-4">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Global roles
              </h3>
              {me.globalRoles.length === 0 ? (
                <p className="mt-1.5 text-sm text-ink-muted">No global roles assigned.</p>
              ) : (
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {me.globalRoles.map((role) => (
                    <li key={role}>
                      <Badge tone="info">{humanizeRole(role)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Facility memberships
              </h3>
              {activeMemberships.length === 0 ? (
                <p className="mt-1.5 text-sm text-ink-muted">No active facility memberships.</p>
              ) : (
                <ul className="mt-1.5 divide-y divide-line rounded-control border border-line">
                  {activeMemberships.map((membership) => (
                    <li
                      key={membership.id}
                      className="flex flex-wrap items-start justify-between gap-2 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">{membership.facilityName}</p>
                        <p className="text-xs text-ink-muted">
                          {membership.organizationName} · {membership.facilityCode}
                        </p>
                      </div>
                      <Badge tone="neutral">{humanizeRole(membership.role)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <p className="text-xs text-ink-muted">
              Need a role change? Contact a platform administrator for global roles, or the facility
              manager for facility roles.
            </p>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Session security"
          description="End every signed-in session across all devices."
        />
        <CardBody>
          <p className="text-sm text-ink-muted">
            If you suspect your account was accessed elsewhere, sign out of all sessions. You will
            need to sign in again on each device.
          </p>
          <div className="mt-3">
            <Button variant="danger" onClick={() => setSignOutAllOpen(true)}>
              Sign out of all sessions
            </Button>
          </div>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={signOutAllOpen}
        onClose={() => setSignOutAllOpen(false)}
        onConfirm={async () => {
          await signOut({ allSessions: true });
          navigate('/sign-in', { replace: true });
        }}
        title="Sign out of all sessions?"
        description="All active sessions for your account will be revoked, including this one. Any unsaved work will be lost."
        confirmLabel="Sign out everywhere"
        tone="danger"
      />
    </div>
  );
}
