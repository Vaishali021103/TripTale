import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ExternalLink, Film, Image as ImageIcon, Info, Loader2, RefreshCw, Sparkles, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../components/Auth';
import { MediaDetailModal, MediaThumb } from '../components/media';
import { Button, Card, EmptyState, ErrorNote, PageHeader, Pill, ProgressBar, Spinner } from '../components/ui';
import { ApiError, api, googleAuthUrl } from '../lib/api';
import { dateRange, plural, timeAgo, ts } from '../lib/format';
import { useInterval, useLoad } from '../lib/hooks';
import type { MediaItem, MediaSource, Trip, TripStats } from '../lib/types';

const GOOGLE_ERRORS: Record<string, string> = {
  access_denied: 'You cancelled the Google permission screen. No problem — connect whenever you’re ready.',
  photos_permission_not_granted: 'The Google Photos permission box wasn’t ticked, so I can’t open the picker yet. Please connect again and allow access to selected photos.',
  token_exchange_failed: 'Connecting to Google failed. Please try again.',
};

function GooglePhotosPanel({ trip, albumMessage, onImported }: { trip: Trip; albumMessage: string | null; onImported: () => void }) {
  const { me, refresh } = useAuth();
  const [params, setParams] = useSearchParams();
  const [source, setSource] = useState<MediaSource | null>(null);
  const [pickerUri, setPickerUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsConnect, setNeedsConnect] = useState(false);
  const pollTimer = useRef<number | null>(null);
  const googleError = params.get('google_error');
  const justConnected = params.get('google_connected') === '1';

  useEffect(() => {
    if (justConnected) void refresh();
  }, [justConnected, refresh]);
  useEffect(() => () => void (pollTimer.current && window.clearTimeout(pollTimer.current)), []);

  const configured = me?.auth.google;
  const granted = me?.google?.photosGranted;
  const connectHref = googleAuthUrl('photos', `/trips/${trip.id}`);

  async function poll(src: MediaSource, interval: number) {
    try {
      const r = await api.pollPicker(trip.id, src.id);
      setSource(r.source);
      if (r.done) {
        setPickerUri(null);
        onImported();
        return;
      }
      pollTimer.current = window.setTimeout(() => void poll(src, r.pollIntervalMs ?? interval), Math.max(2000, r.pollIntervalMs ?? interval));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function startPicker() {
    setError(null);
    setBusy(true);
    // Open the tab synchronously so popup blockers allow it, then point it at the picker
    const tab = window.open('about:blank', '_blank');
    try {
      const r = await api.startPicker(trip.id);
      setSource(r.source);
      setPickerUri(r.pickerUri);
      if (tab) tab.location.href = r.pickerUri;
      void poll(r.source, r.source.pollIntervalMs ?? 5000);
    } catch (e) {
      tab?.close();
      if (e instanceof ApiError && e.code === 'GOOGLE_REAUTH_REQUIRED') setNeedsConnect(true);
      else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (pollTimer.current) window.clearTimeout(pollTimer.current);
    if (source) await api.cancelPicker(trip.id, source.id).catch(() => undefined);
    setSource(null);
    setPickerUri(null);
  }

  const waiting = source?.status === 'awaiting_selection';

  return (
    <Card>
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lavender-50">
          <ImageIcon className="h-5 w-5 text-lavender-600" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Connect your Google Photos album</h2>
          {albumMessage ? (
            <p className="mt-1 text-sm text-muted">{albumMessage}</p>
          ) : (
            <p className="mt-1 text-sm text-muted">
              I’ll open Google Photos in a new tab. Open your trip album there and select the photos and videos you want me to look at (up to 2,000 per selection).
            </p>
          )}
          {trip.albumUrl && (
            <a href={trip.albumUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-lavender-600">
              Your album link <ExternalLink className="h-3 w-3" />
            </a>
          )}

          <div className="mt-4 space-y-3">
            {googleError && (
              <ErrorNote
                message={GOOGLE_ERRORS[googleError] ?? `Google returned: ${googleError}`}
                onRetry={() => {
                  params.delete('google_error');
                  setParams(params, { replace: true });
                }}
              />
            )}
            {error && <ErrorNote message={error} />}
            {!configured ? (
              <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
                Google Photos isn’t configured on this server yet (needs <code>GOOGLE_CLIENT_ID</code>/<code>GOOGLE_CLIENT_SECRET</code>). You can upload files directly below.
              </p>
            ) : waiting ? (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-lavender-50 p-3 text-sm">
                <Loader2 className="h-4 w-4 animate-spin text-lavender-600" />
                <span className="flex-1">Waiting for your selection in Google Photos… Click “Done” there when you’re finished.</span>
                {pickerUri && (
                  <a href={pickerUri} target="_blank" rel="noreferrer" className="font-semibold text-lavender-600">
                    Reopen picker
                  </a>
                )}
                <button onClick={cancel} className="text-muted underline">
                  Cancel
                </button>
              </div>
            ) : source?.status === 'importing' || source?.status === 'imported' ? (
              <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900">
                <CheckCircle2 className="h-4 w-4" /> Got it! I’m importing your selection now — progress is below.
              </p>
            ) : source?.status === 'expired' ? (
              <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">{source.error ?? 'That selection expired.'} Start a new one below.</p>
            ) : null}

            {configured && !waiting && (
              <div className="flex flex-wrap gap-2">
                {granted && !needsConnect ? (
                  <Button onClick={startPicker} loading={busy} icon={<ImageIcon className="h-4 w-4" />}>
                    Select from Google Photos
                  </Button>
                ) : (
                  <a href={connectHref} className="inline-flex items-center gap-2 rounded-full bg-charcoal px-4 py-2 text-sm font-semibold text-canvas">
                    {me?.google?.status === 'needs_reauth' || needsConnect ? 'Reconnect Google Photos' : 'Connect Google Photos'}
                  </a>
                )}
              </div>
            )}
            {justConnected && granted && !source && <p className="text-sm text-emerald-800">Google Photos connected. Now select your trip’s photos and videos.</p>}
            <p className="flex items-start gap-1.5 text-xs text-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Why not just the link? Since March 2025 Google no longer lets apps read albums from a share link. The Google Photos Picker is the official way, and I only ever see what you select.
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}

function UploadPanel({ tripId, onUploaded }: { tripId: string; onUploaded: () => void }) {
  const [progress, setProgress] = useState<{ done: number; total: number; pct: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function upload(files: File[]) {
    setError(null);
    const batches: File[][] = [];
    for (let i = 0; i < files.length; i += 10) batches.push(files.slice(i, i + 10));
    try {
      for (let b = 0; b < batches.length; b++) {
        setProgress({ done: b * 10, total: files.length, pct: 0 });
        await api.upload(tripId, batches[b], (pct) => setProgress({ done: b * 10, total: files.length, pct }));
        onUploaded();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div
      className="rounded-3xl border border-dashed border-stone-300 bg-surface/60 p-5"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void upload(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Upload className="h-5 w-5 text-muted" />
        <div className="min-w-0 flex-1 text-sm">
          <span className="font-medium">Or upload files directly</span>
          <span className="text-muted"> — JPG, PNG, WEBP, MP4, MOV, WEBM. Drag & drop works too.</span>
        </div>
        <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/quicktime,video/webm" hidden onChange={(e) => void upload(Array.from(e.target.files ?? []))} />
        <Button variant="secondary" onClick={() => input.current?.click()} disabled={Boolean(progress)}>
          Choose files
        </Button>
      </div>
      {progress && (
        <div className="mt-3 space-y-1 text-xs text-muted">
          <ProgressBar value={progress.done + (progress.pct / 100) * Math.min(10, progress.total - progress.done)} max={progress.total} tone="peach" />
          Uploading {progress.total} files…
        </div>
      )}
      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}
    </div>
  );
}

function ProgressPanel({ trip, stats, onResume }: { trip: Trip; stats: TripStats; onResume: () => void }) {
  const total = stats.photos + stats.videos + stats.failed;
  const processed = stats.ready + stats.failed;
  const analyzable = stats.ready;
  const working = stats.processing > 0 || stats.analysisPending > 0;
  if (total === 0) return null;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          {working ? <Loader2 className="h-4 w-4 animate-spin text-lavender-600" /> : <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          {working ? 'Going through your footage…' : 'All caught up'}
        </h2>
        {(stats.failed > 0 || stats.analysisFailed > 0 || working) && (
          <Button variant="ghost" icon={<RefreshCw className="h-4 w-4" />} onClick={onResume}>
            Resume / retry
          </Button>
        )}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>Imported & processed</span>
            <span>
              {processed}/{total}
            </span>
          </div>
          <ProgressBar value={processed} max={total} tone="peach" />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>Watched & analyzed</span>
            <span>
              {stats.analyzed}/{analyzable}
            </span>
          </div>
          <ProgressBar value={stats.analyzed} max={Math.max(analyzable, 1)} />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <Pill>{plural(stats.photos, 'photo')}</Pill>
        <Pill>{plural(stats.videos, 'video')}</Pill>
        <Pill tone="lavender">{plural(stats.segments, 'video moment')}</Pill>
        {stats.duplicates > 0 && <Pill>{plural(stats.duplicates, 'duplicate')} skipped</Pill>}
        {stats.failed > 0 && <Pill tone="red">{stats.failed} failed</Pill>}
        {stats.analysisFailed > 0 && <Pill tone="red">{stats.analysisFailed} analysis failed</Pill>}
      </div>
      {working && <p className="mt-3 text-xs text-muted">You can leave this page — I’ll keep working in the background.</p>}
      {!working && stats.analyzed > 0 && (
        <Link to={`/strategist?trip=${trip.id}`} className="mt-4 inline-flex items-center gap-2 rounded-full bg-charcoal px-5 py-2.5 text-sm font-semibold text-canvas">
          <Sparkles className="h-4 w-4" /> See what I found
        </Link>
      )}
    </Card>
  );
}

/** Days and stops reconstructed from capture times: the trip's story arc. */
function TripTimeline({ tripId, refreshKey, onOpen }: { tripId: string; refreshKey: number; onOpen: (id: string) => void }) {
  const { data, reload } = useLoad(() => api.timeline(tripId), [tripId]);
  useEffect(() => {
    if (refreshKey) void reload(true);
  }, [refreshKey, reload]);
  if (!data || data.days.length === 0) return null;
  return (
    <section>
      <h2 className="mb-1 text-lg font-semibold">Your trip, day by day</h2>
      <p className="mb-4 text-sm text-muted">
        Grouped by when each photo and video was taken: {data.days.length} day{data.days.length === 1 ? '' : 's'},{' '}
        {data.days.reduce((n, d) => n + d.stops.length, 0)} stops.
      </p>
      <div className="space-y-4">
        {data.days.map((d) => (
          <div key={d.dayIndex} className="rounded-3xl border border-stone-200 bg-surface p-4">
            <div className="text-sm font-semibold">
              Day {d.dayIndex + 1} <span className="font-normal text-muted">· {new Date(`${d.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
            </div>
            <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
              {d.stops.map((s) => (
                <button key={s.stopIndex} onClick={() => onOpen(s.coverMediaId)} className="w-40 shrink-0 text-left" title={s.label}>
                  <MediaThumb mediaId={s.coverMediaId} mediaType="photo" alt={s.label} className="aspect-[4/5] rounded-2xl" />
                  <div className="mt-1.5 truncate text-xs font-medium">{s.topCategories.join(' & ') || 'moments'}</div>
                  <div className="text-[11px] text-muted">
                    {new Date(s.startAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · {s.photos} photos · {s.videos} videos
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {data.undated.length > 0 && <p className="mt-2 text-xs text-muted">{data.undated.length} items have no capture time and aren’t on the timeline.</p>}
    </section>
  );
}

function MediaGrid({ tripId, refreshKey }: { tripId: string; refreshKey: number }) {
  const [type, setType] = useState<'' | 'photo' | 'video'>('');
  const [limit, setLimit] = useState(60);
  const [open, setOpen] = useState<string | null>(null);
  const { data, reload } = useLoad(() => api.listMedia({ tripId, mediaType: type || undefined, limit }), [tripId, type, limit]);
  useEffect(() => {
    if (refreshKey) void reload(true);
  }, [refreshKey, reload]);

  async function retry(m: MediaItem) {
    await api.retryMedia(m.id);
    void reload(true);
  }

  if (!data) return <Spinner />;
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Media ({data.total})</h2>
        <div className="flex gap-1 rounded-full border border-stone-200 bg-surface p-1 text-sm">
          {(['', 'photo', 'video'] as const).map((t) => (
            <button key={t} onClick={() => setType(t)} className={`rounded-full px-3 py-1 ${type === t ? 'bg-charcoal text-canvas' : 'text-muted'}`}>
              {t === '' ? 'All' : t === 'photo' ? 'Photos' : 'Videos'}
            </button>
          ))}
        </div>
      </div>
      {data.items.length === 0 ? (
        <EmptyState icon={<ImageIcon className="h-6 w-6" />} title="No media yet" body="Select media from Google Photos or upload files above." />
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {data.items.map((m) => (
            <div key={m.id} className="group relative">
              <button onClick={() => m.status === 'ready' && setOpen(m.id)} className="block w-full overflow-hidden rounded-xl" title={m.analysis?.description ?? m.filename}>
                {m.thumbnailKey ? (
                  <MediaThumb mediaId={m.id} mediaType={m.mediaType} alt={m.filename} className="aspect-square transition group-hover:opacity-90" badge={m.mediaType === 'video' ? ts(m.durationSec) : undefined} />
                ) : (
                  <div className="flex aspect-square items-center justify-center bg-stone-100 text-stone-400">
                    {m.mediaType === 'video' ? <Film className="h-5 w-5" /> : <ImageIcon className="h-5 w-5" />}
                  </div>
                )}
              </button>
              {(m.status === 'pending' || m.status === 'processing' || ['queued', 'analyzing'].includes(m.analysisStatus)) && (
                <span className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1" title={m.status !== 'ready' ? 'Processing' : 'Analyzing'}>
                  <Loader2 className="h-3 w-3 animate-spin text-lavender-600" />
                </span>
              )}
              {(m.status === 'failed' || m.analysisStatus === 'failed') && (
                <button onClick={() => retry(m)} className="absolute inset-x-1 bottom-1 flex items-center justify-center gap-1 rounded-lg bg-red-600/90 px-1 py-0.5 text-[10px] font-semibold text-white" title={m.error ?? ''}>
                  <AlertTriangle className="h-3 w-3" /> Retry
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {data.total > data.items.length && (
        <div className="mt-4 text-center">
          <Button variant="secondary" onClick={() => setLimit(limit + 60)}>
            Show more
          </Button>
        </div>
      )}
      {open && <MediaDetailModal mediaId={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

export function TripPage() {
  const { tripId = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, loading, reload, setData } = useLoad(() => api.getTrip(tripId), [tripId]);
  const [gridKey, setGridKey] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [openMedia, setOpenMedia] = useState<string | null>(null);
  const working = Boolean(data && (data.trip.stats.processing > 0 || data.trip.stats.analysisPending > 0 || data.sources.some((s) => s.status === 'importing')));

  useInterval(
    async () => {
      const p = await api.progress(tripId).catch(() => null);
      if (!p || !data) return;
      setData({ ...data, trip: { ...data.trip, stats: p.stats }, sources: p.sources, events: p.events, latestRun: p.latestRun });
      setGridKey((k) => k + 1);
    },
    3000,
    working
  );

  if (loading && !data) return <Spinner />;
  if (error || !data) return <ErrorNote message={error ?? 'Trip not found'} onRetry={() => reload()} />;
  const { trip, events } = data;

  async function remove() {
    if (!window.confirm(`Delete "${trip.name}" and all its imported media, analysis and ideas? This cannot be undone.`)) return;
    setDeleting(true);
    await api.deleteTrip(trip.id);
    navigate('/trips');
  }

  return (
    <>
      <PageHeader
        eyebrow={[trip.destination, dateRange(trip.startDate, trip.endDate)].filter(Boolean).join(' · ') || 'Trip'}
        title={trip.name}
        subtitle={trip.aiSummary ?? trip.description ?? undefined}
        actions={
          <>
            {trip.stats.analyzed > 0 && (
              <Link to={`/strategist?trip=${trip.id}`} className="inline-flex items-center gap-2 rounded-full bg-charcoal px-4 py-2 text-sm font-semibold text-canvas">
                <Sparkles className="h-4 w-4" /> Strategist
              </Link>
            )}
            <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={remove} loading={deleting}>
              Delete
            </Button>
          </>
        }
      />
      <div className="space-y-6">
        <GooglePhotosPanel
          trip={trip}
          albumMessage={data.albumLink?.message ?? null}
          onImported={() => {
            void reload(true);
          }}
        />
        <UploadPanel
          tripId={trip.id}
          onUploaded={() => {
            void reload(true);
            setGridKey((k) => k + 1);
          }}
        />
        <ProgressPanel
          trip={trip}
          stats={trip.stats}
          onResume={async () => {
            await api.resume(trip.id);
            void reload(true);
          }}
        />
        {events.length > 0 && (
          <details className="rounded-2xl border border-stone-200 bg-surface p-4 text-sm">
            <summary className="cursor-pointer font-medium">Recent activity</summary>
            <ul className="mt-3 space-y-1.5">
              {events.map((e) => (
                <li key={e.id} className={e.level === 'error' ? 'text-red-700' : e.level === 'warn' ? 'text-amber-800' : ''}>
                  {e.message} <span className="text-xs text-muted">· {timeAgo(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        <TripTimeline tripId={trip.id} refreshKey={gridKey} onOpen={setOpenMedia} />
        <MediaGrid tripId={trip.id} refreshKey={gridKey} />
      </div>
      {openMedia && <MediaDetailModal mediaId={openMedia} onClose={() => setOpenMedia(null)} />}
    </>
  );
}
