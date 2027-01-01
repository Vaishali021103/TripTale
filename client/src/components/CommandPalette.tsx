import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Images, LayoutDashboard, Lightbulb, Map, Plus, Search, Settings, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import { api } from '../lib/api';
import type { ContentIdea, Trip } from '../lib/types';
import { cn, Kbd } from './ui';

interface Command {
  id: string;
  group: 'Actions' | 'Go to' | 'Trips' | 'Ideas';
  label: string;
  hint?: string;
  icon: ReactNode;
  run: () => void;
  keywords?: string;
}

/**
 * ⌘K / Ctrl+K quick switcher: jump to any page, trip or idea, or start common actions.
 * Fully keyboard operable (↑↓ to move, Enter to open, Esc to close) and announced as a combobox.
 */
export function CommandPalette({ open, onClose, isAdmin }: { open: boolean; onClose: () => void; isAdmin: boolean }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [ideas, setIdeas] = useState<ContentIdea[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQ('');
    setActive(0);
    window.setTimeout(() => input.current?.focus(), 0);
    api.listTrips().then(setTrips).catch(() => undefined);
    api
      .listIdeas({ limit: 30 })
      .then((r) => setIdeas((r as { ideas: ContentIdea[] }).ideas ?? []))
      .catch(() => undefined);
  }, [open]);

  const go = (to: string) => () => {
    onClose();
    navigate(to);
  };

  const commands: Command[] = useMemo(
    () => [
      { id: 'new-trip', group: 'Actions', label: 'Create a new trip', icon: <Plus />, run: go('/trips/new'), keywords: 'add start' },
      { id: 'strategist', group: 'Actions', label: 'Find content ideas', hint: 'Strategist', icon: <Sparkles />, run: go('/strategist'), keywords: 'generate run ai' },
      { id: 'nav-dashboard', group: 'Go to', label: 'Dashboard', icon: <LayoutDashboard />, run: go('/dashboard'), keywords: 'home overview' },
      { id: 'nav-trips', group: 'Go to', label: 'Trips', icon: <Map />, run: go('/trips') },
      { id: 'nav-library', group: 'Go to', label: 'Media library', icon: <Images />, run: go('/library'), keywords: 'photos videos search' },
      { id: 'nav-ideas', group: 'Go to', label: 'Content ideas', icon: <Lightbulb />, run: go('/ideas') },
      { id: 'nav-trends', group: 'Go to', label: 'Trends', icon: <TrendingUp />, run: go('/trends'), keywords: 'formats' },
      { id: 'nav-settings', group: 'Go to', label: 'Settings', icon: <Settings />, run: go('/settings'), keywords: 'account budget google' },
      ...(isAdmin ? [{ id: 'nav-admin', group: 'Go to' as const, label: 'Trend admin', icon: <ShieldCheck />, run: go('/admin'), keywords: 'radar scout library' }] : []),
      ...trips.map((t) => ({ id: `trip-${t.id}`, group: 'Trips' as const, label: t.name, hint: t.destination, icon: <Map />, run: go(`/trips/${t.id}`) })),
      ...ideas.map((i) => ({ id: `idea-${i.id}`, group: 'Ideas' as const, label: i.title, hint: i.tripName ?? i.format, icon: <Lightbulb />, run: go(`/ideas/${i.id}`) })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trips, ideas, isAdmin]
  );

  const filtered = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = terms.length
      ? commands.filter((c) => {
          const hay = `${c.label} ${c.hint ?? ''} ${c.keywords ?? ''} ${c.group}`.toLowerCase();
          return terms.every((t) => hay.includes(t));
        })
      : [...commands.filter((c) => c.group !== 'Ideas' && c.group !== 'Trips'), ...commands.filter((c) => c.group === 'Trips').slice(0, 5), ...commands.filter((c) => c.group === 'Ideas').slice(0, 5)];
    return list.slice(0, 40);
  }, [q, commands]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;
  const groups = ['Actions', 'Go to', 'Trips', 'Ideas'] as const;
  let index = -1;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-start justify-center p-4 pt-[12vh]">
      <div className="absolute inset-0 animate-fade-in bg-stone-950/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div className="relative w-full max-w-xl animate-pop-in overflow-hidden rounded-2xl border border-line bg-surface shadow-pop" role="dialog" aria-modal="true" aria-label="Search and quick actions">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-[18px] w-[18px] text-faint" aria-hidden />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(filtered.length - 1, a + 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                filtered[active]?.run();
              }
            }}
            role="combobox"
            aria-expanded
            aria-controls="cmdk-list"
            aria-activedescendant={filtered[active] ? `cmdk-${filtered[active].id}` : undefined}
            placeholder="Search trips, ideas and pages…"
            className="h-14 flex-1 bg-transparent text-[15px] text-charcoal placeholder:text-faint focus:outline-none"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div ref={listRef} id="cmdk-list" role="listbox" className="scroll-thin max-h-[52vh] overflow-y-auto p-2">
          {filtered.length === 0 && <p className="px-3 py-10 text-center text-sm text-muted">No results for “{q}”.</p>}
          {groups.map((g) => {
            const items = filtered.filter((c) => c.group === g);
            if (!items.length) return null;
            return (
              <div key={g} className="mb-1">
                <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-faint">{g}</div>
                {items.map((c) => {
                  index = filtered.indexOf(c);
                  const i = index;
                  return (
                    <button
                      key={c.id}
                      id={`cmdk-${c.id}`}
                      data-index={i}
                      role="option"
                      aria-selected={i === active}
                      onMouseMove={() => setActive(i)}
                      onClick={c.run}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm [&_svg]:h-4 [&_svg]:w-4',
                        i === active ? 'bg-stone-100 text-charcoal' : 'text-ink-soft'
                      )}
                    >
                      <span className={i === active ? 'text-lavender-600' : 'text-faint'}>{c.icon}</span>
                      <span className="min-w-0 flex-1 truncate font-medium">{c.label}</span>
                      {c.hint && <span className="max-w-[40%] truncate text-xs text-muted">{c.hint}</span>}
                      {i === active && <CornerDownLeft className="!h-3.5 !w-3.5 text-faint" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-4 border-t border-line bg-canvas/60 px-4 py-2.5 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> to move
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>↵</Kbd> to open
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
