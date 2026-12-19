import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound, LifeBuoy, MailCheck, ShieldAlert } from 'lucide-react';
import { LogoMark } from '@/components/layout/Logo';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Input } from '@/components/ui/Form';
import { Alert } from '@/components/ui/Alert';
import { useToast } from '@/context/ToastContext';
import { services } from '@/services';
import { PASSWORD_RESET_ENABLED } from '@/app/config';
import { toAppError } from '@/utils/apiError';
import { forgotPasswordSchema } from '@/utils/schemas';
import type { ForgotPasswordFormValues } from '@/utils/schemas';
import { asset } from '@/utils/asset';

/**
 * Password reset.
 *
 * The agreed MVP backend contract does not include a password-reset
 * endpoint, so this page is honest about that rather than pretending an
 * email was sent. Set `VITE_PASSWORD_RESET_ENABLED=true` once the Spring
 * Boot team implements `POST /api/auth/forgot-password` and the form will
 * post to the real API.
 */
export function ForgotPasswordPage() {
  const toast = useToast();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onBlur',
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await services.auth.requestPasswordReset(values.email.trim());
      setSent(true);
      toast.success('Reset request sent', 'Check your inbox for further instructions.');
    } catch (error) {
      const appError = toAppError(error);
      setSubmitError(appError.message);
    }
  });

  return (
    <div className="app-ambient relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <img
          src={asset('/img/library-study.jpg')}
          alt=""
          width={933}
          height={1400}
          decoding="async"
          className="h-full w-full object-cover opacity-[0.12] [mask-image:radial-gradient(ellipse_at_50%_20%,black,transparent_75%)]"
        />
        <div className="absolute left-1/2 top-24 h-80 w-80 -translate-x-1/2 rounded-full bg-[rgba(21,88,201,0.35)] blur-[110px]" />
      </div>
      <div className="relative flex min-h-screen items-center justify-center px-4 py-12">
        <div className="animate-rise w-full max-w-md">
          <div className="mb-8 text-center">
            <Link to="/" className="inline-flex items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-volt-400">
              <LogoMark className="h-12 w-12" />
              <span className="font-display text-2xl font-extrabold tracking-tight text-white">TutorUG</span>
            </Link>
          </div>
          <div className="glass-strong ring-gradient rounded-[1.75rem] p-6 sm:p-8">
            <div className="mb-6 flex flex-col items-center text-center">
              <span className="icon-tile icon-tile-cobalt h-14 w-14 rounded-2xl">
                <KeyRound className="h-6 w-6" aria-hidden="true" />
              </span>
              <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white">Reset your password</h1>
              <p className="mt-2 text-sm text-white/60">Enter the email address you registered with</p>
            </div>
            {PASSWORD_RESET_ENABLED ? (
              <form onSubmit={onSubmit} noValidate className="space-y-5">
                {submitError ? (
                  <Alert tone="error" title="We could not send the reset email">
                    {submitError}
                  </Alert>
                ) : null}

                {sent ? (
                  <Alert tone="success" title="Check your email">
                    If an account exists for that address, a reset link is on its way. The link
                    expires shortly for your security.
                  </Alert>
                ) : null}

                <Input
                  label="Email address"
                  type="email"
                  placeholder="you@university.ac.ug"
                  autoComplete="email"
                  error={errors.email?.message}
                  required
                  {...register('email')}
                />

                <Button type="submit" fullWidth size="lg" loading={isSubmitting}>
                  {isSubmitting ? 'Sending request…' : 'Send reset link'}
                </Button>
              </form>
            ) : (
              <div className="space-y-5">
                <Alert tone="warning" title="Password reset is not available yet">
                  The TutorUG API does not currently expose a password reset endpoint, so we cannot
                  send reset emails from this release. We would rather tell you plainly than pretend
                  an email is on its way.
                </Alert>

                <div className="rounded-2xl border border-white/[0.08] bg-black/20 p-5">
                  <p className="flex items-center gap-2.5 text-sm font-bold text-white">
                    <LifeBuoy className="h-4 w-4 text-volt-400" aria-hidden="true" />
                    How to recover access right now
                  </p>
                  <ol className="mt-4 space-y-4 text-sm leading-relaxed text-white/65">
                    <li className="flex gap-3">
                      <span className="icon-tile icon-tile-volt h-8 w-8 rounded-lg">
                        <MailCheck className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 pt-1">
                        Contact support at{' '}
                        <a href="mailto:support@tutorug.ug" className="font-semibold text-volt-400 underline underline-offset-2 hover:text-volt-300">
                          support@tutorug.ug
                        </a>{' '}
                        with your full name and the email you registered with.
                      </span>
                    </li>
                    <li className="flex gap-3">
                      <span className="icon-tile icon-tile-cobalt h-8 w-8 rounded-lg">
                        <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 pt-1">
                        If you are a tutor with an existing session, your coordinator can verify your
                        identity and reset the password for you.
                      </span>
                    </li>
                  </ol>
                </div>

                <ButtonLink to="/login" variant="outline" fullWidth leftIcon={ArrowLeft}>
                  Back to log in
                </ButtonLink>
              </div>
            )}
          </div>
          <p className="mt-6 text-center text-sm text-white/60">
            Remembered it?{' '}
            <Link to="/login" className="font-bold text-volt-400 hover:text-volt-300 hover:underline">
              Back to log in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
