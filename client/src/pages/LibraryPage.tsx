import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Film, Image as ImageIcon, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { CropBadge, HookBadge } from '../components/instagram';
import { MediaDetailModal, MediaThumb } from '../components/media';
import { Button, Card, cn, EmptyState, ErrorNote, Field, MockBadge, PageHeader, Pill, SectionHeader, Skeleton, inputClass, Select } from '../components/ui';
import { api } from '../lib/api';
import { label, plural, range, ts } from '../lib/format';
import { useLoad } from '../lib/hooks';
import type { MediaItem, SearchHit, Trip } from '../lib/types';

const EXAMPLES = ['beautiful mountain videos', 'clips from my train journey', 'cinematic sunset photographs', 'walking through European streets', 'best opening shots for a travel reel'];

const CATEGORIES = ['landscape', 'mountain', 'beach', 'water', 'city', 'street', 'architecture', 'food', 'cafe', 'people', 'transport', 'nature', 'nightlife', 'culture', 'adventure', 'accommodation', 'other'];

const EMPTY_FILTERS = { tripId: '', mediaType: '', category: '', visualQuality: '', contentPotential: '', destination: '', from: '', to: '' };

/**
 * Photo-library grouping: newest capture day first, each day under its own sticky heading. Media
 * without a capture time is grouped by trip so nothing is hidden.
 */
function groupMedia(items: MediaItem[], trips: Trip[]) {
  const byKey = new Map<string, { key: string; title: string; subtitle: string; sort: number; items: MediaItem[] }>();
  const tripName = new Map(trips.map((t) => [t.id, t.name]));
  for (const m of items) {
    let key: string;
    let title: string;
    let sort: number;
    if (m.capturedAt) {
      const d = new Date(m.capturedAt);
      key = `d-${d.toISOString().slice(0, 10)}`;
      title = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
      sort = d.getTime();
    } else {
      key = `t-${m.tripId}`;
      title = tripName.get(m.tripId) ?? 'Trip';
      sort = -1;
    }
    const g = byKey.get(key) ?? { key, title, subtitle: '', sort, items: [] };
    g.items.push(m);
    byKey.set(key, g);
  }
  return [...byKey.values()]
    .sort((a, b) => b.sort - a.sort || a.title.localeCompare(b.title))
    .map((g) => ({ ...g, subtitle: `${plural(g.items.length, 'item')}${g.sort === -1 ? ' · no capture date' : ''}` }));
}

function Toggle({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: string; title: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors',
        on ? 'border-lavender-300 bg-lavender-50 text-lavender-800' : 'border-line bg-surface text-muted hover:border-line-strong hover:text-charcoal'
      )}
    >
      {on && <Check className="h-3.5 w-3.5" aria-hidden />}
      {children}
    </button>
  );
}

function HitCard({ h, onOpen }: { h: SearchHit; onOpen: () => void }) {
  return (
    <button onClick={onOpen} className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-xs transition-all hover:-translate-y-px hover:border-line-strong hover:shadow-card">
      <MediaThumb
        mediaId={h.mediaId}
        mediaType={h.mediaType}
        alt={h.filename}
        className="aspect-video"
        badge={h.startSec !== null ? range(h.startSec, h.endSec) : h.mediaType === 'video' ? ts(h.durationSec) : undefined}
      />
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill>{label(h.category)}</Pill>
          {h.kind === 'segment' && <Pill tone="lavender">Moment</Pill>}
          <MockBadge isMock={h.isMock} />
        </div>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-charcoal">{h.description}</p>
        {(h.hookStrength !== null || h.crop9x16 !== null) && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            <HookBadge score={h.hookStrength} />
            <CropBadge target="9:16" score={h.crop9x16} />
          </div>
        )}
        <p className="mt-auto truncate pt-3 text-xs text-muted">
          {h.tripName} · {h.filename} · matched by {h.matchedBy.join(' + ')}
        </p>
      </div>
    </button>
  );
}

export function LibraryPage() {
  const trips = useLoad(() => api.listTrips(), []);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [strongHooks, setStrongHooks] = useState(false);
  const [verticalSafe, setVerticalSafe] = useState(false);
  const [results, setResults] = useState<{ hits: SearchHit[]; semantic: boolean; query: string } | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ mediaId: string; segmentId: string | null } | null>(null);
  const browse = useLoad(
    () => api.listMedia({ tripId: filters.tripId || undefined, mediaType: filters.mediaType || undefined, category: filters.category || undefined, status: 'ready', limit: 120 }),
    [filters.tripId, filters.mediaType, filters.category]
  );
  const activeFilters = Object.values(filters).filter(Boolean).length;
  const groups = useMemo(() => groupMedia(browse.data?.items ?? [], trips.data ?? []), [browse.data, trips.data]);

  async function run(query: string) {
    if (!query.trim()) {
      setResults(null);
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const r = await api.search({
        q: query,
        ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
        minHook: strongHooks ? 75 : undefined,
        verticalSafe: verticalSafe ? 'true' : undefined,
      });
      setResults({ ...r, query });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSearching(false);
    }
  }
  // Re-run the current search when a filter changes
  useEffect(() => {
    if (results) void run(results.query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strongHooks, verticalSafe]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(q);
  };
  const setF = (k: keyof typeof filters) => (e: { target: { value: string } }) => setFilters({ ...filters, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Media library" subtitle="Search everything I’ve watched in plain words. Nothing is re-analyzed, so searching is instant and free." />

      <Card padding="sm" className="p-3 sm:p-4">
        <form onSubmit={submit} role="search" className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" aria-hidden />
            <input
              className={`${inputClass} h-12 pl-11 pr-10 text-[15px]`}
              placeholder="Find all beautiful mountain videos…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search your media"
            />
            {q && (
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setResults(null);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-faint hover:bg-stone-100 hover:text-charcoal"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="lg"
              icon={<SlidersHorizontal />}
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              aria-controls="library-filters"
              className="flex-1 sm:flex-none"
            >
              Filters
              {activeFilters > 0 && <span className="tabular rounded-full bg-lavender-600 px-1.5 text-[11px] text-white">{activeFilters}</span>}
            </Button>
            <Button type="submit" size="lg" loading={searching} className="flex-1 sm:flex-none">
              Search
            </Button>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Toggle on={strongHooks} onClick={() => setStrongHooks(!strongHooks)} title="Moments rated 75+ for stopping the scroll">
            Strong hooks
          </Toggle>
          <Toggle on={verticalSafe} onClick={() => setVerticalSafe(!verticalSafe)} title="The main subject survives a vertical Reels/Stories crop">
            9:16-safe
          </Toggle>
          <span className="mx-1 hidden h-5 w-px bg-line sm:block" aria-hidden />
          <span className="text-xs text-muted">Try:</span>
          {EXAMPLES.slice(0, 3).map((ex) => (
            <button
              key={ex}
              onClick={() => {
                setQ(ex);
                void run(ex);
              }}
              className="rounded-lg px-2 py-1 text-xs font-medium text-lavender-700 hover:bg-lavender-50"
            >
              {ex}
            </button>
          ))}
        </div>

        {activeFilters > 0 && !showFilters && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            {(Object.entries(filters) as Array<[keyof typeof filters, string]>)
              .filter(([, v]) => v)
              .map(([k, v]) => {
                const text =
                  k === 'tripId'
                    ? `Trip: ${trips.data?.find((t) => t.id === v)?.name ?? '…'}`
                    : k === 'mediaType'
                      ? v === 'photo'
                        ? 'Photos'
                        : 'Videos'
                      : `${{ category: 'Category', visualQuality: 'Quality', contentPotential: 'Potential', destination: 'Destination', from: 'From', to: 'To' }[k]}: ${label(v)}`;
                return (
                  <span key={k} className="inline-flex h-8 items-center gap-1 rounded-lg border border-lavender-200 bg-lavender-50 pl-2.5 pr-1 text-xs font-medium text-lavender-800">
                    {text}
                    <button onClick={() => setFilters({ ...filters, [k]: '' })} className="hit-44 flex h-6 w-6 items-center justify-center rounded-md hover:bg-lavender-100" aria-label={`Remove filter ${text}`}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            {activeFilters > 1 && (
              <button onClick={() => setFilters(EMPTY_FILTERS)} className="h-7 rounded-lg px-2 text-xs font-semibold text-muted hover:bg-stone-100 hover:text-charcoal">
                Clear all
              </button>
            )}
          </div>
        )}
        {showFilters && (
          <div id="library-filters" className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Trip">
              <Select value={filters.tripId} onChange={setF('tripId')}>
                <option value="">All trips</option>
                {trips.data?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Type">
              <Select value={filters.mediaType} onChange={setF('mediaType')}>
                <option value="">Photos & videos</option>
                <option value="photo">Photos</option>
                <option value="video">Videos</option>
              </Select>
            </Field>
            <Field label="Category">
              <Select value={filters.category} onChange={setF('category')}>
                <option value="">Any category</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {label(c)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Visual quality">
              <Select value={filters.visualQuality} onChange={setF('visualQuality')}>
                <option value="">Any quality</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
            </Field>
            <Field label="Content potential">
              <input className={inputClass} placeholder="e.g. POV" value={filters.contentPotential} onChange={setF('contentPotential')} />
            </Field>
            <Field label="Destination">
              <input className={inputClass} placeholder="e.g. Lisbon" value={filters.destination} onChange={setF('destination')} />
            </Field>
            <Field label="From">
              <input type="date" className={inputClass} value={filters.from} onChange={setF('from')} />
            </Field>
            <Field label="To">
              <input type="date" className={inputClass} value={filters.to} onChange={setF('to')} />
            </Field>
            <div className="flex items-center justify-end gap-2 sm:col-span-2 lg:col-span-4">
              <Button variant="ghost" size="sm" disabled={!activeFilters} onClick={() => setFilters(EMPTY_FILTERS)}>
                Reset filters
              </Button>
              {q && (
                <Button size="sm" onClick={() => void run(q)}>
                  Apply to search
                </Button>
              )}
            </div>
          </div>
        )}
      </Card>

      <div className="mt-8" aria-live="polite">
        {error && <ErrorNote message={error} />}
        {searching ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Searching your footage">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-line bg-surface">
                <Skeleton className="aspect-video rounded-none" />
                <div className="space-y-2 p-4">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : results ? (
          <>
            <SectionHeader
              title={results.hits.length ? `${plural(results.hits.length, 'match', 'matches')} for “${results.query}”` : `No matches for “${results.query}”`}
              description={results.semantic ? 'Ranked by meaning and keywords.' : 'Keyword search only: semantic search is unavailable right now.'}
              actions={
                results.semantic && (
                  <Pill tone="lavender">
                    <Sparkles /> Semantic
                  </Pill>
                )
              }
              className="mb-4"
            />
            {results.hits.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {results.hits.map((h) => (
                  <HitCard key={`${h.mediaId}-${h.segmentId}`} h={h} onOpen={() => setOpen({ mediaId: h.mediaId, segmentId: h.segmentId })} />
                ))}
              </div>
            ) : (
              <EmptyState compact icon={<Search />} title="Nothing matched" body="Try fewer words, describe what’s visible (“train window”, “sunset over water”), or remove filters." />
            )}
          </>
        ) : (
          <>
            <SectionHeader title="Browse" description={browse.data ? `${browse.data.total} analyzed items${activeFilters ? ' matching your filters' : ''}` : 'Loading…'} className="mb-4" />
            {browse.loading && !browse.data ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
                {Array.from({ length: 14 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-square rounded-xl" />
                ))}
              </div>
            ) : browse.data?.items.length ? (
              <div className="space-y-8">
                {groups.map((g) => (
                  <section key={g.key} aria-labelledby={`g-${g.key}`}>
                    <div className="sticky top-14 z-10 -mx-1 mb-3 flex items-baseline gap-2 bg-canvas/90 px-1 py-2 backdrop-blur lg:top-0">
                      <h3 id={`g-${g.key}`} className="text-sm font-semibold text-charcoal">
                        {g.title}
                      </h3>
                      <span className="text-xs text-muted">{g.subtitle}</span>
                    </div>
                    <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 sm:gap-2 lg:grid-cols-7">
                      {g.items.map((m) => (
                        <li key={m.id}>
                          <button
                            onClick={() => setOpen({ mediaId: m.id, segmentId: null })}
                            className="group relative block w-full overflow-hidden rounded-lg ring-1 ring-line transition hover:ring-lavender-300 sm:rounded-xl"
                            aria-label={`Open ${m.filename}${m.mediaType === 'video' ? `, ${ts(m.durationSec)}` : ''}${m.analysis?.category ? `, ${m.analysis.category}` : ''}`}
                            title={m.analysis?.description ?? m.filename}
                          >
                            <MediaThumb mediaId={m.id} mediaType={m.mediaType} alt={m.filename} className="aspect-square transition duration-300 group-hover:scale-[1.03]" badge={m.mediaType === 'video' ? ts(m.durationSec) : undefined} />
                            {m.analysis?.category && (
                              <span className="absolute inset-x-0 bottom-0 translate-y-full bg-gradient-to-t from-black/60 to-transparent px-2 pb-1.5 pt-4 text-left text-[11px] font-medium capitalize text-white transition-transform group-hover:translate-y-0">
                                {m.analysis.category}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            ) : (
              <EmptyState icon={filters.mediaType === 'video' ? <Film /> : <ImageIcon />} title="Nothing here yet" body="Import media into a trip and I’ll analyze it so you can search it here." />
            )}
          </>
        )}
      </div>
      {open && (
        <MediaDetailModal
          mediaId={open.mediaId}
          initialSegmentId={open.segmentId}
          onClose={() => setOpen(null)}
          nav={{ ids: results ? [...new Set(results.hits.map((h) => h.mediaId))] : groups.flatMap((g) => g.items.map((m) => m.id)), onChange: (id) => setOpen({ mediaId: id, segmentId: null }) }}
        />
      )}
    </>
  );
}
