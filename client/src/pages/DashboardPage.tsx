import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertCircle, ArrowRight, ArrowUpRight, CalendarRange, Check, CheckCircle2, ChevronDown, Command, Image as ImageIcon, Lightbulb, Loader2, Map, Plus, Sparkles, Upload, X } from 'lucide-react';
import { useAuth } from '../components/Auth';
import { IdeaCard } from '../components/ideas';
import { JobList, useJobs } from '../components/jobs';
import { MediaThumb } from '../components/media';
import { Button, ButtonLink, Card, cn, EmptyState, ErrorNote, Kbd, PageHeader, SectionHeader, Skeleton, Stat } from '../components/ui';
import { api } from '../lib/api';
import { dateRange, plural, timeAgo } from '../lib/format';
import { useInterval, useLoad } from '../lib/hooks';
import type { UserPreferences } from '../lib/types';
import { runway } from '../lib/dates';

type Dashboard = Awaited<ReturnType<typeof api.dashboard>>;

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading dashboard">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-3 h-8 w-72" />
      <Skeleton className="mt-8 h-36 rounded-2xl" />
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[118px] rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* First run                                                          */
/* ------------------------------------------------------------------ */

const PLATFORMS: Array<{ key: UserPreferences['platforms'][number]; label: string }> = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'youtube', label: 'YouTube Shorts' },
];
const CADENCE = [1, 3, 5];

const choice = (on: boolean) =>
  cn(
    'inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-lavender-600',
    on ? 'border-lavender-400 bg-lavender-50 text-lavender-800' : 'border-line bg-surface text-charcoal hover:border-line-strong'
  );

/**
 * Two optional questions, inline rather than a modal. Each answer visibly changes something (the
 * planned-vs-goal figure, and which platforms ideas mention), and both can be skipped.
 */
function WelcomeQuestions({ onDone }: { onDone: () => void }) {
  const [platforms, setPlatforms] = useState<UserPreferences['platforms']>(['instagram']);
  const [perWeek, setPerWeek] = useState<number | null>(3);
  const [busy, setBusy] = useState(false);
  async function save(skip = false) {
    setBusy(true);
    try {
      await api.savePreferences(skip ? {} : { platforms, postsPerWeek: perWeek });
      onDone();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card padding="lg" className="mb-6 border-lavender-200">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold text-charcoal">Two quick questions</h2>
          <p className="mt-0.5 text-sm text-muted">They set your weekly posting goal and which apps I mention. Change them any time in Settings.</p>
        </div>
        <button onClick={() => void save(true)} className="h-8 shrink-0 rounded-lg px-2 text-xs font-semibold text-muted hover:bg-stone-100 hover:text-charcoal">
          Skip
        </button>
      </div>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <fieldset>
          <legend className="text-sm font-semibold text-charcoal">Where do you post?</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {PLATFORMS.map((p) => {
              const on = platforms.includes(p.key);
              return (
                <label key={p.key} className={choice(on)}>
                  <input type="checkbox" className="sr-only" checked={on} onChange={() => setPlatforms(on ? platforms.filter((x) => x !== p.key) : [...platforms, p.key])} />
                  <span className={cn('flex h-4 w-4 items-center justify-center rounded border', on ? 'border-lavender-600 bg-lavender-600 text-white' : 'border-line-strong')} aria-hidden>
                    {on && <Check className="h-3 w-3" />}
                  </span>
                  {p.label}
                </label>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold text-charcoal">How often would you like to post?</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CADENCE.map((n) => (
              <label key={n} className={choice(perWeek === n)}>
                <input type="radio" name="cadence" className="sr-only" checked={perWeek === n} onChange={() => setPerWeek(n)} />
                {n}× a week
              </label>
            ))}
            <label className={choice(perWeek === null)}>
              <input type="radio" name="cadence" className="sr-only" checked={perWeek === null} onChange={() => setPerWeek(null)} />
              No goal
            </label>
          </div>
        </fieldset>
      </div>
      <div className="mt-6">
        <Button onClick={() => void save()} loading={busy}>
          Save and continue
        </Button>
      </div>
    </Card>
  );
}

/** The activation path as a checklist: it tracks what predicts a returning user, not setup chores. */
function ActivationChecklist({ data }: { data: Dashboard }) {
  const a = data.activation;
  const trip = data.trips[0];
  const steps: Array<{ done: boolean; title: string; body: string; to?: string; cta?: string }> = [
    { done: a.trip, title: 'Create a trip', body: 'Name it, add where and when.', to: '/trips/new', cta: 'Create a trip' },
    { done: a.media, title: 'Add photos and videos', body: 'From Google Photos or your computer.', to: trip ? `/trips/${trip.id}?new=1` : undefined, cta: 'Add media' },
    { done: a.analyzed, title: 'Let me watch them', body: 'Usually a few minutes. You can leave.', to: trip ? `/trips/${trip.id}` : undefined, cta: 'See progress' },
    { done: a.idea, title: 'Get your first idea', body: 'A Reel or carousel built from your clips.', to: trip ? `/strategist?trip=${trip.id}` : '/strategist', cta: 'Get ideas' },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.findIndex((s) => !s.done);
  return (
    <Card padding="none" className="mb-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4 sm:px-6">
        <h2 className="text-[15px] font-semibold text-charcoal">From trip to first idea</h2>
        <span className="tabular text-xs font-semibold text-muted">
          {doneCount} of {steps.length} done
        </span>
      </div>
      <ol className="grid sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => {
          const current = i === next;
          return (
            <li key={s.title} className={cn('flex gap-3 border-line px-5 py-4 sm:px-6 [&:not(:last-child)]:border-b lg:[&:not(:last-child)]:border-b-0 lg:[&:not(:last-child)]:border-r', current && 'bg-lavender-50/60')}>
              <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', s.done ? 'bg-emerald-600 text-white' : current ? 'bg-charcoal text-white' : 'bg-stone-100 text-muted')}>
                {s.done ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
              </span>
              <div className="min-w-0">
                <p className={cn('text-sm font-semibold', s.done ? 'text-muted line-through decoration-stone-300' : 'text-charcoal')}>
                  {s.title}
                  <span className="sr-only">{s.done ? ' (done)' : current ? ' (next)' : ''}</span>
                </p>
                <p className="mt-0.5 text-xs text-muted">{s.body}</p>
                {current && s.to && (
                  <Link to={s.to} className="mt-2 inline-flex h-8 items-center gap-1 text-xs font-semibold text-lavender-700 hover:underline">
                    {s.cta} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Next best action                                                   */
/* ------------------------------------------------------------------ */

interface NextAction {
  eyebrow: string;
  title: string;
  body: ReactNode;
  to?: string;
  cta?: string;
  icon: ReactNode;
}

function nextAction(d: Dashboard, running: boolean): NextAction {
  const trip = d.trips[0];
  if (!d.activation.trip)
    return { eyebrow: 'Start here', title: 'Create your first trip', body: 'Name a trip you took, then add its photos and videos. I’ll find the moments worth posting.', to: '/trips/new', cta: 'Create a trip', icon: <Map /> };
  if (!d.activation.media && trip)
    return { eyebrow: 'Next step', title: `Add photos and videos to ${trip.name}`, body: 'Pick them in Google Photos or upload from your computer. You choose exactly what I see.', to: `/trips/${trip.id}?new=1`, cta: 'Add media', icon: <Upload /> };
  if (running)
    return { eyebrow: 'Working on it', title: 'I’m going through your footage', body: 'You can leave this page. I’ll let you know when ideas are ready.', icon: <Loader2 className="animate-spin motion-reduce:animate-none" /> };
  if (!d.activation.idea && trip)
    return { eyebrow: 'Ready', title: `Get your first ideas from ${trip.name}`, body: 'Your media is analyzed. Your strategist turns it into Reels and carousels with exact clips, hooks and captions.', to: `/strategist?trip=${trip.id}`, cta: 'Get ideas', icon: <Sparkles /> };
  if (d.toReview > 0)
    return { eyebrow: 'To review', title: `${plural(d.toReview, 'new idea')} waiting`, body: 'Save the ones you like, dismiss the rest. Saved ideas move to your board.', to: '/ideas', cta: 'Review ideas', icon: <Lightbulb /> };
  if (d.ideas.planned > 0)
    return { eyebrow: 'Up next', title: `${plural(d.ideas.planned, 'planned idea')} to make`, body: 'Open one, send it to your phone, and edit it in Instagram Edits or CapCut.', to: '/ideas?tab=planned', cta: 'Open planned ideas', icon: <Lightbulb /> };
  return { eyebrow: 'Keep going', title: 'Find more ideas', body: 'Run your strategist again, or add a new trip.', to: '/strategist', cta: 'Open the strategist', icon: <Sparkles /> };
}

function Hero({ data }: { data: Dashboard }) {
  const { jobs } = useJobs();
  const live = jobs ?? data.jobs;
  const running = live.trips.length > 0 || live.runs.some((r) => r.status === 'queued' || r.status === 'running');
  const a = nextAction(data, running);
  return (
    <section aria-label="Next step" className="relative mb-6 overflow-hidden rounded-2xl bg-charcoal p-6 text-white shadow-card sm:p-8">
      <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-lavender-500/30 blur-3xl" aria-hidden />
      <div className="relative flex flex-col gap-5 md:flex-row md:items-center">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-lavender-200 [&_svg]:h-6 [&_svg]:w-6">{a.icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-lavender-200">{a.eyebrow}</p>
          <h2 className="mt-1 text-xl font-semibold text-white sm:text-2xl">{a.title}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-stone-300">{a.body}</p>
          {running && (
            <div className="mt-4 max-w-md rounded-xl bg-white p-3.5 text-charcoal">
              <JobList jobs={live} compact />
            </div>
          )}
        </div>
        {a.to && a.cta && (
          <ButtonLink to={a.to} variant="secondary" icon={<ArrowRight />} className="shrink-0 self-start border-none md:self-center">
            {a.cta}
          </ButtonLink>
        )}
      </div>
    </section>
  );
}

function PaletteTip() {
  const [hidden, setHidden] = useState(() => localStorage.getItem('triptale.tip.palette') === '1');
  if (hidden) return null;
  return (
    <div className="mb-6 hidden items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm text-muted shadow-xs lg:flex">
      <Command className="h-4 w-4 shrink-0 text-lavender-600" aria-hidden />
      <span className="flex-1">
        Tip: press <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd> <Kbd>K</Kbd> to jump to any trip, idea or page.
      </span>
      <button
        onClick={() => (localStorage.setItem('triptale.tip.palette', '1'), setHidden(true))}
        className="hit-44 flex h-7 w-7 items-center justify-center rounded-md text-faint hover:bg-stone-100 hover:text-charcoal"
        aria-label="Dismiss tip"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                               */
/* ------------------------------------------------------------------ */

export function DashboardPage() {
  const { me, refresh } = useAuth();
  const { jobs } = useJobs();
  const { data, error, loading, reload } = useLoad(() => api.dashboard(), []);
  const busy = Boolean(jobs ? jobs.trips.length : data?.jobs.trips.length);
  useInterval(() => void reload(true), 8000, busy);

  if (loading && !data) return <DashboardSkeleton />;
  if (error || !data) return <ErrorNote message={error ?? 'Failed to load'} onRetry={() => reload()} />;
  const { totals, ideas, preferences } = data;
  const first = (me?.user?.name || 'traveler').split(' ')[0];
  const media = totals.photos + totals.videos;
  const analyzed = totals.photosAnalyzed + totals.videosAnalyzed;
  const activated = Object.values(data.activation).every(Boolean);
  const goal = preferences.postsPerWeek;
  const ready = ideas.saved + ideas.planned;
  const runwayInfo = runway(ready, goal);

  return (
    <>
      <PageHeader
        eyebrow={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        title={`${greeting()}, ${first}.`}
        actions={
          totals.trips > 0 ? (
            <ButtonLink to="/trips/new" variant="secondary" icon={<Plus />}>
              New trip
            </ButtonLink>
          ) : undefined
        }
      />

      {!preferences.answeredAt && (
        <WelcomeQuestions
          onDone={() => {
            void reload(true);
            void refresh();
          }}
        />
      )}
      <Hero data={data} />
      {!activated && <ActivationChecklist data={data} />}
      {activated && <PaletteTip />}

      {totals.trips > 0 && (
        <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
          <Stat label="Ideas to review" value={data.toReview} icon={<Lightbulb />} tone="green" to="/ideas" hint={data.toReview ? 'New ideas you haven’t saved or dismissed' : 'You’re all caught up'} />
          <Stat
            label="Planned"
            value={
              <>
                {ideas.planned}
                {goal ? <span className="text-lg font-semibold text-faint"> · goal {goal} a week</span> : null}
              </>
            }
            icon={<Sparkles />}
            to="/ideas?tab=planned"
            hint={goal ? (ideas.planned >= goal ? 'Enough planned for a week of posts' : `Plan ${goal - ideas.planned} more for a week of posts`) : `${ideas.completed} posted so far`}
          />
          <Stat
            label="Media analyzed"
            value={
              <>
                {analyzed}
                <span className="text-lg font-semibold text-faint">/{media}</span>
              </>
            }
            icon={<ImageIcon />}
            tone="peach"
            to="/library"
            hint={plural(totals.segments, 'usable video moment')}
          />
        </div>
      )}

      {totals.trips > 0 && (runwayInfo || data.leftovers.length > 0) && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4">
          {runwayInfo && (
            <Card padding="sm" className="flex items-center gap-3 p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-peach-50 text-peach-700">
                <CalendarRange className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-charcoal">Posting runway: about {runwayInfo.label}</p>
                <p className="text-xs text-muted">
                  {ready} ideas saved or planned, at {goal} posts a week.{runwayInfo.weeks < 1 ? ' Time to find more.' : ''}
                </p>
              </div>
              <Link to="/ideas" onClick={() => localStorage.setItem('triptale.ideas.view', 'calendar')} className="shrink-0 text-xs font-semibold text-lavender-700 hover:underline">
                Open calendar
              </Link>
            </Card>
          )}
          {data.leftovers.length > 0 && (
            <Card padding="sm" className="p-4">
              <p className="text-sm font-semibold text-charcoal">Ideas still waiting from past trips</p>
              <ul className="mt-1.5 space-y-1">
                {data.leftovers.map((l) => (
                  <li key={l.tripId}>
                    <Link to={`/ideas?trip=${l.tripId}`} className="inline-flex min-h-[32px] items-center gap-1 text-xs text-muted hover:text-charcoal">
                      <span className="font-semibold text-charcoal">{plural(l.ideas, 'idea')}</span> from {l.tripName} left to make <ArrowRight className="h-3 w-3" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      {totals.trips > 0 && (
        <div className="mt-10 grid gap-8 lg:grid-cols-3">
          <section className="lg:col-span-2" aria-labelledby="recent-ideas">
            <SectionHeader
              title={<span id="recent-ideas">Recent ideas</span>}
              description="Your newest recommendations, ranked by how well your footage supports them."
              actions={
                <Link to="/ideas" className="inline-flex items-center gap-1 text-sm font-semibold text-lavender-700 hover:text-lavender-800">
                  View all <ArrowRight className="h-4 w-4" />
                </Link>
              }
              className="mb-4"
            />
            {data.recentIdeas.length ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {data.recentIdeas.slice(0, 4).map((i, n) => (
                  <IdeaCard key={i.id} idea={i} compact eager={n < 2} />
                ))}
              </div>
            ) : (
              <EmptyState
                compact
                icon={<Lightbulb />}
                title={data.activation.analyzed ? 'No ideas yet' : 'Ideas come after analysis'}
                body={data.activation.analyzed ? 'Your media is ready. Ask your strategist for Reel and carousel ideas with exact clips.' : 'Once your media is analyzed, your strategist turns it into ideas with exact clips.'}
                action={
                  data.activation.analyzed ? (
                    <ButtonLink to="/strategist" icon={<Sparkles />}>
                      Get ideas
                    </ButtonLink>
                  ) : undefined
                }
              />
            )}
          </section>

          <aside aria-label="Trips and activity" className="space-y-6">
            <Card padding="none">
              <div className="flex items-center justify-between px-5 pb-2 pt-5">
                <h2 className="text-[15px] font-semibold text-charcoal">Your trips</h2>
                <Link to="/trips" className="text-xs font-semibold text-lavender-700 hover:text-lavender-800">
                  See all
                </Link>
              </div>
              <ul className="px-2 pb-2">
                {data.trips.slice(0, 5).map((t) => {
                  const total = t.stats.photos + t.stats.videos;
                  return (
                    <li key={t.id}>
                      <Link to={`/trips/${t.id}`} className="group flex items-center gap-3 rounded-xl p-3 transition-colors hover:bg-stone-50">
                        {t.coverThumbnailMediaId ? (
                          <MediaThumb mediaId={t.coverThumbnailMediaId} mediaType="photo" alt="" className="h-11 w-11 shrink-0 rounded-lg" />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-faint">
                            <Map className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-charcoal">{t.name}</div>
                          <div className="truncate text-xs text-muted">
                            {t.startDate ? dateRange(t.startDate, t.endDate) : t.destination} · {total} items · {t.stats.ideas} ideas
                          </div>
                        </div>
                        <ArrowUpRight className="h-4 w-4 text-faint opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>

            {/* Activity is reference material, so it starts collapsed */}
            <Card padding="none">
              <details className="group">
                <summary className="flex cursor-pointer items-center gap-2 px-5 py-4">
                  <Activity className="h-4 w-4 text-lavender-600" aria-hidden />
                  <h2 className="flex-1 text-[15px] font-semibold text-charcoal">Recent activity</h2>
                  <ChevronDown className="h-4 w-4 text-faint transition group-open:rotate-180" aria-hidden />
                </summary>
                {data.activity.length ? (
                  <ol className="relative px-5 pb-5 pt-1">
                    <span className="absolute bottom-6 left-[27px] top-3 w-px bg-line" aria-hidden />
                    {data.activity.slice(0, 7).map((e) => (
                      <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
                        <span className="relative z-10 mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface">
                          {e.level === 'error' ? <AlertCircle className="h-4 w-4 text-red-600" /> : <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                        </span>
                        <div className="min-w-0">
                          <p className={`text-[13px] leading-snug ${e.level === 'error' ? 'text-red-700' : 'text-charcoal'}`}>{e.message}</p>
                          <p className="mt-0.5 text-xs text-muted">
                            {e.tripName} · {timeAgo(e.createdAt)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="px-5 pb-5 text-sm text-muted">Nothing yet. Activity appears as your media is processed.</p>
                )}
              </details>
            </Card>
          </aside>
        </div>
      )}
    </>
  );
}
