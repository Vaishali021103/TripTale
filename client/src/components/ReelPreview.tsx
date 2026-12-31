import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, Heart, MessageCircle, Pause, Play, ScanLine, Send, Volume2, VolumeX } from 'lucide-react';
import { mediaUrl } from '../lib/api';
import type { IdeaClip } from '../lib/types';
import { cn, IconButton } from './ui';

/**
 * Phone-frame preview of a recipe (pattern borrowed from short-video editors and Stories):
 * clips play in order for their planned on-screen time, with Stories-style progress segments, the
 * on-screen text placed where the recipe says, and an optional overlay of the areas Instagram's own UI
 * covers. Carousels and posts are previewed as swipeable 4:5 slides instead.
 */

const DEFAULT_PHOTO_SEC = 3;

export function clipSeconds(c: IdeaClip): number {
  if (c.durationSec !== null && c.durationSec > 0) return c.durationSec;
  if (c.startSec !== null && c.endSec !== null && c.endSec > c.startSec) return c.endSec - c.startSec;
  return DEFAULT_PHOTO_SEC;
}

export function ReelPreview({
  clips,
  hook,
  kind,
  active,
  onActiveChange,
  onProgress,
}: {
  clips: IdeaClip[];
  hook: string;
  kind: 'reel' | 'carousel' | 'story' | 'post' | 'series';
  active: number;
  onActiveChange: (i: number) => void;
  /** Seconds elapsed in the whole sequence (for the timeline playhead). */
  onProgress?: (sec: number) => void;
}) {
  const slides = kind === 'carousel' || kind === 'post';
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [safeZones, setSafeZones] = useState(false);
  const [elapsed, setElapsed] = useState(0); // seconds into the current clip
  // Clips whose video can't play here (missing codec, expired preview) fall back to a timed still
  const [stills, setStills] = useState<Set<string>>(new Set());
  const video = useRef<HTMLVideoElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const clip = clips[active];
  const dur = clip ? clipSeconds(clip) : 0;
  const asVideo = Boolean(clip && clip.mediaType === 'video' && !clip.previewsExpiredAt && !stills.has(clip.id));
  const markStill = (id: string) => setStills((s) => (s.has(id) ? s : new Set(s).add(id)));
  const before = clips.slice(0, active).reduce((n, c) => n + clipSeconds(c), 0);
  const total = clips.reduce((n, c) => n + clipSeconds(c), 0);

  // Reset when the clip changes
  useEffect(() => {
    setElapsed(0);
    const v = video.current;
    if (v && asVideo && clip) {
      v.currentTime = clip.startSec ?? 0;
      if (playing) void v.play().catch(() => markStill(clip.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, clip?.id]);

  // Drive time: video time for video clips, a timer for photos
  useEffect(() => {
    if (!playing || !clip || slides) return;
    const start = clip.startSec ?? 0;
    if (asVideo && video.current) {
      const v = video.current;
      const id = clip.id;
      void v.play().catch(() => markStill(id));
      const onTime = () => {
        const e = Math.max(0, v.currentTime - start);
        setElapsed(e);
        if (e >= dur) advance();
      };
      v.addEventListener('timeupdate', onTime);
      return () => {
        v.removeEventListener('timeupdate', onTime);
        v.pause();
      };
    }
    const t0 = performance.now() - elapsed * 1000;
    let raf = 0;
    const tick = () => {
      const e = (performance.now() - t0) / 1000;
      setElapsed(Math.min(e, dur));
      if (e >= dur) advance();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, active, clip?.id, slides, asVideo]);

  useEffect(() => onProgress?.(before + elapsed), [before, elapsed, onProgress]);

  // Never keep playing out of sight: pause when the phone scrolls off-screen or the tab is hidden
  useEffect(() => {
    if (!playing || !root.current) return;
    const io = new IntersectionObserver(([e]) => !e.isIntersecting && setPlaying(false), { threshold: 0.25 });
    io.observe(root.current);
    const onHide = () => document.visibilityState === 'hidden' && setPlaying(false);
    document.addEventListener('visibilitychange', onHide);
    return () => (io.disconnect(), document.removeEventListener('visibilitychange', onHide));
  }, [playing]);

  function advance() {
    if (active < clips.length - 1) onActiveChange(active + 1);
    else {
      setPlaying(false);
      onActiveChange(0);
    }
  }
  const go = (d: number) => onActiveChange(Math.max(0, Math.min(clips.length - 1, active + d)));

  if (!clip) return null;
  // Keep the subject in frame using the recipe's crop guidance
  const objectPosition = clip.crop && clip.crop.axis !== 'none' ? (clip.crop.axis === 'x' ? `${Math.round(clip.crop.center * 100)}% 50%` : `50% ${Math.round(clip.crop.center * 100)}%`) : '50% 50%';
  const overlay = clip.onScreenText ?? (active === 0 ? hook : null);
  const pos = clip.textPosition ?? (active === 0 ? 'center' : 'top');

  return (
    <div
      ref={root}
      className="flex flex-col items-center"
      tabIndex={0}
      role="group"
      aria-roledescription="preview"
      aria-label={`${slides ? 'Slide' : 'Clip'} ${active + 1} of ${clips.length}`}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
        if (e.key === ' ' && !slides) {
          e.preventDefault();
          setPlaying((p) => !p);
        }
      }}
    >
      {/* Device */}
      <div className="relative w-full max-w-[280px] rounded-[2.4rem] bg-charcoal p-2.5 shadow-pop ring-1 ring-black/10">
        <div className={cn('relative overflow-hidden rounded-[1.9rem] bg-black', slides ? 'aspect-[4/5]' : 'aspect-[9/16]')}>
          {asVideo ? (
            <video
              key={clip.mediaId}
              ref={video}
              src={mediaUrl.preview(clip.mediaId)}
              muted={muted}
              playsInline
              preload="metadata"
              poster={mediaUrl.thumbnail(clip.mediaId)}
              onLoadedMetadata={(e) => (e.currentTarget.currentTime = clip.startSec ?? 0)}
              onError={() => markStill(clip.id)}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition }}
            />
          ) : (
            <img
              key={clip.mediaId}
              src={clip.previewsExpiredAt || clip.mediaType === 'video' ? mediaUrl.thumbnail(clip.mediaId) : mediaUrl.preview(clip.mediaId)}
              alt={clip.filename}
              className={cn('absolute inset-0 h-full w-full object-cover', playing && !slides && 'motion-safe:animate-[kenburns_6s_ease-out_forwards]')}
              style={{ objectPosition }}
            />
          )}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/45 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/55 to-transparent" />

          {/* Progress segments / slide dots */}
          {!slides ? (
            <div className="absolute inset-x-3 top-3 flex gap-1" aria-hidden>
              {clips.map((c, i) => (
                <div key={c.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
                  <div className="h-full rounded-full bg-white" style={{ width: i < active ? '100%' : i === active ? `${Math.min(100, (elapsed / dur) * 100)}%` : '0%' }} />
                </div>
              ))}
            </div>
          ) : (
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5" aria-hidden>
              {clips.map((c, i) => (
                <span key={c.id} className={cn('h-1.5 rounded-full transition-all', i === active ? 'w-4 bg-white' : 'w-1.5 bg-white/50')} />
              ))}
            </div>
          )}

          {/* On-screen text, placed like the recipe says */}
          {overlay && (
            <div className={cn('pointer-events-none absolute inset-x-4 flex justify-center', pos === 'top' ? 'top-12' : pos === 'bottom' ? 'bottom-28' : 'top-1/2 -translate-y-1/2')}>
              <span className="max-w-full rounded-md bg-white px-2 py-1 text-center text-[13px] font-bold leading-snug text-charcoal shadow-sm [box-decoration-break:clone]">{overlay}</span>
            </div>
          )}

          {/* Mock Reels chrome so the composition reads like the real thing */}
          {!slides && (
            <>
              <div className="pointer-events-none absolute bottom-24 right-2.5 flex flex-col items-center gap-3.5 text-white" aria-hidden>
                <Heart className="h-6 w-6" />
                <MessageCircle className="h-6 w-6" />
                <Send className="h-6 w-6" />
              </div>
              <div className="pointer-events-none absolute inset-x-3 bottom-4 text-white" aria-hidden>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className="h-6 w-6 rounded-full bg-gradient-to-br from-lavender-300 to-peach-300 ring-2 ring-white/70" />
                  you
                </div>
                <div className="mt-1.5 h-2 w-3/4 rounded bg-white/50" />
                <div className="mt-1 h-2 w-1/2 rounded bg-white/35" />
              </div>
            </>
          )}

          {/* Safe zones: where Instagram's UI covers the frame */}
          {safeZones && !slides && (
            <div className="pointer-events-none absolute inset-0" aria-hidden>
              <div className="absolute inset-x-0 top-0 h-[10%] border-b border-dashed border-red-300 bg-red-500/25" />
              <div className="absolute inset-x-0 bottom-0 h-[22%] border-t border-dashed border-red-300 bg-red-500/25" />
              <div className="absolute bottom-[22%] right-0 top-[52%] w-[14%] border-l border-dashed border-red-300 bg-red-500/25" />
              <span className="absolute bottom-[23%] left-2 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">Instagram UI covers red areas</span>
            </div>
          )}

          {/* Tap zones like Stories: left = back, centre = play/pause, right = next (keyboard uses the controls below) */}
          <button className="absolute inset-y-0 left-0 w-1/3" onClick={() => go(-1)} aria-label="Previous" tabIndex={-1} />
          {!slides && (
            <button className="group absolute inset-y-0 left-1/3 w-1/3" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause preview' : 'Play preview'} tabIndex={-1}>
              {!playing && (
                <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition group-hover:bg-black/60" aria-hidden>
                  <Play className="ml-0.5 h-6 w-6" />
                </span>
              )}
            </button>
          )}
          <button className="absolute inset-y-0 right-0 w-1/3" onClick={() => go(1)} aria-label="Next" tabIndex={-1} />
        </div>
        <span className="absolute left-1/2 top-4 h-1.5 w-16 -translate-x-1/2 rounded-full bg-black/80" aria-hidden />
      </div>

      {/* Transport */}
      <div className="mt-4 flex items-center gap-1">
        <IconButton label="Previous" size="sm" onClick={() => go(-1)} disabled={active === 0}>
          <ChevronLeft />
        </IconButton>
        {!slides && (
          <button
            onClick={() => setPlaying((p) => !p)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-charcoal text-white shadow-xs transition hover:bg-ink-soft"
            aria-label={playing ? 'Pause preview' : 'Play preview'}
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
          </button>
        )}
        <IconButton label="Next" size="sm" onClick={() => go(1)} disabled={active === clips.length - 1}>
          <ChevronRight />
        </IconButton>
        {!slides && (
          <>
            <span className="tabular mx-2 whitespace-nowrap text-xs text-muted">
              {fmt(before + elapsed)} / {fmt(total)}
            </span>
            <IconButton label={muted ? 'Unmute' : 'Mute'} size="sm" onClick={() => setMuted((m) => !m)}>
              {muted ? <VolumeX /> : <Volume2 />}
            </IconButton>
            <IconButton label={safeZones ? 'Hide safe zones' : 'Show safe zones'} size="sm" onClick={() => setSafeZones((s) => !s)} aria-pressed={safeZones} className={safeZones ? 'bg-red-50 text-red-700' : ''}>
              <ScanLine />
            </IconButton>
          </>
        )}
      </div>

      {/* Text version of what the preview shows, for screen readers and anyone who can't watch it */}
      <details className="mt-3 w-full max-w-[280px] rounded-xl border border-line bg-surface text-sm">
        <summary className="flex h-10 cursor-pointer items-center gap-2 px-3 text-xs font-semibold text-muted hover:text-charcoal">
          <FileText className="h-3.5 w-3.5" aria-hidden /> Script (text version)
        </summary>
        <ol className="space-y-2 border-t border-line px-3 py-2.5 text-xs">
          {clips.map((c, i) => {
            const at = clips.slice(0, i).reduce((n, x) => n + clipSeconds(x), 0);
            const text = c.onScreenText ?? (i === 0 ? hook : null);
            return (
              <li key={c.id}>
                <span className="tabular font-semibold text-charcoal">
                  {slides ? `Slide ${i + 1}` : `${fmt(at)}–${fmt(at + clipSeconds(c))}`}
                </span>{' '}
                <span className="text-muted">{c.segmentDescription || c.note || c.filename}</span>
                {text && <span className="block text-charcoal">On screen: “{text}”</span>}
              </li>
            );
          })}
        </ol>
      </details>
    </div>
  );
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Editor-style timeline: one block per clip, width proportional to its on-screen time. */
export function RecipeTimeline({ clips, active, onSelect, playhead }: { clips: IdeaClip[]; active: number; onSelect: (i: number) => void; playhead: number }) {
  const total = clips.reduce((n, c) => n + clipSeconds(c), 0) || 1;
  const ticks = Array.from({ length: Math.floor(total / 5) + 1 }, (_, i) => i * 5);
  return (
    <div>
      <div className="relative">
        <div className="flex h-16 gap-1 overflow-hidden rounded-xl" role="list" aria-label="Timeline">
          {clips.map((c, i) => (
            <div key={c.id} role="listitem" className="flex min-w-[28px]" style={{ flexGrow: clipSeconds(c), flexBasis: 0 }}>
            <button
              onClick={() => onSelect(i)}
              title={`${i + 1}. ${c.filename} · ${clipSeconds(c)}s`}
              aria-current={i === active}
              style={{ backgroundImage: `url(${mediaUrl.thumbnail(c.mediaId)})` }}
              className={cn(
                'relative w-full bg-cover bg-center transition-[filter,box-shadow]',
                i === active ? 'ring-2 ring-inset ring-lavender-500' : 'brightness-[0.85] hover:brightness-100'
              )}
            >
              <span className="absolute left-1 top-1 rounded bg-black/65 px-1 text-[10px] font-bold text-white">
                <span className="sr-only">Clip </span>
                {i + 1}
                <span className="sr-only">, {clipSeconds(c)} seconds</span>
              </span>
              {c.onScreenText && <span className="absolute inset-x-1 bottom-1 truncate rounded bg-white/90 px-1 text-left text-[9px] font-semibold text-charcoal">{c.onScreenText}</span>}
            </button>
            </div>
          ))}
        </div>
        <span className="pointer-events-none absolute -bottom-1 -top-1 w-0.5 rounded-full bg-red-500 shadow transition-[left] duration-100" style={{ left: `${Math.min(100, (playhead / total) * 100)}%` }} aria-hidden />
      </div>
      <div className="relative mt-1.5 h-4 text-[10px] text-faint" aria-hidden>
        {ticks.map((t) => (
          <span key={t} className="tabular absolute -translate-x-1/2" style={{ left: `${(t / total) * 100}%` }}>
            {fmt(t)}
          </span>
        ))}
      </div>
    </div>
  );
}
