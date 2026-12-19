import { useEffect, useRef, useState } from 'react';
import { WS_BASE_URL } from '@/app/config';
import { isDemoMode, services } from '@/services';
import { API_ENDPOINTS } from '@/services/api/endpoints';
import { mapSessionMessage } from '@/services/api/mappers';
import { toAppError } from '@/utils/apiError';
import type { SessionMessage } from '@/types';

export type ChatSocketStatus = 'disabled' | 'connecting' | 'open' | 'closed';

function socketUrl(sessionId: string, ticket: string): string {
  return `${WS_BASE_URL}${API_ENDPOINTS.sessions.socket(sessionId)}?ticket=${encodeURIComponent(ticket)}`;
}

/**
 * Close codes after which retrying cannot succeed: 1008 policy violation
 * (bad/expired ticket, not a participant) and the 4000-4499 application range
 * that mirrors HTTP 4xx.
 */
function isPermanentClose(code: number): boolean {
  return code === 1008 || (code >= 4000 && code < 4500);
}

/** A 4xx while minting the ticket (except timeout / rate limit) is final. */
function isPermanentTicketError(error: unknown): boolean {
  const { status } = toAppError(error);
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/**
 * Keeps a native WebSocket open for one session chat and delivers incoming
 * messages as soon as the backend persists them. Reconnects with exponential
 * backoff when the connection drops, calls `onReconnect` once a dropped
 * connection is re-established (so missed messages can be refetched), and
 * gives up when the server signals the client is not allowed to connect.
 */
export function useSessionChatSocket(
  sessionId: string,
  onMessage: (message: SessionMessage) => void,
  enabled = true,
  onReconnect?: () => void,
): ChatSocketStatus {
  const [status, setStatus] = useState<ChatSocketStatus>(isDemoMode ? 'disabled' : 'connecting');
  const onMessageRef = useRef(onMessage);
  const onReconnectRef = useRef(onReconnect);

  useEffect(() => {
    onMessageRef.current = onMessage;
    onReconnectRef.current = onReconnect;
  }, [onMessage, onReconnect]);

  useEffect(() => {
    if (isDemoMode || !enabled) return;

    let disposed = false;
    let socket: WebSocket | null = null;
    let retryTimer: number | undefined;
    let attempt = 0;
    let hasOpened = false;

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
          // Messages sent while we were disconnected never arrived as frames.
          if (hasOpened) onReconnectRef.current?.();
          hasOpened = true;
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

        next.onclose = (event) => {
          if (disposed) return;
          setStatus('closed');
          if (isPermanentClose(event.code)) return;
          scheduleReconnect();
        };

        next.onerror = () => {
          // `onclose` follows and owns the reconnect.
        };
      } catch (error) {
        if (disposed) return;
        setStatus('closed');
        if (isPermanentTicketError(error)) return;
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
