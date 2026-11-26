import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { buttonClass } from '../../components/ui/buttonStyles';
import { Card, CardBody } from '../../components/ui/Card';
import { CheckboxField } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { useToast } from '../../components/ui/useToast';
import { errorMessage } from '../../lib/api/client';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../lib/api/notifications';
import type { NotificationView } from '../../lib/api/types';
import { formatDateTime, formatRelative, humanize } from '../../lib/format';

const PAGE_SIZE = 25;

function priorityTone(priority: NotificationView['priority']) {
  switch (priority) {
    case 'CRITICAL':
      return 'critical' as const;
    case 'HIGH':
      return 'danger' as const;
    case 'NORMAL':
      return 'info' as const;
    default:
      return 'neutral' as const;
  }
}

function resourceLink(notification: NotificationView): string | null {
  if (!notification.resourceId) return null;
  if (notification.resourceType === 'BloodRequest') return `/requests/${notification.resourceId}`;
  if (notification.resourceType === 'Transfer') return `/transfers/${notification.resourceId}`;
  return null;
}

export function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [offset, setOffset] = useState(0);
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const query = useQuery({
    queryKey: ['notifications', 'list', unreadOnly, offset],
    queryFn: () => listNotifications({ unreadOnly, limit: PAGE_SIZE, offset }),
  });

  const markOne = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (error) =>
      notify({ title: 'Could not mark as read', description: errorMessage(error), tone: 'error' }),
  });

  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: (result) => {
      notify({
        title:
          result.updated > 0 ? `${result.updated} notification(s) marked read` : 'Nothing to mark',
        tone: 'success',
      });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (error) =>
      notify({
        title: 'Could not mark all as read',
        description: errorMessage(error),
        tone: 'error',
      }),
  });

  const items = query.data?.items ?? [];

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Operational events addressed to you. New events also arrive live while this workspace is open."
        actions={
          <>
            <Link to="/notifications/preferences" className={buttonClass('secondary', 'md')}>
              Preferences
            </Link>
            <Button
              variant="secondary"
              busy={markAll.isPending}
              loadingLabel="Marking…"
              onClick={() => markAll.mutate()}
              disabled={!query.data || query.data.unreadCount === 0}
            >
              Mark all as read
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <CheckboxField
          label="Show unread only"
          checked={unreadOnly}
          onChange={(event) => {
            setUnreadOnly(event.target.checked);
            setOffset(0);
          }}
        />
        {query.data ? (
          <Badge tone={query.data.unreadCount > 0 ? 'info' : 'neutral'}>
            {query.data.unreadCount} unread
          </Badge>
        ) : null}
      </div>

      <Card>
        <CardBody padded={false}>
          {query.isPending ? <LoadingState label="Loading notifications…" /> : null}
          {query.isError ? (
            <ErrorState
              title="Notifications could not be loaded"
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : null}
          {query.data && items.length === 0 ? (
            <EmptyState
              title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
              description={
                unreadOnly
                  ? 'Switch off the unread filter to review your notification history.'
                  : 'Operational events relevant to you will appear here.'
              }
              icon="notifications"
            />
          ) : null}
          {items.length > 0 ? (
            <ul className="divide-y divide-line">
              {items.map((notification) => {
                const link = resourceLink(notification);
                const unread = notification.readAt === null;
                return (
                  <li
                    key={notification.id}
                    className={unread ? 'bg-brand-50/30 px-4 py-4' : 'px-4 py-4'}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={priorityTone(notification.priority)}>
                            {humanize(notification.priority)}
                          </Badge>
                          <Badge tone="neutral">{humanize(notification.type)}</Badge>
                          {unread ? <Badge tone="info">Unread</Badge> : null}
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-ink">
                          {notification.title}
                        </p>
                        <p className="mt-0.5 text-sm text-ink-muted">{notification.body}</p>
                        <p
                          className="mt-1 text-xs text-ink-muted"
                          title={formatDateTime(notification.createdAt)}
                        >
                          {formatRelative(notification.createdAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {link ? (
                          <Link to={link} className={buttonClass('secondary', 'sm')}>
                            Open record
                          </Link>
                        ) : null}
                        {unread ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            busy={markOne.isPending && markOne.variables === notification.id}
                            onClick={() => markOne.mutate(notification.id)}
                          >
                            Mark as read
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {query.data && query.data.total > PAGE_SIZE ? (
            <Pagination
              total={query.data.total}
              limit={PAGE_SIZE}
              offset={offset}
              onChange={setOffset}
              label="Notification pages"
            />
          ) : null}
        </CardBody>
      </Card>

      {markOne.isError ? (
        <Alert tone="danger" title="A notification could not be updated">
          {errorMessage(markOne.error)}
        </Alert>
      ) : null}
    </div>
  );
}
