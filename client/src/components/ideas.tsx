import { Link } from 'react-router-dom';
import { Heart, Layers } from 'lucide-react';
import { IDEA_CATEGORY_LABELS, label, range } from '../lib/format';
import type { ContentIdea } from '../lib/types';
import { formatLabel } from './instagram';
import { MediaThumb } from './media';
import { ScoreBand, ScoreReasons } from './score';
import { MockBadge, Pill, TrendKindBadge } from './ui';

export const STATUS_TONE = { new: 'stone', saved: 'lavender', planned: 'peach', completed: 'green', dismissed: 'stone' } as const;

/** Clip mosaic: one hero shot and up to two supporting shots, so the idea reads as a sequence. */
function Mosaic({ idea, eager = false }: { idea: ContentIdea; eager?: boolean }) {
  const [hero, ...rest] = idea.clips;
  const side = rest.slice(0, 2);
  return (
    <div className="grid aspect-[16/10] grid-cols-3 grid-rows-2 gap-1 overflow-hidden rounded-xl bg-sunken">
      {hero ? (
        <MediaThumb
          mediaId={hero.mediaId}
          mediaType={hero.mediaType}
          alt={hero.filename}
          className="col-span-2 row-span-2"
          eager={eager}
          badge={hero.startSec !== null ? range(hero.startSec, hero.endSec) : undefined}
        />
      ) : (
        <div className="col-span-2 row-span-2 bg-stone-100" />
      )}
      {[0, 1].map((i) =>
        side[i] ? (
          <div key={side[i].id} className="relative">
            <MediaThumb mediaId={side[i].mediaId} mediaType={side[i].mediaType} alt={side[i].filename} className="h-full w-full" />
            {i === 1 && idea.clips.length > 3 && (
              <span className="absolute inset-0 flex items-center justify-center bg-charcoal/45 text-sm font-semibold text-white">+{idea.clips.length - 3}</span>
            )}
          </div>
        ) : (
          <div key={i} className="bg-stone-100" />
        )
      )}
    </div>
  );
}

export function IdeaCard({ idea, compact = false, eager = false }: { idea: ContentIdea; compact?: boolean; eager?: boolean }) {
  return (
    <Link
      to={`/ideas/${idea.id}`}
      className="group flex flex-col rounded-2xl border border-line bg-surface p-3 shadow-xs transition-all duration-150 hover:-translate-y-px hover:border-line-strong hover:shadow-card"
    >
      <div className="relative">
        <Mosaic idea={idea} eager={eager} />
        <div className="absolute right-2 top-2 rounded-full bg-surface shadow-xs">
          <ScoreBand score={idea.score} />
        </div>
        {idea.isFavorite && (
          <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-surface/95 shadow-xs" aria-label="Favorite">
            <Heart className="h-3.5 w-3.5 fill-peach-500 text-peach-500" />
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone="lavender">{IDEA_CATEGORY_LABELS[idea.category] ?? label(idea.category)}</Pill>
          <Pill>{label(formatLabel(idea.format))}</Pill>
          <MockBadge isMock={idea.isMock} />
          {idea.status !== 'new' && (
            <Pill tone={STATUS_TONE[idea.status]} dot>
              {label(idea.status)}
            </Pill>
          )}
        </div>
        <h3 className="mt-2.5 line-clamp-2 text-[15px] font-semibold leading-snug text-charcoal transition-colors group-hover:text-lavender-700">{idea.title}</h3>
        {!compact && <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">“{idea.hook}”</p>}
        <ScoreReasons idea={idea} className="mt-2.5" />
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1.5 pt-3 text-xs text-muted">
          <TrendKindBadge kind={idea.trendKind} />
          <span className="inline-flex items-center gap-1">
            <Layers className="h-3.5 w-3.5 text-faint" aria-hidden /> {idea.clips.length} clip{idea.clips.length === 1 ? '' : 's'}
          </span>
          {idea.tripName && <span className="truncate">· {idea.tripName}</span>}
        </div>
      </div>
    </Link>
  );
}
