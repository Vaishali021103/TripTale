import { Link } from 'react-router-dom';
import { Heart, Layers } from 'lucide-react';
import { IDEA_CATEGORY_LABELS, label, range } from '../lib/format';
import type { ContentIdea } from '../lib/types';
import { MediaThumb } from './media';
import { MockBadge, Pill, ScoreRing, TrendKindBadge } from './ui';

const STATUS_TONE = { new: 'stone', saved: 'lavender', planned: 'peach', completed: 'green', dismissed: 'stone' } as const;

export function IdeaCard({ idea, compact = false }: { idea: ContentIdea; compact?: boolean }) {
  const thumbs = idea.clips.slice(0, compact ? 3 : 4);
  return (
    <Link
      to={`/ideas/${idea.id}`}
      className="group flex flex-col rounded-3xl border border-stone-200/80 bg-surface p-4 shadow-soft transition hover:-translate-y-0.5 hover:shadow-card"
    >
      <div className="grid grid-cols-4 gap-1.5 overflow-hidden rounded-2xl">
        {thumbs.map((c) => (
          <MediaThumb
            key={c.id}
            mediaId={c.mediaId}
            mediaType={c.mediaType}
            alt={c.filename}
            className="aspect-[3/4]"
            badge={c.startSec !== null ? range(c.startSec, c.endSec) : undefined}
          />
        ))}
        {Array.from({ length: Math.max(0, (compact ? 3 : 4) - thumbs.length) }).map((_, i) => (
          <div key={i} className="aspect-[3/4] bg-stone-100" />
        ))}
      </div>
      <div className="mt-3 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill tone="lavender">{IDEA_CATEGORY_LABELS[idea.category] ?? label(idea.category)}</Pill>
            <Pill>{idea.format}</Pill>
            {idea.status !== 'new' && <Pill tone={STATUS_TONE[idea.status]}>{idea.status}</Pill>}
            {idea.isFavorite && <Heart className="h-3.5 w-3.5 fill-peach-400 text-peach-400" aria-label="Favorite" />}
          </div>
          <h3 className="mt-2 line-clamp-2 font-semibold leading-snug text-charcoal group-hover:text-lavender-600">{idea.title}</h3>
          {!compact && <p className="mt-1 line-clamp-2 text-sm text-muted">“{idea.hook}”</p>}
        </div>
        <ScoreRing score={idea.score} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <TrendKindBadge kind={idea.trendKind} />
        <span className="inline-flex items-center gap-1">
          <Layers className="h-3 w-3" /> {idea.clips.length} clip{idea.clips.length === 1 ? '' : 's'}
        </span>
        {idea.tripName && <span>· {idea.tripName}</span>}
        <MockBadge isMock={idea.isMock} />
      </div>
    </Link>
  );
}
