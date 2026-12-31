import { Link } from 'react-router-dom';
import { Activity, AlertCircle, ArrowRight, ArrowUpRight, CheckCircle2, Film, Image as ImageIcon, Lightbulb, Loader2, Map, Plus, Sparkles, Upload, Wand2 } from 'lucide-react';
import { useAuth } from '../components/Auth';
import { IdeaCard } from '../components/ideas';
import { MediaThumb } from '../components/media';
import { ButtonLink, Card, EmptyState, ErrorNote, PageHeader, ProgressBar, SectionHeader, Skeleton, Stat } from '../components/ui';
import { api } from '../lib/api';
import { dateRange, plural, timeAgo } from '../lib/format';
import { useInterval, useLoad } from '../lib/hooks';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading dashboard">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-3 h-8 w-72" />
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[118px] rounded-2xl" />
        ))}
      </div>
      <div className="mt-10 grid gap-8 lg:grid-cols-3">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}

/** First-run onboarding: the three steps from an empty account to a first idea. */
function Onboarding({ first }: { first: string }) {
  const steps = [
    { icon: <Map />, title: 'Create a trip', body: 'Name it and add the destination and dates.', to: '/trips/new', cta: 'Create a trip' },
    { icon: <Upload />, title: 'Bring your media', body: 'Pick from Google Photos or upload files. I watch every photo and video.' },
    { icon: <Wand2 />, title: 'Get ready-to-make ideas', body: 'Reels and carousels with hooks, captions and exact clips.' },
  ];
  return (
    <>
      <PageHeader eyebrow="Welcome" title={`${greeting()}, ${first}.`} subtitle="Let’s find the content hiding in your last trip. It takes about two minutes to set up." />
      <Card padding="lg" className="overflow-hidden">
        <ol className="grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="relative">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-lavender-50 text-lavender-700 [&_svg]:h-5 [&_svg]:w-5">{s.icon}</span>
                <span className="text-xs font-semibold uppercase tracking-wider text-faint">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 font-semibold text-charcoal">{s.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{s.body}</p>
              {s.to && (
                <ButtonLink to={s.to} className="mt-5" icon={<Plus />}>
                  {s.cta}
                </ButtonLink>
              )}
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}

export function DashboardPage() {
  const { me } = useAuth();
  const { data, error, loading, reload } = useLoad(() => api.dashboard(), []);
  useInterval(() => void reload(true), 5000, Boolean(data && data.totals.processing > 0));

  if (loading && !data) return <DashboardSkeleton />;
  if (error || !data) return <ErrorNote message={error ?? 'Failed to load'} onRetry={() => reload()} />;
  const { totals, ideas } = data;
  const first = (me?.user?.name || 'traveler').split(' ')[0];

  if (totals.trips === 0) return <Onboarding first={first} />;

  const media = totals.photos + totals.videos;
  const analyzed = totals.photosAnalyzed + totals.videosAnalyzed;
  const processing = totals.processing > 0;

  return (
    <>
      <PageHeader
        eyebrow={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        title={`${greeting()}, ${first}.`}
        subtitle={
          processing
            ? `I’m still going through ${plural(totals.processing, 'item')} from your trips. You can leave; I’ll keep working.`
            : ideas.total > 0
              ? `${plural(ideas.total, 'content idea')} ready across ${plural(totals.trips, 'trip')}, built from ${plural(totals.segments, 'usable video moment')}.`
              : `Your media is analyzed. Ask your strategist for your first content ideas.`
        }
        actions={
          <>
            <ButtonLink to="/trips/new" variant="secondary" icon={<Plus />}>
              New trip
            </ButtonLink>
            <ButtonLink to="/strategist" icon={<Sparkles />}>
              Find content ideas
            </ButtonLink>
          </>
        }
      />

      {processing && (
        <Card padding="sm" className="mb-6 flex flex-col gap-3 border-lavender-200 bg-lavender-50/50 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-lavender-600" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-charcoal">Analyzing your media</p>
              <p className="text-xs text-muted">
                {analyzed} of {media} items watched · updates automatically
              </p>
            </div>
          </div>
          <div className="sm:ml-auto sm:w-64">
            <ProgressBar value={analyzed} max={media} label="Analysis progress" />
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Trips" value={totals.trips} icon={<Map />} to="/trips" hint={`${plural(media, 'media item')} in total`} />
        <Stat label="Photos analyzed" value={<>{totals.photosAnalyzed}<span className="text-lg font-semibold text-faint">/{totals.photos}</span></>} icon={<ImageIcon />} tone="peach" to="/library" hint={totals.photos ? `${Math.round((totals.photosAnalyzed / totals.photos) * 100)}% complete` : 'No photos yet'} />
        <Stat label="Videos analyzed" value={<>{totals.videosAnalyzed}<span className="text-lg font-semibold text-faint">/{totals.videos}</span></>} icon={<Film />} tone="peach" to="/library" hint={`${plural(totals.segments, 'usable moment')}`} />
        <Stat label="Content ideas" value={ideas.total} icon={<Lightbulb />} tone="green" to="/ideas" hint={`${ideas.saved + ideas.planned} saved or planned · ${ideas.completed} done`} />
      </div>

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
              {data.recentIdeas.slice(0, 4).map((i) => (
                <IdeaCard key={i.id} idea={i} compact />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Lightbulb />}
              title="No ideas yet"
              body="Once your media is analyzed, your strategist turns it into Reel and carousel ideas with exact clips."
              action={
                <ButtonLink to="/strategist" icon={<Sparkles />}>
                  Open the strategist
                </ButtonLink>
              }
            />
          )}
        </section>

        <aside aria-label="Next steps" className="space-y-6">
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

          <Card padding="none">
            <div className="flex items-center gap-2 px-5 pb-1 pt-5">
              <Activity className="h-4 w-4 text-lavender-600" aria-hidden />
              <h2 className="text-[15px] font-semibold text-charcoal">Activity</h2>
            </div>
            {data.activity.length ? (
              <ol className="relative px-5 pb-5 pt-3">
                <span className="absolute bottom-6 left-[27px] top-5 w-px bg-line" aria-hidden />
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
              <p className="px-5 pb-5 pt-2 text-sm text-muted">Nothing yet. Activity appears as your media is processed.</p>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}
