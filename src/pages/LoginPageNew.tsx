import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, GraduationCap,
  Lock, Mail, Quote, ShieldCheck, Smartphone, Sparkles, Star, UserRound,
} from 'lucide-react';
import { LogoMark } from '@/components/layout/Logo';
import { Avatar } from '@/components/ui/Avatar';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { toAppError } from '@/utils/apiError';
import { loginSchema } from '@/utils/schemas';
import type { LoginFormValues } from '@/utils/schemas';
import { DEMO_MODE } from '@/app/config';
import { asset } from '@/utils/asset';
import { homePathFor, safeRedirectPath } from '@/utils/rolePaths';
import { ParticleField } from '@/components/ui/ParticleField';
import { cn } from '@/utils/cn';

function firstName(fullName: string) {
  return fullName.trim().split(/\s+/)[0] || fullName;
}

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

/* ── Left decorative panel ── */
function LeftPanel() {
  return (
    <div className="relative hidden p-4 lg:block">
      <div className="sticky top-4 flex min-h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-[2rem] border border-white/10 shadow-[0_40px_100px_-40px_rgba(21,88,201,0.6)]">
        {/* Background photo */}
        <div className="absolute inset-0">
          <img src={asset('/img/tutor-teaching.jpg')} alt="" aria-hidden="true" width={1067} height={1600} decoding="async" className="h-full w-full object-cover object-center" />
          <div className="absolute inset-0 bg-[linear-gradient(160deg,rgba(3,4,7,0.92)_0%,rgba(3,4,7,0.72)_45%,rgba(13,61,138,0.78)_100%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(36rem_24rem_at_100%_0%,rgba(212,255,36,0.12),transparent_60%),radial-gradient(30rem_22rem_at_0%_100%,rgba(95,143,255,0.35),transparent_60%)]" />
        </div>
        {/* Grid */}
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_70%_30%,black,transparent_70%)]"
          aria-hidden="true"
        />
        <ParticleField />

        <div className="relative z-10 flex h-full flex-col p-10 xl:p-12">
          {/* Logo */}
          <Link to="/" className="flex w-fit items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-volt-400">
            <LogoMark className="h-12 w-12" />
            <span className="font-display text-xl font-extrabold tracking-tight text-white">TutorUG</span>
          </Link>

          {/* Hero text */}
          <div className="my-auto py-8">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-xs font-bold text-volt-400 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Uganda's #1 peer tutoring platform
            </span>
            <h2 className="mt-6 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-white xl:text-5xl">
              Welcome back.<br />
              <span className="text-gradient">Your next session</span><br />
              is waiting.
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-white/70">
              Pick up right where you left off with your study partners.
            </p>

            {/* Layered glass composition */}
            <div className="relative mt-12 max-w-md">
              <figure className="glass p-6 pt-7 shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)]">
                <Quote className="h-7 w-7 text-volt-400/70" aria-hidden="true" />
                <blockquote className="mt-3 text-sm leading-relaxed text-white/85">
                  “I was about to fail Database Systems until I found a tutor who had taken the same
                  unit the year before. We worked through past papers together, and the fee stayed in
                  escrow until the session was done.”
                </blockquote>
                <figcaption className="mt-5 flex items-center gap-3">
                  <Avatar name="Ssemwogerere Brian" src={asset('/img/student-brian.jpg')} size="sm" className="ring-2 ring-white/20" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">Ssemwogerere Brian</p>
                    <p className="text-xs text-white/55">Kyambogo University · BIT Yr 3</p>
                  </div>
                  <span className="ml-auto inline-flex items-center gap-0.5" aria-label="Rated 5 out of 5">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                    ))}
                  </span>
                </figcaption>
              </figure>

              {/* Floating stat card */}
              <div className="glass-strong absolute -top-7 right-4 flex bg-[#0d1a36] xl:-right-10 items-center gap-3 px-4 py-3 xl:-right-14">
                <span className="icon-tile icon-tile-emerald h-10 w-10 rounded-xl">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-white">Book with confidence</p>
                  <p className="text-xs text-white/60">Sessions protected by escrow</p>
                </div>
              </div>
            </div>

            {/* Feature row */}
            <ul className="mt-4 grid max-w-md grid-cols-2 gap-3">
              <li className="glass flex items-start gap-3 rounded-2xl p-3.5">
                <span className="icon-tile icon-tile-cobalt h-9 w-9 rounded-lg">
                  <GraduationCap className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold leading-tight text-white">Find a peer who aced it</p>
                  <p className="mt-0.5 text-xs leading-snug text-white/55">Browse real tutor profiles, rates and availability.</p>
                </div>
              </li>
              <li className="glass flex items-start gap-3 rounded-2xl p-3.5">
                <span className="icon-tile icon-tile-volt h-9 w-9 rounded-lg">
                  <Smartphone className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold leading-tight text-white">Pay per session</p>
                  <p className="mt-0.5 text-xs leading-snug text-white/55">MTN MoMo &amp; Airtel Money</p>
                </div>
              </li>
            </ul>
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

export function LoginPageNew() {
  const navigate = useNavigate();
  const location = useLocation();
  // RequireAuth stores where the visitor was heading; send them back there.
  const redirectTo = safeRedirectPath((location.state as { from?: unknown } | null)?.from);
  const { login, status, user } = useAuth();
  const toast = useToast();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onBlur',
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    if (status === 'authenticated' && user) {
      navigate(redirectTo ?? homePathFor(user.role), { replace: true });
    }
  }, [status, user, navigate, redirectTo]);

  if (status === 'authenticated' && user) return null;

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const account = await login({ email: values.email.trim(), password: values.password });
      toast.success(`Welcome back, ${firstName(account.fullName)}!`);
      navigate(redirectTo ?? homePathFor(account.role), { replace: true });
    } catch (error) {
      const appError = toAppError(error);
      setSubmitError(appError.message || "That email or password isn't right. Try again or reset your password.");
    }
  });

  return (
    <div className="app-ambient grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <LeftPanel />

      {/* Right — form panel */}
      <div className="relative flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
        {/* Mobile header */}
        <div className="mx-auto mb-8 flex w-full max-w-md items-center justify-between lg:hidden">
          <Link to="/" className="flex items-center gap-2.5">
            <LogoMark className="h-10 w-10" />
            <span className="font-display text-lg font-extrabold text-white">TutorUG</span>
          </Link>
          <Link to="/" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm font-semibold text-white/70 transition hover:text-white">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Home
          </Link>
        </div>

        <div className="animate-rise mx-auto w-full max-w-md">
          {/* Heading */}
          <div className="mb-7">
            <p className="eyebrow">Welcome back</p>
            <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-white sm:text-[2.75rem]">Log in</h1>
            <p className="mt-2 text-white/60">Access your university study sessions</p>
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

              {/* Email */}
              <div>
                <label htmlFor="login-email" className="mb-2 block text-sm font-semibold text-white/85">Email address</label>
                <div className="group relative">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/40 transition group-focus-within:text-cobalt-300" aria-hidden="true" />
                  <input
                    id="login-email"
                    type="email"
                    placeholder="you@university.ac.ug"
                    autoComplete="email"
                    aria-invalid={errors.email ? true : undefined}
                    aria-describedby={errors.email ? 'login-email-error' : undefined}
                    className={fieldClass(!!errors.email, 'pr-4')}
                    {...register('email')}
                  />
                </div>
                <FieldError id="login-email-error" message={errors.email?.message} />
              </div>

              {/* Password */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="login-password" className="text-sm font-semibold text-white/85">Password</label>
                  <Link to="/forgot-password" className="rounded text-xs font-bold text-volt-400 transition hover:text-volt-300 hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="group relative">
                  <Lock className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/40 transition group-focus-within:text-cobalt-300" aria-hidden="true" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    aria-invalid={errors.password ? true : undefined}
                    aria-describedby={errors.password ? 'login-password-error' : undefined}
                    className={fieldClass(!!errors.password, 'pr-12')}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-1.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-white/45 transition hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-volt-400"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" /> : <Eye className="h-[18px] w-[18px]" aria-hidden="true" />}
                  </button>
                </div>
                <FieldError id="login-password-error" message={errors.password?.message} />
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-sheen group mt-1 flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-b from-volt-300 to-volt-400 text-base font-bold text-night-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_14px_34px_-12px_rgba(212,255,36,0.8)] transition duration-200 hover:-translate-y-px hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_18px_40px_-12px_rgba(212,255,36,0.95)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt-400 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
              >
                {isSubmitting ? 'Signing in…' : 'Log in'}
                {!isSubmitting && <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" aria-hidden="true" />}
              </button>

              {/* Security note */}
              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-white/50">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                Your data is encrypted and secured
              </p>

              {/* Demo */}
              {DEMO_MODE && (
                <div className="border-t border-white/[0.08] pt-5">
                  <button
                    type="button"
                    onClick={() => setShowDemo(!showDemo)}
                    aria-expanded={showDemo}
                    className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold text-volt-400 transition hover:bg-volt-400/[0.06]"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    {showDemo ? 'Hide demo accounts ↑' : 'Try a demo account ↓'}
                  </button>
                  {showDemo && (
                    <div className="animate-rise mt-3 rounded-2xl border border-volt-400/20 bg-volt-400/[0.04] p-3">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => { setValue('email', 'mary.demo@tutorug.ug'); setValue('password', 'Demo1234'); }}
                          className="glass glass-hover flex items-center gap-3 rounded-xl px-3 py-2.5 text-left"
                        >
                          <span className="icon-tile icon-tile-cobalt h-8 w-8 rounded-lg">
                            <GraduationCap className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="text-xs font-bold text-white">Student demo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { setValue('email', 'sarah.demo@tutorug.ug'); setValue('password', 'Demo1234'); }}
                          className="glass glass-hover flex items-center gap-3 rounded-xl px-3 py-2.5 text-left"
                        >
                          <span className="icon-tile icon-tile-volt h-8 w-8 rounded-lg">
                            <UserRound className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="text-xs font-bold text-white">Tutor demo</span>
                        </button>
                      </div>
                      <p className="mt-2.5 text-center text-xs text-white/50">Password: <span className="font-mono text-white/75">Demo1234</span></p>
                    </div>
                  )}
                </div>
              )}
            </form>
          </div>

          {/* Sign up */}
          <p className="mt-7 text-center text-sm text-white/60">
            Don't have an account?{' '}
            <Link to="/register" className="font-bold text-volt-400 transition hover:text-volt-300 hover:underline">
              Create one free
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
