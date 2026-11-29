import { X, Sparkles, Loader2, Trash2 } from 'lucide-react';
import type { MediaItem } from '../types';
import { MockBadge } from './MockBadge';

interface MediaPreviewModalProps {
  media: MediaItem | null;
  onClose: () => void;
  onAnalyze?: (mediaId: string) => void;
  onDelete?: (mediaId: string) => void;
  analyzing?: boolean;
}

export function MediaPreviewModal({
  media,
  onClose,
  onAnalyze,
  onDelete,
  analyzing = false,
}: MediaPreviewModalProps) {
  if (!media) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${media.originalName}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative grid max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-3xl bg-surface shadow-card md:grid-cols-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-charcoal/80 text-white hover:bg-charcoal"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center justify-center bg-stone-950 md:col-span-3">
          {media.kind === 'image' ? (
            <img
              src={media.url}
              alt={media.originalName}
              className="max-h-[60vh] w-full object-contain md:max-h-[85vh]"
            />
          ) : (
            <video
              src={media.url}
              controls
              autoPlay
              className="max-h-[60vh] w-full object-contain md:max-h-[85vh]"
            />
          )}
        </div>

        <div className="flex flex-col justify-between overflow-y-auto p-6 md:col-span-2">
          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted">
                {media.kind === 'video' ? 'Video Clip' : 'Photo'} • {media.category}
              </p>
              <h3 className="mt-1 break-words text-lg font-semibold text-charcoal">
                {media.originalName}
              </h3>
              <p className="mt-1 text-xs text-muted">
                {media.width && media.height ? `${media.width} × ${media.height}` : 'Dimensions pending'}
                {media.durationSec ? ` • ${media.durationSec}s` : ''}
              </p>
            </div>

            {media.analysis ? (
              <div className="space-y-3 rounded-2xl border border-stone-200 bg-canvas p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-charcoal">AI Scene Understanding</span>
                  <MockBadge isMock={media.analysis.isMock} />
                </div>
                <p className="text-sm font-medium text-charcoal">{media.analysis.detectedMoment}</p>
                <p className="text-xs leading-relaxed text-muted">{media.analysis.sceneSummary}</p>
                <div className="rounded-xl bg-surface p-3 text-xs italic text-charcoal">
                  "{media.analysis.suggestedCaption}"
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {media.analysis.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-stone-200/70 px-2.5 py-0.5 text-[11px] font-medium text-charcoal"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-canvas p-4 text-xs text-muted">
                Not analyzed yet. Run AI analysis to identify scenes, moments, and captions.
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center gap-2 border-t border-stone-200 pt-4">
            {onAnalyze && (
              <button
                type="button"
                disabled={analyzing}
                onClick={() => onAnalyze(media.id)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-charcoal px-4 py-2.5 text-xs font-semibold text-canvas hover:bg-stone-800 disabled:opacity-60"
              >
                {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {media.analysis ? 'Re-analyze' : 'Analyze with AI'}
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(media.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
