import { useState } from 'react';
import { Lightbulb, Search } from 'lucide-react';
import { IdeaCard } from '../components/ideas';
import { EmptyState, ErrorNote, PageHeader, Spinner, inputClass } from '../components/ui';
import { api } from '../lib/api';
import { IDEA_CATEGORY_LABELS } from '../lib/format';
import { useDebounced, useLoad } from '../lib/hooks';

const TABS = [
  { key: 'active', label: 'All' },
  { key: 'favorite', label: 'Favorites' },
  { key: 'saved', label: 'Saved' },
  { key: 'planned', label: 'Planned' },
  { key: 'completed', label: 'Completed' },
  { key: 'dismissed', label: 'Dismissed' },
];

export function IdeasPage() {
  const trips = useLoad(() => api.listTrips(), []);
  const [tab, setTab] = useState('active');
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
  const destinations = trips.data ?? [];

  return (
    <>
      <PageHeader eyebrow="Content Ideas" title="Your idea workspace" subtitle="Save the ideas you love, plan what to post next, and mark them done when they’re live." />
      <div className="flex flex-wrap gap-1 rounded-full border border-stone-200 bg-surface p-1 text-sm">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`rounded-full px-3.5 py-1.5 ${tab === t.key ? 'bg-charcoal text-canvas' : 'text-muted hover:text-charcoal'}`}>
            {t.label}
            {data && t.key !== 'active' && t.key !== 'dismissed' && (
              <span className="ml-1 text-xs opacity-70">{t.key === 'favorite' ? data.counts.favorites : data.counts[t.key as 'saved' | 'planned' | 'completed']}</span>
            )}
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <div className="relative sm:col-span-3 lg:col-span-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className={`${inputClass} pl-9`} placeholder="Search ideas…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className={inputClass} value={tripId} onChange={(e) => setTripId(e.target.value)} aria-label="Trip / destination">
          <option value="">All trips</option>
          {destinations.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.destination ? ` — ${t.destination}` : ''}
            </option>
          ))}
        </select>
        <select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">Any category</option>
          {Object.entries(IDEA_CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select className={inputClass} value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Format">
          <option value="">Any format</option>
          {['reel', 'carousel', 'post', 'story', 'series'].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <select className={inputClass} value={trendKind} onChange={(e) => setTrendKind(e.target.value)} aria-label="Trend type">
            <option value="">Any source</option>
            <option value="verified">Verified trend</option>
            <option value="evergreen">Evergreen format</option>
            <option value="ai_concept">Original concept</option>
          </select>
          <select className={inputClass} value={sort} onChange={(e) => setSort(e.target.value as 'score' | 'recent')} aria-label="Sort">
            <option value="score">Best score</option>
            <option value="recent">Newest</option>
          </select>
        </div>
      </div>
      <div className="mt-6">
        {error && <ErrorNote message={error} onRetry={() => reload()} />}
        {loading && !data ? (
          <Spinner />
        ) : ideas.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ideas.map((i) => (
              <IdeaCard key={i.id} idea={i} />
            ))}
          </div>
        ) : (
          <EmptyState icon={<Lightbulb className="h-6 w-6" />} title="No ideas match" body="Try different filters, or ask your strategist for new ideas." />
        )}
      </div>
    </>
  );
}
