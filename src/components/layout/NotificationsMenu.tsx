import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, MessageCircle } from 'lucide-react';
import { notificationToneColor, useNotifications } from '@/hooks/useNotifications';
import { formatRelative } from '@/utils/format';
import type { Review, Session } from '@/types';

/**
 * The notification bell. Everything here is derived from the user's sessions,
 * so it always reflects something they can act on — accept, attend, review.
 */
export function NotificationsMenu({
  sessions,
  isTutor,
  recentReviews,
  userId,
}: {
  sessions: Session[];
  isTutor: boolean;
  recentReviews?: Review[];
  /** Scopes the "last seen" marker to the signed-in account. */
  userId?: string | null;
}) {
  const { notifications, unread, markAllRead } = useNotifications(sessions, isTutor, recentReviews, userId);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const toggle = () => {
    setOpen((value) => {
      const next = !value;
      if (next) markAllRead();
      return next;
    });
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        className={`relative grid h-10 w-10 place-items-center rounded-xl border transition hover:border-cobalt-400/60 hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400 ${
          open ? 'border-cobalt-400/60 bg-white/[0.06] text-white' : 'border-white/10 bg-white/[0.03] text-white/65'
        }`}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-haspopup="true"
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unread > 0 && (
          <span
            className="num absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-volt-400 px-1 text-[10px] font-black text-night-950 shadow-[0_0_0_2px_#070a12,0_0_12px_rgba(212,255,36,0.6)]"
          >
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-cobalt-400/25 bg-night-800/95 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl"
          role="menu"
        >
          <div className="flex items-center justify-between border-b border-white/[0.07] bg-gradient-to-r from-cobalt-500/20 to-transparent px-4 py-3">
            <p className="flex items-center gap-2 font-display text-sm font-bold text-white">
              Notifications
              {notifications.length > 0 ? (
                <span className="num rounded-full bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold text-white/70">{notifications.length}</span>
              ) : null}
            </p>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-white/60 transition hover:bg-white/5 hover:text-white"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <span className="icon-tile icon-tile-emerald mx-auto h-12 w-12 rounded-2xl">
                  <CheckCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="mt-3 text-sm font-semibold text-white">You are all caught up</p>
                <p className="mt-0.5 text-xs text-white/55">New updates will appear here.</p>
              </div>
            ) : (
              notifications.map((item, index) => {
                const color = notificationToneColor(item.tone);
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    onClick={() => setOpen(false)}
                    className={`flex items-start gap-3 px-4 py-3 transition hover:bg-white/[0.05] ${index > 0 ? 'border-t border-white/[0.05]' : ''}`}
                  >
                    <span
                      className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                      style={{ background: `linear-gradient(135deg, ${color}38, ${color}10)` }}
                    >
                      <item.icon className="h-4 w-4" style={{ color }} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-white">{item.title}</span>
                      <span className="mt-0.5 block truncate text-xs text-white/55">{item.body}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-white/50">
                      {formatRelative(new Date(item.at).toISOString())}
                    </span>
                  </Link>
                );
              })
            )}
          </div>

          <Link
            to="/sessions"
            onClick={() => setOpen(false)}
            className="flex items-center justify-center gap-2 border-t border-white/[0.07] px-4 py-3 text-sm font-bold text-volt-400 transition hover:bg-white/5"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> Open messages
          </Link>
        </div>
      )}
    </div>
  );
}
