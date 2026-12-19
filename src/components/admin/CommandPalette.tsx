import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CalendarCheck, CornerDownLeft, Megaphone, Search, Zap, type LucideIcon } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { cn } from '@/utils/cn';
import type { AdminSession, AdminUser } from '@/services/admin.types';
import { ADMIN_NAV, type AdminSection } from './adminNav';
import { fuzzyScore } from './analytics';
import { RolePill, StatusPill } from './ui';

type Item = {
  id: string;
  group: 'Quick actions' | 'Go to' | 'Users' | 'Sessions';
  label: string;
  sub?: string;
  icon?: LucideIcon;
  user?: AdminUser;
  session?: AdminSession;
  keywords: string;
  run: () => void;
};

const GROUP_ORDER: Item['group'][] = ['Quick actions', 'Go to', 'Users', 'Sessions'];

const shortDate = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Kampala' })
    : '';

export function CommandPalette({
  open,
  onClose,
  users,
  sessions,
}: {
  open: boolean;
  onClose: () => void;
  users: AdminUser[] | null;
  sessions: AdminSession[] | null;
}) {
  const [, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => inputRef.current?.focus());
    return () => previous?.focus();
  }, [open]);

  const allItems = useMemo<Item[]>(() => {
    const go = (next: Record<string, string>) => {
      setParams(next);
      window.scrollTo({ top: 0 });
      onClose();
    };
    const nav = (id: AdminSection) => go(id === 'overview' ? {} : { section: id });
    const items: Item[] = [
      {
        id: 'action-announce',
        group: 'Quick actions',
        label: 'Publish announcement',
        sub: 'Show a banner to students and tutors',
        icon: Megaphone,
        keywords: 'publish announcement banner message broadcast',
        run: () => go({ section: 'announcements', compose: '1' }),
      },
      {
        id: 'action-disputes',
        group: 'Quick actions',
        label: 'Open disputes',
        sub: 'Sessions waiting for a decision',
        icon: AlertTriangle,
        keywords: 'open disputes review resolve',
        run: () => nav('disputes'),
      },
      {
        id: 'action-vetting',
        group: 'Quick actions',
        label: 'Verify tutors',
        sub: 'Tutors waiting for a verified badge',
        icon: Zap,
        keywords: 'verify tutors vetting badge',
        run: () => nav('tutors'),
      },
      ...ADMIN_NAV.map<Item>((n) => ({
        id: `nav-${n.id}`,
        group: 'Go to',
        label: n.label,
        sub: n.description,
        icon: n.icon,
        keywords: `${n.label} ${n.description} ${n.group}`,
        run: () => nav(n.id),
      })),
    ];
    for (const u of users ?? []) {
      items.push({
        id: `user-${u.id}`,
        group: 'Users',
        label: u.fullName,
        sub: u.email,
        user: u,
        keywords: `${u.fullName} ${u.email} ${u.phone ?? ''}`,
        run: () => go({ section: 'users', user: u.id }),
      });
    }
    for (const s of sessions ?? []) {
      items.push({
        id: `session-${s.id}`,
        group: 'Sessions',
        label: s.subject,
        sub: `${s.student.fullName} with ${s.tutor.fullName}${s.scheduledAt ? ` · ${shortDate(s.scheduledAt)}` : ''}`,
        icon: CalendarCheck,
        session: s,
        keywords: `${s.subject} ${s.student.fullName} ${s.tutor.fullName}`,
        run: () => go({ section: 'sessions', session: s.id }),
      });
    }
    return items;
  }, [users, sessions, setParams, onClose]);

  const results = useMemo(() => {
    const q = query.trim();
    if (!q) {
      return allItems.filter((i) => i.group === 'Quick actions' || i.group === 'Go to');
    }
    const scored = allItems
      .map((item) => ({ item, score: fuzzyScore(q, item.keywords) }))
      // Pages and actions need a direct (substring) hit; people and sessions match fuzzily.
      .filter((r) => (r.item.group === 'Users' || r.item.group === 'Sessions' ? r.score >= 0 : r.score >= 500));
    const out: Item[] = [];
    for (const group of GROUP_ORDER) {
      const limit = group === 'Users' || group === 'Sessions' ? 8 : 5;
      out.push(
        ...scored
          .filter((r) => r.item.group === group)
          .sort((a, b) => b.score - a.score)
          .slice(0, limit)
          .map((r) => r.item),
      );
    }
    return out;
  }, [allItems, query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      results[active]?.run();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'Tab') {
      e.preventDefault();
    }
  };

  let lastGroup: string | null = null;

  return (
    <div className="fixed inset-0 z-[75] flex items-start justify-center p-3 pt-[10vh] sm:p-6 sm:pt-[12vh]">
      <button
        type="button"
        aria-label="Close search"
        tabIndex={-1}
        className="admin-fade-in absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search the admin console"
        onKeyDown={onKeyDown}
        className="admin-pop-in relative flex max-h-[72vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-[0_32px_80px_-20px_rgba(15,23,42,0.5)]"
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Search className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="Search users, sessions, pages…"
            className="h-14 flex-1 bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-400"
            role="combobox"
            aria-expanded="true"
            aria-controls="admin-command-list"
            aria-activedescendant={results[active] ? `cmd-${results[active].id}` : undefined}
            aria-autocomplete="list"
          />
          <kbd className="hidden rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-400 sm:block">
            Esc
          </kbd>
        </div>
        <ul ref={listRef} id="admin-command-list" role="listbox" aria-label="Results" className="admin-scroll flex-1 overflow-y-auto p-2">
          {results.length === 0 ? (
            <li className="px-4 py-10 text-center text-sm text-slate-500">No matches for “{query}”.</li>
          ) : (
            results.map((item, index) => {
              const header = item.group !== lastGroup ? item.group : null;
              lastGroup = item.group;
              const Icon = item.icon;
              const selected = index === active;
              return (
                <li key={item.id} role="presentation">
                  {header ? (
                    <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">{header}</p>
                  ) : null}
                  <div
                    id={`cmd-${item.id}`}
                    role="option"
                    aria-selected={selected}
                    data-index={index}
                    onPointerMove={() => setActive(index)}
                    onClick={() => item.run()}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5',
                      selected ? 'bg-blue-50 ring-1 ring-blue-100' : 'hover:bg-slate-50',
                    )}
                  >
                    {item.user ? (
                      <Avatar name={item.user.fullName} src={item.user.avatarUrl} size="sm" className="h-8 w-8" />
                    ) : Icon ? (
                      <span
                        className={cn(
                          'grid h-8 w-8 shrink-0 place-items-center rounded-lg',
                          selected ? 'bg-[#2563eb] text-white' : 'bg-slate-100 text-slate-500',
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{item.label}</p>
                      {item.sub ? <p className="truncate text-xs text-slate-500">{item.sub}</p> : null}
                    </div>
                    {item.user ? <RolePill role={item.user.role} /> : null}
                    {item.session ? <StatusPill status={item.session.status} /> : null}
                    {selected ? (
                      <CornerDownLeft className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    ) : (
                      <ArrowRight className="h-4 w-4 shrink-0 text-transparent" aria-hidden="true" />
                    )}
                  </div>
                </li>
              );
            })
          )}
        </ul>
        <div className="hidden items-center gap-4 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11px] text-slate-500 sm:flex">
          <span><kbd className="font-sans font-semibold">↑↓</kbd> to move</span>
          <span><kbd className="font-sans font-semibold">Enter</kbd> to open</span>
          <span><kbd className="font-sans font-semibold">Esc</kbd> to close</span>
          <span className="ml-auto tabular-nums">{results.length} result{results.length === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  );
}
