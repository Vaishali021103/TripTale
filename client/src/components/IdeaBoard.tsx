import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightLeft, GripVertical, Heart, Layers } from 'lucide-react';
import { IDEA_CATEGORY_LABELS, label } from '../lib/format';
import type { ContentIdea, IdeaStatus } from '../lib/types';
import { formatLabel } from './instagram';
import { MediaThumb } from './media';
import { Menu } from './overlay';
import { DateChip } from './planning';
import { ScoreBand } from './score';
import { cn, IconButton, MockBadge, Pill } from './ui';

/**
 * Kanban board for the idea workflow (pattern from Linear / Trello): drag a card to change its status.
 * Every card also has a "Move to…" menu, so the board works with a keyboard, a screen reader or touch.
 */

export const BOARD_COLUMNS: Array<{ key: IdeaStatus; label: string; hint: string; dot: string }> = [
  // One-line entry policy per column: what has happened to a card that sits here
  { key: 'new', label: 'New', hint: 'Suggested, not reviewed yet', dot: 'bg-stone-400' },
  { key: 'saved', label: 'Saved', hint: 'Worth making, no date yet', dot: 'bg-lavender-500' },
  { key: 'planned', label: 'Planned', hint: 'Has a publish date', dot: 'bg-peach-500' },
  { key: 'completed', label: 'Posted', hint: 'Live on Instagram', dot: 'bg-emerald-500' },
];

function BoardCard({
  idea,
  onMove,
  onSchedule,
  dragging,
  setDragging,
}: {
  idea: ContentIdea;
  onMove: (s: IdeaStatus) => void;
  onSchedule?: (d: string | null) => void;
  dragging: boolean;
  setDragging: (id: string | null) => void;
}) {
  const hero = idea.clips[0];
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/idea-id', idea.id);
        e.dataTransfer.effectAllowed = 'move';
        setDragging(idea.id);
      }}
      onDragEnd={() => setDragging(null)}
      className={cn('group rounded-xl border border-line bg-surface shadow-xs transition', dragging ? 'rotate-1 opacity-50' : 'hover:border-line-strong hover:shadow-soft')}
    >
      <div className="flex items-start gap-2 p-2.5">
        <GripVertical className="mt-1 h-4 w-4 shrink-0 cursor-grab text-faint opacity-0 transition group-hover:opacity-100" aria-hidden />
        {hero && <MediaThumb mediaId={hero.mediaId} mediaType={hero.mediaType} alt="" className="h-14 w-11 shrink-0 rounded-lg" />}
        <div className="min-w-0 flex-1">
          <Link to={`/ideas/${idea.id}`} className="line-clamp-2 text-[13px] font-semibold leading-snug text-charcoal hover:text-lavender-700">
            {idea.title}
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <Pill className="!h-5 !px-1.5 !text-[11px]">{label(formatLabel(idea.format))}</Pill>
            <span className="truncate text-[11px] text-muted">{IDEA_CATEGORY_LABELS[idea.category] ?? label(idea.category)}</span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-muted">
            <ScoreBand score={idea.score} className="!px-1.5 !py-px !text-[11px]" />
            <span className="inline-flex items-center gap-0.5">
              <Layers className="h-3 w-3" aria-hidden /> {idea.clips.length}
            </span>
            {idea.isFavorite && <Heart className="h-3 w-3 fill-peach-500 text-peach-500" aria-label="Favorite" />}
            <MockBadge isMock={idea.isMock} />
          </div>
          {idea.status === 'planned' && onSchedule && (
            <div className="mt-2">
              <DateChip value={idea.plannedFor} onChange={onSchedule} title={idea.title} />
            </div>
          )}
        </div>
        <Menu
          items={BOARD_COLUMNS.filter((c) => c.key !== idea.status).map((c) => ({
            label: `Move to ${c.label}`,
            icon: <span className={cn('inline-block h-2 w-2 rounded-full', c.dot)} />,
            onSelect: () => onMove(c.key),
          }))}
          trigger={(p) => (
            <IconButton {...p} label={`Move “${idea.title}”`} size="sm" className="-mr-1 -mt-1 opacity-60 group-hover:opacity-100">
              <ArrowRightLeft />
            </IconButton>
          )}
        />
      </div>
    </li>
  );
}

export function IdeaBoard({
  ideas,
  onMove,
  onSchedule,
  perWeek,
}: {
  ideas: ContentIdea[];
  onMove: (idea: ContentIdea, status: IdeaStatus) => void;
  onSchedule?: (idea: ContentIdea, date: string | null) => void;
  /** Weekly goal; Planned gets a gentle note past two weeks of posts */
  perWeek?: number | null;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<IdeaStatus | null>(null);
  useEffect(() => {
    const end = () => setDragging(null);
    window.addEventListener('dragend', end);
    window.addEventListener('drop', end);
    return () => {
      window.removeEventListener('dragend', end);
      window.removeEventListener('drop', end);
    };
  }, []);
  return (
    <div className="scroll-thin relative -mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0" tabIndex={0} role="region" aria-label="Board columns, scrolls sideways">
      <div className="grid min-w-[880px] grid-cols-4 gap-4">
        {BOARD_COLUMNS.map((col) => {
          const items = ideas.filter((i) => i.status === col.key);
          return (
            <section
              key={col.key}
              aria-label={`${col.label} (${items.length})`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(col.key);
              }}
              onDragLeave={() => setOver((o) => (o === col.key ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                // The card unmounts from its old column before dragend fires, so clear here too
                setDragging(null);
                const id = e.dataTransfer.getData('text/idea-id');
                const idea = ideas.find((i) => i.id === id);
                if (idea && idea.status !== col.key) onMove(idea, col.key);
              }}
              className={cn('flex min-h-[420px] flex-col rounded-2xl border bg-sunken/60 p-2.5 transition-colors', over === col.key ? 'border-lavender-300 bg-lavender-50/60' : 'border-transparent')}
            >
              <header className="flex items-center gap-2 px-1.5 pb-2.5 pt-1">
                <span className={cn('h-2 w-2 rounded-full', col.dot)} aria-hidden />
                <h3 className="text-[13px] font-semibold text-charcoal">{col.label}</h3>
                <span className="tabular text-xs text-muted">{items.length}</span>
              </header>
              <p className="-mt-1.5 px-1.5 pb-2.5 text-[11px] text-muted">{col.hint}</p>
              {col.key === 'planned' && perWeek && items.length > perWeek * 2 && (
                <p className="mx-1 mb-2 rounded-lg bg-amber-50 px-2 py-1.5 text-[11px] text-amber-800">
                  That’s over two weeks of posts at {perWeek} a week. Consider moving some back to Saved.
                </p>
              )}
              <ul className="flex flex-1 flex-col gap-2">
                {items.map((i) => (
                  <BoardCard
                    key={i.id}
                    idea={i}
                    onMove={(s) => onMove(i, s)}
                    onSchedule={onSchedule ? (d) => onSchedule(i, d) : undefined}
                    dragging={dragging === i.id}
                    setDragging={setDragging}
                  />
                ))}
                {items.length === 0 && (
                  <li className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line-strong px-3 py-8 text-center text-xs text-faint">
                    {dragging ? 'Drop here' : 'No ideas here yet'}
                  </li>
                )}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
