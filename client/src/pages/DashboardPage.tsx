import { Link } from 'react-router-dom';
import { Activity, ArrowRight, Film, Image as ImageIcon, Lightbulb, Map, Plus, Sparkles } from 'lucide-react';
import { useAuth } from '../components/Auth';
import { IdeaCard } from '../components/ideas';
import { MediaThumb } from '../components/media';
import { Card, EmptyState, ErrorNote, PageHeader, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { plural, timeAgo } from '../lib/format';
import { useInterval, useLoad } from '../lib/hooks';

export function DashboardPage() {
  const { me } = useAuth();
  const { data, error, loading, reload } = useLoad(() => api.dashboard(), []);
  useInterval(() => void reload(true), 5000, Boolean(data && data.totals.processing > 0));

  if (loading && !data) return <Spinner />;
  if (error || !data) return <ErrorNote message={error ?? 'Failed to load'} onRetry={() => reload()} />;
  const { totals, ideas } = data;
  const first = (me?.user?.name || 'traveler').split(' ')[0];

  if (totals.trips === 0) {
    return (
      <>
        <PageHeader eyebrow="Dashboard" title={`Welcome, ${first}.`} subtitle="Let’s find the content hiding in your last trip." />
        <EmptyState
          icon={<Map className="h-6 w-6" />}
          title="Start with your first trip"
          body="Create a trip, connect your Google Photos album, and I’ll go through every photo and video to find your best content opportunities."
          action={
            <Link to="/trips/new" className="inline-flex items-center gap-2 rounded-full bg-charcoal px-5 py-2.5 text-sm font-semibold text-canvas">
              <Plus className="h-4 w-4" /> Create a trip
            </Link>
          }
        />
      </>
    );
  }

  const stats = [
    { label: 'Trips', value: totals.trips, icon: Map },
    { label: 'Photos analyzed', value: `${totals.photosAnalyzed}/${totals.photos}`, icon: ImageIcon },
    { label: 'Videos analyzed', value: `${totals.videosAnalyzed}/${totals.videos}`, icon: Film },
    { label: 'Content ideas', value: ideas.total, icon: Lightbulb, sub: `${ideas.saved + ideas.planned} saved or planned` },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Dashboard"
        title={`Welcome back, ${first}.`}
        subtitle={
          totals.processing > 0
            ? `I'm still going through ${plural(totals.processing, 'item')} from your trips. Feel free to leave; I'll keep working.`
            : `I've found ${plural(totals.segments, 'usable video moment')} across your trips so far.`
        }
        actions={
          <>
            <Link to="/strategist" className="inline-flex items-center gap-2 rounded-full bg-charcoal px-5 py-2.5 text-sm font-semibold text-canvas">
              <Sparkles className="h-4 w-4" /> Open your strategist
            </Link>
            <Link to="/trips/new" className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-surface px-5 py-2.5 text-sm font-semibold">
              <Plus className="h-4 w-4" /> New trip
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, sub }) => (
          <Card key={label} className="p-5">
            <Icon className="h-5 w-5 text-lavender-600" />
            <div className="mt-3 text-2xl font-bold">{value}</div>
            <div className="text-xs text-muted">{label}</div>
            {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
          </Card>
        ))}
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent recommendations</h2>
            <Link to="/ideas" className="inline-flex items-center gap-1 text-sm font-medium text-lavender-600">
              All ideas <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          {data.recentIdeas.length ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {data.recentIdeas.slice(0, 4).map((i) => (
                <IdeaCard key={i.id} idea={i} compact />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Lightbulb className="h-6 w-6" />}
              title="No ideas yet"
              body="Once your media is analyzed, ask your strategist for content ideas."
              action={
                <Link to="/strategist" className="text-sm font-semibold text-lavender-600">
                  Go to your strategist →
                </Link>
              }
            />
          )}
        </section>

        <section className="space-y-8">
          <div>
            <h2 className="mb-4 text-lg font-semibold">Your trips</h2>
            <div className="space-y-2">
              {data.trips.map((t) => (
                <Link key={t.id} to={`/trips/${t.id}`} className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-surface p-2.5 hover:border-stone-300">
                  {t.coverThumbnailMediaId ? (
                    <MediaThumb mediaId={t.coverThumbnailMediaId} mediaType="photo" alt="" className="h-12 w-12 rounded-xl" />
                  ) : (
                    <div className="h-12 w-12 rounded-xl bg-stone-100" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{t.name}</div>
                    <div className="text-xs text-muted">
                      {t.stats.photos} photos · {t.stats.videos} videos · {t.stats.ideas} ideas
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
          <div>
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <Activity className="h-4 w-4 text-lavender-600" /> Processing activity
            </h2>
            {data.activity.length ? (
              <ul className="space-y-2.5">
                {data.activity.map((e) => (
                  <li key={e.id} className="text-sm">
                    <span className={e.level === 'error' ? 'text-red-700' : 'text-charcoal'}>{e.message}</span>
                    <div className="text-xs text-muted">
                      {e.tripName} · {timeAgo(e.createdAt)}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Nothing yet.</p>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
