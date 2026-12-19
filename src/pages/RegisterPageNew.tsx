import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, ArrowLeft, ArrowRight, BookOpen, Check, Eye, EyeOff,
  Lock, Mail, Quote, ShieldCheck, Sparkles, Star, User, Wallet,
} from 'lucide-react';
import { LogoMark } from '@/components/layout/Logo';
import { Avatar } from '@/components/ui/Avatar';
import { PLATFORM_FEE_PERCENT } from '@/app/config';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { toAppError } from '@/utils/apiError';
import { registerSchema } from '@/utils/schemas';
import type { RegisterFormValues } from '@/utils/schemas';
import { asset } from '@/utils/asset';
import { homePathFor } from '@/utils/rolePaths';
import { ParticleField } from '@/components/ui/ParticleField';
import { cn } from '@/utils/cn';

/* Shared field styling: "field-dark" well with a leading icon. */
const fieldClass = (hasError: boolean, extra?: string) =>
  cn(
    'field-dark h-12 pl-11 font-medium shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)] hover:border-white/20',
    hasError && 'border-rose-400/60 bg-rose-500/[0.07] focus:border-rose-400 focus:shadow-[0_0_0_4px_rgba(251,113,133,0.18)]',
    extra,
  );

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="animate-rise mt-2 flex items-start gap-1.5 text-xs font-medium text-rose-300">
      <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

const iconClass = 'pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/40 transition group-focus-within:text-cobalt-300';
const eyeButtonClass = 'absolute right-1.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-white/45 transition hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-volt-400';

/* ── Left decorative panel ── */
function LeftPanel() {
  return (
    <div className="relative hidden p-4 lg:block">
      <div className="sticky top-4 flex min-h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-[2rem] border border-white/10 shadow-[0_40px_100px_-40px_rgba(21,88,201,0.6)]">
        <div className="absolute inset-0">
          <img src={asset('/img/students-learning.jpg')} alt="" aria-hidden="true" width={1600} height={1067} decoding="async" className="h-full w-full object-cover object-center" />
          <div className="absolute inset-0 bg-[linear-gradient(160deg,rgba(3,4,7,0.92)_0%,rgba(3,4,7,0.72)_45%,rgba(13,61,138,0.78)_100%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(36rem_24rem_at_100%_0%,rgba(212,255,36,0.12),transparent_60%),radial-gradient(30rem_22rem_at_0%_100%,rgba(95,143,255,0.35),transparent_60%)]" />
        </div>
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_70%_30%,black,transparent_70%)]"
          aria-hidden="true"
        />
        <ParticleField />

        <div className="relative z-10 flex h-full flex-col p-10 xl:p-12">
          <Link to="/" className="flex w-fit items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-volt-400">
            <LogoMark className="h-12 w-12" />
            <span className="font-display text-xl font-extrabold tracking-tight text-white">TutorUG</span>
          </Link>

          <div className="my-auto py-8">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-xs font-bold text-volt-400 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Uganda's #1 peer tutoring platform
            </span>
            <h2 className="mt-6 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-white xl:text-5xl">
              Learn from peers.<br />
              <span className="text-gradient">Earn from</span><br />
              what you know.
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-white/70">
              Join thousands of Ugandan university students already learning and earning on TutorUG.
            </p>

            {/* Fact tiles */}
            <div className="mt-9 grid max-w-md grid-cols-3 gap-3">
              <div className="glass rounded-2xl p-4">
                <p className="num font-display text-2xl font-extrabold text-volt-400">UGX 0</p>
                <p className="mt-1 text-xs leading-snug text-white/60">Free to join · no subscription</p>
              </div>
              <div className="glass rounded-2xl p-4">
                <p className="num font-display text-2xl font-extrabold text-white">{PLATFORM_FEE_PERCENT}%</p>
                <p className="mt-1 text-xs leading-snug text-white/60">Service fee on tutor earnings</p>
              </div>
              <div className="glass rounded-2xl p-4">
                <span className="icon-tile icon-tile-emerald h-8 w-8 rounded-lg">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <p className="mt-1.5 text-xs leading-snug text-white/60">Session fees held securely</p>
              </div>
            </div>

            {/* Testimonial */}
            <figure className="glass relative mt-4 max-w-md p-6">
              <Quote className="absolute right-5 top-5 h-8 w-8 text-volt-400/30" aria-hidden="true" />
              <blockquote className="pr-10 text-[0.95rem] leading-relaxed text-white/85">
                “Three sessions at UGX 10,000 each and I passed. Best money I ever spent.”
              </blockquote>
              <figcaption className="mt-4 flex items-center gap-3">
                <Avatar name="Nakato Aisha" src={asset('/img/student-aisha.jpg')} size="sm" className="ring-2 ring-white/20" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">Nakato Aisha</p>
                  <p className="text-xs text-white/55">Makerere University · BBA Yr 2</p>
                </div>
                <span className="ml-auto inline-flex items-center gap-0.5" aria-label="Rated 5 out of 5">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                  ))}
                </span>
              </figcaption>
            </figure>
            <p className="mt-3 flex items-center gap-2 text-xs font-medium text-white/55">
              <Wallet className="h-3.5 w-3.5 text-volt-400" aria-hidden="true" />
              Pay per session only · MTN MoMo &amp; Airtel Money
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-5 text-xs font-semibold text-white/55">
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-volt-400" aria-hidden="true" />Peer-to-peer tutoring</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />Escrow-protected payments</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-cobalt-400" aria-hidden="true" />No subscription</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Password strength bar ── */
function PasswordStrength({ value }: { value: string }) {
  const score = [/.{8,}/, /[A-Za-z]/, /[0-9]/].filter(r => r.test(value)).length;
  const labels = ['', 'Weak', 'Fair', 'Strong'];
  const colors = ['', '#fda4af', '#fcd34d', '#D4FF24'];
  if (!value) return null;
  return (
    <div className="mt-2 flex items-center gap-2">
      {[1, 2, 3].map(i => (
        <div key={i} className="h-1.5 flex-1 rounded-full transition-all duration-300" style={{ background: i <= score ? colors[score] : 'rgba(255,255,255,0.08)', boxShadow: i <= score ? `0 0 10px ${colors[score]}55` : undefined }} />
      ))}
      <span className="w-12 text-right text-xs font-semibold" style={{ color: colors[score] }}>{labels[score]}</span>
    </div>
  );
}

export function RegisterPageNew() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialRole: 'STUDENT' | 'TUTOR' =
    searchParams.get('role')?.toUpperCase() === 'TUTOR' ? 'TUTOR' : 'STUDENT';
  const { register: registerUser, status, user } = useAuth();
  const toast = useToast();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [role, setRole] = useState<'STUDENT' | 'TUTOR'>(initialRole);

  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    mode: 'onBlur',
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '', role: initialRole, acceptTerms: false },
  });

  const password = watch('password', '');

  useEffect(() => {
    if (status === 'authenticated' && user) {
      const dest = homePathFor(user.role);
      navigate(dest, { replace: true });
    }
  }, [status, user, navigate]);

  if (status === 'authenticated' && user) return null;

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await registerUser(values);
      toast.success('Account created! Please log in.');
      navigate('/login', { replace: true });
    } catch (error) {
      const appError = toAppError(error);
      setSubmitError(appError.message);
    }
  });

  const roles = [
    { value: 'STUDENT', icon: BookOpen, label: 'Find a tutor', desc: 'Book peers who aced your course unit', tile: 'icon-tile-cobalt' },
    { value: 'TUTOR', icon: Wallet, label: 'Become a tutor', desc: 'Earn from what you know, paid via escrow', tile: 'icon-tile-volt' },
  ] as const;

  return (
    <div className="app-ambient grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <LeftPanel />

      {/* Right — form panel */}
      <div className="relative flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
        {/* Mobile header */}
        <div className="mx-auto mb-8 flex w-full max-w-lg items-center justify-between lg:hidden">
          <Link to="/" className="flex items-center gap-2.5">
            <LogoMark className="h-10 w-10" />
            <span className="font-display text-lg font-extrabold text-white">TutorUG</span>
          </Link>
          <Link to="/" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm font-semibold text-white/70 transition hover:text-white">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Home
          </Link>
        </div>

        <div className="animate-rise mx-auto w-full max-w-lg">
          {/* Heading */}
          <div className="mb-7">
            <p className="eyebrow">Join for free</p>
            <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-white sm:text-[2.75rem]">Create account</h1>
            <p className="mt-2 text-white/60">Uganda's university peer-to-peer learning platform</p>
          </div>

          {/* Form card */}
          <div className="glass-strong ring-gradient rounded-[1.75rem] p-6 sm:p-8">
            <form onSubmit={onSubmit} noValidate className="space-y-5">
              {submitError && (
                <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-400/30 bg-[linear-gradient(135deg,rgba(244,63,94,0.14),rgba(244,63,94,0.03))] p-3.5 text-sm font-medium text-rose-200">
                  <span className="icon-tile icon-tile-rose h-8 w-8 rounded-lg">
                    <AlertCircle className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="pt-1.5">{submitError}</span>
                </div>
              )}

              {/* Role choice */}
              <div role="group" aria-labelledby="register-role-label">
                <p id="register-role-label" className="mb-2.5 text-sm font-semibold text-white/85">I want to…</p>
                <div className="grid grid-cols-2 gap-3">
                  {roles.map(({ value, icon: Icon, label, desc, tile }) => {
                    const active = role === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-label={label}
                        aria-pressed={active}
                        onClick={() => { setRole(value); setValue('role', value); }}
                        className={cn(
                          'relative flex flex-col items-start gap-3 rounded-2xl border p-4 text-left transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400',
                          active
                            ? 'border-cobalt-400/70 bg-[linear-gradient(160deg,rgba(95,143,255,0.28),rgba(21,88,201,0.08))] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_16px_36px_-18px_rgba(21,88,201,0.9)]'
                            : 'border-white/10 bg-white/[0.03] hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.06]',
                        )}
                      >
                        <span
                          className={cn(
                            'absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full border transition',
                            active ? 'border-volt-400 bg-volt-400 text-night-950' : 'border-white/20 text-transparent',
                          )}
                          aria-hidden="true"
                        >
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </span>
                        <span className={cn('icon-tile h-10 w-10 rounded-xl', tile, !active && 'opacity-70')} aria-hidden="true">
                          <Icon className="h-5 w-5" />
                        </span>
                        <span aria-hidden="true">
                          <span className={cn('block text-sm font-bold', active ? 'text-white' : 'text-white/75')}>{label}</span>
                          <span className="mt-0.5 block text-xs leading-snug text-white/55">{desc}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Full name */}
              <div>
                <label htmlFor="register-name" className="mb-2 block text-sm font-semibold text-white/85">Full name</label>
                <div className="group relative">
                  <User className={iconClass} aria-hidden="true" />
                  <input id="register-name" type="text" placeholder="Enter your full name" autoComplete="name" aria-invalid={errors.fullName ? true : undefined} aria-describedby={errors.fullName ? 'register-name-error' : undefined} className={fieldClass(!!errors.fullName, 'pr-4')} {...register('fullName')} />
                </div>
                <FieldError id="register-name-error" message={errors.fullName?.message} />
              </div>

              {/* Email */}
              <div>
                <label htmlFor="register-email" className="mb-2 block text-sm font-semibold text-white/85">Email address</label>
                <div className="group relative">
                  <Mail className={iconClass} aria-hidden="true" />
                  <input id="register-email" type="email" placeholder="you@university.ac.ug" autoComplete="email" aria-invalid={errors.email ? true : undefined} aria-describedby={errors.email ? 'register-email-error' : undefined} className={fieldClass(!!errors.email, 'pr-4')} {...register('email')} />
                </div>
                <FieldError id="register-email-error" message={errors.email?.message} />
              </div>

              <div className="space-y-5">
                {/* Password */}
                <div>
                  <label htmlFor="register-password" className="mb-2 block text-sm font-semibold text-white/85">Password</label>
                  <div className="group relative">
                    <Lock className={iconClass} aria-hidden="true" />
                    <input id="register-password" type={showPassword ? 'text' : 'password'} placeholder="Create a password" autoComplete="new-password" aria-invalid={errors.password ? true : undefined} aria-describedby={errors.password ? 'register-password-error' : undefined} className={fieldClass(!!errors.password, 'pr-12')} {...register('password')} />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className={eyeButtonClass} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                      {showPassword ? <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" /> : <Eye className="h-[18px] w-[18px]" aria-hidden="true" />}
                    </button>
                  </div>
                  <FieldError id="register-password-error" message={errors.password?.message} />
                </div>

                {/* Confirm password */}
                <div>
                  <label htmlFor="register-confirm" className="mb-2 block text-sm font-semibold text-white/85">Confirm password</label>
                  <div className="group relative">
                    <Lock className={iconClass} aria-hidden="true" />
                    <input id="register-confirm" type={showConfirm ? 'text' : 'password'} placeholder="Confirm your password" autoComplete="new-password" aria-invalid={errors.confirmPassword ? true : undefined} aria-describedby={errors.confirmPassword ? 'register-confirm-error' : undefined} className={fieldClass(!!errors.confirmPassword, 'pr-12')} {...register('confirmPassword')} />
                    <button type="button" onClick={() => setShowConfirm(!showConfirm)} className={eyeButtonClass} aria-label={showConfirm ? 'Hide password' : 'Show password'}>
                      {showConfirm ? <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" /> : <Eye className="h-[18px] w-[18px]" aria-hidden="true" />}
                    </button>
                  </div>
                  <FieldError id="register-confirm-error" message={errors.confirmPassword?.message} />
                </div>
              </div>
              <PasswordStrength value={password} />

              {/* Terms */}
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3.5 transition hover:border-white/15">
                <input type="checkbox" className="mt-0.5 h-[18px] w-[18px] flex-shrink-0 cursor-pointer rounded accent-[#D4FF24]" {...register('acceptTerms')} />
                <span className="text-xs leading-relaxed text-white/60">
                  I agree to the{' '}
                  <Link to="/terms" onClick={(e) => e.stopPropagation()} className="font-semibold text-volt-400 underline underline-offset-2 hover:text-volt-300">Terms</Link>{' '}
                  and{' '}
                  <Link to="/privacy" onClick={(e) => e.stopPropagation()} className="font-semibold text-volt-400 underline underline-offset-2 hover:text-volt-300">Privacy Policy</Link>.
                  TutorUG keeps a {PLATFORM_FEE_PERCENT}% service fee on tutor earnings.
                </span>
              </label>
              {errors.acceptTerms && (
                <p className="animate-rise -mt-2 flex items-start gap-1.5 text-xs font-medium text-rose-300">
                  <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.acceptTerms.message}</span>
                </p>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-sheen group mt-1 flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 text-base font-bold text-night-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_14px_34px_-12px_rgba(212,255,36,0.8)] transition duration-200 hover:-translate-y-px hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_18px_40px_-12px_rgba(212,255,36,0.95)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
              >
                {isSubmitting ? 'Creating account…' : 'Create account'}
                {!isSubmitting && <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" aria-hidden="true" />}
              </button>

              {/* Security note */}
              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-white/50">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                Your data is encrypted and secured
              </p>
            </form>
          </div>

          <p className="mt-7 text-center text-sm text-white/60">
            Already have an account?{' '}
            <Link to="/login" className="font-bold text-volt-400 transition hover:text-volt-300 hover:underline">
              Log in
            </Link>
          </p>
          <p className="mt-3 hidden text-center text-xs lg:block">
            <Link to="/" className="text-white/50 transition hover:text-white">← Back to home</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
