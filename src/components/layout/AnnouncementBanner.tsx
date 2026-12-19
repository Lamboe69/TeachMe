import { useEffect, useState } from 'react';
import { CheckCircle2, Info, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { services } from '@/services';
import { cn } from '@/utils/cn';
import type { Announcement, AnnouncementTone } from '@/types';

const STORAGE_KEY = 'tutorug.dismissedAnnouncements';

const TONES: Record<AnnouncementTone, { icon: LucideIcon; label: string; frame: string; chip: string; glow: string }> = {
  INFO: {
    icon: Info,
    label: 'Announcement',
    frame: 'border-cobalt-400/30 from-cobalt-500/25 via-cobalt-500/10 to-transparent',
    chip: 'bg-cobalt-500/25 text-cobalt-200 ring-cobalt-400/40',
    glow: 'bg-cobalt-500/40',
  },
  SUCCESS: {
    icon: CheckCircle2,
    label: 'Good news',
    frame: 'border-emerald-400/30 from-emerald-500/20 via-emerald-500/10 to-transparent',
    chip: 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/40',
    glow: 'bg-emerald-500/40',
  },
  WARNING: {
    icon: TriangleAlert,
    label: 'Heads up',
    frame: 'border-amber-400/35 from-amber-500/20 via-amber-500/10 to-transparent',
    chip: 'bg-amber-500/20 text-amber-200 ring-amber-400/40',
    glow: 'bg-amber-500/40',
  },
};

/**
 * One announcement as students and tutors see it in the dark app. Also used by
 * the admin composer for its live preview, so the two never drift apart.
 */
export function AnnouncementCard({
  title,
  body,
  tone,
  onDismiss,
  className,
}: {
  title: string;
  body: string;
  tone: AnnouncementTone;
  onDismiss?: () => void;
  className?: string;
}) {
  const meta = TONES[tone] ?? TONES.INFO;
  const Icon = meta.icon;
  return (
    <div
      role="status"
      className={cn(
        'relative flex items-start gap-3 overflow-hidden rounded-2xl border bg-gradient-to-r p-4 pr-12 text-white shadow-[0_16px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-xl',
        meta.frame,
        className,
      )}
      style={{ backgroundColor: 'rgba(10,14,26,0.82)' }}
    >
      <span className={cn('pointer-events-none absolute -left-10 -top-10 h-28 w-28 rounded-full blur-3xl', meta.glow)} aria-hidden="true" />
      <span className={cn('relative grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1', meta.chip)}>
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <div className="relative min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
          <span className="sr-only">{meta.label}: </span>
          {title || 'Announcement title'}
        </p>
        <p className="mt-0.5 whitespace-pre-line text-sm text-white/70">{body || 'Your message to users appears here.'}</p>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={`Dismiss announcement: ${title}`}
          className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-white/50 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : (
        <span className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-white/40" aria-hidden="true">
          <X className="h-4 w-4" />
        </span>
      )}
    </div>
  );
}

function readDismissed(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** Active announcements for the signed-in student or tutor. Fails silently. */
export function AnnouncementBanner() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    services.announcements
      .listActive()
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch(() => {
        /* Announcements are optional; never block the page. */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = items.filter(
    (a) => a.active && !dismissed.includes(a.id) && !(a.expiresAt && new Date(a.expiresAt).getTime() <= now),
  );
  if (visible.length === 0) return null;

  const dismiss = (id: string) => {
    const next = [...dismissed.filter((d) => items.some((a) => a.id === d)), id];
    setDismissed(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage may be unavailable (private mode) */
    }
  };

  return (
    <section aria-label="Announcements" className="mb-6 space-y-3">
      <h2 className="sr-only">Announcements</h2>
      {visible.slice(0, 3).map((a) => (
        <AnnouncementCard key={a.id} title={a.title} body={a.body} tone={a.tone} onDismiss={() => dismiss(a.id)} />
      ))}
    </section>
  );
}
