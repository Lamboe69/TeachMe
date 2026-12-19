import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { AdminUser } from '@/services/admin.types';

/** The "command center" card surface used by every operations page. */
export const OPS_CARD =
  'rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.08)]';

export const PAGE_SIZE = 25;

export type SortDir = 'asc' | 'desc';
export interface SortState<K extends string> {
  key: K;
  dir: SortDir;
}

type Sortable = string | number | null | undefined;

/** Null/empty values always sink to the bottom, whatever the direction. */
export function compareValues(a: Sortable, b: Sortable, dir: SortDir): number {
  const aEmpty = a === null || a === undefined || a === '';
  const bEmpty = b === null || b === undefined || b === '';
  if (aEmpty || bEmpty) return aEmpty === bEmpty ? 0 : aEmpty ? 1 : -1;
  const cmp = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b));
  return dir === 'asc' ? cmp : -cmp;
}

export function sortRows<T, K extends string>(rows: T[], sort: SortState<K>, value: (row: T, key: K) => Sortable): T[] {
  return [...rows].sort((a, b) => compareValues(value(a, sort.key), value(b, sort.key), sort.dir));
}

export function useSort<K extends string>(initial: SortState<K>) {
  const [sort, setSort] = useState<SortState<K>>(initial);
  const toggle = useCallback(
    (key: K) => setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' })),
    [],
  );
  return { sort, toggle };
}

/**
 * Client-side pagination. The page is clamped to the available range so a
 * filter that shrinks the list never leaves the user on an empty page.
 */
export function usePagination<T>(rows: T[], pageSize = PAGE_SIZE) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pageCount);
  const pageRows = useMemo(() => rows.slice((current - 1) * pageSize, current * pageSize), [rows, current, pageSize]);
  return { page: current, pageCount, pageRows, setPage, total: rows.length, pageSize };
}

export function matchesSearch(needle: string, ...haystack: Array<string | null | undefined>): boolean {
  const q = needle.trim().toLowerCase();
  if (!q) return true;
  return haystack.some((h) => h?.toLowerCase().includes(q));
}

/**
 * A drawer whose open state lives in the URL (`?user=<id>`, `?session=<id>`),
 * so it survives a refresh and can be linked to. Other params (`section`) are kept.
 */
export function useDrawerParam(name: 'user' | 'session') {
  const [params, setParams] = useSearchParams();
  const id = params.get(name);
  const open = useCallback(
    (value: string) =>
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set(name, value);
        return next;
      }),
    [name, setParams],
  );
  const close = useCallback(
    () =>
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete(name);
        return next;
      }),
    [name, setParams],
  );
  return { id, open, close };
}

/** Jump to another section with one of its drawers open (replaces the whole query). */
export function useCrossLink() {
  const [, setParams] = useSearchParams();
  return useCallback(
    (section: 'users' | 'sessions', param: 'user' | 'session', id: string) => {
      setParams(new URLSearchParams({ section, [param]: id }));
      window.scrollTo({ top: 0 });
    },
    [setParams],
  );
}

export const isTutor = (u: Pick<AdminUser, 'role'>) => u.role === 'TUTOR';
export const debtOf = (u: AdminUser) => u.wallet?.debtBalance ?? 0;
export const availableOf = (u: AdminUser) => u.wallet?.availableBalance ?? 0;

export function daysSince(iso: string | null | undefined, now: number): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / 86_400_000));
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? word : many}`;
}

/** Validation shared by every "reason" field (backend accepts 3–500 chars). */
export function reasonError(reason: string): string | null {
  const len = reason.trim().length;
  if (len < 3) return 'Give a reason of at least 3 characters.';
  if (len > 500) return 'Keep the reason under 500 characters.';
  return null;
}

/**
 * A close handler with a stable identity (AdminModal re-runs its focus effect
 * whenever onClose changes, which would steal focus on every keystroke).
 * Closing is ignored while `blocked` (e.g. a request is in flight).
 */
export function useStableClose(onClose: () => void, blocked: boolean) {
  const ref = useRef({ onClose, blocked });
  useLayoutEffect(() => {
    ref.current = { onClose, blocked };
  });
  return useCallback(() => {
    if (!ref.current.blocked) ref.current.onClose();
  }, []);
}

/** Enter/Space on a focusable table row behaves like a click. */
export function onRowKey(open: () => void) {
  return (e: { key: string; preventDefault: () => void }) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open();
    }
  };
}
