import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useToast } from '../../components/ui/useToast';
import { openNotificationStream } from '../../lib/api/notifications';
import type { NotificationView } from '../../lib/api/types';

const MAX_SEEN_IDS = 250;

/**
 * Subscribes to the authenticated notification SSE stream.
 *
 * - EventSource reconnects natively and re-sends `Last-Event-ID`; the server
 *   replays missed events, so ids are de-duplicated here.
 * - If the browser fully closes the stream, an exponential-backoff reconnect
 *   is scheduled (capped at 30 seconds).
 * - Only high-signal fields are announced; the full body is not dumped into a
 *   live region to avoid interrupting screen-reader users mid-task.
 */
export function useNotificationStream(enabled: boolean) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const seen = useRef(new Set<string>());

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') return;

    let source: EventSource | null = null;
    let stopped = false;
    let attempts = 0;
    let reconnectTimer: number | undefined;

    function connect() {
      source = openNotificationStream();

      source.addEventListener('ready', () => {
        attempts = 0;
      });

      source.addEventListener('notification.created', (event) => {
        const message = event as MessageEvent<string>;
        let parsed: NotificationView | null = null;
        try {
          parsed = JSON.parse(message.data) as NotificationView;
        } catch {
          parsed = null;
        }

        if (parsed) {
          if (seen.current.has(parsed.id)) return;
          seen.current.add(parsed.id);
          if (seen.current.size > MAX_SEEN_IDS) {
            const first = seen.current.values().next().value;
            if (first) seen.current.delete(first);
          }
          notify({
            title: parsed.title,
            description: parsed.body,
            tone:
              parsed.priority === 'CRITICAL' || parsed.priority === 'HIGH'
                ? 'error'
                : parsed.priority === 'LOW'
                  ? 'info'
                  : 'info',
          });
        }
        void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      });

      source.onerror = () => {
        if (stopped) return;
        source?.close();
        if (source?.readyState === EventSource.CLOSED) {
          attempts += 1;
          const delay = Math.min(30_000, 1_000 * 2 ** (attempts - 1));
          reconnectTimer = window.setTimeout(connect, delay);
        }
      };
    }

    connect();

    return () => {
      stopped = true;
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [enabled, queryClient, notify]);
}
