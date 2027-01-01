import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { api, JOBS_EVENT } from '../lib/api';
import type { JobsSummary } from '../lib/types';
import { useToast } from './overlay';
import { cn, ProgressBar } from './ui';

/**
 * App-wide view of background work (imports, processing, analysis, strategist runs).
 * Polls quickly while something runs and slowly otherwise, pauses in hidden tabs, and announces
 * finished strategist runs wherever the person is (toast, plus a system notification if they opted in
 * and the tab is in the background).
 */
interface JobsCtx {
  jobs: JobsSummary | null;
  active: number;
  refresh: () => void;
}
const Ctx = createContext<JobsCtx>({ jobs: null, active: 0, refresh: () => undefined });
export const useJobs = () => useContext(Ctx);

const FAST = 4000;
const SLOW = 30000;

export function JobsProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<JobsSummary | null>(null);
  const pending = useRef<Set<string> | null>(null); // run ids we saw queued/running
  const timer = useRef<number | undefined>(undefined);

  const load = useCallback(async () => {
    window.clearTimeout(timer.current);
    let next = SLOW;
    try {
      const j = await api.jobs();
      setJobs(j);
      const running = j.runs.filter((r) => r.status === 'queued' || r.status === 'running');
      if (pending.current) {
        for (const r of j.runs) {
          if (!pending.current.has(r.id) || r.status === 'queued' || r.status === 'running') continue;
          if (r.status === 'completed') announceReady(r.tripId, r.tripName, r.ideas);
          else toast.error(`Couldn’t finish ideas for ${r.tripName}`, 'Open the Strategist to try again.');
        }
      }
      // Keep watching runs that are still active (finished ones were announced above), plus runs started
      // from this tab that this response doesn't include yet because they were created after it was read
      const seen = new Set(j.runs.map((r) => r.id));
      const unseen = [...(pending.current ?? [])].filter((id) => !seen.has(id));
      pending.current = new Set([...running.map((r) => r.id), ...unseen]);
      if (running.length || j.trips.length) next = FAST;
    } catch {
      // Signed out or offline: try again later without noise
    }
    timer.current = window.setTimeout(() => document.visibilityState === 'visible' ? void load() : void waitVisible(), next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function waitVisible() {
    const on = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', on);
      void load();
    };
    document.addEventListener('visibilitychange', on);
  }

  function announceReady(tripId: string, tripName: string, ideas: number) {
    const to = `/strategist?trip=${tripId}`;
    toast.success(`Your ideas for ${tripName} are ready`, {
      description: ideas ? `${ideas} new idea${ideas === 1 ? '' : 's'} built from your footage.` : undefined,
      action: { label: 'View ideas', onClick: () => navigate(to) },
    });
    if (document.visibilityState === 'hidden' && 'Notification' in window && Notification.permission === 'granted') {
      const n = new Notification('Your TripTale ideas are ready', { body: `${tripName}: ${ideas} new idea${ideas === 1 ? '' : 's'}`, tag: `run-${tripId}` });
      n.onclick = () => {
        window.focus();
        navigate(to);
        n.close();
      };
    }
  }

  useEffect(() => {
    void load();
    // Work started from this tab: remember the run (it may finish before the next poll) and check now
    const onStart = (e: Event) => {
      const runId = (e as CustomEvent<{ runId?: string }>).detail?.runId;
      if (runId) (pending.current ??= new Set()).add(runId);
      void load();
    };
    window.addEventListener(JOBS_EVENT, onStart);
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener(JOBS_EVENT, onStart);
    };
  }, [load]);

  const active = (jobs?.trips.length ?? 0) + (jobs?.runs.filter((r) => r.status === 'queued' || r.status === 'running').length ?? 0);
  return <Ctx.Provider value={{ jobs, active, refresh: () => void load() }}>{children}</Ctx.Provider>;
}

function NotifyToggle() {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const [perm, setPerm] = useState(supported ? Notification.permission : 'denied');
  if (!supported || perm === 'denied') return null;
  if (perm === 'granted')
    return (
      <p className="flex items-center gap-1.5 text-[11px] text-muted">
        <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden /> I’ll notify you when ideas are ready, even in another tab.
      </p>
    );
  return (
    <button
      onClick={async () => setPerm(await Notification.requestPermission())}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-lavender-700 hover:bg-lavender-50"
    >
      <Bell className="h-3.5 w-3.5" aria-hidden /> Notify me when ideas are ready
    </button>
  );
}

/** Lines describing each running job, shared by the sidebar popover and the dashboard. */
export function JobList({ jobs, compact = false }: { jobs: JobsSummary; compact?: boolean }) {
  const runs = jobs.runs.filter((r) => r.status === 'queued' || r.status === 'running');
  return (
    <ul className={cn('space-y-3', compact && 'space-y-2')}>
      {jobs.trips.map((t) => {
        const step = t.importing ? 'Importing' : t.processing > 0 ? 'Processing' : 'Analyzing';
        const done = t.importing ? 0 : t.processing > 0 ? t.total - t.processing : t.analyzed;
        return (
          <li key={t.tripId}>
            <Link to={`/trips/${t.tripId}`} className="block rounded-lg hover:bg-stone-50">
              <div className="flex items-baseline justify-between gap-2 text-[13px]">
                <span className="truncate font-semibold text-charcoal">{t.tripName}</span>
                <span className="tabular shrink-0 text-xs text-muted">
                  {step}
                  {!t.importing && ` · ${done.toLocaleString()} of ${t.total.toLocaleString()}`}
                </span>
              </div>
              <div className="mt-1.5">
                <ProgressBar value={t.importing ? 5 : done} max={t.importing ? 100 : Math.max(1, t.total)} size="sm" label={`${t.tripName} progress`} />
              </div>
            </Link>
          </li>
        );
      })}
      {runs.map((r) => (
        <li key={r.id}>
          <Link to={`/strategist?trip=${r.tripId}`} className="flex items-center gap-2 rounded-lg text-[13px] hover:bg-stone-50">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-lavender-600" aria-hidden />
            <span className="min-w-0 flex-1 truncate">
              <span className="font-semibold text-charcoal">{r.tripName}</span> <span className="text-muted">· writing ideas</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Small "N running" button with a popover; renders nothing while idle. */
export function JobsIndicator({ className }: { className?: string }) {
  const { jobs, active } = useJobs();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  useEffect(() => {
    if (!active) setOpen(false);
  }, [active]);
  if (!jobs || !active) return null;
  return (
    <div ref={ref} className={cn('relative', className)} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="jobs-panel"
        className="flex h-9 w-full items-center gap-2 rounded-lg border border-lavender-200 bg-lavender-50 px-3 text-xs font-semibold text-lavender-800 hover:bg-lavender-100"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
        <span className="flex-1 text-left">
          {active} job{active === 1 ? '' : 's'} running
        </span>
      </button>
      {open && (
        <div id="jobs-panel" role="region" aria-label="Background work" className="absolute left-0 top-full z-50 mt-2 w-[min(280px,calc(100vw-2rem))] animate-pop-in rounded-xl border border-line bg-surface p-3.5 shadow-pop">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Working in the background</p>
          <JobList jobs={jobs} />
          <div className="mt-3 border-t border-line pt-2.5">
            <p className="mb-1 text-[11px] text-muted">You can keep using TripTale while this runs.</p>
            <NotifyToggle />
          </div>
        </div>
      )}
    </div>
  );
}

/** Compact phone version for the top bar: a spinner that links to the busiest trip. */
export function JobsDot() {
  const { jobs, active } = useJobs();
  if (!jobs || !active) return null;
  const first = jobs.trips[0];
  const run = jobs.runs.find((r) => r.status === 'queued' || r.status === 'running');
  const to = first ? `/trips/${first.tripId}` : run ? `/strategist?trip=${run.tripId}` : '/dashboard';
  return (
    <Link to={to} className="flex h-10 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-lavender-700 hover:bg-lavender-50" aria-label={`${active} job${active === 1 ? '' : 's'} running. Open progress`}>
      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
      {active}
    </Link>
  );
}
