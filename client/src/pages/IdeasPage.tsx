import { useState } from 'react';
import { Lightbulb, Search, Sparkles, X } from 'lucide-react';
import { IdeaCard } from '../components/ideas';
import { Button, ButtonLink, EmptyState, ErrorNote, PageHeader, Segmented, Skeleton, Tabs, inputClass, Select } from '../components/ui';
import { api } from '../lib/api';
import { IDEA_CATEGORY_LABELS, plural } from '../lib/format';
import { useDebounced, useLoad } from '../lib/hooks';

type TabKey = 'active' | 'favorite' | 'saved' | 'planned' | 'completed' | 'dismissed';

export function IdeasPage() {
  const trips = useLoad(() => api.listTrips(), []);
  const [tab, setTab] = useState<TabKey>('active');
  const [tripId, setTripId] = useState('');
  const [category, setCategory] = useState('');
  const [format, setFormat] = useState('');
  const [trendKind, setTrendKind] = useState('');
  const [sort, setSort] = useState<'score' | 'recent'>('score');
  const [q, setQ] = useState('');
  const dq = useDebounced(q);

  const { data, error, loading, reload } = useLoad(
    () =>
      api.listIdeas({
        tripId: tripId || undefined,
        status: tab === 'favorite' ? 'active' : tab,
        favorite: tab === 'favorite' ? true : undefined,
        category: category || undefined,
        format: format || undefined,
        q: dq || undefined,
        sort,
      }),
    [tab, tripId, category, format, dq, sort]
  );

  const ideas = (data?.ideas ?? []).filter((i) => !trendKind || i.trendKind === trendKind);
  const filtersOn = [tripId, category, format, trendKind, q].filter(Boolean).length;
  const c = data?.counts;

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
          <ButtonLink to="/strategist" icon={<Sparkles />}>
            Find new ideas
          </ButtonLink>
        }
      />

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

      <div className="mt-4 flex min-h-[28px] items-center justify-between text-sm text-muted" aria-live="polite">
        <span>{data ? plural(ideas.length, 'idea') : ' '}</span>
        {filtersOn > 0 && (
          <Button variant="ghost" size="sm" icon={<X />} onClick={clearFilters}>
            Clear filters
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
        ) : ideas.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ideas.map((i) => (
              <IdeaCard key={i.id} idea={i} />
            ))}
          </div>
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
