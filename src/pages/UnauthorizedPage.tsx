import { Home, LayoutDashboard, Lock, LogIn, Mail, ShieldAlert } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { homePathFor } from '@/utils/rolePaths';

export function UnauthorizedPage() {
  const { user } = useAuth();
  const homePath = homePathFor(user?.role);

  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-12 sm:py-16">
      <div className="animate-rise w-full max-w-xl">
        <div className="glass-strong relative overflow-hidden px-6 py-10 text-center sm:px-10 sm:py-12">
          <div
            className="pointer-events-none absolute left-1/2 top-0 h-44 w-72 -translate-x-1/2 rounded-full bg-[rgba(251,191,36,0.18)] blur-[80px]"
            aria-hidden="true"
          />
          <div className="relative">
            <span className="icon-tile icon-tile-amber mx-auto h-16 w-16 rounded-2xl">
              <Lock className="h-7 w-7" aria-hidden="true" />
            </span>

            <p className="eyebrow mt-6 justify-center">Restricted area</p>
            <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              You do not have access to this page
            </h1>

            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/65 sm:text-base">
              {user
                ? `This page is not available for a ${user.role === 'TUTOR' ? 'tutor' : 'student'} account. If you think this is a mistake, contact support and we will take a look.`
                : 'This page is only available to signed-in accounts. Please log in with the account that should have access.'}
            </p>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              {user ? (
                <ButtonLink to={homePath} leftIcon={LayoutDashboard} size="lg">Go to my dashboard</ButtonLink>
              ) : (
                <ButtonLink to="/login" leftIcon={LogIn} size="lg">Log in</ButtonLink>
              )}
              <ButtonLink to="/" variant="outline" leftIcon={Home} size="lg">
                Back to home
              </ButtonLink>
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="glass flex items-start gap-3 p-4 text-left">
            <span className="icon-tile icon-tile-cobalt h-9 w-9 rounded-lg">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            </span>
            <p className="text-xs leading-relaxed text-white/60">
              Access is enforced by the Tutor UG API. Hiding a link in the interface does not grant
              permission — the server checks every request.
            </p>
          </div>
          <div className="glass flex items-start gap-3 p-4 text-left">
            <span className="icon-tile icon-tile-volt h-9 w-9 rounded-lg">
              <Mail className="h-4 w-4" aria-hidden="true" />
            </span>
            <p className="text-xs leading-relaxed text-white/60">
              Need help? Email{' '}
              <a href="mailto:support@tutorug.ug" className="font-semibold text-volt-400 underline underline-offset-2 hover:text-volt-300">
                support@tutorug.ug
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
