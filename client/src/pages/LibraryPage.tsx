import { useEffect, useState, type FormEvent } from 'react';
import { Film, Image as ImageIcon, Search, SlidersHorizontal } from 'lucide-react';
import { CropBadge, HookBadge } from '../components/instagram';
import { MediaDetailModal, MediaThumb } from '../components/media';
import { Card, EmptyState, ErrorNote, MockBadge, PageHeader, Pill, Spinner, inputClass } from '../components/ui';
import { api } from '../lib/api';
import { range, ts } from '../lib/format';
import { useLoad } from '../lib/hooks';
import type { SearchHit } from '../lib/types';

const EXAMPLES = [
  'beautiful mountain videos',
  'clips from my train journey',
  'cinematic sunset photographs',
  'walking through European streets',
  'best opening shots for a travel reel',
];

const CATEGORIES = ['landscape', 'mountain', 'beach', 'water', 'city', 'street', 'architecture', 'food', 'cafe', 'people', 'transport', 'nature', 'nightlife', 'culture', 'adventure', 'accommodation', 'other'];

export function LibraryPage() {
  const trips = useLoad(() => api.listTrips(), []);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({ tripId: '', mediaType: '', category: '', visualQuality: '', contentPotential: '', destination: '', from: '', to: '' });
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
  // Re-run the current search when an Instagram filter is toggled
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
      <PageHeader eyebrow="Media Library" title="Search your memories" subtitle="Ask in plain words. I search everything I’ve already watched — nothing is re-analyzed." />
      <form onSubmit={submit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className={`${inputClass} rounded-full py-3 pl-11`} placeholder="Find all beautiful mountain videos…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button type="button" onClick={() => setShowFilters((v) => !v)} className="rounded-full border border-stone-200 bg-surface px-4" aria-label="Filters">
          <SlidersHorizontal className="h-4 w-4" />
        </button>
        <button type="submit" className="rounded-full bg-charcoal px-6 text-sm font-semibold text-canvas">
          Search
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            onClick={() => {
              setQ(ex);
              void run(ex);
            }}
            className="rounded-full border border-stone-200 bg-surface px-3 py-1 text-xs text-muted hover:border-lavender-200 hover:text-lavender-600"
          >
            {ex}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <span className="py-1 text-muted">Instagram:</span>
        {[
          { on: strongHooks, set: setStrongHooks, label: 'Strong hooks only', tip: 'Moments rated 75+ for stopping the scroll' },
          { on: verticalSafe, set: setVerticalSafe, label: '9:16-safe only', tip: 'The main subject survives a vertical Reels/Stories crop' },
        ].map((t) => (
          <button
            key={t.label}
            title={t.tip}
            onClick={() => t.set(!t.on)}
            className={`rounded-full border px-3 py-1 ${t.on ? 'border-lavender-500 bg-lavender-50 text-lavender-600' : 'border-stone-200 bg-surface text-muted'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {showFilters && (
        <Card className="mt-4 grid gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4">
          <select className={inputClass} value={filters.tripId} onChange={setF('tripId')} aria-label="Trip">
            <option value="">All trips</option>
            {trips.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select className={inputClass} value={filters.mediaType} onChange={setF('mediaType')} aria-label="Media type">
            <option value="">Photos & videos</option>
            <option value="photo">Photos</option>
            <option value="video">Videos</option>
          </select>
          <select className={inputClass} value={filters.category} onChange={setF('category')} aria-label="Category">
            <option value="">Any category</option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select className={inputClass} value={filters.visualQuality} onChange={setF('visualQuality')} aria-label="Visual quality">
            <option value="">Any quality</option>
            <option value="high">High quality</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <input className={inputClass} placeholder="Content potential (e.g. POV)" value={filters.contentPotential} onChange={setF('contentPotential')} />
          <input className={inputClass} placeholder="Destination" value={filters.destination} onChange={setF('destination')} />
          <input type="date" className={inputClass} value={filters.from} onChange={setF('from')} aria-label="From date" />
          <input type="date" className={inputClass} value={filters.to} onChange={setF('to')} aria-label="To date" />
        </Card>
      )}

      <div className="mt-8">
        {error && <ErrorNote message={error} />}
        {searching && <Spinner label="Searching your footage…" />}
        {!searching && results && (
          <>
            <p className="mb-4 text-sm text-muted">
              {results.hits.length ? `${results.hits.length} matches for “${results.query}”` : `Nothing matched “${results.query}”.`}
              {!results.semantic && ' (keyword search only — semantic search is unavailable right now)'}
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {results.hits.map((h) => (
                <button key={`${h.mediaId}-${h.segmentId}`} onClick={() => setOpen({ mediaId: h.mediaId, segmentId: h.segmentId })} className="overflow-hidden rounded-2xl border border-stone-200 bg-surface text-left shadow-soft hover:shadow-card">
                  <MediaThumb mediaId={h.mediaId} mediaType={h.mediaType} alt={h.filename} className="aspect-video" badge={h.startSec !== null ? range(h.startSec, h.endSec) : h.mediaType === 'video' ? ts(h.durationSec) : undefined} />
                  <div className="p-3">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-medium">{h.filename}</span>
                      <MockBadge isMock={h.isMock} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm">{h.description}</p>
                    {(h.hookStrength !== null || h.crop9x16 !== null) && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        <HookBadge score={h.hookStrength} />
                        <CropBadge target="9:16" score={h.crop9x16} />
                      </div>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1">
                      <Pill>{h.category}</Pill>
                      {h.kind === 'segment' && <Pill tone="lavender">moment</Pill>}
                      <span className="text-[11px] text-muted">matched by {h.matchedBy.join(' + ')} · {h.tripName}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
        {!searching && !results && (
          <>
            <h2 className="mb-3 text-sm font-semibold text-muted">Browse {browse.data ? `(${browse.data.total})` : ''}</h2>
            {browse.loading && !browse.data ? (
              <Spinner />
            ) : browse.data?.items.length ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
                {browse.data.items.map((m) => (
                  <button key={m.id} onClick={() => setOpen({ mediaId: m.id, segmentId: null })} className="overflow-hidden rounded-xl" title={m.analysis?.description ?? m.filename}>
                    <MediaThumb mediaId={m.id} mediaType={m.mediaType} alt={m.filename} className="aspect-square" badge={m.mediaType === 'video' ? ts(m.durationSec) : undefined} />
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState icon={emptyIcon(filters.mediaType)} title="Nothing here yet" body="Import media into a trip and I’ll analyze it so you can search it here." />
            )}
          </>
        )}
      </div>
      {open && <MediaDetailModal mediaId={open.mediaId} initialSegmentId={open.segmentId} onClose={() => setOpen(null)} />}
    </>
  );
}

const emptyIcon = (t: string) => (t === 'video' ? <Film className="h-6 w-6" /> : <ImageIcon className="h-6 w-6" />);
