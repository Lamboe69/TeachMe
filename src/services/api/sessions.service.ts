import { apiClient } from './client';
import { API_ENDPOINTS } from './endpoints';
import { mapList, mapSession, mapSessionMessage } from './mappers';
import type { CreateSessionRequest, UpdateSessionStatusRequest } from '@/types/api';
import type { CancelPreview, Session, SessionMessage } from '@/types';

export async function listMine(): Promise<Session[]> {
  const { data } = await apiClient.get(API_ENDPOINTS.sessions.mine);
  return mapList(data, mapSession);
}

export async function get(id: string): Promise<Session> {
  const { data } = await apiClient.get(API_ENDPOINTS.sessions.byId(id));
  const record = (data ?? {}) as Record<string, unknown>;
  const nested = (record['data'] ?? record['session'] ?? record) as Record<string, unknown>;
  return mapSession(nested);
}

export async function create(payload: CreateSessionRequest): Promise<Session> {
  const { data } = await apiClient.post(API_ENDPOINTS.sessions.create, payload);
  const record = (data ?? {}) as Record<string, unknown>;
  const nested = (record['data'] ?? record['session'] ?? record) as Record<string, unknown>;
  return mapSession(nested);
}

export async function updateStatus(
  id: string,
  status: UpdateSessionStatusRequest['status'],
  reason?: string,
  cancellationReason?: string,
): Promise<Session> {
  const body: UpdateSessionStatusRequest = { status };
  if (reason?.trim()) body.reason = reason.trim();
  if (cancellationReason?.trim()) body.cancellationReason = cancellationReason.trim();
  const { data } = await apiClient.patch(API_ENDPOINTS.sessions.status(id), body);
  const record = (data ?? {}) as Record<string, unknown>;
  const nested = (record['data'] ?? record['session'] ?? record) as Record<string, unknown>;
  return mapSession(nested);
}

/** Fetch penalty figures before the user confirms cancellation. */
export async function getCancelPreview(id: string): Promise<CancelPreview> {
  const { data } = await apiClient.get(API_ENDPOINTS.sessions.cancelPreview(id));
  return data as CancelPreview;
}

/** Request or accept a mutual (no-penalty) cancellation. */
export async function requestMutualCancel(id: string, cancellationReason?: string): Promise<Session> {
  const { data } = await apiClient.post(API_ENDPOINTS.sessions.mutualCancel(id),
    cancellationReason ? { cancellationReason } : {});
  const record = (data ?? {}) as Record<string, unknown>;
  const nested = (record['data'] ?? record['session'] ?? record) as Record<string, unknown>;
  return mapSession(nested);
}

/** Report a problem with a session that has started; the fee is held for admin review. */
export async function raiseDispute(id: string, reason: string): Promise<Session> {
  const { data } = await apiClient.post(API_ENDPOINTS.sessions.dispute(id), { reason });
  return mapSession(data);
}

/** Messages for a paid session. Only participants can read them. */
export async function listMessages(sessionId: string): Promise<SessionMessage[]> {
  const { data } = await apiClient.get(API_ENDPOINTS.sessions.messages(sessionId));
  return mapList(data, mapSessionMessage);
}

/** Send a message to the other party after the session fee is paid. */
export async function sendMessage(sessionId: string, body: string): Promise<SessionMessage> {
  const { data } = await apiClient.post(API_ENDPOINTS.sessions.messages(sessionId), { body });
  const record = (data ?? {}) as Record<string, unknown>;
  const nested = (record['data'] ?? record['message'] ?? record) as Record<string, unknown>;
  return mapSessionMessage(nested);
}

/** Fetch a one-minute ticket for opening the live chat socket. */
export async function createChatTicket(sessionId: string): Promise<string> {
  const { data } = await apiClient.post(API_ENDPOINTS.sessions.wsTicket(sessionId));
  const record = (data ?? {}) as Record<string, unknown>;
  const nested = (record['data'] ?? record) as Record<string, unknown>;
  const ticket = nested['ticket'] ?? nested['token'];
  if (typeof ticket !== 'string' || !ticket.trim()) {
    throw new Error('The server did not return a chat ticket.');
  }
  return ticket.trim();
}
