import { useState } from 'react';
import { Clock3, Globe2, Percent, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import { useAsyncData } from '@/hooks/useAsyncData';
import { services } from '@/services';
import { toAppError } from '@/utils/apiError';
import { formatUGX } from '@/utils/format';
import { AdminButton, AdminCard, AdminError, AdminSkeleton, IconBadge, useAdminToast } from './ui';

const EXAMPLE_FEE = 20_000;

export function SettingsSection() {
  const { toast } = useAdminToast();
  const settings = useAsyncData(() => services.admin.getSettings(), []);
  const [draft, setFee] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saved = settings.data?.platformFeePercent ?? null;
  const fee = draft ?? saved;

  if (settings.error && !settings.data) {
    return <AdminError error={settings.error} onRetry={settings.reload} title="Could not load platform settings" />;
  }
  if (!settings.data || fee === null) {
    return (
      <div className="space-y-6">
        <AdminSkeleton className="h-16" />
        <AdminSkeleton className="h-72" />
        <div className="grid gap-4 md:grid-cols-2">
          <AdminSkeleton className="h-32" />
          <AdminSkeleton className="h-32" />
        </div>
      </div>
    );
  }

  const valid = Number.isFinite(fee) && fee >= 0 && fee <= 50;
  const dirty = valid && fee !== saved;
  const platformShare = Math.round((EXAMPLE_FEE * (valid ? fee : 0)) / 100);
  const tutorShare = EXAMPLE_FEE - platformShare;

  const save = async () => {
    if (!valid) return setError('Enter a fee between 0 and 50 percent.');
    setError(null);
    setSaving(true);
    try {
      const next = await services.admin.updateSettings({ platformFeePercent: fee });
      settings.setData(next);
      setFee(null);
      toast(`Platform fee set to ${next.platformFeePercent}% for new bookings.`);
    } catch (err) {
      setError(toAppError(err).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl">
      <AdminCard
        title={
          <span className="inline-flex items-center gap-2">
            <Percent className="h-4 w-4 text-[#2563eb]" aria-hidden="true" /> Platform fee
          </span>
        }
        description="The share of every session fee kept by Tutor UG. Changes apply to new bookings only; existing bookings keep the fee they were made with."
      >
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <div className="flex items-end gap-3">
              <label className="block">
                <span className="admin-label">Fee percent</span>
                <div className="relative w-32">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={1}
                    inputMode="numeric"
                    className="admin-input pr-8 text-lg font-semibold tabular-nums"
                    value={Number.isFinite(fee) ? fee : ''}
                    onChange={(e) => setFee(e.target.value === '' ? Number.NaN : Number(e.target.value))}
                    aria-describedby="fee-help"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">%</span>
                </div>
              </label>
              {saved !== null && fee !== saved ? (
                <AdminButton variant="ghost" size="sm" icon={RotateCcw} onClick={() => setFee(null)} className="mb-1">
                  Reset to {saved}%
                </AdminButton>
              ) : null}
            </div>
            <input
              type="range"
              min={0}
              max={50}
              step={1}
              value={valid ? fee : 0}
              onChange={(e) => setFee(Number(e.target.value))}
              aria-label="Platform fee percent"
              className="mt-5 w-full accent-[#2563eb]"
            />
            <div className="mt-1 flex justify-between text-[11px] text-slate-400 tabular-nums" aria-hidden="true">
              <span>0%</span>
              <span>10%</span>
              <span>20%</span>
              <span>30%</span>
              <span>40%</span>
              <span>50%</span>
            </div>
            <p id="fee-help" className="mt-3 text-xs text-slate-500">
              Currently saved: <span className="font-semibold text-slate-700">{saved}%</span>. Allowed range 0–50%.
            </p>
            {error ? (
              <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-100">
                {error}
              </p>
            ) : null}
            <div className="mt-5">
              <AdminButton variant="primary" icon={Save} onClick={() => void save()} loading={saving} disabled={!dirty}>
                Save fee
              </AdminButton>
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-slate-50 to-blue-50/60 p-5 ring-1 ring-slate-200/70">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">Worked example</p>
            <p className="mt-2 text-sm text-slate-700">
              On a <span className="font-semibold text-slate-900">{formatUGX(EXAMPLE_FEE)}</span> session, the tutor gets{' '}
              <span className="font-semibold text-emerald-700">{formatUGX(tutorShare)}</span> and the platform keeps{' '}
              <span className="font-semibold text-[#2563eb]">{formatUGX(platformShare)}</span>.
            </p>
            <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-white ring-1 ring-slate-200" aria-hidden="true">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${(tutorShare / EXAMPLE_FEE) * 100}%` }} />
              <div className="h-full bg-[#2563eb] transition-all" style={{ width: `${(platformShare / EXAMPLE_FEE) * 100}%` }} />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/70">
                <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" /> Tutor
                </dt>
                <dd className="mt-1 font-semibold tabular-nums">{formatUGX(tutorShare)}</dd>
              </div>
              <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/70">
                <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                  <span className="h-2 w-2 rounded-full bg-[#2563eb]" aria-hidden="true" /> Platform
                </dt>
                <dd className="mt-1 font-semibold tabular-nums">{formatUGX(platformShare)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </AdminCard>

      <h3 className="mb-3 mt-8 text-sm font-semibold text-slate-700">Policies</h3>
      <div className="grid gap-4 md:grid-cols-3">
        <PolicyCard
          icon={Clock3}
          title="Free cancellation window"
          value={
            settings.data.cancellationFreeHours === null
              ? 'No penalty-free window'
              : `${settings.data.cancellationFreeHours} hours before start`
          }
          detail={
            settings.data.cancellationFreeHours === null
              ? 'Penalties follow the cancellation policy whenever a confirmed session is cancelled.'
              : 'Cancelling a confirmed session closer to the start than this incurs a penalty.'
          }
        />
        <PolicyCard
          icon={Globe2}
          title="Time zone"
          value={settings.data.timeZone ?? '—'}
          detail="Session times, reports and day boundaries use this zone."
        />
        <PolicyCard
          icon={ShieldCheck}
          title="Escrow"
          value="Held until completion"
          detail="Students pay up front; tutors are paid when both confirm, or when an admin resolves a dispute."
        />
      </div>
      <p className="mt-3 text-xs text-slate-400">Policies are set in the server configuration and shown here for reference.</p>
    </div>
  );
}

function PolicyCard({ icon, title, value, detail }: { icon: typeof Clock3; title: string; value: string; detail: string }) {
  return (
    <div className="admin-card p-5">
      <IconBadge icon={icon} tone="slate" />
      <p className="mt-3 text-xs font-medium text-slate-500">{title}</p>
      <p className="mt-0.5 font-semibold tracking-tight text-slate-900">{value}</p>
      <p className="mt-2 text-xs text-slate-500">{detail}</p>
    </div>
  );
}
