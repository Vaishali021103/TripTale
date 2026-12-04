import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useAuth } from '../components/Auth';
import { Button, ErrorNote, Spinner } from '../components/ui';
import { api, googleAuthUrl } from '../lib/api';

const GOOGLE_ERRORS: Record<string, string> = {
  access_denied: 'Google sign-in was cancelled.',
  invalid_state: 'That sign-in link expired. Please try again.',
  token_exchange_failed: 'Google sign-in failed. Please try again.',
  unverified_email: 'Your Google account email is not verified.',
};

export function LoginPage() {
  const { me, loading, serverDown, refresh } = useAuth();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const returnTo = params.get('returnTo') || '/dashboard';
  const googleError = params.get('google_error');

  if (loading) return <Spinner />;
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
    <div className="editorial-gradient-subtle flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-surface p-8 shadow-card">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-charcoal">
          <Compass className="h-6 w-6 text-peach-200" />
        </div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight">Welcome to TripTale</h1>
        <p className="mt-1.5 text-sm text-muted">Sign in to start turning your trip footage into a content plan.</p>
        <div className="mt-6 space-y-3">
          {serverDown && (
            <ErrorNote
              message="Can't reach the TripTale server. Check the terminal running “npm run dev” for the error — usually Docker (PostgreSQL/Redis) isn't running: start Docker Desktop and run “docker compose up -d”."
              onRetry={() => void refresh()}
            />
          )}
          {(error || googleError) && <ErrorNote message={error ?? GOOGLE_ERRORS[googleError!] ?? `Sign-in error: ${googleError}`} />}
          {serverDown ? null : me?.auth.google ? (
            <a
              href={googleAuthUrl('login', returnTo)}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-stone-200 bg-surface px-4 py-3 text-sm font-semibold hover:bg-stone-50"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h6a5.1 5.1 0 0 1-2.2 3.3v2.8h3.6c2.1-1.9 3.2-4.8 3.2-8.1z" />
                <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.9A11 11 0 0 0 12 23z" />
                <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7H2.1a11 11 0 0 0 0 10l3.7-2.9z" />
                <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z" />
              </svg>
              Continue with Google
            </a>
          ) : (
            <p className="rounded-2xl bg-stone-50 p-3 text-xs text-muted">
              Google sign-in isn’t configured on this server (set <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code>).
            </p>
          )}
          {me?.auth.devLogin && (
            <Button variant="secondary" className="w-full py-3" loading={busy} onClick={devLogin}>
              Continue as local developer
            </Button>
          )}
        </div>
        <p className="mt-6 text-xs text-muted">TripTale never asks for your Google password. Sign-in happens on Google’s own page.</p>
      </div>
    </div>
  );
}
