import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Compass, Gem, Layers, Loader2, Puzzle, Sparkles, TrendingUp, Wand2 } from 'lucide-react';
import { IdeaCard } from '../components/ideas';
import { MediaDetailModal, MediaThumb } from '../components/media';
import { Button, Card, EmptyState, ErrorNote, MockBadge, PageHeader, Spinner, inputClass } from '../components/ui';
import { api } from '../lib/api';
import { plural, range, timeAgo } from '../lib/format';
import { useInterval, useLoad } from '../lib/hooks';
import type { ContentIdea } from '../lib/types';

function Section({ icon, title, lead, children }: { icon: ReactNode; title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <span className="text-lavender-600">{icon}</span>
        {title}
      </h2>
      {lead && <p className="mt-1 text-sm text-muted">{lead}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const IdeaGrid = ({ ideas }: { ideas: ContentIdea[] }) => (
  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    {ideas.map((i) => (
      <IdeaCard key={i.id} idea={i} />
    ))}
  </div>
);

export function StrategistPage() {
  const [params, setParams] = useSearchParams();
  const trips = useLoad(() => api.listTrips(), []);
  const tripId = params.get('trip') ?? trips.data?.find((t) => t.stats.analyzed > 0)?.id ?? trips.data?.[0]?.id ?? '';
  const view = useLoad(() => (tripId ? api.strategist(tripId) : Promise.resolve(null)), [tripId]);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ mediaId: string; segmentId: string | null } | null>(null);
  const run = view.data?.latestRun;
  const running = run?.status === 'queued' || run?.status === 'running';

  useInterval(() => void view.reload(true), 3000, running);
  useEffect(() => setError(null), [tripId]);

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

  if (trips.loading && !trips.data) return <Spinner />;
  if (!trips.data?.length) {
    return (
      <>
        <PageHeader eyebrow="Your Content Strategist" title="Let’s plan your content" />
        <EmptyState icon={<Compass className="h-6 w-6" />} title="No trips yet" body="Create a trip and import your media — then I'll tell you what to post." action={<Link className="text-sm font-semibold text-lavender-600" to="/trips/new">Create a trip →</Link>} />
      </>
    );
  }

  const v = view.data;
  const s = v?.sections;
  const trip = v?.trip;

  return (
    <>
      <PageHeader
        eyebrow="Your Content Strategist"
        title={trip ? `What I’d post from ${trip.name}` : 'Your strategist'}
        actions={
          <>
            <select className={`${inputClass} w-auto rounded-full`} value={tripId} onChange={(e) => setParams({ trip: e.target.value })} aria-label="Trip">
              {trips.data.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            {trip && trip.stats.analyzed > 0 && (
              <Button onClick={start} loading={starting || running} icon={<Wand2 className="h-4 w-4" />}>
                {v?.lastCompletedRun ? 'Find new ideas' : 'Find content ideas'}
              </Button>
            )}
          </>
        }
      />
      {error && <ErrorNote message={error} />}
      {view.loading && !v && <Spinner />}
      {view.error && <ErrorNote message={view.error} onRetry={() => view.reload()} />}

      {trip && trip.stats.analyzed === 0 && (
        <EmptyState
          icon={<Loader2 className="h-6 w-6" />}
          title={trip.stats.photos + trip.stats.videos > 0 ? 'Still watching your footage…' : 'No media yet'}
          body={trip.stats.photos + trip.stats.videos > 0 ? 'As soon as I’ve analyzed some of it, I can start recommending content.' : 'Import photos and videos into this trip first.'}
          action={<Link className="text-sm font-semibold text-lavender-600" to={`/trips/${trip.id}`}>Go to the trip →</Link>}
        />
      )}

      {running && (
        <Card className="mb-6 flex items-center gap-3 bg-lavender-50">
          <Loader2 className="h-5 w-5 animate-spin text-lavender-600" />
          <p className="text-sm">
            I’m going through your {plural((trip?.stats.photos ?? 0) + (trip?.stats.videos ?? 0), 'photo and video', 'photos and videos')} and matching them with content formats… this usually takes under a minute.
          </p>
        </Card>
      )}
      {run?.status === 'failed' && <ErrorNote message={`The last run failed: ${run.error ?? 'unknown error'}`} onRetry={start} />}

      {v?.lastCompletedRun && s && (
        <>
          <Card className="accent-pill-gradient border-none">
            <div className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-lavender-600" />
              <div>
                <p className="text-base leading-relaxed">{v.lastCompletedRun.summary}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <MockBadge isMock={v.lastCompletedRun.isMock} />
                  <span>Updated {timeAgo(v.lastCompletedRun.completedAt ?? v.lastCompletedRun.createdAt)}</span>
                  {!v.lastCompletedRun.liveTrendsAvailable && (
                    <span>
                      · No live trend data was available, so ideas use evergreen formats and original concepts.{' '}
                      <Link to="/trends" className="font-medium text-lavender-600">Add trends</Link>
                    </span>
                  )}
                  {v.lastCompletedRun.droppedReferences > 0 && <span>· {v.lastCompletedRun.droppedReferences} unverifiable clip suggestions were removed</span>}
                </div>
              </div>
            </div>
          </Card>

          <Section icon={<Sparkles className="h-5 w-5" />} title="Your best content opportunities" lead="Ranked by how well your actual footage supports each idea — not a prediction of views.">
            <IdeaGrid ideas={s.bestOpportunities} />
          </Section>

          <Section icon={<TrendingUp className="h-5 w-5" />} title="Trending ideas for your trip">
            {s.trending.length ? (
              <IdeaGrid ideas={s.trending} />
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-muted">
                  None of these ideas are tied to a verified current trend — I won’t pretend otherwise. Here are ideas built on proven evergreen formats instead:
                </p>
                {s.evergreenMatches.length > 0 && <IdeaGrid ideas={s.evergreenMatches.slice(0, 3)} />}
              </div>
            )}
          </Section>

          {(s.hiddenGems.ideas.length > 0 || s.hiddenGems.moments.length > 0) && (
            <Section icon={<Gem className="h-5 w-5" />} title="Hidden gems" lead="Moments you might have overlooked.">
              {s.hiddenGems.moments.length > 0 && (
                <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {s.hiddenGems.moments.map((g) =>
                    g.media ? (
                      <button key={`${g.mediaId}-${g.segmentId}`} onClick={() => setOpen({ mediaId: g.mediaId, segmentId: g.segmentId })} className="overflow-hidden rounded-2xl border border-stone-200 bg-surface text-left">
                        <MediaThumb mediaId={g.mediaId} mediaType={g.media.mediaType} alt={g.media.filename} className="aspect-video" badge={g.segment ? range(g.segment.startSec, g.segment.endSec) : undefined} />
                        <p className="p-3 text-xs">{g.reason}</p>
                      </button>
                    ) : null
                  )}
                </div>
              )}
              <IdeaGrid ideas={s.hiddenGems.ideas} />
            </Section>
          )}

          <Section icon={<Layers className="h-5 w-5" />} title="Your next Reels" lead="Ideas you saved or planned.">
            {s.nextReels.length ? <IdeaGrid ideas={s.nextReels} /> : <p className="text-sm text-muted">Save or plan an idea and it’ll show up here.</p>}
          </Section>

          {s.series.length > 0 && (
            <Section icon={<Layers className="h-5 w-5" />} title="Travel storytelling series">
              <div className="space-y-4">
                {s.series.map((i) => (
                  <Card key={i.id}>
                    <Link to={`/ideas/${i.id}`} className="font-semibold hover:text-lavender-600">
                      {i.title}
                    </Link>
                    <p className="mt-1 text-sm text-muted">{i.concept}</p>
                    {i.seriesParts && (
                      <ol className="mt-3 grid gap-2 sm:grid-cols-3">
                        {i.seriesParts.map((p) => (
                          <li key={p.part} className="rounded-2xl bg-stone-50 p-3 text-sm">
                            <div className="text-xs font-semibold text-lavender-600">Part {p.part}</div>
                            <div className="font-medium">{p.title}</div>
                            <div className="text-xs text-muted">{p.summary}</div>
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
            <Section icon={<Puzzle className="h-5 w-5" />} title="Content gaps" lead="Shots that would make your next posts even stronger.">
              <div className="grid gap-3 sm:grid-cols-2">
                {s.contentGaps.map((g) => (
                  <div key={g.title} className="rounded-2xl border border-stone-200 bg-surface p-4">
                    <div className="font-medium">{g.title}</div>
                    <p className="mt-1 text-sm text-muted">{g.detail}</p>
                  </div>
                ))}
              </div>
            </Section>
          )}
        </>
      )}

      {s && s.recentMoments.length > 0 && (
        <Section icon={<Compass className="h-5 w-5" />} title="Recently discovered moments">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {s.recentMoments.map((m) => (
              <button key={`${m.mediaId}-${m.segmentId}`} onClick={() => setOpen({ mediaId: m.mediaId, segmentId: m.segmentId })} className="overflow-hidden rounded-2xl border border-stone-200 bg-surface text-left">
                <MediaThumb mediaId={m.mediaId} mediaType={m.mediaType} alt={m.filename} className="aspect-video" badge={m.startSec !== null ? range(m.startSec, m.endSec) : undefined} />
                <p className="line-clamp-2 p-2.5 text-xs">{m.description}</p>
              </button>
            ))}
          </div>
        </Section>
      )}

      {trip && trip.stats.analyzed > 0 && !v?.lastCompletedRun && !running && (
        <EmptyState
          icon={<Wand2 className="h-6 w-6" />}
          title="Ready when you are"
          body={`I’ve analyzed ${plural(trip.stats.analyzed, 'item')} from this trip. Want me to find your best content opportunities?`}
          action={
            <Button onClick={start} loading={starting}>
              Find content ideas
            </Button>
          }
        />
      )}
      {open && <MediaDetailModal mediaId={open.mediaId} initialSegmentId={open.segmentId} onClose={() => setOpen(null)} />}
    </>
  );
}
