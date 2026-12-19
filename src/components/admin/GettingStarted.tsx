import { ArrowRight, Check, Rocket } from 'lucide-react';
import { cn } from '@/utils/cn';
import { AdminButton } from './ui';

export interface LaunchStep {
  key: string;
  label: string;
  /** Shown while the step is still open. */
  hint: string;
  /** Shown once done, e.g. "3 tutors so far". */
  doneHint?: string;
  done: boolean;
  action?: { label: string; onClick: () => void };
}

/** "Getting started" checklist for a young platform — every tick comes from real data. */
export function GettingStarted({ steps, className }: { steps: LaunchStep[]; className?: string }) {
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  const pct = Math.round((done / steps.length) * 100);
  return (
    <section className={cn('admin-card overflow-hidden', className)} aria-labelledby="getting-started-title">
      <header className="flex flex-wrap items-center gap-4 border-b border-slate-100 px-5 py-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#2563eb] to-[#7c3aed] text-white shadow-[0_8px_20px_-10px_rgba(37,99,235,0.8)]">
          <Rocket className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="getting-started-title" className="font-semibold tracking-tight text-slate-900">Getting started</h3>
          <p className="text-xs text-slate-500">
            {done === steps.length ? 'Launch checklist complete.' : `${done} of ${steps.length} launch steps done${next ? ` · next: ${next.label.toLowerCase()}` : ''}`}
          </p>
        </div>
        <div className="flex w-full items-center gap-3 sm:w-48">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Launch progress">
            <div className="h-full rounded-full bg-gradient-to-r from-[#2563eb] to-[#7c3aed] transition-all" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-xs font-semibold tabular-nums text-slate-700">{pct}%</span>
        </div>
      </header>
      <ol className="divide-y divide-slate-100">
        {steps.map((step, i) => {
          const isNext = step === next;
          return (
            <li key={step.key} className={cn('flex items-center gap-3 px-5 py-3', isNext && 'bg-blue-50/40')}>
              <span
                className={cn(
                  'grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums',
                  step.done ? 'bg-emerald-500 text-white' : isNext ? 'bg-[#2563eb] text-white' : 'bg-slate-100 text-slate-500',
                )}
              >
                {step.done ? <Check className="h-4 w-4" aria-hidden="true" /> : i + 1}
                <span className="sr-only">{step.done ? ' (done)' : ' (to do)'}</span>
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn('text-sm font-medium', step.done ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-900')}>{step.label}</p>
                <p className="truncate text-xs text-slate-500">{step.done ? (step.doneHint ?? 'Done') : step.hint}</p>
              </div>
              {!step.done && step.action ? (
                <AdminButton size="sm" variant={isNext ? 'primary' : 'secondary'} onClick={step.action.onClick}>
                  {step.action.label}
                  {isNext ? <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                </AdminButton>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
