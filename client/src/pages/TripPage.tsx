import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Circle,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Info,
  Loader2,
  MapPin,
  MoreHorizontal,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '../components/Auth';
import { MediaDetailModal, MediaThumb } from '../components/media';
import { Menu, useConfirm, useToast } from '../components/overlay';
import { Alert, Button, ButtonLink, Card, cn, EmptyState, ErrorNote, IconButton, PageHeader, Pill, ProgressBar, Segmented, SectionHeader, Skeleton, Tabs } from '../components/ui';
import { ApiError, api, googleAuthUrl } from '../lib/api';
import { dateRange, label, plural, timeAgo, ts } from '../lib/format';
import { QrCode } from '../components/qr';
import { useInterval, useLoad } from '../lib/hooks';
import type { MediaItem, MediaSource, ProcessingEvent, Trip, TripStats } from '../lib/types';

const GOOGLE_ERRORS: Record<string, string> = {
  access_denied: 'You cancelled the Google permission screen. No problem: connect whenever you’re ready.',
  photos_permission_not_granted: 'The Google Photos permission box wasn’t ticked, so I can’t open the picker yet. Please connect again and allow access to selected photos.',
  token_exchange_failed: 'Connecting to Google failed. Please try again.',
};

/* ------------------------------------------------------------------ */
/* Add media                                                          */
/* ------------------------------------------------------------------ */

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
    <Card className="flex flex-col">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-50 to-emerald-50 ring-1 ring-inset ring-line">
          <ImageIcon className="h-5 w-5 text-sky-600" aria-hidden />
        </span>
        <div>
          <h3 className="text-[15px] font-semibold text-charcoal">Google Photos</h3>
          <p className="text-xs text-muted">Recommended · up to 2,000 items per selection</p>
        </div>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-muted">
        {albumMessage ?? 'I’ll open Google Photos in a new tab. Open your trip album there and select the photos and videos you want me to look at.'}
      </p>
      <p className="mt-2 flex items-start gap-1.5 text-xs font-medium leading-relaxed text-charcoal">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden />
        You choose specific photos; TripTale never sees the rest of your library.
      </p>
      {trip.albumUrl && (
        <a href={trip.albumUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex w-fit items-center gap-1 text-xs font-semibold text-lavender-700 hover:underline">
          Open your album link <ExternalLink className="h-3 w-3" />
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
          <Alert tone="warning" title="Not configured on this server">
            Needs <code className="text-xs">GOOGLE_CLIENT_ID</code> and <code className="text-xs">GOOGLE_CLIENT_SECRET</code>. You can upload files instead.
          </Alert>
        ) : waiting ? (
          <div className="rounded-xl border border-lavender-200 bg-lavender-50/60 p-4" role="status">
            <p className="flex items-center gap-2 text-sm font-semibold text-charcoal">
              <Loader2 className="h-4 w-4 animate-spin text-lavender-600 motion-reduce:animate-none" aria-hidden /> Finish selecting in Google Photos…
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">Tap “Done” there and I’ll pick up your selection automatically. You can keep this tab open or come back later.</p>
            {pickerUri && (
              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
                <QrCode value={pickerUri} size={132} label="QR code to open the Google Photos picker on your phone" className="hidden sm:block" />
                <div className="text-xs leading-relaxed text-muted">
                  <p className="hidden font-semibold text-charcoal sm:block">Photos on your phone?</p>
                  <p className="hidden sm:block">Scan this with your phone’s camera to choose them there. This page updates when you’re done.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a href={pickerUri} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-lavender-700 hover:bg-lavender-50">
                      Reopen Google Photos <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                    <Button size="sm" variant="ghost" onClick={cancel}>
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : source?.status === 'importing' || source?.status === 'imported' ? (
          <Alert tone="success" title="Got it">
            I’m importing your selection now. Progress is shown at the top.
          </Alert>
        ) : source?.status === 'expired' ? (
          <Alert
            tone="warning"
            title="That selection window closed"
            action={
              <Button size="sm" variant="secondary" icon={<RefreshCw />} onClick={startPicker} loading={busy}>
                Start again
              </Button>
            }
          >
            Google gives each selection a time limit. Nothing was imported; start a new one when you’re ready.
          </Alert>
        ) : null}
        {justConnected && granted && !source && <Alert tone="success">Google Photos connected. Now select your trip’s photos and videos.</Alert>}
      </div>

      <div className="mt-auto pt-5">
        {configured && !waiting && (
          <>
            {granted && !needsConnect ? (
              <Button onClick={startPicker} loading={busy} icon={<ImageIcon />} className="w-full sm:w-auto">
                Select from Google Photos
              </Button>
            ) : (
              <a href={connectHref} className="inline-flex h-10 items-center gap-2 rounded-xl bg-charcoal px-4 text-sm font-semibold text-white shadow-xs hover:bg-ink-soft">
                {me?.google?.status === 'needs_reauth' || needsConnect ? 'Reconnect Google Photos' : 'Choose from Google Photos'}
              </a>
            )}
          </>
        )}
        <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-muted">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" aria-hidden />
          Google asks for permission only when you click, and only for the items you pick. Prefer not to? Upload files instead; it works the same.
        </p>
      </div>
    </Card>
  );
}

function UploadPanel({ tripId, onUploaded }: { tripId: string; onUploaded: () => void }) {
  const toast = useToast();
  const [progress, setProgress] = useState<{ done: number; total: number; pct: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function upload(files: File[]) {
    if (!files.length) return;
    setError(null);
    const batches: File[][] = [];
    for (let i = 0; i < files.length; i += 10) batches.push(files.slice(i, i + 10));
    try {
      for (let b = 0; b < batches.length; b++) {
        setProgress({ done: b * 10, total: files.length, pct: 0 });
        await api.upload(tripId, batches[b], (pct) => setProgress({ done: b * 10, total: files.length, pct }));
        onUploaded();
      }
      toast.success(`${plural(files.length, 'file')} uploaded`, 'I’m processing and analyzing them now.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <Card className="flex flex-col">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-peach-50 ring-1 ring-inset ring-line">
          <Upload className="h-5 w-5 text-peach-600" aria-hidden />
        </span>
        <div>
          <h3 className="text-[15px] font-semibold text-charcoal">Upload files</h3>
          <p className="text-xs text-muted">JPG, PNG, WEBP, AVIF, MP4, MOV, WEBM</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={Boolean(progress)}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void upload(Array.from(e.dataTransfer.files));
        }}
        className={cn(
          'mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors',
          dragging ? 'border-lavender-400 bg-lavender-50' : 'border-line-strong bg-canvas hover:border-stone-400 hover:bg-stone-50'
        )}
      >
        <UploadCloud className={cn('h-8 w-8', dragging ? 'text-lavender-600' : 'text-faint')} aria-hidden />
        <span className="mt-3 text-sm font-semibold text-charcoal">{dragging ? 'Drop to upload' : 'Drag files here or click to browse'}</span>
        <span className="mt-1 text-xs text-muted">Your files stay private to your account.</span>
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/quicktime,video/webm"
        hidden
        onChange={(e) => void upload(Array.from(e.target.files ?? []))}
      />
      {progress && (
        <div className="mt-4 space-y-1.5" aria-live="polite">
          <div className="flex justify-between text-xs text-muted">
            <span>Uploading {plural(progress.total, 'file')}…</span>
            <span className="tabular">{Math.round(((progress.done + (progress.pct / 100) * Math.min(10, progress.total - progress.done)) / progress.total) * 100)}%</span>
          </div>
          <ProgressBar value={progress.done + (progress.pct / 100) * Math.min(10, progress.total - progress.done)} max={progress.total} tone="peach" label="Upload progress" />
        </div>
      )}
      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Pipeline status                                                    */
/* ------------------------------------------------------------------ */

type StepState = 'done' | 'active' | 'todo' | 'error';

function Step({ state, title, detail, last }: { state: StepState; title: string; detail: string; last?: boolean }) {
  return (
    <li className="relative flex flex-1 gap-3 sm:flex-col sm:gap-2">
      {!last && <span className={cn('absolute left-[11px] top-7 h-[calc(100%-12px)] w-px sm:left-7 sm:top-[11px] sm:h-px sm:w-[calc(100%-24px)]', state === 'done' ? 'bg-emerald-300' : 'bg-line')} aria-hidden />}
      <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface">
        {state === 'done' ? (
          <CheckCircle2 className="h-6 w-6 text-emerald-500" aria-hidden />
        ) : state === 'active' ? (
          <Loader2 className="h-5 w-5 animate-spin text-lavender-600" aria-hidden />
        ) : state === 'error' ? (
          <AlertTriangle className="h-5 w-5 text-red-600" aria-hidden />
        ) : (
          <Circle className="h-5 w-5 text-line-strong" aria-hidden />
        )}
      </span>
      <div className="pb-4 sm:pb-0 sm:pr-4">
        <p className={cn('text-sm font-semibold', state === 'todo' ? 'text-muted' : 'text-charcoal')}>
          {title}
          <span className="sr-only"> ({state})</span>
        </p>
        <p className="mt-0.5 text-xs text-muted">{detail}</p>
      </div>
    </li>
  );
}

type Found = { discoveries: Array<{ category: string; count: number }>; recentlyAnalyzed: Array<{ mediaId: string; mediaType: 'photo' | 'video'; filename: string }> };

/** Ideas can start from a partial analysis once there's enough to work with. */
const EARLY_IDEAS_MIN = 5;

function PipelineCard({ trip, stats, importing, onResume, found }: { trip: Trip; stats: TripStats; importing: boolean; onResume: () => void; found: Found | null }) {
  const total = stats.photos + stats.videos + stats.failed;
  const processed = stats.ready + stats.failed;
  const analyzing = stats.analysisPending > 0;
  const working = stats.processing > 0 || analyzing || importing;
  const hasIssues = stats.failed > 0 || stats.analysisFailed > 0;
  const steps: Array<{ title: string; detail: string; state: StepState }> = [
    { title: 'Import', detail: importing ? 'Importing selection…' : total ? plural(total, 'item') : 'Add media to start', state: importing ? 'active' : total ? 'done' : 'todo' },
    {
      title: 'Process',
      detail: total ? `${processed.toLocaleString()} of ${total.toLocaleString()} processed${stats.duplicates ? ` · ${plural(stats.duplicates, 'duplicate')}` : ''}` : 'Thumbnails, previews, scenes',
      state: !total ? 'todo' : stats.failed > 0 && processed === total ? 'error' : stats.processing > 0 ? 'active' : 'done',
    },
    {
      title: 'Analyze',
      detail: stats.ready ? `${stats.analyzed.toLocaleString()} of ${stats.ready.toLocaleString()} watched · ${plural(stats.segments, 'moment')}` : 'Scenes, moments, audio, crops',
      state: !stats.ready ? 'todo' : stats.analysisFailed > 0 && !analyzing ? 'error' : analyzing ? 'active' : 'done',
    },
    { title: 'Ideas', detail: trip.stats.ideas ? plural(trip.stats.ideas, 'idea') : stats.analyzed ? 'Ready to generate' : 'After analysis', state: trip.stats.ideas ? 'done' : 'todo' },
  ];
  const pct = total ? Math.round(((processed + stats.analyzed) / Math.max(1, total + stats.ready)) * 100) : 0;

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-[15px] font-semibold text-charcoal">{working ? 'Going through your footage' : !total ? 'Waiting for media' : hasIssues ? 'Done, with some problems' : 'All caught up'}</h2>
          <p className="mt-0.5 text-xs text-muted">
            {working
              ? `${pct}% · you can leave this page, I’ll keep working`
              : !total
                ? 'Add photos and videos to begin.'
                : hasIssues
                  ? `${plural(stats.failed + stats.analysisFailed, 'item')} couldn’t be processed; everything else is ready.`
                  : 'Every item has been processed and analyzed.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(hasIssues || working) && (
            <Button size="sm" variant="secondary" icon={<RefreshCw />} onClick={onResume}>
              {hasIssues ? 'Retry failed' : 'Resume'}
            </Button>
          )}
          {working && stats.analyzed >= EARLY_IDEAS_MIN && !trip.stats.ideas && (
            <ButtonLink to={`/strategist?trip=${trip.id}`} size="sm" icon={<Sparkles />}>
              Get ideas from the {stats.analyzed} analyzed so far
            </ButtonLink>
          )}
          {!working && stats.analyzed > 0 && (
            <ButtonLink to={`/strategist?trip=${trip.id}`} size="sm" icon={<Sparkles />}>
              {trip.stats.ideas ? 'See ideas' : 'Find content ideas'}
            </ButtonLink>
          )}
        </div>
      </div>
      {working && (
        <div className="px-5 pt-4 sm:px-6">
          <ProgressBar value={pct} max={100} size="sm" label="Overall progress" />
        </div>
      )}
      <ol className="flex flex-col px-5 py-5 sm:flex-row sm:px-6">
        {steps.map((s, i) => (
          <Step key={s.title} {...s} last={i === steps.length - 1} />
        ))}
      </ol>
      {found && found.discoveries.length > 0 && (working || !trip.stats.ideas) && (
        <div className="flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <p className="text-sm text-charcoal" aria-live="polite">
            <span className="font-semibold">Found so far: </span>
            {found.discoveries.map((d, i) => (
              <span key={d.category}>
                {i > 0 && ' · '}
                {d.count} {label(d.category).toLowerCase()}
              </span>
            ))}
          </p>
          {found.recentlyAnalyzed.length > 0 && (
            <ul className="flex -space-x-2 sm:ml-auto" aria-label="Recently analyzed">
              {found.recentlyAnalyzed.slice(0, 6).map((m) => (
                <li key={m.mediaId} className="animate-fade-in">
                  <MediaThumb mediaId={m.mediaId} mediaType={m.mediaType} alt={m.filename} className="h-10 w-10 rounded-lg ring-2 ring-surface" />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {hasIssues && (
        <div className="flex flex-wrap gap-2 border-t border-line bg-red-50/40 px-5 py-3 text-xs sm:px-6">
          {stats.failed > 0 && <Pill tone="red">{stats.failed} failed to process</Pill>}
          {stats.analysisFailed > 0 && <Pill tone="red">{stats.analysisFailed} analysis failed</Pill>}
          <span className="text-muted">Retry, or open an item in Media to see the error.</span>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Overview: timeline                                                 */
/* ------------------------------------------------------------------ */

function TripTimeline({ tripId, refreshKey, onOpen, onAddMedia, onViewMedia, hasMedia }: { tripId: string; refreshKey: number; onOpen: (id: string) => void; onAddMedia: () => void; onViewMedia: () => void; hasMedia: boolean }) {
  const { data, reload } = useLoad(() => api.timeline(tripId), [tripId]);
  useEffect(() => {
    if (refreshKey) void reload(true);
  }, [refreshKey, reload]);
  if (!data) return <Skeleton className="h-64 rounded-2xl" />;
  if (data.days.length === 0)
    return (
      <EmptyState
        icon={<Calendar />}
        title="No timeline yet"
        body={
          hasMedia
            ? 'Your media has no capture times, so I can’t group it into days and stops. Everything is still analyzed and available in Media.'
            : 'Once media with capture times is processed, I group it into days and stops so you can see the trip’s story arc.'
        }
        action={
          hasMedia ? (
            <Button variant="secondary" icon={<ImageIcon />} onClick={onViewMedia}>
              View media
            </Button>
          ) : (
            <Button variant="secondary" icon={<Upload />} onClick={onAddMedia}>
              Add media
            </Button>
          )
        }
      />
    );
  const stops = data.days.reduce((n, d) => n + d.stops.length, 0);
  return (
    <section>
      <SectionHeader title="Day by day" description={`Grouped by capture time: ${plural(data.days.length, 'day')}, ${plural(stops, 'stop')}.`} className="mb-4" />
      <ol className="space-y-3">
        {data.days.map((d) => (
          <li key={d.dayIndex}>
            <Card padding="sm">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold text-charcoal">Day {d.dayIndex + 1}</span>
                <span className="text-xs text-muted">{new Date(`${d.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</span>
                <span className="ml-auto text-xs text-muted">{plural(d.stops.length, 'stop')}</span>
              </div>
              <div className="scroll-thin relative -mx-1 mt-3 flex gap-3 overflow-x-auto px-1 pb-1">
                {d.stops.map((s) => (
                  <button key={s.stopIndex} onClick={() => onOpen(s.coverMediaId)} className="group w-36 shrink-0 text-left sm:w-40" title={s.label}>
                    <MediaThumb mediaId={s.coverMediaId} mediaType="photo" alt={s.label} className="aspect-[4/5] rounded-xl ring-1 ring-line transition group-hover:ring-lavender-300" />
                    <div className="mt-2 truncate text-xs font-semibold capitalize text-charcoal">{s.topCategories.join(' & ') || 'Moments'}</div>
                    <div className="text-[11px] text-muted">
                      {new Date(s.startAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · {s.photos + s.videos} items
                    </div>
                  </button>
                ))}
              </div>
            </Card>
          </li>
        ))}
      </ol>
      {data.undated.length > 0 && <p className="mt-3 text-xs text-muted">{plural(data.undated.length, 'item')} have no capture time and aren’t on the timeline.</p>}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Media grid                                                         */
/* ------------------------------------------------------------------ */

function MediaGrid({ tripId, refreshKey, onAddMedia }: { tripId: string; refreshKey: number; onAddMedia: () => void }) {
  const toast = useToast();
  const [type, setType] = useState<'' | 'photo' | 'video'>('');
  const [limit, setLimit] = useState(60);
  const [open, setOpen] = useState<string | null>(null);
  const { data, reload } = useLoad(() => api.listMedia({ tripId, mediaType: type || undefined, limit }), [tripId, type, limit]);
  useEffect(() => {
    if (refreshKey) void reload(true);
  }, [refreshKey, reload]);

  async function retry(m: MediaItem) {
    await api.retryMedia(m.id);
    toast.info('Retrying', m.filename);
    void reload(true);
  }

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SectionHeader title="Media" description={data ? `${plural(data.total, 'item')}${type ? ` · ${type}s only` : ''}` : 'Loading…'} />
        <Segmented
          label="Filter media"
          value={type}
          onChange={setType}
          items={[
            { key: '', label: 'All' },
            { key: 'photo', label: 'Photos' },
            { key: 'video', label: 'Videos' },
          ]}
        />
      </div>
      {!data ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square rounded-xl" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={<ImageIcon />}
          title="No media yet"
          body="Select media from Google Photos or upload files."
          action={
            <Button icon={<Upload />} onClick={onAddMedia}>
              Add media
            </Button>
          }
        />
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {data.items.map((m) => {
            const busy = m.status === 'pending' || m.status === 'processing' || ['queued', 'analyzing'].includes(m.analysisStatus);
            const failed = m.status === 'failed' || m.analysisStatus === 'failed';
            return (
              <li key={m.id} className="group relative">
                <button
                  onClick={() => m.status === 'ready' && setOpen(m.id)}
                  disabled={m.status !== 'ready'}
                  className="block w-full overflow-hidden rounded-xl ring-1 ring-line transition hover:ring-lavender-300 disabled:cursor-default"
                  aria-label={`Open ${m.filename}`}
                  title={m.analysis?.description ?? m.filename}
                >
                  {m.thumbnailKey ? (
                    <MediaThumb mediaId={m.id} mediaType={m.mediaType} alt={m.filename} className="aspect-square transition duration-300 group-hover:scale-[1.03]" badge={m.mediaType === 'video' ? ts(m.durationSec) : undefined} />
                  ) : (
                    <div className="flex aspect-square items-center justify-center bg-stone-100 text-faint">{m.mediaType === 'video' ? <Film className="h-5 w-5" /> : <ImageIcon className="h-5 w-5" />}</div>
                  )}
                </button>
                {busy && (
                  <span className="absolute right-1.5 top-1.5 rounded-full bg-white/95 p-1 shadow-xs" title={m.status !== 'ready' ? 'Processing' : 'Analyzing'}>
                    <Loader2 className="h-3 w-3 animate-spin text-lavender-600" aria-label={m.status !== 'ready' ? 'Processing' : 'Analyzing'} />
                  </span>
                )}
                {failed && (
                  <button onClick={() => retry(m)} className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-center gap-1 rounded-lg bg-red-600 px-1 py-1 text-[11px] font-semibold text-white shadow-xs" title={m.error ?? ''}>
                    <AlertTriangle className="h-3 w-3" aria-hidden /> Retry
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {data && data.total > data.items.length && (
        <div className="mt-6 text-center">
          <Button variant="secondary" onClick={() => setLimit(limit + 60)}>
            Show more ({data.total - data.items.length} left)
          </Button>
        </div>
      )}
      {open && <MediaDetailModal mediaId={open} onClose={() => setOpen(null)} nav={{ ids: (data?.items ?? []).filter((m) => m.status === 'ready').map((m) => m.id), onChange: setOpen }} />}
    </section>
  );
}

function ActivityList({ events }: { events: ProcessingEvent[] }) {
  if (!events.length) return <EmptyState compact icon={<Info />} title="No activity yet" body="Imports, processing and analysis steps appear here." />;
  return (
    <Card padding="none">
      <ul className="divide-y divide-line">
        {events.map((e) => (
          <li key={e.id} className="flex items-start gap-3 px-5 py-3 text-sm">
            {e.level === 'error' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />
            ) : e.level === 'warn' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden />
            )}
            <span className={cn('flex-1', e.level === 'error' ? 'text-red-700' : e.level === 'warn' ? 'text-amber-800' : 'text-charcoal')}>{e.message}</span>
            <span className="shrink-0 text-xs text-muted">{timeAgo(e.createdAt)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                               */
/* ------------------------------------------------------------------ */

type TabKey = 'overview' | 'media' | 'add' | 'activity';

export function TripPage() {
  const { tripId = '' } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [params] = useSearchParams();
  const { data, error, loading, reload, setData } = useLoad(() => api.getTrip(tripId), [tripId]);
  const [gridKey, setGridKey] = useState(0);
  const [openMedia, setOpenMedia] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  useEffect(() => {
    api.progress(tripId).then(setFound).catch(() => undefined);
  }, [tripId]);
  const importing = Boolean(data?.sources.some((s) => s.status === 'importing'));
  const working = Boolean(data && (data.trip.stats.processing > 0 || data.trip.stats.analysisPending > 0 || importing));

  useInterval(
    async () => {
      const p = await api.progress(tripId).catch(() => null);
      if (!p || !data) return;
      setFound(p);
      setData({ ...data, trip: { ...data.trip, stats: p.stats }, sources: p.sources, events: p.events, latestRun: p.latestRun });
      setGridKey((k) => k + 1);
    },
    3000,
    working
  );

  if (loading && !data)
    return (
      <div role="status" aria-label="Loading trip">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-4 h-8 w-80" />
        <Skeleton className="mt-8 h-40 rounded-2xl" />
        <Skeleton className="mt-6 h-72 rounded-2xl" />
      </div>
    );
  if (error || !data) return <ErrorNote message={error ?? 'Trip not found'} onRetry={() => reload()} />;
  const { trip, events } = data;
  const total = trip.stats.photos + trip.stats.videos;
  const current: TabKey = tab ?? (params.get('new') === '1' || total === 0 ? 'add' : 'overview');

  async function remove() {
    const ok = await confirm({
      title: `Delete “${trip.name}”?`,
      body: 'This removes the trip with all its imported media, analysis and ideas. Your originals in Google Photos are not touched. This can’t be undone.',
      confirmLabel: 'Delete trip',
      danger: true,
    });
    if (!ok) return;
    await api.deleteTrip(trip.id);
    toast.success('Trip deleted');
    navigate('/trips');
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Trips', to: '/trips' }, { label: trip.name }]}
        title={trip.name}
        subtitle={trip.aiSummary ?? (trip.description || undefined)}
        meta={
          <>
            {trip.destination && (
              <Pill>
                <MapPin /> {trip.destination}
              </Pill>
            )}
            {trip.startDate && (
              <Pill>
                <Calendar /> {dateRange(trip.startDate, trip.endDate)}
              </Pill>
            )}
            {working ? (
              <Pill tone="lavender">
                <Loader2 className="animate-spin" /> Analyzing
              </Pill>
            ) : total > 0 && trip.stats.failed + trip.stats.analysisFailed > 0 ? (
              <Pill tone="amber" dot>
                {plural(trip.stats.failed + trip.stats.analysisFailed, 'item')} failed
              </Pill>
            ) : total > 0 ? (
              <Pill tone="green" dot>
                Up to date
              </Pill>
            ) : null}
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon={<Upload />} onClick={() => setTab('add')}>
              Add media
            </Button>
            {trip.stats.analyzed > 0 && (
              <ButtonLink to={`/strategist?trip=${trip.id}`} icon={<Sparkles />}>
                Find content ideas
              </ButtonLink>
            )}
            <Menu
              items={[{ label: 'Delete trip', icon: <Trash2 />, danger: true, onSelect: () => void remove() }]}
              trigger={(p) => (
                <IconButton {...p} label="More actions" variant="secondary">
                  <MoreHorizontal />
                </IconButton>
              )}
            />
          </>
        }
      />

      <PipelineCard
        trip={trip}
        stats={trip.stats}
        importing={importing}
        found={found}
        onResume={async () => {
          const r = await api.resume(trip.id);
          toast.info('Resumed', `${r.queuedProcessing} to process, ${r.queuedAnalysis} to analyze.`);
          void reload(true);
        }}
      />

      <Tabs
        className="mt-8"
        label="Trip sections"
        value={current}
        onChange={setTab}
        items={[
          { key: 'overview', label: 'Overview' },
          { key: 'media', label: 'Media', count: total },
          { key: 'add', label: 'Add media', icon: <Upload /> },
          { key: 'activity', label: 'Activity', count: events.length },
        ]}
      />
      <div className="pt-6" role="tabpanel">
        {current === 'overview' && <TripTimeline tripId={trip.id} refreshKey={gridKey} onOpen={setOpenMedia} onAddMedia={() => setTab('add')} onViewMedia={() => setTab('media')} hasMedia={total > 0} />}
        {current === 'media' && <MediaGrid tripId={trip.id} refreshKey={gridKey} onAddMedia={() => setTab('add')} />}
        {current === 'add' && (
          <div className="grid gap-5 lg:grid-cols-2">
            <GooglePhotosPanel trip={trip} albumMessage={data.albumLink?.message ?? null} onImported={() => void reload(true)} />
            <UploadPanel
              tripId={trip.id}
              onUploaded={() => {
                void reload(true);
                setGridKey((k) => k + 1);
              }}
            />
          </div>
        )}
        {current === 'activity' && <ActivityList events={events} />}
      </div>
      {openMedia && <MediaDetailModal mediaId={openMedia} onClose={() => setOpenMedia(null)} />}
    </>
  );
}
