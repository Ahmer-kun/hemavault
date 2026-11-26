import { apiOrigin } from '../env';
import { apiFetch } from './client';
import type { NotificationPage, NotificationPreference, NotificationView } from './types';

export function listNotifications(params: {
  unreadOnly?: boolean;
  type?: string;
  limit?: number;
  offset?: number;
}) {
  return apiFetch<NotificationPage>('/notifications', { query: params });
}

export function markNotificationRead(notificationId: string) {
  return apiFetch<NotificationView>(`/notifications/${notificationId}/read`, { method: 'POST' });
}

export function markAllNotificationsRead() {
  return apiFetch<{ updated: number }>('/notifications/read-all', { method: 'POST' });
}

export function getNotificationPreferences() {
  return apiFetch<{ preferences: NotificationPreference[] }>('/notifications/preferences');
}

export function updateNotificationPreferences(preferences: NotificationPreference[]) {
  return apiFetch<{ preferences: NotificationPreference[] }>('/notifications/preferences', {
    method: 'POST',
    body: { preferences },
  });
}

/**
 * Opens the SSE stream using the HTTP-only session cookie. EventSource cannot set
 * custom headers, but the stream endpoint only requires an authenticated session.
 * The browser automatically re-sends `Last-Event-ID` on reconnect because the server
 * stamps every notification event with an id.
 */
export function openNotificationStream(): EventSource {
  return new EventSource(`${apiOrigin}/api/v1/notifications/stream`, { withCredentials: true });
}
