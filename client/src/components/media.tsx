import { useEffect, useRef, useState } from 'react';
import { Film, ImageOff, MapPin, Mic, Pause, Play, RotateCcw, X } from 'lucide-react';
import { api, mediaUrl } from '../lib/api';
import { range, ts } from '../lib/format';
import type { MediaItem, VideoSegment } from '../lib/types';
import { CropBadge, EnergyBadge, HookBadge, InstagramPanel } from './instagram';
import { MockBadge, Pill, Spinner } from './ui';

export function MediaThumb({
  mediaId,
  mediaType,
  alt,
  className = '',
  badge,
}: {
  mediaId: string;
  mediaType: 'photo' | 'video';
  alt: string;
  className?: string;
  badge?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative overflow-hidden bg-stone-100 ${className}`}>
      {failed ? (
        <div className="flex h-full w-full items-center justify-center text-stone-400">
          <ImageOff className="h-6 w-6" />
        </div>
      ) : (
        <img src={mediaUrl.thumbnail(mediaId)} alt={alt} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      )}
      {mediaType === 'video' && (
        <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-charcoal/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
          <Film className="h-3 w-3" />
          {badge}
        </span>
      )}
      {mediaType === 'photo' && badge && (
        <span className="absolute bottom-1.5 left-1.5 rounded-md bg-charcoal/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">{badge}</span>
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
      className={`w-full rounded-2xl border p-3 text-left transition ${active ? 'border-lavender-500 bg-lavender-50' : 'border-stone-200 hover:border-stone-300'}`}
    >
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-charcoal px-1.5 py-0.5 font-mono text-[11px] text-white">{range(seg.startSec, seg.endSec)}</span>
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
      <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-sm text-muted">
        <p className="font-medium text-charcoal">Preview removed after 30 days</p>
        <p className="mt-1">
          To respect Google Photos’ data rules, I only keep previews for 30 days. Everything I learned about this moment is still here.
          Re-select it with “Select from Google Photos” on the trip page to preview it again (no extra AI cost).
        </p>
      </div>
    );
  }
  return <div className="rounded-2xl bg-stone-100 p-10 text-center text-sm text-muted">Preview not ready yet ({media.status}).</div>;
}

/** Full view of one media item: preview, every detected segment, and the analysis (detected vs assumed). */
export function MediaDetailModal({ mediaId, initialSegmentId, onClose }: { mediaId: string; initialSegmentId?: string | null; onClose: () => void }) {
  const [media, setMedia] = useState<MediaItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(initialSegmentId ?? null);

  useEffect(() => {
    api.getMedia(mediaId).then(setMedia).catch((e: Error) => setError(e.message));
  }, [mediaId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const seg = media?.segments?.find((s) => s.id === active) ?? null;
  const a = media?.analysis;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-charcoal/50 p-4 sm:p-8" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-5xl rounded-3xl bg-canvas p-5 shadow-card sm:p-7" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold">{media?.filename ?? 'Loading…'}</h2>
            {media && (
              <p className="text-xs text-muted">
                {media.mediaType === 'video' ? `Video · ${ts(media.durationSec)}` : 'Photo'}
                {media.width ? ` · ${media.width}×${media.height}` : ''}
                {media.capturedAt ? ` · ${new Date(media.capturedAt).toLocaleString()}` : ''}
                {media.provider === 'google_photos' ? ' · from Google Photos' : ' · uploaded'}
              </p>
            )}
          </div>
          <button onClick={onClose} className="rounded-full p-2 hover:bg-stone-200" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        {error && <p className="text-sm text-red-700">{error}</p>}
        {!media && !error && <Spinner />}
        {media && (
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="space-y-4 lg:col-span-3">
              {media.mediaType === 'video' && media.previewKey ? (
                <ClipPlayer key={active ?? 'whole'} mediaId={media.id} start={seg?.startSec ?? null} end={seg?.endSec ?? null} autoPlay={Boolean(seg)} />
              ) : media.previewKey ? (
                <img src={mediaUrl.preview(media.id)} alt={a?.description ?? media.filename} className="w-full rounded-2xl object-contain" />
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
                <p className="rounded-2xl bg-stone-100 p-4 text-sm text-muted">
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
                  <div className="rounded-2xl border border-stone-200 bg-surface p-3 text-sm">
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
                          <li key={c} className="rounded-xl bg-surface px-3 py-2">
                            “{c}”
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {(a.transcript || a.data.audio) && (
                    <div className="rounded-2xl border border-stone-200 bg-surface p-3 text-sm">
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
    </div>
  );
}
