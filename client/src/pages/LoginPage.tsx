import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { BadgeCheck, Lock, Sparkles, Terminal } from 'lucide-react';
import { useAuth } from '../components/Auth';
import { Logo } from '../components/Logo';
import { Alert, Button, ErrorNote, Skeleton } from '../components/ui';
import { api, googleAuthUrl } from '../lib/api';

const GOOGLE_ERRORS: Record<string, string> = {
  access_denied: 'Google sign-in was cancelled.',
  invalid_state: 'That sign-in link expired. Please try again.',
  token_exchange_failed: 'Google sign-in failed. Please try again.',
  unverified_email: 'Your Google account email is not verified.',
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden>
      <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h6a5.1 5.1 0 0 1-2.2 3.3v2.8h3.6c2.1-1.9 3.2-4.8 3.2-8.1z" />
      <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.9A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7H2.1a11 11 0 0 0 0 10l3.7-2.9z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z" />
    </svg>
  );
}

export function LoginPage() {
  const { me, loading, serverDown, refresh } = useAuth();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const returnTo = params.get('returnTo') || '/dashboard';
  const googleError = params.get('google_error');

  if (me?.user) return <Navigate to={returnTo} replace />;

  async function devLogin() {
    setBusy(true);
    try {
      await api.devLogin();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-charcoal p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-24 top-10 h-96 w-96 rounded-full bg-lavender-500/30 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 -left-10 h-80 w-80 rounded-full bg-peach-400/25 blur-3xl" aria-hidden />
        <Link to="/" className="relative w-fit rounded-lg" aria-label="TripTale home">
          <span className="inline-flex items-center gap-2.5">
            <Logo size={34} withText={false} />
            <span className="text-lg font-bold tracking-tight">TripTale</span>
          </span>
        </Link>
        <div className="relative mt-auto max-w-lg">
          <p className="font-serif text-5xl leading-[1.08]">
            Your trip is over. <span className="italic text-peach-200">Your content is just getting started.</span>
          </p>
          <ul className="mt-10 space-y-4 text-[15px] text-stone-300">
            {[
              { icon: Sparkles, text: 'Ready-to-make Reel and carousel ideas from your own footage' },
              { icon: BadgeCheck, text: 'Trends always labeled: verified, evergreen or original' },
              { icon: Lock, text: 'Only sees the photos and videos you select' },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10">
                  <Icon className="h-3.5 w-3.5 text-lavender-200" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-12 text-xs text-stone-400">TripTale finds the moments. You make the content.</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <Link to="/" className="mb-10 inline-flex lg:hidden" aria-label="TripTale home">
            <Logo />
          </Link>
          <h1 className="text-[28px] font-bold tracking-tight text-charcoal">Welcome back</h1>
          <p className="mt-2 text-[15px] text-muted">Sign in to turn your trip footage into a content plan.</p>

          <div className="mt-8 space-y-3">
            {loading ? (
              <div className="space-y-3" role="status" aria-label="Checking sign-in options">
                <Skeleton className="h-12 rounded-xl" />
                <Skeleton className="h-12 rounded-xl" />
              </div>
            ) : (
              <>
                {serverDown && (
                  <ErrorNote
                    message="Can't reach the TripTale server. Check the terminal running “npm run dev” for the error. Usually Docker (PostgreSQL/Redis) isn't running: start Docker Desktop and run “docker compose up -d”."
                    onRetry={() => void refresh()}
                  />
                )}
                {(error || googleError) && <ErrorNote message={error ?? GOOGLE_ERRORS[googleError!] ?? `Sign-in error: ${googleError}`} />}
                {serverDown ? null : me?.auth.google ? (
                  <a
                    href={googleAuthUrl('login', returnTo)}
                    className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-line-strong bg-surface text-[15px] font-semibold text-charcoal shadow-xs transition-colors hover:border-stone-400 hover:bg-stone-50"
                  >
                    <GoogleMark />
                    Continue with Google
                  </a>
                ) : (
                  <Alert tone="neutral" title="Google sign-in isn’t configured">
                    Set <code className="text-xs">GOOGLE_CLIENT_ID</code> and <code className="text-xs">GOOGLE_CLIENT_SECRET</code> on the server.
                  </Alert>
                )}
                {me?.auth.devLogin && (
                  <>
                    {me.auth.google && (
                      <div className="flex items-center gap-3 py-1 text-xs text-faint">
                        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
                      </div>
                    )}
                    <Button variant={me.auth.google ? 'secondary' : 'primary'} size="lg" className="w-full" loading={busy} onClick={devLogin} icon={<Terminal />}>
                      Continue as local developer
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
          <p className="mt-8 flex items-start gap-2 text-xs leading-relaxed text-muted">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" aria-hidden />
            TripTale never asks for your Google password. Sign-in happens on Google’s own page.
          </p>
        </div>
      </main>
    </div>
  );
}
