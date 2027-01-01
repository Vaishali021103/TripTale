import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Film, ImageOff, MapPin, Mic, Pause, Play, RotateCcw } from 'lucide-react';
import { api, mediaUrl } from '../lib/api';
import { range, ts } from '../lib/format';
import type { MediaItem, VideoSegment } from '../lib/types';
import { CropBadge, EnergyBadge, HookBadge, InstagramPanel } from './instagram';
import { Dialog } from './overlay';
import { cn, MockBadge, Pill, Skeleton } from './ui';

export function MediaThumb({
  mediaId,
  mediaType,
  alt,
  className = '',
  badge,
  eager = false,
}: {
  mediaId: string;
  mediaType: 'photo' | 'video';
  alt: string;
  className?: string;
  badge?: string;
  /** Above-the-fold images (the page's likely largest paint) load right away with high priority */
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative overflow-hidden bg-stone-100 ${className}`}>
      {failed ? (
        <div className="flex h-full w-full items-center justify-center text-stone-400">
          <ImageOff className="h-6 w-6" />
        </div>
      ) : (
        <img src={mediaUrl.thumbnail(mediaId)} alt={alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} onError={() => setFailed(true)} className="h-full w-full object-cover" />
      )}
      {mediaType === 'video' && (
        <span className="absolute bottom-1.5 left-1.5 inline-flex max-w-[calc(100%-12px)] items-center gap-1 overflow-hidden whitespace-nowrap rounded-md bg-charcoal/80 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
          <Film className="h-3 w-3 shrink-0" aria-hidden />
          {badge}
        </span>
      )}
      {mediaType === 'photo' && badge && (
        <span className="absolute bottom-1.5 left-1.5 max-w-[calc(100%-12px)] truncate rounded-md bg-charcoal/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">{badge}</span>
      )}
    </div>
  );
}

/**
 * Plays exactly [start, end] of a video preview: seeks to the in-point and stops (or loops) at the out-point,
 * so the user sees precisely the moment that was recommended.
 */
export function ClipPlayer({ mediaId, start, end, autoPlay = false, className = '' }: { mediaId: string; start: number | null; end: number | null; autoPlay?: boolean; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(start ?? 0);
  const s = start ?? 0;

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const onMeta = () => {
      v.currentTime = s;
      if (autoPlay) void v.play().catch(() => undefined);
    };
    const onTime = () => {
      setNow(v.currentTime);
      if (end !== null && v.currentTime >= end) {
        v.pause();
        v.currentTime = s;
      }
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    v.addEventListener('loadedmetadata', onMeta);
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    if (v.readyState >= 1) onMeta();
    return () => {
      v.removeEventListener('loadedmetadata', onMeta);
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
    };
  }, [s, end, autoPlay, mediaId]);

  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (v.paused) {
      if (end !== null && (v.currentTime < s || v.currentTime >= end)) v.currentTime = s;
      void v.play();
    } else v.pause();
  }

  return (
    <div className={`overflow-hidden rounded-2xl bg-charcoal ${className}`}>
      <video ref={ref} src={mediaUrl.preview(mediaId)} preload="metadata" playsInline className="aspect-video w-full bg-black object-contain" onClick={toggle} />
      <div className="flex items-center gap-3 px-3 py-2 text-xs text-stone-300">
        <button onClick={toggle} className="rounded-full bg-white/10 p-1.5 text-white hover:bg-white/20" aria-label={playing ? 'Pause clip' : 'Play clip'}>
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
        <button
          onClick={() => {
            if (ref.current) ref.current.currentTime = s;
          }}
          className="rounded-full p-1.5 hover:bg-white/10"
          aria-label="Restart clip"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <span className="font-mono">{ts(now)}</span>
        {end !== null && <span className="ml-auto font-mono text-stone-400">clip {range(s, end)}</span>}
      </div>
    </div>
  );
}

function SegmentRow({ seg, active, onPlay }: { seg: VideoSegment; active: boolean; onPlay: () => void }) {
  return (
    <button
      onClick={onPlay}
      aria-pressed={active}
      className={`w-full rounded-xl border p-3 text-left transition ${active ? 'border-lavender-400 bg-lavender-50 ring-2 ring-lavender-100' : 'border-line bg-surface hover:border-line-strong'}`}
    >
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-md bg-charcoal px-1.5 py-0.5 font-mono text-[11px] text-white">
          <Play className="h-2.5 w-2.5" aria-hidden />
          {range(seg.startSec, seg.endSec)}
        </span>
        <span className="text-xs text-muted">quality {seg.qualityScore}</span>
        {seg.cameraMovement && <span className="text-xs text-muted">· {seg.cameraMovement}</span>}
        <EnergyBadge energy={seg.energy} />
      </div>
      <p className="mt-1.5 text-sm text-charcoal">{seg.description}</p>
      {(seg.hookStrength !== null || seg.crop9x16 !== null || seg.loopable) && (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <HookBadge score={seg.hookStrength} />
          <CropBadge target="9:16" score={seg.crop9x16} />
          <EnergyBadge energy={null} loopable={seg.loopable} />
        </div>
      )}
      {seg.potential.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {seg.potential.map((p) => (
            <Pill key={p} tone="lavender">
              {p}
            </Pill>
          ))}
        </div>
      )}
    </button>
  );
}

/** Explains why there's nothing to play: still processing, or removed by the 30-day Google Photos policy. */
export function PreviewUnavailable({ media }: { media: Pick<MediaItem, 'status' | 'previewsExpiredAt' | 'provider'> }) {
  if (media.previewsExpiredAt) {
    return (
      <div className="rounded-xl border border-dashed border-line-strong bg-canvas p-6 text-center text-sm text-muted">
        <p className="font-medium text-charcoal">Preview removed after 30 days</p>
        <p className="mt-1">
          To respect Google Photos’ data rules, I only keep previews for 30 days. Everything I learned about this moment is still here.
          Re-select it with “Select from Google Photos” on the trip page to preview it again (no extra AI cost).
        </p>
      </div>
    );
  }
  return <div className="rounded-xl bg-sunken p-10 text-center text-sm text-muted">Preview not ready yet ({media.status}).</div>;
}

/** Full view of one media item: preview, every detected segment, and the analysis (detected vs assumed). */
/** Desktop filmstrip of the neighbours being browsed (hidden thumbnails slow people down in galleries). */
function Filmstrip({ ids, current, onPick }: { ids: string[]; current: number; onPick: (id: string) => void }) {
  const start = Math.max(0, Math.min(current - 5, ids.length - 11));
  const shown = ids.slice(start, start + 11);
  return (
    <ol className="-mt-1 mb-4 hidden justify-center gap-1.5 md:flex" aria-label="Nearby items">
      {shown.map((id, i) => {
        const n = start + i;
        const on = n === current;
        return (
          <li key={id}>
            <button
              onClick={() => onPick(id)}
              aria-current={on}
              aria-label={`Item ${n + 1} of ${ids.length}`}
              className={cn('block overflow-hidden rounded-md transition', on ? 'ring-2 ring-lavender-500 ring-offset-1' : 'opacity-60 hover:opacity-100')}
            >
              <img src={mediaUrl.thumbnail(id)} alt="" loading="lazy" className="h-11 w-11 object-cover" />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function MediaDetailModal({
  mediaId,
  initialSegmentId,
  onClose,
  nav,
}: {
  mediaId: string;
  initialSegmentId?: string | null;
  onClose: () => void;
  /** Lightbox navigation (photo-library pattern): the ordered ids being browsed, and how to open another. */
  nav?: { ids: string[]; onChange: (id: string) => void };
}) {
  const [media, setMedia] = useState<MediaItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(initialSegmentId ?? null);
  const index = nav ? nav.ids.indexOf(mediaId) : -1;
  const prevId = nav && index > 0 ? nav.ids[index - 1] : null;
  const nextId = nav && index >= 0 && index < nav.ids.length - 1 ? nav.ids[index + 1] : null;

  useEffect(() => {
    setMedia(null);
    setError(null);
    setActive(initialSegmentId ?? null);
    api.getMedia(mediaId).then(setMedia).catch((e: Error) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaId]);
  useEffect(() => {
    if (!nav) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, video')) return;
      if (e.key === 'ArrowLeft' && prevId) nav.onChange(prevId);
      if (e.key === 'ArrowRight' && nextId) nav.onChange(nextId);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav, prevId, nextId]);
  const seg = media?.segments?.find((s) => s.id === active) ?? null;
  const a = media?.analysis;
  const meta = media
    ? [
        media.mediaType === 'video' ? `Video · ${ts(media.durationSec)}` : 'Photo',
        media.width ? `${media.width}×${media.height}` : null,
        media.capturedAt ? new Date(media.capturedAt).toLocaleString() : null,
        media.provider === 'google_photos' ? 'from Google Photos' : 'uploaded',
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  return (
    <Dialog open onClose={onClose} size="xl" title={<span className="block truncate">{media?.filename ?? 'Loading…'}</span>} description={meta}>
      <div>
        {nav && nav.ids.length > 1 && (
          <div className="-mt-1 mb-4 flex items-center justify-between gap-3">
            <button
              onClick={() => prevId && nav.onChange(prevId)}
              disabled={!prevId}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-muted hover:bg-stone-100 hover:text-charcoal disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden /> Previous
            </button>
            <span className="tabular text-xs text-muted" aria-live="polite">
              {index + 1} of {nav.ids.length} · use ← → to browse
            </span>
            <button
              onClick={() => nextId && nav.onChange(nextId)}
              disabled={!nextId}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-muted hover:bg-stone-100 hover:text-charcoal disabled:opacity-40"
            >
              Next <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
        {nav && nav.ids.length > 1 && <Filmstrip ids={nav.ids} current={index} onPick={nav.onChange} />}
        {error && <p className="text-sm text-red-700">{error}</p>}
        {!media && !error && (
          <div className="grid gap-6 lg:grid-cols-5" role="status" aria-label="Loading media">
            <Skeleton className="aspect-video rounded-xl lg:col-span-3" />
            <div className="space-y-3 lg:col-span-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          </div>
        )}
        {media && (
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="space-y-4 lg:col-span-3">
              {media.mediaType === 'video' && media.previewKey ? (
                <ClipPlayer key={active ?? 'whole'} mediaId={media.id} start={seg?.startSec ?? null} end={seg?.endSec ?? null} autoPlay={Boolean(seg)} />
              ) : media.previewKey ? (
                <img src={mediaUrl.preview(media.id)} alt={a?.description ?? media.filename} className="max-h-[60vh] w-full rounded-xl bg-sunken object-contain" />
              ) : (
                <PreviewUnavailable media={media} />
              )}
              {media.segments && media.segments.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold">Moments I found in this video</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {media.segments.map((s) => (
                      <SegmentRow key={s.id} seg={s} active={s.id === active} onPlay={() => setActive(s.id)} />
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="space-y-4 lg:col-span-2">
              {!a ? (
                <p className="rounded-xl bg-sunken p-4 text-sm text-muted">
                  {media.analysisStatus === 'failed' ? `Analysis failed: ${media.error}` : `Analysis ${media.analysisStatus}…`}
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    <MockBadge isMock={a.isMock} />
                    <Pill>{a.category}</Pill>
                    <Pill tone={a.visualQuality === 'high' ? 'green' : a.visualQuality === 'medium' ? 'amber' : 'stone'}>{a.visualQuality} quality</Pill>
                    <Pill tone="lavender">aesthetic {a.aestheticScore}</Pill>
                    {a.openingShotScore >= 70 && <Pill tone="peach">great opener</Pill>}
                  </div>
                  <p className="text-sm leading-relaxed text-charcoal">{a.description}</p>
                  <InstagramPanel a={a} />
                  <div className="rounded-xl border border-line bg-surface p-3.5 text-sm">
                    <div className="flex items-center gap-1.5 font-medium">
                      <MapPin className="h-4 w-4 text-lavender-600" /> Location
                    </div>
                    {a.locationBasis === 'none' || !a.locationName ? (
                      <p className="mt-1 text-muted">Couldn't be identified from the media.</p>
                    ) : (
                      <p className="mt-1">
                        {a.locationName}{' '}
                        <span className="text-xs text-muted">
                          {a.locationBasis === 'visible_evidence'
                            ? `· detected from ${a.data.location?.evidence ?? 'visible landmarks'} (${Math.round((a.locationConfidence ?? 0) * 100)}%)`
                            : `· assumed from your trip destination, not seen in the media`}
                        </span>
                      </p>
                    )}
                  </div>
                  {a.contentPotential.length > 0 && (
                    <div>
                      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Content potential</div>
                      <div className="flex flex-wrap gap-1">
                        {a.contentPotential.map((p) => (
                          <Pill key={p} tone="lavender">
                            {p}
                          </Pill>
                        ))}
                      </div>
                    </div>
                  )}
                  {(a.data.caption_ideas?.length ?? 0) > 0 && (
                    <div>
                      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Caption & POV ideas</div>
                      <ul className="space-y-1 text-sm">
                        {[...(a.data.caption_ideas ?? []), ...(a.data.pov_ideas ?? [])].map((c) => (
                          <li key={c} className="rounded-lg border border-line bg-canvas px-3 py-2">
                            “{c}”
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {(a.transcript || a.data.audio) && (
                    <div className="rounded-xl border border-line bg-surface p-3.5 text-sm">
                      <div className="flex items-center gap-1.5 font-medium">
                        <Mic className="h-4 w-4 text-lavender-600" /> Audio
                      </div>
                      {a.transcript && <p className="mt-1 italic">“{a.transcript}”</p>}
                      {a.data.audio && (
                        <p className="mt-1 text-xs text-muted">
                          {a.data.audio.ambient_sounds?.length ? `Sounds: ${a.data.audio.ambient_sounds.join(', ')}. ` : ''}
                          {a.data.audio.music_present ? `Music detected${a.data.audio.music_description ? ` (${a.data.audio.music_description})` : ''} — this is not a trending-song claim.` : ''}
                        </p>
                      )}
                    </div>
                  )}
                  {a.tags.length > 0 && <p className="text-xs text-muted">Tags: {a.tags.join(', ')}</p>}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
