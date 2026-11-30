import { useEffect, useRef, useState } from 'react';
import { WS_BASE_URL } from '@/app/config';
import { isDemoMode, services } from '@/services';
import { API_ENDPOINTS } from '@/services/api/endpoints';
import { mapSessionMessage } from '@/services/api/mappers';
import type { SessionMessage } from '@/types';

export type ChatSocketStatus = 'disabled' | 'connecting' | 'open' | 'closed';

function socketUrl(sessionId: string, ticket: string): string {
  return `${WS_BASE_URL}${API_ENDPOINTS.sessions.socket(sessionId)}?ticket=${encodeURIComponent(ticket)}`;
}

/**
 * Keeps a native WebSocket open for one session chat and delivers incoming
 * messages as soon as the backend persists them. Reconnects with exponential
 * backoff when the connection drops.
 */
export function useSessionChatSocket(
  sessionId: string,
  onMessage: (message: SessionMessage) => void,
  enabled = true,
): ChatSocketStatus {
  const [status, setStatus] = useState<ChatSocketStatus>(isDemoMode ? 'disabled' : 'connecting');
  const onMessageRef = useRef(onMessage);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    if (isDemoMode || !enabled) return;

    let disposed = false;
    let socket: WebSocket | null = null;
    let retryTimer: number | undefined;
    let attempt = 0;

    const scheduleReconnect = () => {
      if (disposed) return;
      const delay = Math.min(1_000 * 2 ** attempt, 15_000);
      attempt += 1;
      retryTimer = window.setTimeout(() => void connect(), delay);
    };

    const connect = async () => {
      if (disposed) return;
      setStatus('connecting');

      try {
        const ticket = await services.sessions.createChatTicket(sessionId);
        if (disposed) return;

        const next = new WebSocket(socketUrl(sessionId, ticket));
        socket = next;

        next.onopen = () => {
          if (disposed) return;
          attempt = 0;
          setStatus('open');
        };

        next.onmessage = (event) => {
          if (disposed) return;
          try {
            const payload = JSON.parse(String(event.data)) as {
              type?: string;
              message?: unknown;
            };
            if (payload.type === 'message' && payload.message) {
              onMessageRef.current(mapSessionMessage(payload.message));
            }
          } catch {
            /* Ignore malformed frames; the REST history remains authoritative. */
          }
        };

        next.onclose = () => {
          if (disposed) return;
          setStatus('closed');
          scheduleReconnect();
        };

        next.onerror = () => {
          // `onclose` follows and owns the reconnect.
        };
      } catch {
        if (disposed) return;
        setStatus('closed');
        scheduleReconnect();
      }
    };

    void connect();

    return () => {
      disposed = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      socket?.close();
    };
  }, [sessionId, enabled]);

  return status;
}
