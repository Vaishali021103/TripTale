import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Sparkles,
  Film,
  Images,
  MessageSquareQuote,
  Upload,
  Trash2,
  Loader2,
  MapPin,
  Calendar,
  Download,
  Copy,
  Check,
  Play,
  ArrowRight,
  Eye,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { MockBadge } from '../components/MockBadge';
import { MediaDropzone, type SelectedMediaFile } from '../components/MediaDropzone';
import { MediaPreviewModal } from '../components/MediaPreviewModal';
import { api } from '../services/api';
import type { CaptionTone, MediaItem, Moment, SystemHealth, Trip } from '../types';

export function TripWorkspacePage() {
  const { tripId } = useParams<{ tripId: string }>();
  const navigate = useNavigate();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [moments, setMoments] = useState<Moment[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [showUploader, setShowUploader] = useState(false);
  const [queuedFiles, setQueuedFiles] = useState<SelectedMediaFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [analyzingTrip, setAnalyzingTrip] = useState(false);
  const [analyzingItemId, setAnalyzingItemId] = useState<string | null>(null);
  const [previewMedia, setPreviewMedia] = useState<MediaItem | null>(null);

  const [quickTone, setQuickTone] = useState<CaptionTone>('aesthetic');
  const [quickCaption, setQuickCaption] = useState<{
    caption: string;
    hashtags: string[];
    isMock: boolean;
  } | null>(null);
  const [generatingCaption, setGeneratingCaption] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);

  async function loadWorkspace() {
    if (!tripId) return;
    try {
      setLoading(true);
      const [details, healthData] = await Promise.all([
        api.getTripDetails(tripId),
        api.getHealth().catch(() => null),
      ]);
      setTrip(details.trip);
      setMedia(details.media);
      setMoments(details.moments);
      setHealth(healthData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load trip');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWorkspace();
  }, [tripId]);

  const categories = useMemo(() => {
    const aiCats = Array.from(
      new Set(media.map((m) => m.category).filter((c) => c && c !== 'general'))
    );
    return ['all', 'photos', 'videos', ...aiCats];
  }, [media]);

  const filteredMedia = useMemo(() => {
    if (activeCategory === 'all') return media;
    if (activeCategory === 'photos') return media.filter((m) => m.kind === 'image');
    if (activeCategory === 'videos') return media.filter((m) => m.kind === 'video');
    return media.filter((m) => m.category === activeCategory);
  }, [media, activeCategory]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleUploadMore() {
    if (!tripId || queuedFiles.length === 0) return;
    try {
      setUploading(true);
      setUploadProgress(5);
      const uploaded = await api.uploadMediaWithProgress(
        tripId,
        queuedFiles.map((f) => f.file),
        (pct) => setUploadProgress(pct)
      );
      queuedFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
      setQueuedFiles([]);
      setShowUploader(false);
      setMedia((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteMedia(mediaId: string) {
    if (!tripId) return;
    try {
      await api.deleteMedia(tripId, mediaId);
      setMedia((prev) => prev.filter((m) => m.id !== mediaId));
      setSelectedIds((prev) => prev.filter((id) => id !== mediaId));
      if (previewMedia?.id === mediaId) setPreviewMedia(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete media');
    }
  }

  async function handleAnalyzeTrip() {
    if (!tripId) return;
    try {
      setAnalyzingTrip(true);
      setError(null);
      const res = await api.analyzeTrip(tripId);
      setMedia(res.media);
      setMoments(res.moments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setAnalyzingTrip(false);
    }
  }

  async function handleAnalyzeSingle(mediaId: string) {
    try {
      setAnalyzingItemId(mediaId);
      const updated = await api.analyzeMediaItem(mediaId);
      setMedia((prev) => prev.map((m) => (m.id === mediaId ? updated : m)));
      if (previewMedia?.id === mediaId) setPreviewMedia(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setAnalyzingItemId(null);
    }
  }

  async function handleQuickCaption() {
    if (!tripId) return;
    try {
      setGeneratingCaption(true);
      const res = await api.generateCaptions({
        tripId,
        mediaIds: selectedIds,
        tone: quickTone,
      });
      setQuickCaption({ caption: res.caption, hashtags: res.hashtags, isMock: res.isMock });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate caption');
    } finally {
      setGeneratingCaption(false);
    }
  }

  function openStudio(tab: 'reel' | 'photo' | 'caption', mediaIdsOverride?: string[]) {
    const ids = mediaIdsOverride ?? selectedIds;
    const query = new URLSearchParams({ tab });
    if (ids.length > 0) query.set('media', ids.join(','));
    navigate(`/trips/${tripId}/studio?${query.toString()}`);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas">
        <Navbar health={health} />
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="h-40 animate-pulse rounded-3xl bg-stone-200/60" />
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-56 animate-pulse rounded-3xl bg-stone-200/60" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="min-h-screen bg-canvas">
        <Navbar health={health} />
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <h1 className="text-2xl font-bold text-charcoal">Trip not found</h1>
          <p className="mt-2 text-sm text-muted">{error || 'This trip may have been deleted.'}</p>
          <Link
            to="/dashboard"
            className="mt-6 inline-flex rounded-full bg-charcoal px-6 py-2.5 text-sm font-semibold text-canvas"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas pb-16">
      <Navbar health={health} />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Trip Header */}
        <section className="rounded-3xl border border-stone-200/80 bg-surface p-6 shadow-soft sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 font-medium text-charcoal">
                  <MapPin className="h-3.5 w-3.5 text-peach-500" /> {trip.destination}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> {trip.startDate} → {trip.endDate}
                </span>
                <span>•</span>
                <span>{media.length} media items</span>
              </div>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-charcoal sm:text-3xl">
                {trip.name}
              </h1>
              {trip.aiSummary && <p className="mt-1.5 text-sm text-muted">{trip.aiSummary}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowUploader((v) => !v)}
                className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-canvas px-4 py-2.5 text-xs font-semibold text-charcoal hover:bg-stone-100"
              >
                <Upload className="h-3.5 w-3.5" />
                Add media
              </button>

              <button
                type="button"
                disabled={analyzingTrip || media.length === 0}
                onClick={handleAnalyzeTrip}
                className="inline-flex items-center gap-2 rounded-full bg-lavender-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-lavender-500 disabled:opacity-50"
              >
                {analyzingTrip ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Analyzing scenes...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Analyze Trip Media
                  </>
                )}
              </button>

              <Link
                to={`/trips/${trip.id}/export`}
                className="inline-flex items-center gap-2 rounded-full bg-charcoal px-5 py-2.5 text-xs font-semibold text-canvas hover:bg-stone-800"
              >
                <Download className="h-3.5 w-3.5" />
                Exports
              </Link>
            </div>
          </div>

          {showUploader && (
            <div className="mt-6 border-t border-stone-200 pt-6">
              <MediaDropzone
                files={queuedFiles}
                onFilesChange={setQueuedFiles}
                disabled={uploading}
              />
              {queuedFiles.length > 0 && (
                <div className="mt-4 flex items-center justify-end gap-3">
                  {uploading && (
                    <span className="text-xs font-medium text-lavender-600">
                      Uploading... {uploadProgress}%
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={handleUploadMore}
                    className="inline-flex items-center gap-2 rounded-full bg-charcoal px-6 py-2 text-xs font-semibold text-canvas hover:bg-stone-800 disabled:opacity-50"
                  >
                    {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    Upload {queuedFiles.length} file{queuedFiles.length === 1 ? '' : 's'}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {error && (
          <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Content Creation Actions Bar */}
        <section className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/80 bg-surface px-5 py-3.5">
          <div className="text-xs font-medium text-muted">
            {selectedIds.length > 0 ? (
              <span className="text-charcoal font-semibold">
                {selectedIds.length} selected for Studio
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="ml-2 text-lavender-600 hover:underline"
                >
                  Clear
                </button>
              </span>
            ) : (
              'Select photos or videos below, or jump straight into a creation studio:'
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openStudio('reel')}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-canvas px-4 py-1.5 text-xs font-semibold text-charcoal hover:border-lavender-300 hover:bg-lavender-50"
            >
              <Film className="h-3.5 w-3.5 text-lavender-600" />
              Create Reel
            </button>
            <button
              type="button"
              onClick={() => openStudio('photo')}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-canvas px-4 py-1.5 text-xs font-semibold text-charcoal hover:border-peach-300 hover:bg-peach-50"
            >
              <Images className="h-3.5 w-3.5 text-peach-500" />
              Photo Collage / Carousel
            </button>
            <button
              type="button"
              onClick={() => openStudio('caption')}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-canvas px-4 py-1.5 text-xs font-semibold text-charcoal hover:border-stone-400"
            >
              <MessageSquareQuote className="h-3.5 w-3.5 text-charcoal" />
              Caption Studio
            </button>
          </div>
        </section>

        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          {/* Left: Media Gallery */}
          <section className="lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-charcoal">Uploaded Media</h2>
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Media categories">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`rounded-full px-3.5 py-1 text-xs font-medium capitalize transition ${
                      activeCategory === cat
                        ? 'bg-charcoal text-canvas'
                        : 'bg-surface border border-stone-200 text-muted hover:text-charcoal'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredMedia.length === 0 ? (
              <div className="mt-4 rounded-3xl border border-dashed border-stone-300 bg-surface p-12 text-center">
                <p className="text-sm font-medium text-charcoal">No media in this view yet.</p>
                <p className="mt-1 text-xs text-muted">
                  Click "Add media" above to upload travel photos and videos.
                </p>
              </div>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredMedia.map((item) => {
                  const isSelected = selectedIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`group relative overflow-hidden rounded-2xl border bg-surface shadow-sm transition ${
                        isSelected
                          ? 'border-lavender-500 ring-2 ring-lavender-200'
                          : 'border-stone-200/90 hover:shadow-soft'
                      }`}
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-stone-100">
                        <img
                          src={item.thumbnailUrl}
                          alt={item.originalName}
                          onClick={() => setPreviewMedia(item)}
                          className="h-full w-full cursor-pointer object-cover transition-transform duration-300 group-hover:scale-105"
                        />

                        {item.kind === 'video' && (
                          <div className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-charcoal/75 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                            <Play className="h-3 w-3 fill-white" />
                            {item.durationSec ? `${item.durationSec}s` : 'Video'}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => toggleSelect(item.id)}
                          aria-label={isSelected ? `Deselect ${item.originalName}` : `Select ${item.originalName}`}
                          className={`absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold transition ${
                            isSelected
                              ? 'border-lavender-600 bg-lavender-600 text-white'
                              : 'border-white/80 bg-white/85 text-charcoal hover:bg-white'
                          }`}
                        >
                          {isSelected ? '✓' : '+'}
                        </button>
                      </div>

                      <div className="p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-xs font-semibold text-charcoal">
                            {item.analysis?.detectedMoment || item.originalName}
                          </p>
                          <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium capitalize text-muted">
                            {item.category}
                          </span>
                        </div>

                        {item.analysis && (
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted">
                            {item.analysis.sceneSummary}
                          </p>
                        )}

                        <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-2.5">
                          <button
                            type="button"
                            onClick={() => setPreviewMedia(item)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-muted hover:text-charcoal"
                          >
                            <Eye className="h-3 w-3" /> Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMedia(item.id)}
                            aria-label={`Delete ${item.originalName}`}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3 w-3" /> Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right: AI Moments & Quick Caption */}
          <aside className="space-y-6 lg:col-span-4">
            {/* Suggested Moments */}
            <div className="rounded-3xl border border-stone-200/80 bg-surface p-5 shadow-soft">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-charcoal">Suggested Moments</h2>
                {moments[0] && <MockBadge isMock={moments[0].isMock} />}
              </div>

              {moments.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-stone-200 bg-canvas p-5 text-center">
                  <Sparkles className="mx-auto h-5 w-5 text-lavender-500" />
                  <p className="mt-2 text-xs font-medium text-charcoal">
                    No moments detected yet
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    Click "Analyze Trip Media" to uncover highlights from your uploaded gallery.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {moments.map((moment) => (
                    <div
                      key={moment.id}
                      className="rounded-2xl border border-stone-200/80 bg-canvas p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-charcoal">{moment.title}</h3>
                        <span className="rounded-full bg-peach-50 px-2 py-0.5 text-[10px] font-semibold capitalize text-amber-900">
                          {moment.category}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        {moment.description}
                      </p>
                      <p className="mt-2 text-xs italic text-charcoal">
                        "{moment.suggestedCaption}"
                      </p>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openStudio('reel', moment.mediaIds)}
                          className="inline-flex items-center gap-1 rounded-full bg-charcoal px-3 py-1 text-[11px] font-semibold text-canvas hover:bg-stone-800"
                        >
                          Make Reel <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openStudio('caption', moment.mediaIds)}
                          className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-surface px-3 py-1 text-[11px] font-semibold text-charcoal hover:bg-stone-100"
                        >
                          Caption
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Caption Generator */}
            <div className="rounded-3xl border border-stone-200/80 bg-surface p-5 shadow-soft">
              <h2 className="text-base font-bold text-charcoal">Quick Caption</h2>
              <p className="mt-1 text-xs text-muted">
                Generate a caption using {selectedIds.length > 0 ? `${selectedIds.length} selected items` : 'your trip gallery'}.
              </p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {(['aesthetic', 'funny', 'emotional', 'minimal', 'storytelling'] as CaptionTone[]).map(
                  (tone) => (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => setQuickTone(tone)}
                      className={`rounded-full px-3 py-1 text-[11px] font-medium capitalize ${
                        quickTone === tone
                          ? 'bg-lavender-600 text-white'
                          : 'bg-canvas border border-stone-200 text-muted hover:text-charcoal'
                      }`}
                    >
                      {tone}
                    </button>
                  )
                )}
              </div>

              <button
                type="button"
                disabled={generatingCaption || media.length === 0}
                onClick={handleQuickCaption}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-charcoal px-4 py-2.5 text-xs font-semibold text-canvas hover:bg-stone-800 disabled:opacity-50"
              >
                {generatingCaption ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <MessageSquareQuote className="h-3.5 w-3.5" />
                )}
                Generate Quick Caption
              </button>

              {quickCaption && (
                <div className="mt-4 space-y-2.5 rounded-2xl border border-stone-200 bg-canvas p-4">
                  <div className="flex items-center justify-between">
                    <MockBadge isMock={quickCaption.isMock} />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          `${quickCaption.caption}\n\n${quickCaption.hashtags.join(' ')}`
                        );
                        setCopiedCaption(true);
                        setTimeout(() => setCopiedCaption(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-lavender-600"
                    >
                      {copiedCaption ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedCaption ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-charcoal">{quickCaption.caption}</p>
                  <p className="text-[11px] text-lavender-600">{quickCaption.hashtags.join(' ')}</p>
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>

      <MediaPreviewModal
        media={previewMedia}
        onClose={() => setPreviewMedia(null)}
        onAnalyze={handleAnalyzeSingle}
        onDelete={handleDeleteMedia}
        analyzing={analyzingItemId === previewMedia?.id}
      />
    </div>
  );
}
