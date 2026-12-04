import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Compass, Images, LayoutDashboard, Lightbulb, LogOut, Map, Menu, Settings, ShieldCheck, Sparkles, TrendingUp, X } from 'lucide-react';
import { api } from '../lib/api';
import type { Health } from '../lib/types';
import { useAuth } from './Auth';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/trips', label: 'My Trips', icon: Map },
  { to: '/library', label: 'Media Library', icon: Images },
  { to: '/strategist', label: 'Your Strategist', icon: Sparkles },
  { to: '/ideas', label: 'Content Ideas', icon: Lightbulb },
  { to: '/trends', label: 'Trends', icon: TrendingUp },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function NavItems({ onNavigate, isAdmin }: { onNavigate?: () => void; isAdmin: boolean }) {
  const items = isAdmin ? [...NAV, { to: '/admin', label: 'Trend admin', icon: ShieldCheck }] : NAV;
  return (
    <nav className="flex flex-col gap-1" aria-label="Main navigation">
      {items.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              isActive ? 'bg-charcoal text-canvas shadow-sm' : 'text-muted hover:bg-stone-200/60 hover:text-charcoal'
            }`
          }
        >
          <Icon className="h-4 w-4" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppShell() {
  const { me, refresh } = useAuth();
  const [health, setHealth] = useState<Health | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
  }, []);
  useEffect(() => setMobileOpen(false), [location.pathname]);

  async function logout() {
    await api.logout();
    await refresh();
    navigate('/');
  }

  const sidebar = (
    <div className="flex h-full flex-col gap-6 p-5">
      <Link to="/dashboard" className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-charcoal">
          <Compass className="h-5 w-5 text-peach-200" />
        </div>
        <span className="text-lg font-bold tracking-tight">TripTale</span>
      </Link>
      <NavItems onNavigate={() => setMobileOpen(false)} isAdmin={me?.user?.role === 'admin'} />
      <div className="mt-auto space-y-3">
        {health && (
          <div className="rounded-2xl border border-stone-200 bg-surface p-3 text-xs text-muted">
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${health.ai.isMock ? 'bg-peach-400' : 'bg-lavender-500'}`} />
              {health.ai.isMock ? 'Mock AI (no API key)' : `Gemini · ${health.ai.model}`}
            </div>
            {!health.media.ffmpeg && <div className="mt-1 text-red-700">FFmpeg unavailable</div>}
          </div>
        )}
        {me?.user && (
          <div className="flex items-center gap-3 rounded-2xl p-2">
            {me.user.avatarUrl ? (
              <img src={me.user.avatarUrl} alt="" className="h-8 w-8 rounded-full" referrerPolicy="no-referrer" />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-lavender-100 text-sm font-semibold text-lavender-600">
                {(me.user.name || me.user.email)[0]?.toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{me.user.name || 'Traveler'}</div>
              <div className="truncate text-xs text-muted">{me.user.email}</div>
            </div>
            <button onClick={logout} className="rounded-lg p-1.5 text-muted hover:bg-stone-100 hover:text-charcoal" aria-label="Sign out" title="Sign out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-stone-200/70 bg-canvas lg:block">{sidebar}</aside>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-stone-200/70 bg-canvas/90 px-4 backdrop-blur lg:hidden">
        <Link to="/dashboard" className="flex items-center gap-2 font-bold">
          <Compass className="h-5 w-5 text-lavender-600" /> TripTale
        </Link>
        <button onClick={() => setMobileOpen(true)} aria-label="Open navigation" className="rounded-lg p-2">
          <Menu className="h-5 w-5" />
        </button>
      </header>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-charcoal/30" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 bg-canvas shadow-card">
            <button onClick={() => setMobileOpen(false)} className="absolute right-3 top-3 rounded-lg p-2" aria-label="Close navigation">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </div>
        </div>
      )}
      <main className="lg:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
