import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Film,
  Images,
  MessageSquareQuote,
  Sparkles,
  Play,
  Pause,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Loader2,
  Check,
  Copy,
  Sliders,
  Download,
  Music,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { MockBadge } from '../components/MockBadge';
import {
  DEFAULT_ADJUSTMENTS,
  VISUAL_STYLES,
  buildCssFilter,
  getAspectClass,
} from '../components/VisualStyleHelpers';
import { api } from '../services/api';
import type {
  AspectRatio,
  CaptionTone,
  Creation,
  ImageAdjustments,
  MediaItem,
  ReelTextOverlay,
  SystemHealth,
  Trip,
  VisualStyle,
} from '../types';

type StudioTab = 'reel' | 'photo' | 'caption';

const MUSIC_TRACKS = [
  'Acoustic Breeze (Calm)',
  'Golden Horizon (Warm)',
  'City Midnight (Lo-fi)',
  'Alpine Drift (Ambient)',
  'No Music (Original Audio)',
];

export function ContentStudioPage() {
  const { tripId: routeTripId } = useParams<{ tripId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTab = (searchParams.get('tab') as StudioTab) || 'reel';
  const [tab, setTab] = useState<StudioTab>(
    ['reel', 'photo', 'caption'].includes(initialTab) ? initialTab : 'reel'
  );

  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string>(routeTripId || '');
  const [trip, setTrip] = useState<Trip | null>(null);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createdNotice, setCreatedNotice] = useState<Creation | null>(null);

  // --- REEL CREATOR STATE ---
  const [reelTitle, setReelTitle] = useState('Travel Highlights Reel');
  const [reelClips, setReelClips] = useState<Array<{ mediaId: string; durationSec: number }>>([]);
  const [reelAspect, setReelAspect] = useState<AspectRatio>('9:16');
  const [reelStyle, setReelStyle] = useState<VisualStyle>('warm-film');
  const [reelTransition, setReelTransition] = useState<'fade' | 'cut'>('fade');
  const [reelMusic, setReelMusic] = useState(MUSIC_TRACKS[0]);
  const [textOverlays, setTextOverlays] = useState<ReelTextOverlay[]>([]);
  const [newOverlayText, setNewOverlayText] = useState('');
  const [newOverlayPos, setNewOverlayPos] = useState<'top' | 'center' | 'bottom'>('bottom');
  const [playingPreview, setPlayingPreview] = useState(false);
  const [activeClipIndex, setActiveClipIndex] = useState(0);
  const [planningReel, setPlanningReel] = useState(false);
  const [renderingReel, setRenderingReel] = useState(false);

  // --- PHOTO STUDIO STATE ---
  const [photoMode, setPhotoMode] = useState<'collage' | 'carousel'>('collage');
  const [photoTitle, setPhotoTitle] = useState('Editorial Photo Set');
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [collageLayout, setCollageLayout] = useState<
    '2-split' | '3-editorial' | '4-grid' | 'polaroid-strip'
  >('3-editorial');
  const [photoAspect, setPhotoAspect] = useState<AspectRatio>('4:5');
  const [photoStyle, setPhotoStyle] = useState<VisualStyle>('warm-film');
  const [adjustments, setAdjustments] = useState<ImageAdjustments>(DEFAULT_ADJUSTMENTS);
  const [slideCaptions, setSlideCaptions] = useState<Record<string, string>>({});
  const [carouselPreviewIdx, setCarouselPreviewIdx] = useState(0);
  const [renderingPhoto, setRenderingPhoto] = useState(false);

  // --- CAPTION STUDIO STATE ---
  const [captionMediaIds, setCaptionMediaIds] = useState<string[]>([]);
  const [captionTone, setCaptionTone] = useState<CaptionTone>('aesthetic');
  const [customNote, setCustomNote] = useState('');
  const [generatedCaption, setGeneratedCaption] = useState('');
  const [captionAlts, setCaptionAlts] = useState<string[]>([]);
  const [captionHashtags, setCaptionHashtags] = useState<string[]>([]);
  const [captionIsMock, setCaptionIsMock] = useState(true);
  const [generatingCaption, setGeneratingCaption] = useState(false);
  const [savingCaption, setSavingCaption] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        setLoading(true);
        const [tripList, healthData] = await Promise.all([
          api.listTrips(),
          api.getHealth().catch(() => null),
        ]);
        if (!active) return;
        setTrips(tripList);
        setHealth(healthData);

        const targetId = routeTripId || tripList[0]?.id || '';
        setSelectedTripId(targetId);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load Studio');
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [routeTripId]);

  useEffect(() => {
    if (!selectedTripId) return;
    let active = true;
    async function loadTripMedia() {
      try {
        const details = await api.getTripDetails(selectedTripId);
        if (!active) return;
        setTrip(details.trip);
        setMedia(details.media);
        setReelTitle(`${details.trip.destination} Reel`);
        setPhotoTitle(`${details.trip.destination} Photo Set`);

        const preselected = (searchParams.get('media') || '')
          .split(',')
          .filter(Boolean)
          .filter((id) => details.media.some((m) => m.id === id));

        const initialClips = (
          preselected.length > 0
            ? preselected
            : details.media
                .filter((m) => m.kind === 'video')
                .slice(0, 4)
                .map((m) => m.id)
        ).map((mediaId) => ({ mediaId, durationSec: 3 }));

        if (initialClips.length === 0 && details.media.length > 0) {
          setReelClips(details.media.slice(0, 3).map((m) => ({ mediaId: m.id, durationSec: 3 })));
        } else {
          setReelClips(initialClips);
        }

        const images = details.media.filter((m) => m.kind === 'image');
        const prePhotos = preselected.filter((id) => images.some((img) => img.id === id));
        setSelectedPhotoIds(
          prePhotos.length > 0 ? prePhotos : images.slice(0, 3).map((img) => img.id)
        );
        setCaptionMediaIds(preselected);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load trip media');
      }
    }
    loadTripMedia();
    return () => {
      active = false;
    };
  }, [selectedTripId]);

  // Sequence preview playback timer
  useEffect(() => {
    if (!playingPreview || reelClips.length === 0) return;
    const current = reelClips[activeClipIndex] || reelClips[0];
    const timer = setTimeout(() => {
      setActiveClipIndex((prev) => (prev + 1) % reelClips.length);
    }, (current?.durationSec || 3) * 1000);
    return () => clearTimeout(timer);
  }, [playingPreview, activeClipIndex, reelClips]);

  const mediaMap = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const imageItems = useMemo(() => media.filter((m) => m.kind === 'image'), [media]);

  function changeTab(next: StudioTab) {
    setTab(next);
    setCreatedNotice(null);
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params);
  }

  // Reel handlers
  function toggleReelMedia(mediaId: string) {
    setReelClips((prev) => {
      const exists = prev.some((c) => c.mediaId === mediaId);
      if (exists) return prev.filter((c) => c.mediaId !== mediaId);
      const item = mediaMap.get(mediaId);
      return [
        ...prev,
        {
          mediaId,
          durationSec: item?.durationSec ? Math.min(6, Math.max(2, Math.round(item.durationSec))) : 3,
        },
      ];
    });
  }

  function moveClip(idx: number, dir: -1 | 1) {
    setReelClips((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  }

  function addOverlay() {
    if (!newOverlayText.trim()) return;
    const startSec = textOverlays.length * 2.5;
    setTextOverlays((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        text: newOverlayText.trim(),
        position: newOverlayPos,
        startSec,
        endSec: startSec + 3,
      },
    ]);
    setNewOverlayText('');
  }

  async function handleAiPlanReel() {
    if (!selectedTripId) return;
    const ids = reelClips.length > 0 ? reelClips.map((c) => c.mediaId) : media.slice(0, 5).map((m) => m.id);
    if (ids.length === 0) return;

    try {
      setPlanningReel(true);
      setError(null);
      const plan = await api.generateReelPlan({
        tripId: selectedTripId,
        mediaIds: ids,
        aspectRatio: reelAspect,
        visualStyle: reelStyle,
      });
      setReelTitle(plan.title);
      setReelClips(
        plan.clips.map((c) => ({
          mediaId: c.mediaId,
          durationSec: c.suggestedDurationSec,
        }))
      );
      setTextOverlays(plan.textOverlays);
      setReelTransition(plan.transitionStyle);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not plan reel');
    } finally {
      setPlanningReel(false);
    }
  }

  async function handleRenderReel() {
    if (!selectedTripId || reelClips.length === 0) return;
    try {
      setRenderingReel(true);
      setError(null);
      const creation = await api.createReel({
        tripId: selectedTripId,
        title: reelTitle,
        clips: reelClips,
        aspectRatio: reelAspect,
        visualStyle: reelStyle,
        textOverlays,
        transitionStyle: reelTransition,
        musicTrack: reelMusic,
      });
      setCreatedNotice(creation);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to render reel');
    } finally {
      setRenderingReel(false);
    }
  }

  // Photo studio handlers
  function togglePhoto(id: string) {
    setSelectedPhotoIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleRenderPhoto() {
    if (!selectedTripId || selectedPhotoIds.length === 0) return;
    try {
      setRenderingPhoto(true);
      setError(null);
      const creation = await api.createPhotoCreation({
        tripId: selectedTripId,
        mode: photoMode,
        title: photoTitle,
        mediaIds: selectedPhotoIds,
        layout: collageLayout,
        aspectRatio: photoAspect,
        visualStyle: photoStyle,
        adjustments,
        slideCaptions,
      });
      setCreatedNotice(creation);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to render photo creation');
    } finally {
      setRenderingPhoto(false);
    }
  }

  // Caption studio handlers
  async function handleGenerateCaptions() {
    if (!selectedTripId) return;
    try {
      setGeneratingCaption(true);
      setError(null);
      const res = await api.generateCaptions({
        tripId: selectedTripId,
        mediaIds: captionMediaIds,
        tone: captionTone,
        customContext: customNote,
      });
      setGeneratedCaption(res.caption);
      setCaptionAlts(res.alternatives);
      setCaptionHashtags(res.hashtags);
      setCaptionIsMock(res.isMock);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate captions');
    } finally {
      setGeneratingCaption(false);
    }
  }

  async function handleSaveCaption() {
    if (!selectedTripId || !generatedCaption.trim()) return;
    try {
      setSavingCaption(true);
      const saved = await api.saveCaptionCreation({
        tripId: selectedTripId,
        title: `${trip?.destination || 'Trip'} Caption (${captionTone})`,
        mediaIds: captionMediaIds,
        caption: generatedCaption,
        hashtags: captionHashtags,
        tone: captionTone,
        isMock: captionIsMock,
      });
      setCreatedNotice(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save caption');
    } finally {
      setSavingCaption(false);
    }
  }

  const activeClipMedia = reelClips[activeClipIndex]
    ? mediaMap.get(reelClips[activeClipIndex].mediaId)
    : undefined;

  const activePhotos = selectedPhotoIds
    .map((id) => mediaMap.get(id))
    .filter((m): m is MediaItem => Boolean(m));

  const currentOverlayTime = useMemo(() => {
    let t = 0;
    for (let i = 0; i < activeClipIndex; i++) {
      t += reelClips[i]?.durationSec || 3;
    }
    return t + 0.5;
  }, [activeClipIndex, reelClips]);

  const activeOverlay = textOverlays.find(
    (o) => currentOverlayTime >= o.startSec && currentOverlayTime <= o.endSec
  );

  return (
    <div className="min-h-screen bg-canvas pb-16">
      <Navbar health={health} />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Studio Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-stone-200/80 pb-6 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-lavender-600">
              AI Content Studio
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-charcoal sm:text-3xl">
              {trip ? `${trip.name} Studio` : 'Content Studio'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {trips.length > 0 && (
              <select
                aria-label="Select trip"
                value={selectedTripId}
                onChange={(e) => {
                  setSelectedTripId(e.target.value);
                  navigate(`/trips/${e.target.value}/studio?tab=${tab}`);
                }}
                className="rounded-full border border-stone-300 bg-surface px-4 py-2 text-xs font-semibold text-charcoal"
              >
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.destination})
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex rounded-full border border-stone-200 bg-surface p-1 shadow-sm">
              {[
                { id: 'reel' as const, label: 'Reel Creator', icon: Film },
                { id: 'photo' as const, label: 'Photo Studio', icon: Images },
                { id: 'caption' as const, label: 'Caption Studio', icon: MessageSquareQuote },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => changeTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    tab === t.id
                      ? 'bg-charcoal text-canvas'
                      : 'text-muted hover:text-charcoal'
                  }`}
                >
                  <t.icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {createdNotice && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-lavender-200 bg-lavender-50 px-5 py-4">
            <div className="flex items-center gap-3">
              <Check className="h-5 w-5 text-lavender-600" />
              <div>
                <p className="text-sm font-semibold text-charcoal">
                  "{createdNotice.title}" saved and ready!
                </p>
                <p className="text-xs text-muted">
                  Rendered via {createdNotice.renderedWith.toUpperCase()}
                  {createdNotice.isMock ? ' (Mock fallback active)' : ''}
                </p>
              </div>
            </div>
            <Link
              to={`/trips/${selectedTripId}/export`}
              className="inline-flex items-center gap-2 rounded-full bg-charcoal px-5 py-2 text-xs font-semibold text-canvas hover:bg-stone-800"
            >
              <Download className="h-3.5 w-3.5" /> Open Export Page
            </Link>
          </div>
        )}

        {loading ? (
          <div className="mt-8 h-80 animate-pulse rounded-3xl bg-stone-200/60" />
        ) : !selectedTripId || media.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-stone-300 bg-surface p-12 text-center">
            <h2 className="text-lg font-semibold text-charcoal">
              {trips.length === 0 ? 'Create a trip first' : 'Upload media to start creating'}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {trips.length === 0
                ? 'Start by creating a trip and uploading your travel photos and videos.'
                : 'This trip has no uploaded photos or videos yet.'}
            </p>
            <Link
              to={trips.length === 0 ? '/trips/new' : `/trips/${selectedTripId}`}
              className="mt-5 inline-flex rounded-full bg-charcoal px-6 py-2.5 text-sm font-semibold text-canvas"
            >
              {trips.length === 0 ? 'Create a Trip' : 'Go to Trip Workspace'}
            </Link>
          </div>
        ) : (
          <div className="mt-8">
            {/* ==================== TAB 1: REEL CREATOR ==================== */}
            {tab === 'reel' && (
              <div className="grid gap-8 lg:grid-cols-12">
                {/* Left Controls */}
                <div className="space-y-6 lg:col-span-7">
                  <div className="rounded-3xl border border-stone-200/80 bg-surface p-6 shadow-soft">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-charcoal">1. Select & Arrange Clips</h2>
                        <p className="text-xs text-muted">
                          Pick videos or photos from your trip and order your sequence.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={planningReel}
                        onClick={handleAiPlanReel}
                        className="inline-flex items-center gap-1.5 rounded-full bg-lavender-50 px-4 py-2 text-xs font-semibold text-lavender-600 hover:bg-lavender-100 disabled:opacity-50"
                      >
                        {planningReel ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        AI Plan Reel
                      </button>
                    </div>

                    {/* Media Picker Strip */}
                    <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                      {media.map((m) => {
                        const inReel = reelClips.some((c) => c.mediaId === m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => toggleReelMedia(m.id)}
                            className={`relative aspect-square overflow-hidden rounded-xl border text-left transition ${
                              inReel
                                ? 'border-lavender-600 ring-2 ring-lavender-200'
                                : 'border-stone-200 opacity-75 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={m.thumbnailUrl}
                              alt={m.originalName}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute bottom-1 left-1 rounded bg-charcoal/75 px-1.5 py-0.5 text-[9px] font-medium uppercase text-white">
                              {m.kind}
                            </span>
                            {inReel && (
                              <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-lavender-600 text-[10px] font-bold text-white">
                                ✓
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Clip Sequence List */}
                    {reelClips.length > 0 && (
                      <div className="mt-5 space-y-2">
                        <p className="text-xs font-semibold text-charcoal">
                          Clip Sequence ({reelClips.length})
                        </p>
                        {reelClips.map((clip, idx) => {
                          const item = mediaMap.get(clip.mediaId);
                          if (!item) return null;
                          return (
                            <div
                              key={`${clip.mediaId}-${idx}`}
                              className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-canvas p-2.5"
                            >
                              <span className="w-5 text-center text-xs font-bold text-muted">
                                {idx + 1}
                              </span>
                              <img
                                src={item.thumbnailUrl}
                                alt={item.originalName}
                                className="h-11 w-11 rounded-xl object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold text-charcoal">
                                  {item.analysis?.detectedMoment || item.originalName}
                                </p>
                                <p className="text-[11px] text-muted">{item.kind}</p>
                              </div>
                              <label className="flex items-center gap-1 text-[11px] text-muted">
                                <span>Sec:</span>
                                <input
                                  type="number"
                                  min={1.5}
                                  max={12}
                                  step={0.5}
                                  value={clip.durationSec}
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 3;
                                    setReelClips((prev) =>
                                      prev.map((c, i) => (i === idx ? { ...c, durationSec: val } : c))
                                    );
                                  }}
                                  className="w-14 rounded-lg border border-stone-300 bg-surface px-2 py-1 text-xs text-charcoal"
                                />
                              </label>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => moveClip(idx, -1)}
                                  aria-label="Move clip up"
                                  className="rounded-lg p-1.5 text-muted hover:bg-stone-200"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveClip(idx, 1)}
                                  aria-label="Move clip down"
                                  className="rounded-lg p-1.5 text-muted hover:bg-stone-200"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleReelMedia(clip.mediaId)}
                                  aria-label="Remove clip"
                                  className="rounded-lg p-1.5 text-stone-400 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Style, Aspect Ratio, Text Overlays & Music */}
                  <div className="rounded-3xl border border-stone-200/80 bg-surface p-6 shadow-soft space-y-5">
                    <h2 className="text-base font-bold text-charcoal">2. Styling, Overlays & Audio</h2>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-charcoal">Reel Title</label>
                        <input
                          type="text"
                          value={reelTitle}
                          onChange={(e) => setReelTitle(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-stone-300 bg-canvas px-3.5 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-charcoal">Aspect Ratio</label>
                        <div className="mt-1 flex gap-1.5">
                          {(['9:16', '4:5', '1:1', '16:9'] as AspectRatio[]).map((ratio) => (
                            <button
                              key={ratio}
                              type="button"
                              onClick={() => setReelAspect(ratio)}
                              className={`flex-1 rounded-xl border py-2 text-xs font-semibold ${
                                reelAspect === ratio
                                  ? 'border-charcoal bg-charcoal text-canvas'
                                  : 'border-stone-200 bg-canvas text-muted hover:text-charcoal'
                              }`}
                            >
                              {ratio}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-charcoal">Visual Style</label>
                      <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                        {VISUAL_STYLES.map((style) => (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() => setReelStyle(style.id)}
                            className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                              reelStyle === style.id
                                ? 'border-lavender-600 bg-lavender-50 font-semibold text-charcoal'
                                : 'border-stone-200 bg-canvas text-muted hover:text-charcoal'
                            }`}
                          >
                            {style.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-charcoal">
                          <Music className="h-3.5 w-3.5 text-peach-500" /> Music Mood Track
                        </label>
                        <select
                          value={reelMusic}
                          onChange={(e) => setReelMusic(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-stone-300 bg-canvas px-3 py-2 text-xs"
                        >
                          {MUSIC_TRACKS.map((track) => (
                            <option key={track} value={track}>
                              {track}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-charcoal">Transitions</label>
                        <div className="mt-1 flex gap-2">
                          {(['fade', 'cut'] as const).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setReelTransition(t)}
                              className={`flex-1 rounded-xl border py-2 text-xs font-semibold capitalize ${
                                reelTransition === t
                                  ? 'border-charcoal bg-charcoal text-canvas'
                                  : 'border-stone-200 bg-canvas text-muted'
                              }`}
                            >
                              {t === 'fade' ? 'Smooth Fade' : 'Clean Cut'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Text Overlays */}
                    <div>
                      <label className="block text-xs font-semibold text-charcoal">Text Overlays</label>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        <input
                          type="text"
                          placeholder="e.g., First snowfall in Otaru"
                          value={newOverlayText}
                          onChange={(e) => setNewOverlayText(e.target.value)}
                          className="min-w-[200px] flex-1 rounded-xl border border-stone-300 bg-canvas px-3.5 py-2 text-xs"
                        />
                        <select
                          value={newOverlayPos}
                          onChange={(e) =>
                            setNewOverlayPos(e.target.value as 'top' | 'center' | 'bottom')
                          }
                          className="rounded-xl border border-stone-300 bg-canvas px-3 py-2 text-xs"
                        >
                          <option value="top">Top</option>
                          <option value="center">Center</option>
                          <option value="bottom">Bottom</option>
                        </select>
                        <button
                          type="button"
                          onClick={addOverlay}
                          className="inline-flex items-center gap-1 rounded-xl bg-charcoal px-4 py-2 text-xs font-semibold text-canvas"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add
                        </button>
                      </div>

                      {textOverlays.length > 0 && (
                        <div className="mt-2.5 space-y-1.5">
                          {textOverlays.map((ov) => (
                            <div
                              key={ov.id}
                              className="flex items-center justify-between rounded-xl bg-canvas px-3 py-2 text-xs"
                            >
                              <span>
                                <strong>"{ov.text}"</strong> • {ov.position} ({ov.startSec}s–{ov.endSec}s)
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setTextOverlays((prev) => prev.filter((x) => x.id !== ov.id))
                                }
                                className="text-stone-400 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Live Reel Preview */}
                <div className="lg:col-span-5">
                  <div className="sticky top-24 rounded-3xl border border-stone-200/80 bg-surface p-6 shadow-soft">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-charcoal">Live Sequence Preview</h2>
                      <button
                        type="button"
                        disabled={reelClips.length === 0}
                        onClick={() => setPlayingPreview((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-lavender-50 px-3.5 py-1.5 text-xs font-semibold text-lavender-600"
                      >
                        {playingPreview ? (
                          <>
                            <Pause className="h-3.5 w-3.5" /> Pause
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" /> Play Sequence
                          </>
                        )}
                      </button>
                    </div>

                    <div className="mt-4 flex justify-center">
                      <div
                        className={`relative w-full max-w-[290px] overflow-hidden rounded-2xl bg-stone-900 shadow-card ${getAspectClass(
                          reelAspect
                        )}`}
                      >
                        {activeClipMedia ? (
                          activeClipMedia.kind === 'video' ? (
                            <video
                              key={activeClipMedia.id}
                              src={activeClipMedia.url}
                              autoPlay={playingPreview}
                              muted
                              loop
                              playsInline
                              style={{ filter: buildCssFilter(reelStyle) }}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <img
                              src={activeClipMedia.url}
                              alt={activeClipMedia.originalName}
                              style={{ filter: buildCssFilter(reelStyle) }}
                              className="h-full w-full object-cover"
                            />
                          )
                        ) : (
                          <div className="flex h-full items-center justify-center p-6 text-center text-xs text-stone-400">
                            Select clips on the left to preview your reel
                          </div>
                        )}

                        {activeOverlay && (
                          <div
                            className={`pointer-events-none absolute inset-x-4 flex justify-center ${
                              activeOverlay.position === 'top'
                                ? 'top-8'
                                : activeOverlay.position === 'center'
                                  ? 'top-1/2 -translate-y-1/2'
                                  : 'bottom-10'
                            }`}
                          >
                            <span className="rounded-xl bg-charcoal/70 px-3.5 py-1.5 text-center text-xs font-semibold text-white backdrop-blur-sm">
                              {activeOverlay.text}
                            </span>
                          </div>
                        )}

                        {reelClips.length > 0 && (
                          <div className="absolute inset-x-3 top-3 flex gap-1">
                            {reelClips.map((_, idx) => (
                              <button
                                key={idx}
                                type="button"
                                aria-label={`Jump to clip ${idx + 1}`}
                                onClick={() => setActiveClipIndex(idx)}
                                className={`h-1 flex-1 rounded-full ${
                                  idx === activeClipIndex ? 'bg-white' : 'bg-white/35'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 space-y-2 text-xs text-muted">
                      <div className="flex justify-between">
                        <span>Format: {reelAspect} MP4</span>
                        <span>
                          FFmpeg: {health?.mediaProcessing.ffmpeg ? 'Ready' : 'Mock fallback'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={renderingReel || reelClips.length === 0}
                        onClick={handleRenderReel}
                        className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-charcoal px-6 py-3 text-sm font-semibold text-canvas shadow-sm hover:bg-stone-800 disabled:opacity-50"
                      >
                        {renderingReel ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Rendering Reel...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-4 w-4 text-peach-200" />
                            Generate & Save Reel
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 2: PHOTO STUDIO ==================== */}
            {tab === 'photo' && (
              <div className="grid gap-8 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-7">
                  <div className="rounded-3xl border border-stone-200/80 bg-surface p-6 shadow-soft space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-base font-bold text-charcoal">1. Mode & Photos</h2>
                      <div className="inline-flex rounded-full border border-stone-200 bg-canvas p-1">
                        {(['collage', 'carousel'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setPhotoMode(m)}
                            className={`rounded-full px-4 py-1 text-xs font-semibold capitalize ${
                              photoMode === m ? 'bg-charcoal text-canvas' : 'text-muted'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    {imageItems.length === 0 ? (
                      <p className="text-xs text-muted">
                        No photos in this trip yet. Upload JPG, PNG, or WEBP images in your workspace.
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                        {imageItems.map((img) => {
                          const selected = selectedPhotoIds.includes(img.id);
                          return (
                            <button
                              key={img.id}
                              type="button"
                              onClick={() => togglePhoto(img.id)}
                              className={`relative aspect-square overflow-hidden rounded-xl border transition ${
                                selected
                                  ? 'border-peach-500 ring-2 ring-peach-200'
                                  : 'border-stone-200 opacity-75 hover:opacity-100'
                              }`}
                            >
                              <img
                                src={img.thumbnailUrl}
                                alt={img.originalName}
                                className="h-full w-full object-cover"
                              />
                              {selected && (
                                <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-peach-500 text-[10px] font-bold text-white">
                                  {selectedPhotoIds.indexOf(img.id) + 1}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-charcoal">Title</label>
                        <input
                          type="text"
                          value={photoTitle}
                          onChange={(e) => setPhotoTitle(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-stone-300 bg-canvas px-3.5 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-charcoal">Aspect Ratio</label>
                        <div className="mt-1 flex gap-1.5">
                          {(['4:5', '1:1', '9:16', '16:9'] as AspectRatio[]).map((ratio) => (
                            <button
                              key={ratio}
                              type="button"
                              onClick={() => setPhotoAspect(ratio)}
                              className={`flex-1 rounded-xl border py-2 text-xs font-semibold ${
                                photoAspect === ratio
                                  ? 'border-charcoal bg-charcoal text-canvas'
                                  : 'border-stone-200 bg-canvas text-muted'
                              }`}
                            >
                              {ratio}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {photoMode === 'collage' ? (
                      <div>
                        <label className="block text-xs font-semibold text-charcoal">Collage Layout</label>
                        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {[
                            { id: '2-split', label: '2-Up Split' },
                            { id: '3-editorial', label: '3 Editorial' },
                            { id: '4-grid', label: '4 Grid' },
                            { id: 'polaroid-strip', label: 'Film Strip' },
                          ].map((l) => (
                            <button
                              key={l.id}
                              type="button"
                              onClick={() => setCollageLayout(l.id as typeof collageLayout)}
                              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                                collageLayout === l.id
                                  ? 'border-charcoal bg-charcoal text-canvas'
                                  : 'border-stone-200 bg-canvas text-muted'
                              }`}
                            >
                              {l.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-charcoal">
                          Slide Captions (optional overlay per slide)
                        </label>
                        {activePhotos.map((p, i) => (
                          <div key={p.id} className="flex items-center gap-2">
                            <span className="w-12 text-[11px] font-medium text-muted">
                              Slide {i + 1}
                            </span>
                            <input
                              type="text"
                              placeholder={`Caption for ${p.originalName}`}
                              value={slideCaptions[p.id] || ''}
                              onChange={(e) =>
                                setSlideCaptions((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              className="flex-1 rounded-xl border border-stone-300 bg-canvas px-3 py-1.5 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Adjustments & Preset */}
                  <div className="rounded-3xl border border-stone-200/80 bg-surface p-6 shadow-soft space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="flex items-center gap-2 text-base font-bold text-charcoal">
                        <Sliders className="h-4 w-4 text-lavender-600" /> Tone & Adjustments
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustments(DEFAULT_ADJUSTMENTS);
                          setPhotoStyle('original');
                        }}
                        className="text-xs font-medium text-muted hover:text-charcoal"
                      >
                        Reset
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {VISUAL_STYLES.map((style) => (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => setPhotoStyle(style.id)}
                          className={`rounded-xl border px-3 py-2 text-left text-xs ${
                            photoStyle === style.id
                              ? 'border-lavender-600 bg-lavender-50 font-semibold text-charcoal'
                              : 'border-stone-200 bg-canvas text-muted'
                          }`}
                        >
                          {style.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      {(['brightness', 'contrast', 'saturation', 'warmth'] as const).map((key) => (
                        <label key={key} className="block text-xs">
                          <div className="flex justify-between font-medium capitalize text-charcoal">
                            <span>{key}</span>
                            <span className="text-muted">{adjustments[key]}</span>
                          </div>
                          <input
                            type="range"
                            min={-40}
                            max={40}
                            value={adjustments[key]}
                            onChange={(e) =>
                              setAdjustments((prev) => ({
                                ...prev,
                                [key]: Number(e.target.value),
                              }))
                            }
                            className="mt-1.5 w-full accent-charcoal"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Photo Live Preview */}
                <div className="lg:col-span-5">
                  <div className="sticky top-24 rounded-3xl border border-stone-200/80 bg-surface p-6 shadow-soft">
                    <h2 className="text-sm font-bold text-charcoal">
                      {photoMode === 'collage' ? 'Collage Preview' : 'Carousel Preview'}
                    </h2>

                    <div className="mt-4 flex justify-center">
                      {activePhotos.length === 0 ? (
                        <div className="flex aspect-[4/5] w-full max-w-[300px] items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-canvas p-6 text-center text-xs text-muted">
                          Select photos on the left to preview
                        </div>
                      ) : photoMode === 'collage' ? (
                        <div
                          className={`w-full max-w-[310px] rounded-2xl border border-stone-200 bg-canvas p-3 shadow-sm ${getAspectClass(
                            photoAspect
                          )}`}
                        >
                          <div
                            className={`grid h-full w-full gap-2 ${
                              collageLayout === '2-split'
                                ? 'grid-rows-2'
                                : collageLayout === 'polaroid-strip'
                                  ? 'grid-rows-3'
                                  : 'grid-cols-2 grid-rows-2'
                            }`}
                          >
                            {activePhotos
                              .slice(
                                0,
                                collageLayout === '2-split'
                                  ? 2
                                  : collageLayout === '4-grid'
                                    ? 4
                                    : 3
                              )
                              .map((p, idx) => (
                                <div
                                  key={p.id}
                                  className={`overflow-hidden rounded-xl ${
                                    collageLayout === '3-editorial' && idx === 0 ? 'col-span-2' : ''
                                  }`}
                                >
                                  <img
                                    src={p.url}
                                    alt={p.originalName}
                                    style={{ filter: buildCssFilter(photoStyle, adjustments) }}
                                    className="h-full w-full object-cover"
                                  />
                                </div>
                              ))}
                          </div>
                        </div>
                      ) : (
                        <div className="w-full max-w-[310px] space-y-3">
                          <div
                            className={`relative overflow-hidden rounded-2xl border border-stone-200 bg-stone-900 ${getAspectClass(
                              photoAspect
                            )}`}
                          >
                            {activePhotos[carouselPreviewIdx % activePhotos.length] && (
                              <>
                                <img
                                  src={activePhotos[carouselPreviewIdx % activePhotos.length].url}
                                  alt="Carousel slide"
                                  style={{ filter: buildCssFilter(photoStyle, adjustments) }}
                                  className="h-full w-full object-cover"
                                />
                                {slideCaptions[
                                  activePhotos[carouselPreviewIdx % activePhotos.length].id
                                ] && (
                                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-charcoal/80 to-transparent p-4 text-center text-xs font-medium text-white">
                                    {
                                      slideCaptions[
                                        activePhotos[carouselPreviewIdx % activePhotos.length].id
                                      ]
                                    }
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                          <div className="flex items-center justify-between text-xs text-muted">
                            <button
                              type="button"
                              onClick={() =>
                                setCarouselPreviewIdx((i) =>
                                  i === 0 ? activePhotos.length - 1 : i - 1
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1 hover:bg-stone-100"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" /> Prev
                            </button>
                            <span>
                              Slide {(carouselPreviewIdx % activePhotos.length) + 1} /{' '}
                              {activePhotos.length}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCarouselPreviewIdx((i) => (i + 1) % activePhotos.length)
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1 hover:bg-stone-100"
                            >
                              Next <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={renderingPhoto || activePhotos.length === 0}
                      onClick={handleRenderPhoto}
                      className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-charcoal px-6 py-3 text-sm font-semibold text-canvas shadow-sm hover:bg-stone-800 disabled:opacity-50"
                    >
                      {renderingPhoto ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Rendering with Sharp...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4 text-peach-200" />
                          Render & Save {photoMode === 'collage' ? 'Collage' : 'Carousel'}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 3: CAPTION STUDIO ==================== */}
            {tab === 'caption' && (
              <div className="grid gap-8 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-6">
                  <div className="rounded-3xl border border-stone-200/80 bg-surface p-6 shadow-soft space-y-5">
                    <div>
                      <h2 className="text-base font-bold text-charcoal">1. Ground in Selected Media</h2>
                      <p className="text-xs text-muted">
                        Choose which photos or clips the AI should write captions for.
                      </p>
                      <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                        {media.map((m) => {
                          const selected = captionMediaIds.includes(m.id);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() =>
                                setCaptionMediaIds((prev) =>
                                  prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                                )
                              }
                              className={`relative aspect-square overflow-hidden rounded-xl border ${
                                selected
                                  ? 'border-lavender-600 ring-2 ring-lavender-200'
                                  : 'border-stone-200 opacity-75 hover:opacity-100'
                              }`}
                            >
                              <img
                                src={m.thumbnailUrl}
                                alt={m.originalName}
                                className="h-full w-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-charcoal">Caption Tone</label>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(
                          ['aesthetic', 'funny', 'emotional', 'minimal', 'storytelling'] as CaptionTone[]
                        ).map((tone) => (
                          <button
                            key={tone}
                            type="button"
                            onClick={() => setCaptionTone(tone)}
                            className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize ${
                              captionTone === tone
                                ? 'bg-charcoal text-canvas'
                                : 'border border-stone-200 bg-canvas text-muted hover:text-charcoal'
                            }`}
                          >
                            {tone}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-charcoal">
                        Personal Note / Context (optional)
                      </label>
                      <textarea
                        rows={2}
                        placeholder="e.g., Caught the last train back after dinner"
                        value={customNote}
                        onChange={(e) => setCustomNote(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-stone-300 bg-canvas px-3.5 py-2 text-sm"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={generatingCaption}
                      onClick={handleGenerateCaptions}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-lavender-600 px-6 py-3 text-sm font-semibold text-white hover:bg-lavender-500 disabled:opacity-50"
                    >
                      {generatingCaption ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      Generate Captions & Hashtags
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="rounded-3xl border border-stone-200/80 bg-surface p-6 shadow-soft space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-charcoal">2. Edit & Copy</h2>
                      {generatedCaption && <MockBadge isMock={captionIsMock} />}
                    </div>

                    <textarea
                      rows={5}
                      value={generatedCaption}
                      onChange={(e) => setGeneratedCaption(e.target.value)}
                      placeholder="Your generated caption will appear here. You can edit every word freely..."
                      className="w-full rounded-2xl border border-stone-300 bg-canvas p-4 text-sm leading-relaxed text-charcoal"
                    />

                    <div>
                      <label className="block text-xs font-semibold text-charcoal">Hashtags</label>
                      <input
                        type="text"
                        value={captionHashtags.join(' ')}
                        onChange={(e) =>
                          setCaptionHashtags(
                            e.target.value
                              .split(/\s+/)
                              .map((s) => s.trim())
                              .filter(Boolean)
                          )
                        }
                        placeholder="#TripTale #TravelMemories"
                        className="mt-1 w-full rounded-xl border border-stone-300 bg-canvas px-3.5 py-2 text-xs text-lavender-600"
                      />
                    </div>

                    {captionAlts.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-muted">Alternative Variations</p>
                        {captionAlts.map((alt, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setGeneratedCaption(alt)}
                            className="block w-full rounded-xl border border-stone-200 bg-canvas p-3 text-left text-xs text-charcoal hover:border-lavender-300"
                          >
                            {alt}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        disabled={!generatedCaption.trim()}
                        onClick={() => {
                          navigator.clipboard.writeText(
                            `${generatedCaption}\n\n${captionHashtags.join(' ')}`.trim()
                          );
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1800);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-stone-300 bg-canvas px-5 py-2.5 text-xs font-semibold text-charcoal hover:bg-stone-100 disabled:opacity-50"
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'Copied to clipboard' : 'Copy Caption'}
                      </button>

                      <button
                        type="button"
                        disabled={!generatedCaption.trim() || savingCaption}
                        onClick={handleSaveCaption}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-charcoal px-5 py-2.5 text-xs font-semibold text-canvas hover:bg-stone-800 disabled:opacity-50"
                      >
                        {savingCaption ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        Save to Exports
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
