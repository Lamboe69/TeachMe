/**
 * Small, dependency-free SVG charts for the admin console.
 *
 * Conventions (from the data-viz method): thin marks (bars <= 24px, 4px
 * rounded data-end, square at the baseline), 2px lines with a 10% area wash,
 * hairline recessive grid, text in text inks (never the series colour),
 * a hover/focus tooltip on every chart, and a table view for every chart.
 */
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { cn } from '@/utils/cn';
import { compactNumber, niceTicks, type GroupedPoint, type Point, type RankedItem } from './analytics';

import { SERIES } from './palette';

const INK = '#0f172a';
const INK_2 = '#64748b';
const GRID = '#eef2f7';
const AXIS = '#cbd5e1';
const SURFACE = '#ffffff';

type Format = (value: number) => string;
const plain: Format = (v) => v.toLocaleString('en-US');

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Rounded-top bar path: 4px data-end, square at the baseline. */
function barPath(x: number, y: number, w: number, h: number, r = 4): string {
  if (h <= 0) return '';
  const radius = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + radius}Q${x},${y} ${x + radius},${y}H${x + w - radius}Q${x + w},${y} ${x + w},${y + radius}V${y + h}Z`;
}

// ── chart frame (title, chart/table toggle) ───────────────────────────────────

export function ChartCard({
  title,
  subtitle,
  table,
  children,
  className,
  action,
  empty,
}: {
  title: string;
  subtitle?: string;
  /** Rows for the table view: first row is the header. */
  table: Array<Array<string | number>>;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
  /** No data: hide the chart/table toggle (the chart renders its own empty note). */
  empty?: boolean;
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [header, ...rows] = table;
  return (
    <section className={cn('admin-card flex flex-col p-5', className)} aria-label={title}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold tracking-tight text-slate-900">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          {empty ? null : (
          <div className="flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="View as">
            {(['chart', 'table'] as const).map((mode) => {
              const Icon = mode === 'chart' ? BarChart3 : Table2;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setView(mode)}
                  aria-pressed={view === mode}
                  title={mode === 'chart' ? 'Chart view' : 'Table view'}
                  className={cn(
                    'grid h-7 w-7 place-items-center rounded-md text-slate-400 transition hover:text-slate-700',
                    view === mode && 'bg-white text-slate-900 shadow-sm',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="sr-only">{mode === 'chart' ? 'Chart view' : 'Table view'}</span>
                </button>
              );
            })}
          </div>
          )}
        </div>
      </header>
      {view === 'chart' || empty ? (
        <div className="flex-1">{children}</div>
      ) : (
        <div className="max-h-72 flex-1 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-white">
              <tr>
                {header.map((h, i) => (
                  <th key={i} className={cn('border-b border-slate-200 py-2 text-xs font-semibold text-slate-500', i > 0 && 'text-right')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r} className="border-b border-slate-100 last:border-0">
                  {row.map((cell, i) => (
                    <td key={i} className={cn('py-2 text-slate-900', i > 0 && 'text-right tabular-nums')}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = Math.min(Math.max(x, 70), Math.max(width - 70, 70));
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-[0_12px_28px_-12px_rgba(15,23,42,0.35)] backdrop-blur"
      style={{ left, top: y - 8 }}
    >
      {children}
    </div>
  );
}

/** Compact, friendly placeholder: never a full-height blank axis. */
function EmptyChart({ height, message }: { height: number; message: string }) {
  return (
    <div
      className="flex h-full items-center justify-center gap-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center text-sm text-slate-500"
      style={{ minHeight: Math.min(height, 112) }}
    >
      <BarChart3 className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

// ── column chart (single series) ──────────────────────────────────────────────

export function ColumnChart({
  points,
  format = plain,
  color = SERIES[0],
  height = 220,
  emptyMessage = 'No data yet',
}: {
  points: Point[];
  format?: Format;
  color?: string;
  height?: number;
  emptyMessage?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...points.map((p) => p.value));
  if (points.length === 0 || max === 0) {
    return <div ref={ref}><EmptyChart height={height} message={emptyMessage} /></div>;
  }

  const pad = { top: 22, right: 8, bottom: 26, left: 44 };
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const plotW = Math.max(width - pad.left - pad.right, 0);
  const plotH = height - pad.top - pad.bottom;
  const band = plotW / points.length;
  const barW = Math.min(24, band * 0.6);
  const y = (v: number) => pad.top + plotH - (v / top) * plotH;
  const maxIndex = points.findIndex((p) => p.value === max);
  const lastIndex = points.length - 1;
  // Keep axis labels ~56px apart; always label the most recent column.
  const labelStep = Math.max(1, Math.ceil(56 / Math.max(band, 1)));

  return (
    <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Column chart">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} strokeWidth={1} />
              <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK_2} className="tabular-nums">
                {compactNumber(t)}
              </text>
            </g>
          ))}
          {points.map((p, i) => {
            const cx = pad.left + band * i + band / 2;
            const h = y(0) - y(p.value);
            const showLabel = i === maxIndex || i === lastIndex;
            return (
              <g key={p.key}>
                <path d={barPath(cx - barW / 2, y(p.value), barW, h)} fill={color} opacity={active === null || active === i ? 1 : 0.45} />
                {showLabel && p.value > 0 ? (
                  <text x={cx} y={y(p.value) - 6} textAnchor="middle" fontSize={11} fontWeight={600} fill={INK}>
                    {compactNumber(p.value)}
                  </text>
                ) : null}
                {(lastIndex - i) % labelStep === 0 ? (
                  <text x={cx} y={height - 8} textAnchor="middle" fontSize={11} fill={INK_2}>
                    {p.label}
                  </text>
                ) : null}
                <rect
                  x={pad.left + band * i}
                  y={pad.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${p.label}: ${format(p.value)}`}
                  onPointerEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="outline-none"
                />
              </g>
            );
          })}
        </svg>
      )}
      {active !== null && (
        <Tooltip x={pad.left + band * active + band / 2} y={y(points[active].value)} width={width}>
          <p className="font-semibold text-slate-900">{format(points[active].value)}</p>
          <p className="text-slate-500">{points[active].label}</p>
        </Tooltip>
      )}
    </div>
  );
}

// ── grouped columns (2+ series, with legend) ──────────────────────────────────

export function GroupedColumnChart({
  rows,
  series,
  format = plain,
  height = 220,
  emptyMessage = 'No data yet',
}: {
  rows: GroupedPoint[];
  series: string[];
  format?: Format;
  height?: number;
  emptyMessage?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...rows.flatMap((r) => r.values));

  const legend = (
    <ul className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
      {series.map((name, i) => (
        <li key={name} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES[i] }} aria-hidden="true" />
          {name}
        </li>
      ))}
    </ul>
  );

  if (rows.length === 0 || max === 0) {
    return <div ref={ref}><EmptyChart height={height} message={emptyMessage} />{legend}</div>;
  }

  const pad = { top: 12, right: 8, bottom: 26, left: 36 };
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const plotW = Math.max(width - pad.left - pad.right, 0);
  const plotH = height - pad.top - pad.bottom;
  const band = plotW / rows.length;
  const barW = Math.min(16, (band * 0.7) / series.length - 2);
  const groupW = barW * series.length + 2 * (series.length - 1);
  const y = (v: number) => pad.top + plotH - (v / top) * plotH;

  return (
    <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Grouped column chart">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} strokeWidth={1} />
              <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK_2} className="tabular-nums">
                {compactNumber(t)}
              </text>
            </g>
          ))}
          {rows.map((row, i) => {
            const start = pad.left + band * i + (band - groupW) / 2;
            return (
              <g key={row.key} opacity={active === null || active === i ? 1 : 0.45}>
                {row.values.map((v, s) => (
                  <path key={s} d={barPath(start + s * (barW + 2), y(v), barW, y(0) - y(v))} fill={SERIES[s]} />
                ))}
                <text x={pad.left + band * i + band / 2} y={height - 8} textAnchor="middle" fontSize={11} fill={INK_2}>
                  {row.label}
                </text>
                <rect
                  x={pad.left + band * i}
                  y={pad.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${row.label}: ${row.values.map((v, s) => `${series[s]} ${format(v)}`).join(', ')}`}
                  onPointerEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="outline-none"
                />
              </g>
            );
          })}
        </svg>
      )}
      {active !== null && (
        <Tooltip x={pad.left + band * active + band / 2} y={y(Math.max(...rows[active].values))} width={width}>
          <p className="mb-1 text-slate-500">{rows[active].label}</p>
          {rows[active].values.map((v, s) => (
            <p key={s} className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-sm" style={{ background: SERIES[s] }} aria-hidden="true" />
              <span className="font-semibold text-slate-900">{format(v)}</span>
              <span className="text-slate-500">{series[s]}</span>
            </p>
          ))}
        </Tooltip>
      )}
      {legend}
    </div>
  );
}

// ── line / area chart (single series) ─────────────────────────────────────────

export function LineChart({
  points,
  format = plain,
  color = SERIES[0],
  height = 220,
  emptyMessage = 'No data yet',
  labelEvery,
}: {
  points: Point[];
  format?: Format;
  color?: string;
  height?: number;
  emptyMessage?: string;
  /** Show every nth x-axis label (defaults to about six labels). */
  labelEvery?: number;
}) {
  const gradientId = `area-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...points.map((p) => p.value));
  if (points.length < 2 || max === 0) {
    return <div ref={ref}><EmptyChart height={height} message={emptyMessage} /></div>;
  }

  const pad = { top: 22, right: 16, bottom: 26, left: 44 };
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const plotW = Math.max(width - pad.left - pad.right, 0);
  const plotH = height - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (plotW * i) / (points.length - 1);
  const y = (v: number) => pad.top + plotH - (v / top) * plotH;
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p.value)}`).join('');
  const area = `${line}L${x(points.length - 1)},${y(0)}L${x(0)},${y(0)}Z`;
  // Fit labels to the width (~56px each) and anchor them on the newest point,
  // so the always-shown last label never collides with its neighbour.
  const fitEvery = Math.ceil(points.length / Math.max(2, Math.floor(plotW / 56)));
  const every = Math.max(labelEvery ?? Math.ceil(points.length / 6), fitEvery, 1);
  const last = points.length - 1;

  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const relative = event.clientX - rect.left - pad.left;
    const index = Math.round((relative / plotW) * (points.length - 1));
    setActive(Math.min(Math.max(index, 0), last));
  };

  return (
    <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label="Line chart"
          tabIndex={0}
          onPointerMove={onMove}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') setActive((a) => Math.min((a ?? -1) + 1, last));
            if (e.key === 'ArrowLeft') setActive((a) => Math.max((a ?? last + 1) - 1, 0));
          }}
          onBlur={() => setActive(null)}
          className="outline-none"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.12} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} strokeWidth={1} />
              <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK_2} className="tabular-nums">
                {compactNumber(t)}
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            (last - i) % every === 0 ? (
              <text key={p.key} x={x(i)} y={height - 8} textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'} fontSize={11} fill={INK_2}>
                {p.label}
              </text>
            ) : null,
          )}
          <path d={area} fill={`url(#${gradientId})`} />
          <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {active !== null && (
            <line x1={x(active)} x2={x(active)} y1={pad.top} y2={y(0)} stroke={AXIS} strokeWidth={1} />
          )}
          {/* End marker + end label: the one value the story is about. */}
          <circle cx={x(last)} cy={y(points[last].value)} r={4} fill={color} stroke={SURFACE} strokeWidth={2} />
          {points[last].value > 0 ? (
            <text x={x(last)} y={y(points[last].value) - 10} textAnchor="end" fontSize={11} fontWeight={600} fill={INK}>
              {compactNumber(points[last].value)}
            </text>
          ) : null}
          {active !== null && active !== last && (
            <circle cx={x(active)} cy={y(points[active].value)} r={4} fill={color} stroke={SURFACE} strokeWidth={2} />
          )}
        </svg>
      )}
      {active !== null && (
        <Tooltip x={x(active)} y={y(points[active].value)} width={width}>
          <p className="font-semibold text-slate-900">{format(points[active].value)}</p>
          <p className="text-slate-500">{points[active].label}</p>
        </Tooltip>
      )}
    </div>
  );
}

// ── horizontal ranked bars ────────────────────────────────────────────────────

export function RankedBars({
  items,
  format = plain,
  color = SERIES[0],
  emptyMessage = 'No data yet',
}: {
  items: RankedItem[];
  format?: Format;
  color?: string;
  emptyMessage?: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(0, ...items.map((i) => i.value));
  if (items.length === 0 || max === 0) return <EmptyChart height={180} message={emptyMessage} />;

  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li
          key={item.key}
          tabIndex={0}
          onPointerEnter={() => setActive(item.key)}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive(item.key)}
          onBlur={() => setActive(null)}
          className="outline-none"
          aria-label={`${item.label}: ${format(item.value)}${item.detail ? `, ${item.detail}` : ''}`}
        >
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-slate-900">{item.label}</span>
            <span className="shrink-0 font-semibold tabular-nums text-slate-900">{format(item.value)}</span>
          </div>
          <div className="h-2.5 w-full">
            <div
              className="h-full rounded-r-[4px] transition-opacity"
              style={{
                width: `${Math.max((item.value / max) * 100, 1.5)}%`,
                background: color,
                opacity: active === null || active === item.key ? 1 : 0.45,
              }}
            />
          </div>
          {active === item.key && item.detail ? (
            <p className="mt-1 text-xs text-slate-500">{item.detail}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

// ── tall segmented bar (one whole, split into parts) ─────────────────────────

export function SegmentedBar({
  parts,
  format = plain,
}: {
  parts: Array<{ key: string; label: string; value: number }>;
  format?: Format;
}) {
  const [active, setActive] = useState<string | null>(null);
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  if (total === 0) return <EmptyChart height={96} message="No sessions yet" />;
  const activePart = parts.find((p) => p.key === active);

  return (
    <div>
      <div className="flex h-7 w-full gap-[2px]" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')}>
        {parts.map((p, i) => {
          if (p.value === 0) return null;
          const share = (p.value / total) * 100;
          // Yellow takes near-black text; the other slots take white.
          const ink = SERIES[i] === '#f2a600' ? '#0b0b0b' : '#ffffff';
          return (
            <div
              key={p.key}
              tabIndex={0}
              onPointerEnter={() => setActive(p.key)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(p.key)}
              onBlur={() => setActive(null)}
              aria-label={`${p.label}: ${format(p.value)} (${Math.round(share)}%)`}
              className="flex items-center overflow-hidden rounded-[4px] px-2 text-xs font-semibold outline-none"
              style={{ width: `${share}%`, background: SERIES[i], color: ink }}
            >
              {share >= 9 ? `${Math.round(share)}%` : null}
            </div>
          );
        })}
      </div>
      <p className="mt-2 h-4 text-xs text-slate-500" aria-live="polite">
        {activePart ? `${activePart.label}: ${format(activePart.value)} of ${format(total)}` : ''}
      </p>
      <ul className="mt-2 space-y-2 text-sm">
        {parts.map((p, i) => (
          <li key={p.key} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2 text-slate-900">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: SERIES[i] }} aria-hidden="true" />
              <span className="truncate">{p.label}</span>
            </span>
            <span className="font-semibold tabular-nums text-slate-900">{format(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── sparkline for stat tiles ──────────────────────────────────────────────────

export function Sparkline({
  values,
  color = SERIES[0],
  height = 32,
}: {
  values: number[];
  color?: string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const gradientId = `spark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const max = Math.max(...values, 0);
  if (values.length < 2 || max === 0) return <div ref={ref} style={{ height }} />;
  const x = (i: number) => 2 + ((width - 4) * i) / (values.length - 1);
  const y = (v: number) => height - 3 - (v / max) * (height - 6);
  const d = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(v)}`).join('');
  const area = `${d}L${x(values.length - 1)},${height}L${x(0)},${height}Z`;
  return (
    <div ref={ref} style={{ height }} aria-hidden="true">
      {width > 0 && (
        <svg width={width} height={height}>
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.18} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${gradientId})`} />
          <path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={3} fill={color} stroke="#fff" strokeWidth={1.5} />
        </svg>
      )}
    </div>
  );
}
