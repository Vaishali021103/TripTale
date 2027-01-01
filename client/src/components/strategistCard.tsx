import { createContext, useContext } from 'react';
import { RotateCcw } from 'lucide-react';
import type { ContentIdea, DismissReason } from '../lib/types';
import { dismissEffect, DismissMenu } from './dismiss';
import { IdeaCard } from './ideas';
import { MediaThumb } from './media';

/** What each format is good for, so the choice between a Reel and a carousel is an informed one. */
export function formatTradeoff(idea: ContentIdea): string {
  const photos = idea.clips.filter((c) => c.mediaType === 'photo').length;
  switch (idea.format) {
    case 'reel':
      return 'Reel · reach: shown to people who don’t follow you yet';
    case 'carousel':
      return photos >= 6 ? 'Photo dump · saves and shares from followers' : 'Carousel · saves and shares from followers';
    case 'story':
      return 'Story · replies from people who already follow you';
    case 'series':
      return 'Series · brings people back for the next part';
    default:
      return 'Single post · simple, stays on your grid';
  }
}

/** Where the idea comes from: the trend (with its kind) or an original concept. */
export function ideaSource(idea: ContentIdea): string {
  if (idea.trendKind === 'verified') return `Verified trend${idea.trendTitle ? `: ${idea.trendTitle}` : ''}`;
  if (idea.trendKind === 'evergreen') return `Proven format${idea.trendTitle ? `: ${idea.trendTitle}` : ''} (not a trend claim)`;
  return 'Original idea, not tied to a trend';
}

interface DismissState {
  dismissed: Map<string, DismissReason>;
  dismiss: (idea: ContentIdea, r: DismissReason) => void;
  undo: (idea: ContentIdea) => void;
}
export const StrategistDismissCtx = createContext<DismissState | null>(null);

/**
 * An idea card with its evidence: the clips it's built from, where the format comes from, what the format
 * is good for, the slide order for carousels, and a "Not for me" with consequences. Dismissed cards stay
 * where they were (no reshuffle) until the page is refreshed.
 */
export function StrategistIdeaCard({ idea }: { idea: ContentIdea }) {
  const ctx = useContext(StrategistDismissCtx);
  const reason = ctx?.dismissed.get(idea.id);
  const slides = idea.format === 'carousel' ? idea.clips.slice(0, 10) : [];
  if (reason)
    return (
      <div className="flex min-h-[200px] flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-canvas p-5 text-center">
        <p className="text-sm font-semibold text-charcoal">Dismissed “{idea.title}”</p>
        <p className="mt-1 text-xs text-muted">{dismissEffect(reason)}.</p>
        <button onClick={() => ctx?.undo(idea)} className="mt-3 inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-lavender-700 hover:bg-lavender-50">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Undo
        </button>
      </div>
    );
  return (
    <div className="flex flex-col gap-2">
      <IdeaCard idea={idea} />
      <div className="rounded-xl border border-line bg-surface px-3 py-2.5 text-xs">
        <p className="font-semibold text-charcoal">{formatTradeoff(idea)}</p>
        <p className="mt-0.5 text-muted">{ideaSource(idea)}</p>
        <div className="mt-2 flex items-center gap-2">
          <span className="flex -space-x-1.5" aria-hidden>
            {idea.clips.slice(0, 4).map((c) => (
              <MediaThumb key={c.id} mediaId={c.mediaId} mediaType={c.mediaType} alt="" className="h-6 w-6 rounded ring-2 ring-surface [&_span]:hidden" />
            ))}
          </span>
          <span className="min-w-0 text-muted">
            Uses {idea.clips.length} clip{idea.clips.length === 1 ? '' : 's'} from your trip
          </span>
        </div>
        {ctx && (
          <div className="mt-1.5 flex justify-end whitespace-nowrap border-t border-line pt-1.5">
            <DismissMenu onPick={(r) => ctx.dismiss(idea, r)} />
          </div>
        )}
        {slides.length > 1 && (
          <p className="mt-2 text-muted">
            <span className="font-semibold text-charcoal">Slide order: </span>
            {slides.map((c, i) => `${i + 1} ${i === 0 ? 'cover' : c.role && !/^part|^build$/i.test(c.role) ? c.role : c.mediaType === 'video' ? 'clip' : 'photo'}`).join(' · ')}
          </p>
        )}
      </div>
    </div>
  );
}
