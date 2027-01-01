import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api } from '../lib/api';
import type { MeResponse } from '../lib/types';
import { Logo } from './Logo';

interface AuthState {
  me: MeResponse | null;
  loading: boolean;
  /** True when the API could not be reached at all (as opposed to "signed out"). */
  serverDown: boolean;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({ me: null, loading: true, serverDown: false, refresh: async () => undefined });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [serverDown, setServerDown] = useState(false);
  const refresh = useCallback(async () => {
    try {
      setMe(await api.me());
      setServerDown(false);
    } catch {
      // Unknown state: don't claim anything about how the server is configured
      setMe({ user: null, auth: { devLogin: false, google: false } });
      setServerDown(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return <AuthContext.Provider value={{ me, loading, serverDown, refresh }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

function ServerDown({ onRetry }: { onRetry: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
      <Logo size={40} withText={false} />
      <h1 className="text-xl font-semibold text-charcoal">Can’t reach TripTale right now</h1>
      <p className="max-w-md text-sm text-muted">The app is restarting or your connection dropped. Nothing you saved is lost. Try again in a moment.</p>
      <button
        onClick={async () => {
          setBusy(true);
          await onRetry();
          setBusy(false);
        }}
        disabled={busy}
        className="inline-flex h-10 items-center rounded-xl bg-charcoal px-4 text-sm font-semibold text-white shadow-xs hover:bg-ink-soft disabled:opacity-60"
      >
        {busy ? 'Trying…' : 'Try again'}
      </button>
    </main>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { me, loading, serverDown, refresh } = useAuth();
  const location = useLocation();
  // Unreachable is not the same as signed out: say so, and keep the person where they were
  if (!loading && serverDown) return <ServerDown onRetry={refresh} />;
  if (loading)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4" role="status" aria-live="polite">
        <Logo size={40} withText={false} />
        <div className="h-1 w-32 overflow-hidden rounded-full bg-stone-200">
          <div className="h-full w-1/3 animate-[shimmer_1.1s_ease-in-out_infinite] rounded-full bg-lavender-500" style={{ transform: 'translateX(-100%)' }} />
        </div>
        <span className="sr-only">Loading your workspace…</span>
      </div>
    );
  if (!me?.user) return <Navigate to={`/login?returnTo=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <>{children}</>;
}
