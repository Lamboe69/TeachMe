import { useEffect, useRef, useState } from 'react';
import { Lock, MessageSquare, MessagesSquare, Send } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useSessionChatSocket } from '@/hooks/useSessionChatSocket';
import { services } from '@/services';
import { toAppError } from '@/utils/apiError';
import { getSessionActions } from '@/utils/sessionPermissions';
import type { Session, SessionMessage } from '@/types';

function mergeMessages(
  current: SessionMessage[] | null,
  incoming: SessionMessage[],
): SessionMessage[] {
  const byId = new Map<string, SessionMessage>();
  for (const message of current ?? []) {
    if (message.id) byId.set(message.id, message);
  }
  for (const message of incoming) {
    const key = message.id || `${message.senderId}-${message.createdAt}-${message.body}`;
    byId.set(key, message);
  }
  return [...byId.values()].sort((a, b) => {
    const left = a.createdAt ? Date.parse(a.createdAt) : 0;
    const right = b.createdAt ? Date.parse(b.createdAt) : 0;
    return left - right;
  });
}

export function SessionChat({ session }: { session: Session }) {
  const { user } = useAuth();
  const toast = useToast();
  const sessionId = session.id;
  const canMessage = getSessionActions(session, user).canMessage;
  const { data, loading, error, setData } = useAsyncData(
    () => services.sessions.listMessages(sessionId),
    [sessionId],
  );
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const messages = data ?? [];
  const socketStatus = useSessionChatSocket(
    sessionId,
    (message) => {
      setData((current) => mergeMessages(current, [message]));
    },
    !loading,
    () => {
      // Refetch history after a reconnect so nothing sent during the gap is lost.
      services.sessions
        .listMessages(sessionId)
        .then((history) => setData((current) => mergeMessages(current, history)))
        .catch(() => {
          /* The live socket is back; a failed catch-up is not worth an error toast. */
        });
    },
  );

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;

    setSending(true);
    setSendError(null);
    try {
      const message = await services.sessions.sendMessage(sessionId, text);
      setData((current) => mergeMessages(current, [message]));
      setBody('');
    } catch (caught) {
      const appError = toAppError(caught);
      setSendError(appError.message);
      toast.error('Message not sent', appError.message);
    } finally {
      setSending(false);
    }
  }

  const otherParty = session.student.id === user?.id ? session.tutor : session.student;

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="icon-tile icon-tile-cobalt h-10 w-10 rounded-xl">
            <MessageSquare className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-white">Chat</h2>
            <p className="truncate text-xs text-white/55">with {otherParty.fullName}</p>
          </div>
        </div>
        {socketStatus !== 'disabled' ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-semibold text-white/65"
            aria-live="polite"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                socketStatus === 'open'
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                  : socketStatus === 'connecting'
                    ? 'bg-amber-300'
                    : 'bg-red-300'
              }`}
              aria-hidden="true"
            />
            {socketStatus === 'open'
              ? 'Live'
              : socketStatus === 'connecting'
                ? 'Connecting…'
                : 'Reconnecting…'}
          </span>
        ) : null}
      </div>

      <p className="px-5 pt-4 text-sm text-white/60 sm:px-6">
        {canMessage
          ? 'You can message each other now that the session fee has been paid. Keep arrangements in this chat so both sides have a record.'
          : 'Chat is only available while the session fee is held in escrow. Messages are locked once a session is cancelled, rejected, or completed.'}
      </p>

      <div
        ref={listRef}
        className="mx-5 mt-4 max-h-96 min-h-40 space-y-4 overflow-y-auto rounded-2xl border border-white/[0.06] bg-night-950/40 p-4 sm:mx-6"
        aria-live="polite"
      >
        {loading ? (
          <div className="space-y-3" aria-label="Loading messages">
            <div className="shimmer h-12 w-2/3 rounded-2xl" />
            <div className="shimmer ml-auto h-12 w-1/2 rounded-2xl" />
            <span className="sr-only">Loading messages…</span>
          </div>
        ) : error ? (
          <p className="text-sm text-red-300">{error.message}</p>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center">
            <span className="icon-tile icon-tile-violet h-12 w-12 rounded-2xl">
              <MessagesSquare className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 max-w-xs text-sm text-white/60">
              No messages yet. Say hello and confirm where you will meet.
            </p>
          </div>
        ) : (
          messages.map((message) => {
            const mine = message.senderId === user?.id;
            return (
              <div key={message.id} className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}>
                {!mine ? (
                  <span className="hidden sm:block">
                    <Avatar name={message.senderName || otherParty.fullName} size="sm" />
                  </span>
                ) : null}
                <div
                  className={`max-w-[85%] px-4 py-2.5 text-sm sm:max-w-[75%] ${
                    mine
                      ? 'rounded-2xl rounded-br-md bg-gradient-to-br from-cobalt-400 to-cobalt-600 text-white shadow-[0_10px_24px_-14px_rgba(21,88,201,0.9)]'
                      : 'rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.06] text-white/85'
                  }`}
                >
                  <p className={`text-xs font-semibold ${mine ? 'text-white/80' : 'text-cobalt-200'}`}>
                    {mine ? 'You' : message.senderName}
                  </p>
                  <p className="mt-1 whitespace-pre-line break-words leading-relaxed">{message.body}</p>
                  {message.createdAt ? (
                    <p className={`num mt-1 text-right text-[11px] ${mine ? 'text-white/70' : 'text-white/50'}`}>
                      {new Date(message.createdAt).toLocaleTimeString('en-GB', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      {canMessage ? (
        <form onSubmit={handleSubmit} className="p-5 sm:p-6">
          <label htmlFor="chat-message" className="sr-only">Message</label>
          <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-night-950/50 p-2 transition focus-within:border-cobalt-400 focus-within:shadow-[0_0_0_4px_rgba(95,143,255,0.18)]">
            <textarea
              id="chat-message"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={2}
              maxLength={1000}
              placeholder="Write a message…"
              className="min-h-12 flex-1 resize-none bg-transparent px-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none"
            />
            <Button type="submit" loading={sending} disabled={!body.trim()} leftIcon={Send} className="shrink-0">
              Send
            </Button>
          </div>
          <p className="num mt-1.5 text-right text-[11px] text-white/45">{body.length}/1000</p>
          {sendError ? <p className="mt-2 text-sm text-red-300">{sendError}</p> : null}
        </form>
      ) : (
        <div className="m-5 flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white/55 sm:m-6">
          <span className="icon-tile h-8 w-8 rounded-lg bg-white/5 text-white/55">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </span>
          Chat is locked
        </div>
      )}
    </Card>
  );
}
