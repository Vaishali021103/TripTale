import { useEffect, useState } from 'react';
import { CalendarDays, Columns3, Grid3x3, LayoutGrid, Lightbulb, Loader2, Search, Sparkles, X } from 'lucide-react';
import { useJobs } from '../components/jobs';
import { useAuth } from '../components/Auth';
import { IdeaCalendar, ProfileGridPreview, RunwayNote } from '../components/planning';
import { shortDay } from '../lib/dates';
import { IdeaBoard } from '../components/IdeaBoard';
import { IdeaCard } from '../components/ideas';
import { useToast } from '../components/overlay';
import { Button, ButtonLink, EmptyState, ErrorNote, PageHeader, Segmented, Skeleton, Tabs, inputClass, Select } from '../components/ui';
import { api } from '../lib/api';
import { IDEA_CATEGORY_LABELS, label, plural } from '../lib/format';
import { useDebounced, useLoad, useUrlState } from '../lib/hooks';
import type { ContentIdea, IdeaStatus } from '../lib/types';

type TabKey = 'active' | 'favorite' | 'saved' | 'planned' | 'completed' | 'dismissed';
type View = 'grid' | 'board' | 'calendar' | 'profile';
const VIEWS: View[] = ['grid', 'board', 'calendar', 'profile'];
const SOURCE_LABELS: Record<string, string> = { verified: 'Verified trend', evergreen: 'Evergreen format', ai_concept: 'Original concept' };

export function IdeasPage() {
  const toast = useToast();
  const { jobs } = useJobs();
  const runs = (jobs?.runs ?? []).filter((r) => r.status === 'queued' || r.status === 'running');
  const working = runs.length > 0 || (jobs?.trips.length ?? 0) > 0;
  const trips = useLoad(() => api.listTrips(), []);
  const { me } = useAuth();
  const perWeek = me?.preferences?.postsPerWeek ?? null;
  const [view, setView] = useState<View>(() => {
    const v = localStorage.getItem('triptale.ideas.view') as View | null;
    return v && VIEWS.includes(v) ? v : 'grid';
  });
  useEffect(() => localStorage.setItem('triptale.ideas.view', view), [view]);
  // Filters live in the URL so Back, reloads and shared links keep them
  const [tab, setTab] = useUrlState<TabKey>('tab', 'active');
  const [tripId, setTripId] = useUrlState<string>('trip', '');
  const [category, setCategory] = useUrlState<string>('category', '');
  const [format, setFormat] = useUrlState<string>('format', '');
  const [trendKind, setTrendKind] = useUrlState<string>('source', '');
  const [sort, setSort] = useUrlState<'score' | 'recent'>('sort', 'score');
  const [urlQ, setUrlQ] = useUrlState<string>('q', '');
  const [q, setQ] = useState(urlQ);
  const dq = useDebounced(q);
  useEffect(() => setUrlQ(dq), [dq, setUrlQ]);

  const { data, error, loading, reload, setData } = useLoad(
    () =>
      api.listIdeas({
        tripId: tripId || undefined,
        status: view !== 'grid' || tab === 'favorite' ? 'active' : tab,
        favorite: view === 'grid' && tab === 'favorite' ? true : undefined,
        category: category || undefined,
        format: format || undefined,
        q: dq || undefined,
        sort,
      }),
    [tab, tripId, category, format, dq, sort, view]
  );

  // Pick up new ideas as soon as a strategist run finishes
  useEffect(() => {
    if (!runs.length) void reload(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs.length]);

  const ideas = (data?.ideas ?? []).filter((i) => !trendKind || i.trendKind === trendKind);
  const filtersOn = [tripId, category, format, trendKind, q].filter(Boolean).length;
  const c = data?.counts;

  /** Optimistic status change from the board; rolled back if the server refuses. */
  async function move(idea: ContentIdea, status: IdeaStatus, undoing = false) {
    const patch = (st: IdeaStatus) => setData((d) => (d ? { ...d, ideas: d.ideas.map((i) => (i.id === idea.id ? { ...i, status: st } : i)) } : d));
    patch(status);
    try {
      await api.updateIdea(idea.id, { status });
      if (!undoing) {
        toast.success(status === 'completed' ? 'Marked as posted' : `Moved to ${label(status)}`, {
          description: idea.title,
          action: { label: 'Undo', onClick: () => move({ ...idea, status }, idea.status, true) },
        });
      }
      void reload(true);
    } catch (e) {
      patch(idea.status);
      toast.error('Couldn’t move the idea', (e as Error).message);
    }
  }

  /** Optimistic publish-date change from the calendar or board; a date moves the idea to Planned. */
  async function schedule(idea: ContentIdea, date: string | null) {
    const nextStatus: IdeaStatus = date && ['new', 'saved', 'dismissed'].includes(idea.status) ? 'planned' : idea.status;
    const patch = (d: string | null, st: IdeaStatus) =>
      setData((x) => (x ? { ...x, ideas: x.ideas.map((i) => (i.id === idea.id ? { ...i, plannedFor: d, status: st } : i)) } : x));
    patch(date, nextStatus);
    try {
      await api.updateIdea(idea.id, { plannedFor: date });
      toast.success(date ? `Planned for ${shortDay(date)}` : 'Date removed', {
        description: idea.title,
        action: {
          label: 'Undo',
          onClick: async () => {
            await api.updateIdea(idea.id, { plannedFor: idea.plannedFor ?? null, status: idea.status });
            void reload(true);
          },
        },
      });
      void reload(true);
    } catch (e) {
      patch(idea.plannedFor ?? null, idea.status);
      toast.error('Couldn’t change the date', (e as Error).message);
    }
  }

  const chips = [
    tripId && { key: 'trip', label: `Trip: ${trips.data?.find((t) => t.id === tripId)?.name ?? '…'}`, clear: () => setTripId('') },
    category && { key: 'category', label: `Category: ${IDEA_CATEGORY_LABELS[category] ?? label(category)}`, clear: () => setCategory('') },
    format && { key: 'format', label: `Format: ${label(format)}`, clear: () => setFormat('') },
    trendKind && { key: 'source', label: `Source: ${SOURCE_LABELS[trendKind]}`, clear: () => setTrendKind('') },
    q && { key: 'q', label: `Search: “${q}”`, clear: () => setQ('') },
  ].filter(Boolean) as Array<{ key: string; label: string; clear: () => void }>;

  function clearFilters() {
    setTripId('');
    setCategory('');
    setFormat('');
    setTrendKind('');
    setQ('');
  }

  return (
    <>
      <PageHeader
        title="Content ideas"
        subtitle="Save the ideas you love, plan what to post next, and mark them posted when they’re live."
        actions={
          <>
            <Segmented
              label="View"
              value={view}
              onChange={setView}
              items={[
                {
                  key: 'grid',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <LayoutGrid className="h-3.5 w-3.5" aria-hidden /> <span className="sr-only sm:not-sr-only">Grid</span>
                    </span>
                  ),
                },
                {
                  key: 'board',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <Columns3 className="h-3.5 w-3.5" aria-hidden /> <span className="sr-only sm:not-sr-only">Board</span>
                    </span>
                  ),
                },
                {
                  key: 'calendar',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden /> <span className="sr-only sm:not-sr-only">Calendar</span>
                    </span>
                  ),
                },
                {
                  key: 'profile',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <Grid3x3 className="h-3.5 w-3.5" aria-hidden /> <span className="sr-only sm:not-sr-only">Profile</span>
                    </span>
                  ),
                },
              ]}
            />
            <ButtonLink to="/strategist" icon={<Sparkles />}>
              Find new ideas
            </ButtonLink>
          </>
        }
      />

      {view === 'grid' && (
      <Tabs
        label="Idea status"
        value={tab}
        onChange={setTab}
        items={[
          { key: 'active', label: 'All', count: c?.total },
          { key: 'favorite', label: 'Favorites', count: c?.favorites },
          { key: 'saved', label: 'Saved', count: c?.saved },
          { key: 'planned', label: 'Planned', count: c?.planned },
          { key: 'completed', label: 'Posted', count: c?.completed },
          { key: 'dismissed', label: 'Dismissed' },
        ]}
      />
      )}

      <div className="mt-5 flex flex-col gap-3 xl:flex-row xl:items-center">
        <div className="relative xl:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
          <input className={`${inputClass} pl-9`} placeholder="Search titles, hooks, captions…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search ideas" />
        </div>
        <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
          <Select value={tripId} onChange={(e) => setTripId(e.target.value)} aria-label="Trip">
            <option value="">All trips</option>
            {(trips.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="">Any category</option>
            {Object.entries(IDEA_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Select value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Format">
            <option value="">Any format</option>
            {[
              ['reel', 'Reel'],
              ['carousel', 'Carousel'],
              ['post', 'Post'],
              ['story', 'Story'],
              ['series', 'Series'],
            ].map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Select value={trendKind} onChange={(e) => setTrendKind(e.target.value)} aria-label="Source">
            <option value="">Any source</option>
            <option value="verified">Verified trend</option>
            <option value="evergreen">Evergreen format</option>
            <option value="ai_concept">Original concept</option>
          </Select>
        </div>
        <Segmented
          label="Sort"
          value={sort}
          onChange={setSort}
          items={[
            { key: 'score', label: 'Best score' },
            { key: 'recent', label: 'Newest' },
          ]}
        />
      </div>

      <div className="mt-4 flex min-h-[32px] flex-wrap items-center gap-2 text-sm text-muted" aria-live="polite">
        <span className="mr-1">{data ? plural(ideas.length, 'idea') : ' '}</span>
        {chips.map((c) => (
          <span key={c.key} className="inline-flex h-8 items-center gap-1 rounded-lg border border-lavender-200 bg-lavender-50 pl-2.5 pr-1 text-xs font-medium text-lavender-800">
            {c.label}
            <button onClick={c.clear} className="hit-44 flex h-6 w-6 items-center justify-center rounded-md hover:bg-lavender-100" aria-label={`Remove filter ${c.label}`}>
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {chips.length > 1 && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear all
          </Button>
        )}
      </div>

      <div className="mt-3">
        {error && <ErrorNote message={error} onRetry={() => reload()} />}
        {loading && !data ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading ideas">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-80 rounded-2xl" />
            ))}
          </div>
        ) : view === 'board' ? (
          <>
            <h2 className="sr-only">Board</h2>
            <RunwayNote ideas={ideas} perWeek={perWeek} className="mb-3" />
            <IdeaBoard ideas={ideas} onMove={move} onSchedule={schedule} perWeek={perWeek} />
          </>
        ) : view === 'calendar' ? (
          <>
            <h2 className="sr-only">Calendar</h2>
            <IdeaCalendar ideas={ideas} trips={trips.data ?? []} perWeek={perWeek} onSchedule={schedule} />
          </>
        ) : view === 'profile' ? (
          <>
            <h2 className="sr-only">Profile grid preview</h2>
            <ProfileGridPreview ideas={ideas} />
          </>
        ) : ideas.length ? (
          <>
          <h2 className="sr-only">Ideas</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ideas.map((i, n) => (
              <IdeaCard key={i.id} idea={i} eager={n < 2} />
            ))}
          </div>
          </>
        ) : filtersOn ? (
          <EmptyState
            icon={<Search />}
            title="No ideas match these filters"
            body="Try removing a filter or searching for something broader."
            action={
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : tab === 'active' && working ? (
          <EmptyState
            icon={<Loader2 className="animate-spin motion-reduce:animate-none" />}
            title={runs.length ? 'Writing your ideas…' : 'Still analyzing your footage'}
            body={
              runs.length
                ? `Your strategist is working on ${runs.map((r) => r.tripName).join(', ')}. They’ll appear here, and I’ll let you know.`
                : 'Ideas come once your photos and videos are analyzed. You can leave; I’ll keep working.'
            }
          />
        ) : (
          <EmptyState
            icon={<Lightbulb />}
            title={tab === 'active' ? 'No ideas yet' : `Nothing ${tab === 'favorite' ? 'favorited' : tab === 'completed' ? 'posted' : tab} yet`}
            body={tab === 'active' ? 'Ask your strategist to turn your analyzed footage into ready-to-make ideas.' : 'Ideas you move here from an idea’s page will show up in this list.'}
            action={
              tab === 'active' && (
                <ButtonLink to="/strategist" icon={<Sparkles />}>
                  Open the strategist
                </ButtonLink>
              )
            }
          />
        )}
      </div>
    </>
  );
}
