import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Film, Image as ImageIcon, Lightbulb, Loader2, RefreshCw, Search, SlidersHorizontal, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { CropBadge, HookBadge } from '../components/instagram';
import { useJobs } from '../components/jobs';
import { MediaDetailModal, MediaThumb } from '../components/media';
import { useConfirm, useToast } from '../components/overlay';
import { Button, ButtonLink, Card, cn, EmptyState, ErrorNote, Field, MockBadge, PageHeader, Pill, SectionHeader, Segmented, Skeleton, inputClass, Select } from '../components/ui';
import { api } from '../lib/api';
import { label, plural, range, ts } from '../lib/format';
import { useLoad } from '../lib/hooks';
import { matchReasons, queryTerms } from '../lib/searchExplain';
import type { MediaItem, SearchHit, Trip } from '../lib/types';

const EXAMPLES = ['beautiful mountain videos', 'clips from my train journey', 'cinematic sunset photographs', 'walking through European streets', 'best opening shots for a travel reel'];

const CATEGORIES = ['landscape', 'mountain', 'beach', 'water', 'city', 'street', 'architecture', 'food', 'cafe', 'people', 'transport', 'nature', 'nightlife', 'culture', 'adventure', 'accommodation', 'other'];

/** Filter keys as they appear in the URL (?trip=…&type=video), so Back and shared links keep them. */
const FILTER_KEYS = ['trip', 'type', 'category', 'quality', 'potential', 'dest', 'from', 'to'] as const;
type FilterKey = (typeof FILTER_KEYS)[number];
type Filters = Record<FilterKey, string>;
const FILTER_LABEL: Record<FilterKey, string> = { trip: 'Trip', type: 'Type', category: 'Category', quality: 'Quality', potential: 'Good for', dest: 'Destination', from: 'From', to: 'To' };
type Used = '' | 'unused' | 'used';
const CLEAR_FILTERS = Object.fromEntries(FILTER_KEYS.map((k) => [k, null])) as Record<FilterKey, null>;

/** Turns URL filters into the API's query parameters. */
function apiFilters(f: Filters, used: Used, strongHooks: boolean, verticalSafe: boolean) {
  return {
    tripId: f.trip || undefined,
    mediaType: f.type || undefined,
    category: f.category || undefined,
    visualQuality: f.quality || undefined,
    contentPotential: f.potential || undefined,
    destination: f.dest || undefined,
    from: f.from || undefined,
    to: f.to || undefined,
    used: used === 'used' ? ('true' as const) : used === 'unused' ? ('false' as const) : undefined,
    minHook: strongHooks ? 75 : undefined,
    verticalSafe: verticalSafe ? 'true' : undefined,
  };
}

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

function HitCard({ h, query, opts, onOpen }: { h: SearchHit; query: string; opts: { strongHooks: boolean; verticalSafe: boolean }; onOpen: () => void }) {
  const reasons = matchReasons(h, query, opts);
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
        <span className="sr-only">Matched because: </span>
        <span className="mt-2.5 flex flex-wrap gap-1">
          {reasons.map((r) => (
            <span key={r.key} className="max-w-full truncate rounded-md bg-lavender-50 px-1.5 py-0.5 text-[11.5px] font-medium text-lavender-800">
              {r.label}
            </span>
          ))}
        </span>
        {(h.hookStrength !== null || h.crop9x16 !== null) && (
          <span className="mt-2 flex flex-wrap gap-1">
            <HookBadge score={h.hookStrength} />
            <CropBadge target="9:16" score={h.crop9x16} />
          </span>
        )}
        <span className="mt-auto block truncate pt-3 text-xs text-muted">
          {h.tripName} · {h.filename}
        </span>
      </div>
    </button>
  );
}

/** Zero results is never a dead end: show the parsed query and offer to drop one term, with live counts. */
function ZeroResults({
  query,
  filtersOn,
  base,
  onSearch,
  onClearFilters,
}: {
  query: string;
  filtersOn: number;
  base: Record<string, string | number | undefined>;
  onSearch: (q: string) => void;
  onClearFilters: () => void;
}) {
  const terms = queryTerms(query);
  const [counts, setCounts] = useState<Record<string, number | null>>({});
  const baseKey = JSON.stringify(base);
  useEffect(() => {
    let live = true;
    setCounts({});
    if (terms.length < 2) return;
    for (const t of terms) {
      const rest = terms.filter((x) => x !== t).join(' ');
      api
        .search({ ...base, q: rest, mode: 'keyword', limit: 40 })
        .then((r) => live && setCounts((c) => ({ ...c, [t]: r.hits.length })))
        .catch(() => live && setCounts((c) => ({ ...c, [t]: null })));
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, baseKey]);

  return (
    <Card padding="lg" className="text-center">
      <Search className="mx-auto h-6 w-6 text-faint" aria-hidden />
      <h3 className="mt-3 font-semibold text-charcoal">Nothing matched all of that</h3>
      {terms.length > 0 && (
        <p className="mt-1 text-sm text-muted">
          I looked for <span className="font-medium text-charcoal">{terms.join(' · ')}</span>
          {filtersOn ? ` with ${plural(filtersOn, 'filter')} on` : ''}.
        </p>
      )}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {terms.length > 1 &&
          terms.map((t) => {
            const n = counts[t];
            const rest = terms.filter((x) => x !== t).join(' ');
            return (
              <Button key={t} size="sm" variant="secondary" disabled={n === 0} onClick={() => onSearch(rest)}>
                Without “{t}”
                <span className="tabular text-muted">{n === undefined ? '…' : n === null ? '' : `(${n}${n === 40 ? '+' : ''})`}</span>
              </Button>
            );
          })}
        {filtersOn > 0 && (
          <Button size="sm" variant="secondary" onClick={onClearFilters}>
            Clear filters
          </Button>
        )}
      </div>
      <p className="mt-5 text-xs text-muted">Or describe what’s visible, like “train window” or “sunset over water”.</p>
    </Card>
  );
}

export function LibraryPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const { jobs } = useJobs();
  const trips = useLoad(() => api.listTrips(), []);
  const [params, setParams] = useSearchParams();

  // Everything that defines the view lives in the URL
  const query = params.get('q') ?? '';
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ''])) as Filters;
  const used = (params.get('used') ?? '') as Used;
  const strongHooks = params.get('hooks') === '1';
  const verticalSafe = params.get('safe') === '1';
  const patch = useCallback(
    (changes: Record<string, string | null>) =>
      setParams(
        (p) => {
          const next = new URLSearchParams(p);
          for (const [k, v] of Object.entries(changes)) {
            if (v) next.set(k, v);
            else next.delete(k);
          }
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );

  const [text, setText] = useState(query);
  useEffect(() => setText(query), [query]);
  const [showFilters, setShowFilters] = useState(false);
  const [results, setResults] = useState<{ hits: SearchHit[]; semantic: boolean; query: string } | null>(null);
  const [phase, setPhase] = useState<'idle' | 'keyword' | 'semantic'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ mediaId: string; segmentId: string | null } | null>(null);
  const [limit, setLimit] = useState(120);
  const activeFilters = FILTER_KEYS.filter((k) => filters[k]).length;
  const base = apiFilters(filters, used, strongHooks, verticalSafe);
  const baseKey = JSON.stringify(base);

  const browse = useLoad(
    () => api.listMedia({ tripId: base.tripId, mediaType: base.mediaType, category: base.category, used: base.used, status: 'ready', limit }),
    [base.tripId, base.mediaType, base.category, base.used, limit]
  );
  const groups = useMemo(() => groupMedia(browse.data?.items ?? [], trips.data ?? []), [browse.data, trips.data]);
  const order = useMemo(() => groups.flatMap((g) => g.items.map((m) => m.id)), [groups]);

  // Search: instant keyword matches first, then matches by meaning stream in and replace them
  const seq = useRef(0);
  useEffect(() => {
    const n = ++seq.current;
    if (!query.trim()) {
      setResults(null);
      setPhase('idle');
      return;
    }
    setError(null);
    setPhase('keyword');
    api
      .search({ ...base, q: query, mode: 'keyword' })
      .then((r) => {
        if (n !== seq.current) return;
        setResults({ ...r, query });
        setPhase('semantic');
        return api.search({ ...base, q: query, mode: 'full' });
      })
      .then((r) => {
        if (!r || n !== seq.current) return;
        setResults({ ...r, query });
        setPhase('idle');
      })
      .catch((e: Error) => {
        if (n !== seq.current) return;
        setError(e.message);
        setPhase('idle');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, baseKey]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    patch({ q: text.trim() || null });
  };
  const setF = (k: FilterKey) => (e: { target: { value: string } }) => patch({ [k]: e.target.value || null });

  /* ---------------- selection (file-manager model) ---------------- */
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);
  const selecting = selected.size > 0;
  const toggle = (id: string) => {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    anchor.current = id;
  };
  function onTile(e: ReactMouseEvent, m: MediaItem) {
    if (e.shiftKey && anchor.current) {
      const a = order.indexOf(anchor.current);
      const b = order.indexOf(m.id);
      if (a >= 0 && b >= 0) {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        setSelected((s) => new Set([...s, ...order.slice(lo, hi + 1)]));
        return;
      }
    }
    if (e.metaKey || e.ctrlKey || selecting) return toggle(m.id);
    anchor.current = m.id;
    setOpen({ mediaId: m.id, segmentId: null });
  }
  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('[role="dialog"]') && setSelected(new Set());
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecting]);
  useEffect(() => setSelected(new Set()), [baseKey]);

  async function retrySelected() {
    const ids = [...selected];
    await Promise.all(ids.map((id) => api.retryMedia(id).catch(() => undefined)));
    toast.info(`Re-analyzing ${plural(ids.length, 'item')}`, 'Results update when it’s done.');
    setSelected(new Set());
  }
  async function deleteSelected() {
    const ids = [...selected];
    const ok = await confirm({
      title: `Delete ${plural(ids.length, 'item')}?`,
      body: 'They’re removed from TripTale with their analysis, and from any ideas that use them. Your originals in Google Photos aren’t touched. This can’t be undone.',
      confirmLabel: `Delete ${plural(ids.length, 'item')}`,
      danger: true,
    });
    if (!ok) return;
    const res = await Promise.allSettled(ids.map((id) => api.deleteMedia(id)));
    const failed = res.filter((r) => r.status === 'rejected').length;
    if (failed) toast.error(`${plural(failed, 'item')} couldn’t be deleted`, 'Try again in a moment.');
    else toast.success(`${plural(ids.length, 'item')} deleted`);
    setSelected(new Set());
    void browse.reload(true);
  }

  const searching = phase === 'keyword' && !results;
  const analyzing = (jobs?.trips ?? []).reduce((n, t) => n + t.processing + t.analyzing, 0);
  const hasAnyMedia = (trips.data ?? []).some((t) => t.stats.photos + t.stats.videos > 0);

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
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Search your media"
            />
            {text && (
              <button
                type="button"
                onClick={() => {
                  setText('');
                  patch({ q: null });
                }}
                className="hit-44 absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-faint hover:bg-stone-100 hover:text-charcoal"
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
          <Toggle on={strongHooks} onClick={() => patch({ hooks: strongHooks ? null : '1' })} title="Moments rated 75+ for stopping the scroll">
            Strong hooks
          </Toggle>
          <Toggle on={verticalSafe} onClick={() => patch({ safe: verticalSafe ? null : '1' })} title="The main subject survives a vertical Reels/Stories crop">
            9:16-safe
          </Toggle>
          <Segmented
            label="Use in ideas"
            value={used}
            onChange={(v) => patch({ used: v || null })}
            items={[
              { key: '', label: 'All' },
              { key: 'unused', label: 'Not used yet' },
              { key: 'used', label: 'In ideas' },
            ]}
          />
        </div>
        {!query && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
            <span className="text-xs text-muted">Try:</span>
            {EXAMPLES.slice(0, 4).map((ex) => (
              <button key={ex} onClick={() => patch({ q: ex })} className="h-8 rounded-lg px-2 text-xs font-medium text-lavender-700 hover:bg-lavender-50">
                {ex}
              </button>
            ))}
          </div>
        )}

        {activeFilters > 0 && !showFilters && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            {FILTER_KEYS.filter((k) => filters[k]).map((k) => {
              const v = filters[k];
              const chip = k === 'trip' ? `Trip: ${trips.data?.find((t) => t.id === v)?.name ?? '…'}` : k === 'type' ? (v === 'photo' ? 'Photos' : 'Videos') : `${FILTER_LABEL[k]}: ${label(v)}`;
              return (
                <span key={k} className="inline-flex h-8 items-center gap-1 rounded-lg border border-lavender-200 bg-lavender-50 pl-2.5 pr-1 text-xs font-medium text-lavender-800">
                  {chip}
                  <button onClick={() => patch({ [k]: null })} className="hit-44 flex h-6 w-6 items-center justify-center rounded-md hover:bg-lavender-100" aria-label={`Remove filter ${chip}`}>
                    <X className="h-3 w-3" />
                  </button>
                </span>
              );
            })}
            {activeFilters > 1 && (
              <button onClick={() => patch(CLEAR_FILTERS)} className="h-8 rounded-lg px-2 text-xs font-semibold text-muted hover:bg-stone-100 hover:text-charcoal">
                Clear all
              </button>
            )}
          </div>
        )}
        {showFilters && (
          <div id="library-filters" className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Trip">
              <Select value={filters.trip} onChange={setF('trip')}>
                <option value="">All trips</option>
                {trips.data?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Type">
              <Select value={filters.type} onChange={setF('type')}>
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
              <Select value={filters.quality} onChange={setF('quality')}>
                <option value="">Any quality</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
            </Field>
            <Field label="Good for">
              <input className={inputClass} placeholder="e.g. POV" value={filters.potential} onChange={setF('potential')} />
            </Field>
            <Field label="Destination">
              <input className={inputClass} placeholder="e.g. Lisbon" value={filters.dest} onChange={setF('dest')} />
            </Field>
            <Field label="From">
              <input type="date" className={inputClass} value={filters.from} onChange={setF('from')} />
            </Field>
            <Field label="To">
              <input type="date" className={inputClass} value={filters.to} onChange={setF('to')} />
            </Field>
            <div className="flex items-center justify-end gap-2 sm:col-span-2 lg:col-span-4">
              <Button variant="ghost" size="sm" disabled={!activeFilters} onClick={() => patch(CLEAR_FILTERS)}>
                Reset filters
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setShowFilters(false)}>
                Done
              </Button>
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
              description={
                phase === 'semantic' ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden /> Keyword matches shown. Looking for matches by meaning…
                  </span>
                ) : results.semantic ? (
                  'Ranked by meaning and keywords.'
                ) : (
                  'Keyword matches only: matching by meaning is unavailable right now.'
                )
              }
              actions={
                results.semantic && (
                  <Pill tone="lavender">
                    <Sparkles /> Meaning + keywords
                  </Pill>
                )
              }
              className="mb-4"
            />
            {results.hits.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {results.hits.map((h) => (
                  <HitCard key={`${h.mediaId}-${h.segmentId}`} h={h} query={results.query} opts={{ strongHooks, verticalSafe }} onOpen={() => setOpen({ mediaId: h.mediaId, segmentId: h.segmentId })} />
                ))}
              </div>
            ) : phase === 'semantic' ? (
              <p className="text-sm text-muted">No exact keyword matches. Still checking by meaning…</p>
            ) : (
              <ZeroResults
                query={results.query}
                filtersOn={activeFilters + (strongHooks ? 1 : 0) + (verticalSafe ? 1 : 0) + (used ? 1 : 0)}
                base={base}
                onSearch={(q) => patch({ q })}
                onClearFilters={() => patch({ ...CLEAR_FILTERS, hooks: null, safe: null, used: null })}
              />
            )}
          </>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <SectionHeader
                title="Browse"
                description={browse.data ? `${browse.data.total} analyzed items${activeFilters || used ? ' matching your filters' : ''}` : 'Loading…'}
              />
              {groups.length > 3 && (
                <div className="w-full sm:w-64">
                  <Select aria-label="Jump to a day" value="" onChange={(e) => document.getElementById(`g-${e.target.value}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>
                    <option value="">Jump to…</option>
                    {groups.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.title} ({g.items.length})
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>
            {browse.loading && !browse.data ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
                {Array.from({ length: 14 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-square rounded-xl" />
                ))}
              </div>
            ) : browse.data?.items.length ? (
              <div className="space-y-8">
                <p className="hidden text-xs text-muted lg:block">Click to open · Shift-click to select a range · {isMacKey()}-click to add one</p>
                {groups.map((g) => {
                  const all = g.items.every((m) => selected.has(m.id));
                  return (
                    <section key={g.key} aria-labelledby={`g-${g.key}`}>
                      <div className="sticky top-14 z-10 -mx-1 mb-3 flex items-baseline gap-2 bg-canvas/90 px-1 py-2 backdrop-blur lg:top-0">
                        <h3 id={`g-${g.key}`} className="scroll-mt-20 text-sm font-semibold text-charcoal">
                          {g.title}
                        </h3>
                        <span className="text-xs text-muted">{g.subtitle}</span>
                        <button
                          onClick={() =>
                            setSelected((s) => {
                              const n = new Set(s);
                              for (const m of g.items) {
                                if (all) n.delete(m.id);
                                else n.add(m.id);
                              }
                              return n;
                            })
                          }
                          className="ml-auto h-8 rounded-md px-2 text-xs font-semibold text-lavender-700 hover:bg-lavender-50"
                        >
                          {all ? 'Clear selection' : 'Select all'}
                          <span className="sr-only"> in {g.title}</span>
                        </button>
                      </div>
                      {/* Justified rows keep each item's real aspect ratio, so 9:16 and landscape read as shot */}
                      <ul className="flex flex-wrap gap-1.5 [--row:96px] sm:gap-2 sm:[--row:140px] lg:[--row:168px]">
                        {g.items.map((m) => {
                          const ar = Math.min(2.2, Math.max(0.5, m.width && m.height ? m.width / m.height : 1));
                          const on = selected.has(m.id);
                          return (
                            <li key={m.id} className="group relative" style={{ flexGrow: ar * 100, flexBasis: `calc(var(--row) * ${ar})` }}>
                              <button
                                onClick={(e) => onTile(e, m)}
                                className={cn('relative block w-full overflow-hidden rounded-lg transition sm:rounded-xl', on ? 'ring-[3px] ring-lavender-600' : 'ring-1 ring-line hover:ring-lavender-300')}
                                style={{ aspectRatio: String(ar) }}
                                title={m.analysis?.description ?? m.filename}
                              >
                                {/* Name comes from this text; the visual badges below are hidden from assistive tech */}
                                <span className="sr-only">
                                  {`${selecting ? (on ? 'Deselect' : 'Select') : 'Open'} ${m.filename}${m.mediaType === 'video' ? `, ${ts(m.durationSec)}` : ''}${m.analysis?.category ? `, ${m.analysis.category}` : ''}${m.ideaCount ? `, in ${plural(m.ideaCount, 'idea')}` : ''}`}
                                </span>
                                <span aria-hidden className="contents">
                                <MediaThumb
                                  mediaId={m.id}
                                  mediaType={m.mediaType}
                                  alt={m.filename}
                                  className={cn('h-full w-full transition duration-300', !selecting && 'group-hover:scale-[1.03]', on && 'scale-[0.94] rounded-md')}
                                  badge={m.mediaType === 'video' ? ts(m.durationSec) : undefined}
                                />
                                {!!m.ideaCount && (
                                  <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-md bg-surface/95 px-1 py-0.5 text-[10px] font-semibold text-charcoal shadow-xs">
                                    <Lightbulb className="h-3 w-3 text-lavender-600" /> {m.ideaCount}
                                  </span>
                                )}
                                </span>
                              </button>
                              {/* Always-reachable checkbox for touch and keyboard users */}
                              <button
                                onClick={() => toggle(m.id)}
                                aria-pressed={on}
                                aria-label={`${on ? 'Deselect' : 'Select'} ${m.filename}`}
                                className={cn(
                                  'hit-44 absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 transition',
                                  on ? 'border-lavender-600 bg-lavender-600 text-white' : 'border-white bg-black/25 text-transparent opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-100',
                                  selecting && 'opacity-100'
                                )}
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden />
                              </button>
                            </li>
                          );
                        })}
                        <li aria-hidden className="grow-[100000]" />
                      </ul>
                    </section>
                  );
                })}
                {browse.data.total > browse.data.items.length && (
                  <div className="text-center">
                    <Button variant="secondary" onClick={() => setLimit(limit + 120)}>
                      Show more ({browse.data.total - browse.data.items.length} left)
                    </Button>
                  </div>
                )}
              </div>
            ) : activeFilters || used ? (
              <EmptyState
                icon={<SlidersHorizontal />}
                title="No items match these filters"
                body={used === 'unused' && !activeFilters ? 'Every analyzed item is already used in an idea.' : 'Try removing a filter.'}
                action={
                  <Button variant="secondary" onClick={() => patch({ ...CLEAR_FILTERS, used: null })}>
                    Clear filters
                  </Button>
                }
              />
            ) : analyzing > 0 ? (
              <EmptyState
                icon={<Loader2 className="animate-spin motion-reduce:animate-none" />}
                title={`Analyzing ${plural(analyzing, 'item')}…`}
                body="Items appear here as soon as I’ve watched them. You can leave this page."
              />
            ) : (
              <EmptyState
                icon={filters.type === 'video' ? <Film /> : <ImageIcon />}
                title="Your library is empty"
                body={hasAnyMedia ? 'Your media is still being processed.' : 'Add photos and videos to a trip. Once I’ve watched them, you can search them here in plain words.'}
                action={
                  <ButtonLink to={trips.data?.[0] ? `/trips/${trips.data[0].id}?new=1` : '/trips/new'} icon={<Upload />}>
                    {trips.data?.[0] ? 'Add media' : 'Create a trip'}
                  </ButtonLink>
                }
              />
            )}
          </>
        )}
      </div>

      {selecting && (
        <div
          role="region"
          aria-label="Selection"
          className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl animate-pop-in items-center gap-1 rounded-2xl bg-charcoal px-3 py-2 text-white shadow-pop lg:bottom-6 lg:left-[calc(264px+1.5rem)]"
        >
          <span className="tabular px-2 text-sm font-semibold" aria-live="polite">
            {selected.size} selected
          </span>
          <button onClick={() => setSelected(new Set(order))} className="hidden h-9 rounded-lg px-2.5 text-xs font-semibold text-stone-300 hover:bg-white/10 hover:text-white sm:block">
            Select all {order.length}
          </button>
          <span className="flex-1" />
          <button onClick={() => void retrySelected()} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold hover:bg-white/10">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Re-analyze
          </button>
          <button onClick={() => void deleteSelected()} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-red-300 hover:bg-white/10">
            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
          </button>
          <button onClick={() => setSelected(new Set())} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10" aria-label="Clear selection (Esc)" title="Clear selection (Esc)">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {open && (
        <MediaDetailModal
          mediaId={open.mediaId}
          initialSegmentId={open.segmentId}
          onClose={() => setOpen(null)}
          nav={{ ids: results ? [...new Set(results.hits.map((h) => h.mediaId))] : order, onChange: (id) => setOpen({ mediaId: id, segmentId: null }) }}
        />
      )}
    </>
  );
}

const isMacKey = () => (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl');
