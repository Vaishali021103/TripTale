import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Circle, Compass, Gem, Layers, ListOrdered, Loader2, Plus, Puzzle, Sparkles, TrendingUp, Wand2 } from 'lucide-react';
import { StrategistDismissCtx, StrategistIdeaCard } from '../components/strategistCard';
import { MediaDetailModal, MediaThumb } from '../components/media';
import { useToast } from '../components/overlay';
import { MockExplainer } from '../components/mock';
import { Alert, Button, ButtonLink, Card, cn, EmptyState, ErrorNote, PageHeader, SectionHeader, Skeleton, Select } from '../components/ui';
import { api } from '../lib/api';
import { plural, range, timeAgo } from '../lib/format';
import { useInterval, useLoad } from '../lib/hooks';
import type { ContentIdea, DismissReason, StrategistView } from '../lib/types';

function Section({ id, icon, title, lead, children }: { id: string; icon: ReactNode; title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line pt-10 first:border-0 first:pt-0" aria-labelledby={`${id}-title`}>
      <SectionHeader icon={icon} title={<span id={`${id}-title`}>{title}</span>} description={lead} className="mb-5" />
      {children}
    </section>
  );
}

const IdeaGrid = ({ ideas }: { ideas: ContentIdea[] }) => (
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
    {ideas.map((i) => (
      <StrategistIdeaCard key={i.id} idea={i} />
    ))}
  </div>
);

/** What a run costs, said before you click. */
function costLine(cost: StrategistView['cost']): string | null {
  if (!cost) return null;
  if (cost.isMock) return 'Free in sample mode';
  const left = cost.budget > 0 ? Math.max(0, cost.budget - cost.usedToday) : null;
  const est = cost.estimatedTokens ? `About ${Math.round(cost.estimatedTokens / 1000)}k tokens per run` : 'Uses part of your daily AI budget';
  return `${est}${left !== null ? ` · ${Math.round(left / 1000)}k left today` : ''} · failed runs aren’t charged`;
}

/** Shown while a run is in progress: what the strategist is doing, step by step. */
function Working({ items }: { items: number }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setStep((s) => Math.min(2, s + 1)), 6000);
    return () => window.clearInterval(t);
  }, []);
  const steps = [`Reviewing ${plural(items, 'photo and video', 'photos and videos')}`, 'Matching your footage with proven formats', 'Writing hooks, captions and shot lists'];
  return (
    <Card className="mb-8 overflow-hidden border-lavender-200 bg-gradient-to-br from-lavender-50 to-surface" padding="lg">
      <div className="flex items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface shadow-xs ring-1 ring-lavender-100">
          <Sparkles className="h-5 w-5 animate-pulse text-lavender-600" aria-hidden />
        </span>
        <div className="min-w-0 flex-1" aria-live="polite">
          <h2 className="text-[17px] font-semibold text-charcoal">Finding your best content…</h2>
          <p className="mt-0.5 text-sm text-muted">This usually takes under a minute. You can leave; results are saved.</p>
          <ol className="mt-5 space-y-3">
            {steps.map((s, i) => (
              <li key={s} className="flex items-center gap-3 text-sm">
                {i < step ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden />
                ) : i === step ? (
                  <Loader2 className="h-5 w-5 animate-spin text-lavender-600" aria-hidden />
                ) : (
                  <Circle className="h-5 w-5 text-line-strong" aria-hidden />
                )}
                <span className={i <= step ? 'font-medium text-charcoal' : 'text-muted'}>{s}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Card>
  );
}

export function StrategistPage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const trips = useLoad(() => api.listTrips(), []);
  const tripId = params.get('trip') ?? trips.data?.find((t) => t.stats.analyzed > 0)?.id ?? trips.data?.[0]?.id ?? '';
  const view = useLoad(() => (tripId ? api.strategist(tripId) : Promise.resolve(null)), [tripId]);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ mediaId: string; segmentId: string | null } | null>(null);
  const run = view.data?.latestRun;
  const running = run?.status === 'queued' || run?.status === 'running';
  const [wasRunning, setWasRunning] = useState(false);
  // Dismissed here stay in place (no reshuffle) until the next run or a page refresh
  const [dismissed, setDismissed] = useState<Map<string, DismissReason>>(new Map());
  useEffect(() => setDismissed(new Map()), [tripId, view.data?.lastCompletedRun?.id]);
  const dismissCtx = {
    dismissed,
    dismiss: async (idea: ContentIdea, r: DismissReason) => {
      setDismissed((m) => new Map(m).set(idea.id, r));
      try {
        await api.updateIdea(idea.id, { status: 'dismissed', dismissReason: r });
      } catch (e) {
        setDismissed((m) => {
          const n = new Map(m);
          n.delete(idea.id);
          return n;
        });
        toast.error('Couldn’t dismiss that idea', (e as Error).message);
      }
    },
    undo: async (idea: ContentIdea) => {
      await api.updateIdea(idea.id, { status: idea.status });
      setDismissed((m) => {
        const n = new Map(m);
        n.delete(idea.id);
        return n;
      });
    },
  };

  useInterval(() => void view.reload(true), 3000, running);
  useEffect(() => setError(null), [tripId]);
  useEffect(() => {
    if (running) setWasRunning(true);
    else if (wasRunning && run?.status === 'completed') {
      setWasRunning(false);
      toast.success('New ideas are ready', 'Ranked by how well your footage supports them.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, run?.status]);

  async function start() {
    setStarting(true);
    setError(null);
    try {
      await api.runStrategist(tripId);
      await view.reload(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }

  if (trips.loading && !trips.data)
    return (
      <div role="status" aria-label="Loading">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="mt-8 h-32 rounded-2xl" />
      </div>
    );
  if (!trips.data?.length) {
    return (
      <>
        <PageHeader title="Strategist" subtitle="I review everything you shot and tell you exactly what to post next." />
        <EmptyState
          icon={<Compass />}
          title="No trips yet"
          body="Create a trip and import your media. Then I’ll tell you what to post, with the clips to use."
          action={
            <ButtonLink to="/trips/new" icon={<Plus />}>
              Create a trip
            </ButtonLink>
          }
        />
      </>
    );
  }

  const v = view.data;
  const s = v?.sections;
  const trip = v?.trip;
  const done = v?.lastCompletedRun;

  const nav = s
    ? [
        { id: 'best', label: 'Best opportunities', count: s.bestOpportunities.length },
        { id: 'trending', label: 'Trending', count: s.trending.length || s.evergreenMatches.slice(0, 3).length },
        { id: 'gems', label: 'Hidden gems', count: s.hiddenGems.ideas.length + s.hiddenGems.moments.length },
        { id: 'next', label: 'Next Reels', count: s.nextReels.length },
        { id: 'series', label: 'Series', count: s.series.length },
        { id: 'gaps', label: 'Content gaps', count: s.contentGaps.length },
      ].filter((n) => n.count > 0 || n.id === 'best' || n.id === 'next')
    : [];

  return (
    <StrategistDismissCtx.Provider value={dismissCtx}>
      <PageHeader
        eyebrow="Strategist"
        title={trip ? <>What I’d post from {trip.name}</> : 'Your strategist'}
        subtitle="Ideas are ranked by how well your actual footage supports them. Not a prediction of views."
        actions={
          <>
            <label className="sr-only" htmlFor="trip-switch">
              Trip
            </label>
            <Select id="trip-switch" wrapperClassName="w-full sm:w-56" className="h-10 py-0" value={tripId} onChange={(e) => setParams({ trip: e.target.value })}>
              {trips.data.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
            {trip && trip.stats.analyzed > 0 && (
              <Button onClick={start} loading={starting || running} icon={<Wand2 />} aria-describedby={v?.cost ? 'run-cost' : undefined}>
                {done ? 'Find new ideas' : 'Find content ideas'}
              </Button>
            )}
          </>
        }
      />
      {trip && trip.stats.analyzed > 0 && costLine(v?.cost) && (
        <p id="run-cost" className="-mt-4 mb-6 text-right text-xs text-muted">
          {costLine(v?.cost)}
        </p>
      )}
      {error && (
        <div className="mb-6">
          <ErrorNote message={error} />
        </div>
      )}
      {view.loading && !v && (
        <div className="space-y-4" role="status" aria-label="Loading ideas">
          <Skeleton className="h-28 rounded-2xl" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-80 rounded-2xl" />
            ))}
          </div>
        </div>
      )}
      {view.error && <ErrorNote message={view.error} onRetry={() => view.reload()} />}

      {trip && trip.stats.analyzed === 0 && (
        <EmptyState
          icon={trip.stats.photos + trip.stats.videos > 0 ? <Loader2 className="animate-spin" /> : <Compass />}
          title={trip.stats.photos + trip.stats.videos > 0 ? 'Still watching your footage…' : 'No media yet'}
          body={trip.stats.photos + trip.stats.videos > 0 ? 'As soon as I’ve analyzed some of it, I can start recommending content.' : 'Import photos and videos into this trip first.'}
          action={
            <ButtonLink to={`/trips/${trip.id}`} variant="secondary">
              Go to the trip
            </ButtonLink>
          }
        />
      )}

      {running && <Working items={(trip?.stats.photos ?? 0) + (trip?.stats.videos ?? 0)} />}
      {run?.status === 'failed' && (
        <div className="mb-6">
          <ErrorNote message={`The last run failed: ${run.error ?? 'unknown error'}`} onRetry={start} />
        </div>
      )}

      {done && s && (
        <>
          <Card padding="lg" className="relative mb-8 overflow-hidden border-none bg-charcoal text-white">
            <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-lavender-500/30 blur-3xl" aria-hidden />
            <div className="pointer-events-none absolute -bottom-24 right-24 h-56 w-56 rounded-full bg-peach-400/20 blur-3xl" aria-hidden />
            <div className="relative">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-lavender-200">Your brief</p>
              <p className="mt-3 max-w-3xl font-serif text-[26px] leading-snug text-white sm:text-[30px]">{done.summary}</p>
              <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-stone-300">
                <MockExplainer isMock={done.isMock} what="these ideas" />
                <span>Updated {timeAgo(done.completedAt ?? done.createdAt)}</span>
                {done.droppedReferences > 0 && <span>· {plural(done.droppedReferences, 'unverifiable clip suggestion')} removed</span>}
              </div>
            </div>
          </Card>

          {!done.liveTrendsAvailable && (
            <Alert
              tone="neutral"
              className="mb-8"
              title="No verified current trends were available"
              action={
                <Link to="/trends" className="text-sm font-semibold text-lavender-700 hover:underline">
                  View trends
                </Link>
              }
            >
              Ideas use proven evergreen formats and original concepts, and are labeled that way. They’re never passed off as trending.
            </Alert>
          )}

          <div className="grid gap-10 lg:grid-cols-[180px_minmax(0,1fr)]">
            <nav aria-label="Sections" className="hidden lg:block">
              <div className="sticky top-8">
                <p className="mb-2 flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
                  <ListOrdered className="h-3.5 w-3.5" aria-hidden /> On this page
                </p>
                <ul className="space-y-0.5">
                  {nav.map((n) => (
                    <li key={n.id}>
                      <a href={`#${n.id}`} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-[13px] text-muted transition-colors hover:bg-stone-900/[0.04] hover:text-charcoal">
                        {n.label}
                        <span className="tabular text-xs text-faint">{n.count}</span>
                      </a>
                    </li>
                  ))}
                  {s.recentMoments.length > 0 && (
                    <li>
                      <a href="#moments" className="flex items-center justify-between rounded-lg px-2 py-1.5 text-[13px] text-muted hover:bg-stone-900/[0.04] hover:text-charcoal">
                        Moments <span className="tabular text-xs text-faint">{s.recentMoments.length}</span>
                      </a>
                    </li>
                  )}
                </ul>
              </div>
            </nav>

            <div className="min-w-0 space-y-10">
              <Section id="best" icon={<Sparkles />} title="Your best content opportunities" lead="The strongest ideas your footage can fully support right now.">
                <IdeaGrid ideas={s.bestOpportunities} />
              </Section>

              <Section id="trending" icon={<TrendingUp />} title="Trending ideas for your trip">
                {s.trending.length ? (
                  <IdeaGrid ideas={s.trending} />
                ) : (
                  <div className="space-y-4">
                    <p className="text-sm text-muted">None of these ideas are tied to a verified current trend, and I won’t pretend otherwise. Here are ideas built on proven evergreen formats instead:</p>
                    {s.evergreenMatches.length > 0 && <IdeaGrid ideas={s.evergreenMatches.slice(0, 3)} />}
                  </div>
                )}
              </Section>

              {(s.hiddenGems.ideas.length > 0 || s.hiddenGems.moments.length > 0) && (
                <Section id="gems" icon={<Gem />} title="Hidden gems" lead="Moments you might have overlooked.">
                  {s.hiddenGems.moments.length > 0 && (
                    <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {s.hiddenGems.moments.map((g) =>
                        g.media ? (
                          <button
                            key={`${g.mediaId}-${g.segmentId}`}
                            onClick={() => setOpen({ mediaId: g.mediaId, segmentId: g.segmentId })}
                            className="group overflow-hidden rounded-xl border border-line bg-surface text-left shadow-xs transition hover:border-line-strong hover:shadow-soft"
                          >
                            <MediaThumb mediaId={g.mediaId} mediaType={g.media.mediaType} alt={g.media.filename} className="aspect-video" badge={g.segment ? range(g.segment.startSec, g.segment.endSec) : undefined} />
                            <p className="p-3 text-xs leading-relaxed text-ink-soft">{g.reason}</p>
                          </button>
                        ) : null
                      )}
                    </div>
                  )}
                  <IdeaGrid ideas={s.hiddenGems.ideas} />
                </Section>
              )}

              <Section id="next" icon={<Layers />} title="Your next Reels" lead="Ideas you saved or planned.">
                {s.nextReels.length ? <IdeaGrid ideas={s.nextReels} /> : <EmptyState compact icon={<Layers />} title="Nothing saved yet" body="Save or plan an idea and it shows up here, ready to make." />}
              </Section>

              {s.series.length > 0 && (
                <Section id="series" icon={<ListOrdered />} title="Travel storytelling series" lead="Multi-part ideas that keep followers coming back.">
                  <div className="space-y-4">
                    {s.series.map((i) => (
                      <Card key={i.id}>
                        <Link to={`/ideas/${i.id}`} className="text-[15px] font-semibold text-charcoal hover:text-lavender-700">
                          {i.title}
                        </Link>
                        <p className="mt-1 text-sm text-muted">{i.concept}</p>
                        {i.seriesParts && (
                          <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {i.seriesParts.map((p) => (
                              <li key={p.part} className="rounded-xl border border-line bg-canvas p-3.5 text-sm">
                                <div className="text-xs font-semibold text-lavender-700">Part {p.part}</div>
                                <div className="mt-0.5 font-medium text-charcoal">{p.title}</div>
                                <div className="mt-0.5 text-xs text-muted">{p.summary}</div>
                              </li>
                            ))}
                          </ol>
                        )}
                      </Card>
                    ))}
                  </div>
                </Section>
              )}

              {s.contentGaps.length > 0 && (
                <Section id="gaps" icon={<Puzzle />} title="Content gaps" lead="Shots that would make your next posts even stronger.">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {s.contentGaps.map((g) => (
                      <Card key={g.title} padding="sm">
                        <div className="font-medium text-charcoal">{g.title}</div>
                        <p className="mt-1 text-sm text-muted">{g.detail}</p>
                      </Card>
                    ))}
                  </div>
                </Section>
              )}

              {s.recentMoments.length > 0 && <MomentsSection moments={s.recentMoments} onOpen={setOpen} />}
            </div>
          </div>
        </>
      )}

      {!done && s && s.recentMoments.length > 0 && (
        <div className="mb-8">
          <MomentsSection moments={s.recentMoments} onOpen={setOpen} />
        </div>
      )}

      {trip && trip.stats.analyzed > 0 && !done && !running && (
        <EmptyState
          icon={<Wand2 />}
          title="Ready when you are"
          body={`I’ve analyzed ${plural(trip.stats.analyzed, 'item')} from this trip. Want me to find your best content opportunities?`}
          action={
            <Button onClick={start} loading={starting} icon={<Wand2 />}>
              Find content ideas
            </Button>
          }
        />
      )}
      {open && <MediaDetailModal mediaId={open.mediaId} initialSegmentId={open.segmentId} onClose={() => setOpen(null)} />}
    </StrategistDismissCtx.Provider>
  );
}

function MomentsSection({
  moments,
  onOpen,
}: {
  moments: Array<{ mediaId: string; segmentId: string | null; mediaType: 'photo' | 'video'; filename: string; startSec: number | null; endSec: number | null; description: string }>;
  onOpen: (o: { mediaId: string; segmentId: string | null }) => void;
}) {
  return (
    <Section id="moments" icon={<Compass />} title="Recently discovered moments" lead="Fresh from analysis: open one to see every detail I found.">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {moments.map((m) => (
          <button
            key={`${m.mediaId}-${m.segmentId}`}
            onClick={() => onOpen({ mediaId: m.mediaId, segmentId: m.segmentId })}
            className={cn('group overflow-hidden rounded-xl border border-line bg-surface text-left shadow-xs transition hover:border-line-strong hover:shadow-soft')}
          >
            <MediaThumb mediaId={m.mediaId} mediaType={m.mediaType} alt={m.filename} className="aspect-video" badge={m.startSec !== null ? range(m.startSec, m.endSec) : undefined} />
            <div className="p-3">
              <p className="line-clamp-2 text-xs leading-relaxed text-ink-soft">{m.description}</p>
            </div>
          </button>
        ))}
      </div>
    </Section>
  );
}
