import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Compass, LayoutDashboard, Plus, Sparkles, Download, Menu, X } from 'lucide-react';
import type { SystemHealth } from '../types';

interface NavbarProps {
  health?: SystemHealth | null;
  variant?: 'landing' | 'app';
}

export function Navbar({ health, variant = 'app' }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/trips/new', label: 'New Trip', icon: Plus },
    { to: '/studio', label: 'Studio', icon: Sparkles },
    { to: '/export', label: 'Export', icon: Download },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/70 bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-charcoal text-canvas shadow-sm transition-transform group-hover:scale-105">
            <Compass className="h-5 w-5 text-peach-200" />
          </div>
          <span className="text-lg font-bold tracking-tight text-charcoal">TripTale</span>
        </Link>

        {variant === 'landing' ? (
          <nav className="hidden items-center gap-7 md:flex" aria-label="Landing navigation">
            <a href="#how-it-works" className="text-sm font-medium text-muted hover:text-charcoal transition-colors">
              How it works
            </a>
            <a href="#features" className="text-sm font-medium text-muted hover:text-charcoal transition-colors">
              Features
            </a>
            <a href="#examples" className="text-sm font-medium text-muted hover:text-charcoal transition-colors">
              Examples
            </a>
            <Link
              to="/dashboard"
              className="rounded-full bg-charcoal px-5 py-2 text-sm font-medium text-canvas shadow-sm transition hover:bg-stone-800"
            >
              Start creating
            </Link>
          </nav>
        ) : (
          <nav className="hidden items-center gap-1 md:flex" aria-label="Application navigation">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-charcoal text-canvas shadow-sm'
                      : 'text-muted hover:bg-stone-200/60 hover:text-charcoal'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
        )}

        <div className="flex items-center gap-3">
          {health && variant === 'app' && (
            <div className="hidden lg:flex items-center gap-2 rounded-full border border-stone-200 bg-surface px-3 py-1 text-xs text-muted">
              <span
                className={`h-2 w-2 rounded-full ${
                  health.ai.isMock ? 'bg-peach-400' : 'bg-lavender-500'
                }`}
              />
              <span>{health.ai.isMock ? 'Mock AI' : 'Gemini AI'}</span>
              <span className="text-stone-300">•</span>
              <span>{health.database === 'mongodb' ? 'MongoDB' : 'Local Store'}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-surface text-charcoal md:hidden"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-stone-200/70 bg-canvas px-4 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-medium ${
                    isActive ? 'bg-charcoal text-canvas' : 'text-charcoal hover:bg-stone-200/50'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
