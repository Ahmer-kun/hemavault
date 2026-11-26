import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { buttonClass } from '../../components/ui/buttonStyles';
import { Card, CardBody } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { useToast } from '../../components/ui/useToast';
import { errorMessage } from '../../lib/api/client';
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from '../../lib/api/notifications';
import type { NotificationPreference } from '../../lib/api/types';
import { humanize } from '../../lib/format';

const TYPES = [
  'EMERGENCY_REQUEST',
  'REQUEST_SUBMITTED',
  'REQUEST_APPROVED',
  'REQUEST_REJECTED',
  'REQUEST_RESERVED',
  'REQUEST_FULFILLED',
  'ISSUANCE_CREATED',
  'ISSUANCE_CONFIRMED',
  'TRANSFER_REQUESTED',
  'TRANSFER_APPROVED',
  'TRANSFER_DISPATCHED',
  'TRANSFER_RECEIVED',
  'TRANSFER_REJECTED',
  'TRANSFER_CANCELLED',
  'SYSTEM',
] as const;

const CHANNELS = ['IN_APP', 'EMAIL', 'SMS'] as const;
const LOCKED_TYPES = new Set<string>(['EMERGENCY_REQUEST']);
const LOCKED_CHANNELS = new Set<string>(['IN_APP']);

type Type = (typeof TYPES)[number];
type Channel = (typeof CHANNELS)[number];

function key(type: string, channel: string) {
  return `${type}:${channel}`;
}

export function NotificationPreferencesPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const [dirty, setDirty] = useState(false);

  const query = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: getNotificationPreferences,
  });

  const stored = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const preference of query.data?.preferences ?? []) {
      map[key(preference.type, preference.channel)] = preference.enabled;
    }
    return map;
  }, [query.data]);

  useEffect(() => {
    setDraft(stored);
    setDirty(false);
  }, [stored]);

  const save = useMutation({
    mutationFn: (preferences: NotificationPreference[]) =>
      updateNotificationPreferences(preferences),
    onSuccess: (result) => {
      queryClient.setQueryData(['notifications', 'preferences'], result);
      notify({ title: 'Notification preferences saved', tone: 'success' });
      setDirty(false);
    },
    onError: (error) =>
      notify({
        title: 'Preferences could not be saved',
        description: errorMessage(error),
        tone: 'error',
      }),
  });

  function toggle(type: Type, channel: Channel, enabled: boolean) {
    setDraft((current) => ({ ...current, [key(type, channel)]: enabled }));
    setDirty(true);
  }

  function onSave() {
    const changes: NotificationPreference[] = [];
    for (const type of TYPES) {
      for (const channel of CHANNELS) {
        const id = key(type, channel);
        const next = draft[id] ?? true;
        const previous = stored[id] ?? true;
        if (next !== previous) {
          changes.push({ type, channel, enabled: next });
        }
      }
    }
    if (changes.length === 0) {
      notify({ title: 'No changes to save', tone: 'info' });
      return;
    }
    save.mutate(changes);
  }

  return (
    <div>
      <PageHeader
        title="Notification preferences"
        description="Choose which channels deliver each operational event type. Critical emergency alerts always remain enabled in the application."
        breadcrumbs={[{ label: 'Notifications', to: '/notifications' }, { label: 'Preferences' }]}
        actions={
          <>
            <Link to="/notifications" className={buttonClass('secondary', 'md')}>
              Back to notifications
            </Link>
            <Button
              onClick={onSave}
              busy={save.isPending}
              loadingLabel="Saving…"
              disabled={!dirty || query.isPending}
            >
              Save changes
            </Button>
          </>
        }
      />

      <Alert tone="warning" title="Critical alerts cannot be muted">
        Emergency request alerts and in-app delivery for critical events are always on. Preferences
        apply to the remaining event types and channels.
      </Alert>

      <Card className="mt-4">
        <CardBody padded={false}>
          {query.isPending ? <LoadingState label="Loading preferences…" /> : null}
          {query.isError ? (
            <ErrorState
              title="Preferences could not be loaded"
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : null}
          {query.data ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
                <caption className="px-4 py-3 text-left text-sm text-ink-muted">
                  Event types and delivery channels. Checked means enabled.
                </caption>
                <thead>
                  <tr className="border-b border-line bg-canvas/60">
                    <th
                      scope="col"
                      className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                    >
                      Event type
                    </th>
                    {CHANNELS.map((channel) => (
                      <th
                        key={channel}
                        scope="col"
                        className="px-4 py-2.5 text-center text-xs font-semibold uppercase tracking-wide text-ink-muted"
                      >
                        {humanize(channel)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {TYPES.map((type) => (
                    <tr key={type} className="border-b border-line last:border-b-0">
                      <th
                        scope="row"
                        className="px-4 py-2.5 text-left text-sm font-medium text-ink"
                      >
                        {humanize(type)}
                        {LOCKED_TYPES.has(type) ? (
                          <span className="ml-2 text-xs font-normal text-ink-muted">
                            (critical)
                          </span>
                        ) : null}
                      </th>
                      {CHANNELS.map((channel) => {
                        const id = key(type, channel);
                        const locked = LOCKED_TYPES.has(type) && LOCKED_CHANNELS.has(channel);
                        const checked = locked ? true : (draft[id] ?? true);
                        return (
                          <td key={channel} className="px-4 py-2.5 text-center">
                            <input
                              type="checkbox"
                              className="size-5 rounded border-line accent-brand-700"
                              checked={checked}
                              disabled={locked}
                              onChange={(event) => toggle(type, channel, event.target.checked)}
                              aria-label={`${humanize(type)} via ${humanize(channel)}${locked ? ' (always on)' : ''}`}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
