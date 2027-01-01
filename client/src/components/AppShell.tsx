import { Suspense, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronsUpDown,
  Images,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Map,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
  type LucideIcon,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Health } from '../lib/types';
import { useAuth } from './Auth';
import { CommandPalette } from './CommandPalette';
import { JobsDot, JobsIndicator, JobsProvider } from './jobs';
import { Logo } from './Logo';
import { Menu } from './overlay';
import { Avatar, ButtonLink, cn, IconButton, Kbd, Skeleton } from './ui';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

const GROUPS: Array<{ label: string; items: NavItem[]; admin?: boolean }> = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/trips', label: 'Trips', icon: Map },
      { to: '/library', label: 'Media library', icon: Images },
    ],
  },
  {
    label: 'Create',
    items: [
      { to: '/strategist', label: 'Strategist', icon: Sparkles },
      { to: '/ideas', label: 'Content ideas', icon: Lightbulb },
      { to: '/trends', label: 'Trends', icon: TrendingUp },
    ],
  },
  { label: 'Admin', admin: true, items: [{ to: '/admin', label: 'Trend admin', icon: ShieldCheck }] },
];

/** Phone navigation: the four places people go most, labelled, plus More for the rest (WCAG target ≥ 48px). */
const TABS: NavItem[] = [
  { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { to: '/trips', label: 'Trips', icon: Map },
  { to: '/ideas', label: 'Ideas', icon: Lightbulb },
  { to: '/library', label: 'Library', icon: Images },
];

function BottomTabs({ onMore, moreOpen }: { onMore: () => void; moreOpen: boolean }) {
  const { pathname } = useLocation();
  const inTabs = TABS.some((t) => pathname.startsWith(t.to));
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              className={({ isActive }) =>
                cn('flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors', isActive ? 'text-lavender-700' : 'text-muted hover:text-charcoal')
              }
            >
              {({ isActive }) => (
                <>
                  <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors', isActive && 'bg-lavender-100')}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
        <li>
          <button
            onClick={onMore}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className={cn('flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors', !inTabs || moreOpen ? 'text-lavender-700' : 'text-muted hover:text-charcoal')}
          >
            <span className={cn('flex h-7 w-12 items-center justify-center rounded-full', (!inTabs || moreOpen) && 'bg-lavender-100')}>
              <MoreHorizontal className="h-5 w-5" aria-hidden />
            </span>
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function Navigation({ isAdmin, onNavigate }: { isAdmin: boolean; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-6">
      {GROUPS.filter((g) => !g.admin || isAdmin).map((g) => (
        <div key={g.label}>
          <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{g.label}</div>
          <ul className="flex flex-col gap-0.5">
            {g.items.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      isActive ? 'bg-surface text-charcoal shadow-xs ring-1 ring-line' : 'text-muted hover:bg-stone-900/[0.04] hover:text-charcoal'
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={cn('h-[18px] w-[18px] shrink-0', isActive ? 'text-lavender-600' : 'text-faint group-hover:text-muted')} aria-hidden />
                      {label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AppShell() {
  const { me, refresh } = useAuth();
  const [health, setHealth] = useState<Health | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const isAdmin = me?.user?.role === 'admin';

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
  }, []);
  const lastPath = useRef(location.pathname);
  useEffect(() => {
    setMobileOpen(false);
    // After client-side navigation, move focus to the new content (as a page load would); not on first load,
    // so keyboard users still meet the skip link first
    if (lastPath.current === location.pathname) return;
    lastPath.current = location.pathname;
    document.getElementById('main')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [location.pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The More drawer is modal: focus its close button on open, keep Tab inside, close on Escape, restore focus
  const drawerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    const before = document.activeElement as HTMLElement | null;
    drawerRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => before?.focus?.();
  }, [mobileOpen]);
  function onDrawerKey(e: ReactKeyboardEvent) {
    if (e.key === 'Escape') return setMobileOpen(false);
    if (e.key !== 'Tab' || !drawerRef.current) return;
    const f = [...drawerRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,[tabindex]:not([tabindex="-1"])')];
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) (e.preventDefault(), f[f.length - 1].focus());
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) (e.preventDefault(), f[0].focus());
  }

  async function logout() {
    await api.logout();
    await refresh();
    navigate('/');
  }

  const user = me?.user;
  const displayName = user?.name || 'Traveler';

  const searchButton = (
    <button
      onClick={() => setPaletteOpen(true)}
      className="flex h-9 w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-3 text-sm text-muted shadow-xs transition-colors hover:border-line-strong hover:text-charcoal"
    >
      <Search className="h-4 w-4 text-faint" aria-hidden />
      <span className="flex-1 text-left">Search…</span>
      <span className="hidden items-center gap-0.5 sm:flex">
        <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
        <Kbd>K</Kbd>
      </span>
    </button>
  );

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Link to="/dashboard" aria-label="TripTale home" className="rounded-lg">
          <Logo />
        </Link>
      </div>
      <div className="space-y-2 px-3">
        {searchButton}
        <ButtonLink to="/trips/new" size="sm" icon={<Plus />} className="w-full">
          New trip
        </ButtonLink>
        <JobsIndicator />
      </div>
      <div className="scroll-thin mt-6 flex-1 overflow-y-auto px-3 pb-4">
        <Navigation isAdmin={isAdmin} onNavigate={() => setMobileOpen(false)} />
      </div>
      <div className="space-y-1 border-t border-line p-3">
        {health && (
          <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-muted" title={health.ai.isMock ? 'No Gemini API key: analysis and ideas come from the offline sample provider' : `Model ${health.ai.model}`}>
            <span className={cn('h-1.5 w-1.5 rounded-full', health.ai.isMock ? 'bg-peach-500' : 'bg-emerald-500')} aria-hidden />
            {health.ai.isMock ? 'Sample AI mode' : `Gemini · ${health.ai.model}`}
            {!health.media.ffmpeg && <span className="ml-auto text-red-700">FFmpeg missing</span>}
          </div>
        )}
        {user && (
          <Menu
            align="start"
            placement="top"
            header={
              <div className="min-w-0">
                <p className="truncate font-semibold text-charcoal">{displayName}</p>
                <p className="truncate text-xs text-muted">{user.email}</p>
              </div>
            }
            items={[
              { label: 'Settings', icon: <Settings />, onSelect: () => navigate('/settings') },
              { label: 'Sign out', icon: <LogOut />, onSelect: () => void logout(), danger: true },
            ]}
            trigger={(p) => (
              <button {...p} className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-stone-900/[0.04]">
                <Avatar name={displayName} src={user.avatarUrl} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-charcoal">{displayName}</span>
                  <span className="block truncate text-xs text-muted">{isAdmin ? 'Admin' : user.email}</span>
                </span>
                <span className="sr-only">Account menu</span>
                <ChevronsUpDown className="h-4 w-4 text-faint" aria-hidden />
              </button>
            )}
          />
        )}
      </div>
    </div>
  );

  return (
    <JobsProvider>
    <div className="min-h-screen bg-canvas">
      <a href="#main" className="sr-only z-[90] rounded-lg bg-charcoal px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>

      <aside aria-label="Sidebar" className="fixed inset-y-0 left-0 z-30 hidden w-[264px] border-r border-line bg-[#F4F1EC] lg:block">{sidebar}</aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-line bg-canvas/85 px-4 backdrop-blur-md lg:hidden">
        <Link to="/dashboard" aria-label="TripTale home" className="rounded-lg">
          <Logo size={28} />
        </Link>
        <div className="flex items-center gap-1">
          <JobsDot />
          <IconButton label="Search" onClick={() => setPaletteOpen(true)}>
            <Search />
          </IconButton>
          <IconButton label="New trip" onClick={() => navigate('/trips/new')}>
            <Plus />
          </IconButton>
        </div>
      </header>

      {mobileOpen && (
        <div ref={drawerRef} className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="More navigation" onKeyDown={onDrawerKey}>
          <div className="absolute inset-0 animate-fade-in bg-stone-950/35" onClick={() => setMobileOpen(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 w-[288px] animate-slide-in-left bg-[#F4F1EC] shadow-pop">
            <IconButton data-autofocus label="Close navigation" size="sm" onClick={() => setMobileOpen(false)} className="absolute right-3 top-4">
              <X />
            </IconButton>
            {sidebar}
          </div>
        </div>
      )}

      <main id="main" tabIndex={-1} className="pb-[calc(4rem+env(safe-area-inset-bottom))] focus:outline-none lg:pb-0 lg:pl-[264px]">
        <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10">
          <Suspense
            fallback={
              <div role="status" aria-label="Loading page">
                <Skeleton className="h-8 w-64" />
                <Skeleton className="mt-6 h-40 rounded-2xl" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </div>
      </main>

      <BottomTabs onMore={() => setMobileOpen(true)} moreOpen={mobileOpen} />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} isAdmin={isAdmin} />
    </div>
    </JobsProvider>
  );
}
