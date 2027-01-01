import { useMemo, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Film, Layers, Plane, X } from 'lucide-react';
import { addDays, fromISODate, runway, shortDay, startOfMonth, startOfWeek, toISODate, today } from '../lib/dates';
import { label } from '../lib/format';
import type { ContentIdea, Trip } from '../lib/types';
import { formatLabel } from './instagram';
import { MediaThumb } from './media';
import { cn, IconButton, Segmented } from './ui';

/**
 * Publish-date chip: shows the date (or "Pick a date") and opens the native date picker, which is also
 * the non-drag way to schedule (WCAG 2.5.7).
 */
export function DateChip({ value, onChange, title, iconOnly = false }: { value: string | null | undefined; onChange: (d: string | null) => void; title: string; iconOnly?: boolean }) {
  return (
    <span className="relative inline-flex items-center">
      <label
        className={cn(
          'inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-1.5 text-[11px] font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-lavender-600',
          value ? 'border-peach-200 bg-peach-50 text-peach-700' : 'border-dashed border-line-strong text-muted hover:text-charcoal'
        )}
      >
        <CalendarDays className="h-3 w-3" aria-hidden />
        {iconOnly ? <span className="sr-only">{value ? `Change date (${shortDay(value)})` : 'Pick a date'}</span> : value ? shortDay(value) : 'Pick a date'}
        <input type="date" className="sr-only" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} aria-label={`Publish date for “${title}”`} />
      </label>
      {value && (
        <button onClick={() => onChange(null)} className="hit-44 ml-0.5 flex h-6 w-6 items-center justify-center rounded text-faint hover:text-charcoal" aria-label={`Remove the publish date from “${title}”`}>
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}

/** "12 ideas ready ≈ 4 weeks at 3 a week". */
export function RunwayNote({ ideas, perWeek, className }: { ideas: ContentIdea[]; perWeek: number | null | undefined; className?: string }) {
  const ready = ideas.filter((i) => i.status === 'saved' || i.status === 'planned').length;
  const r = runway(ready, perWeek);
  if (!r) return null;
  return (
    <p className={cn('text-xs text-muted', className)}>
      <span className="font-semibold text-charcoal">{ready} ideas ready</span> ≈ {r.label} of posts at {perWeek} a week
    </p>
  );
}

const idDrag = 'text/idea-id';

/** inDay: the card sits on a calendar day, so the date is implied and space is tight. */
function CalendarCard({ idea, onSchedule, compact = false, inDay = false }: { idea: ContentIdea; onSchedule: (d: string | null) => void; compact?: boolean; inDay?: boolean }) {
  const hero = idea.clips[0];
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(idDrag, idea.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      className="group rounded-lg border border-line bg-surface p-1.5 shadow-xs hover:border-line-strong"
    >
      <div className="flex items-start gap-1.5">
        {hero && !compact && !inDay && <MediaThumb mediaId={hero.mediaId} mediaType={hero.mediaType} alt="" className="h-10 w-8 shrink-0 rounded" />}
        <div className="min-w-0 flex-1">
          <Link to={`/ideas/${idea.id}`} className="line-clamp-2 text-[12px] font-semibold leading-snug text-charcoal hover:text-lavender-700">
            {idea.title}
          </Link>
          <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-muted">
            {idea.format === 'carousel' ? <Layers className="h-3 w-3" aria-hidden /> : <Film className="h-3 w-3" aria-hidden />}
            {label(formatLabel(idea.format))}
            {idea.status === 'completed' && <span className="font-semibold text-emerald-700"> · Posted</span>}
          </p>
        </div>
      </div>
      {!compact && (
        <div className="mt-1.5">
          <DateChip value={idea.plannedFor} onChange={onSchedule} title={idea.title} iconOnly={inDay} />
        </div>
      )}
    </li>
  );
}

/**
 * Posting calendar (pattern from Later / Planoly): drag an idea onto a day, or use its date chip.
 * A band shows when each trip happened, because travel content is shot in bursts and posted for weeks after.
 */
export function IdeaCalendar({
  ideas,
  trips,
  perWeek,
  onSchedule,
}: {
  ideas: ContentIdea[];
  trips: Trip[];
  perWeek: number | null | undefined;
  onSchedule: (idea: ContentIdea, date: string | null) => void;
}) {
  const [mode, setMode] = useState<'week' | 'month'>('week');
  const [anchor, setAnchor] = useState(() => new Date());
  const [over, setOver] = useState<string | null>(null);

  const days = useMemo(() => {
    if (mode === 'week') {
      const s = startOfWeek(anchor);
      return Array.from({ length: 7 }, (_, i) => toISODate(addDays(s, i)));
    }
    const first = startOfWeek(startOfMonth(anchor));
    return Array.from({ length: 42 }, (_, i) => toISODate(addDays(first, i)));
  }, [mode, anchor]);
  const month = anchor.getMonth();
  const byDay = useMemo(() => {
    const m = new Map<string, ContentIdea[]>();
    for (const i of ideas) if (i.plannedFor) m.set(i.plannedFor.slice(0, 10), [...(m.get(i.plannedFor.slice(0, 10)) ?? []), i]);
    return m;
  }, [ideas]);
  const unscheduled = ideas.filter((i) => !i.plannedFor && (i.status === 'saved' || i.status === 'planned'));
  const first = days[0];
  const last = days[days.length - 1];
  const bands = trips.filter((t) => t.startDate && (t.endDate ?? t.startDate) >= first && t.startDate <= last);
  const inTrip = (d: string) => bands.find((t) => t.startDate! <= d && (t.endDate ?? t.startDate!) >= d);
  const weekPlanned = mode === 'week' ? days.reduce((n, d) => n + (byDay.get(d)?.length ?? 0), 0) : 0;

  const drop = (d: string | null) => (e: DragEvent) => {
    e.preventDefault();
    setOver(null);
    const idea = ideas.find((i) => i.id === e.dataTransfer.getData(idDrag));
    if (idea && (idea.plannedFor ?? null) !== d) onSchedule(idea, d);
  };
  const step = (n: number) => setAnchor((a) => (mode === 'week' ? addDays(a, 7 * n) : new Date(a.getFullYear(), a.getMonth() + n, 1)));
  const title =
    mode === 'week'
      ? `${fromISODate(first).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${fromISODate(last).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
      : anchor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
      <section aria-label="Posting calendar" className="min-w-0 rounded-2xl border border-line bg-surface p-3 shadow-xs sm:p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <IconButton label={mode === 'week' ? 'Previous week' : 'Previous month'} size="sm" onClick={() => step(-1)}>
            <ChevronLeft />
          </IconButton>
          <IconButton label={mode === 'week' ? 'Next week' : 'Next month'} size="sm" onClick={() => step(1)}>
            <ChevronRight />
          </IconButton>
          <h3 className="text-sm font-semibold text-charcoal" aria-live="polite">
            {title}
          </h3>
          <button onClick={() => setAnchor(new Date())} className="h-8 rounded-lg px-2 text-xs font-semibold text-lavender-700 hover:bg-lavender-50">
            Today
          </button>
          <div className="ml-auto flex items-center gap-3">
            {mode === 'week' && perWeek ? (
              <span className={cn('text-xs font-semibold', weekPlanned >= perWeek ? 'text-emerald-700' : 'text-muted')}>
                {weekPlanned} of {perWeek} planned this week
              </span>
            ) : null}
            <Segmented
              label="Calendar range"
              value={mode}
              onChange={setMode}
              items={[
                { key: 'week', label: 'Week' },
                { key: 'month', label: 'Month' },
              ]}
            />
          </div>
        </div>
        {/* Focusable so keyboard users can scroll it sideways even when a week has no cards (WCAG 2.1.1) */}
        <div className="scroll-thin relative -mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0" tabIndex={0} role="region" aria-label="Calendar days, scrolls sideways">
          <ol className={cn('grid min-w-[700px] grid-cols-7 gap-1.5')}>
            {days.map((d) => {
              const date = fromISODate(d);
              const items = byDay.get(d) ?? [];
              const trip = inTrip(d);
              const isToday = d === today();
              const dim = mode === 'month' && date.getMonth() !== month;
              return (
                <li
                  key={d}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOver(d);
                  }}
                  onDragLeave={() => setOver((o) => (o === d ? null : o))}
                  onDrop={drop(d)}
                  className={cn(
                    'flex flex-col rounded-xl border p-1.5 transition-colors',
                    mode === 'week' ? 'min-h-[260px]' : 'min-h-[104px]',
                    over === d ? 'border-lavender-400 bg-lavender-50' : 'border-line bg-canvas/60',
                    dim && 'opacity-50'
                  )}
                  aria-label={`${date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}: ${items.length ? `${items.length} planned` : 'nothing planned'}${trip ? `, during ${trip.name}` : ''}`}
                >
                  <div className="flex items-baseline justify-between px-0.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                    <span className={cn('tabular flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-bold', isToday ? 'bg-charcoal text-white' : 'text-charcoal')}>{date.getDate()}</span>
                  </div>
                  {trip && (
                    <span className="mt-1 flex items-center gap-1 truncate rounded bg-sky-50 px-1 py-0.5 text-[10px] font-semibold text-sky-800" title={`Trip: ${trip.name}`}>
                      <Plane className="h-2.5 w-2.5 shrink-0" aria-hidden /> <span className="truncate">{trip.name}</span>
                    </span>
                  )}
                  <ul className="mt-1.5 flex flex-1 flex-col gap-1">
                    {items.map((i) => (
                      <CalendarCard key={i.id} idea={i} compact={mode === 'month'} inDay onSchedule={(dt) => onSchedule(i, dt)} />
                    ))}
                  </ul>
                </li>
              );
            })}
          </ol>
        </div>
        <p className="mt-3 text-xs text-muted">Drag an idea onto a day, or use its date chip. Giving an idea a date moves it to Planned.</p>
      </section>

      <aside
        aria-label="Ideas without a date"
        onDragOver={(e) => {
          e.preventDefault();
          setOver('tray');
        }}
        onDragLeave={() => setOver((o) => (o === 'tray' ? null : o))}
        onDrop={drop(null)}
        className={cn('rounded-2xl border p-3 transition-colors', over === 'tray' ? 'border-lavender-400 bg-lavender-50' : 'border-line bg-sunken/60')}
      >
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-charcoal">
          <CalendarPlus className="h-4 w-4 text-lavender-600" aria-hidden /> No date yet
          <span className="tabular text-xs font-normal text-muted">{unscheduled.length}</span>
        </h3>
        <RunwayNote ideas={ideas} perWeek={perWeek} className="mt-1" />
        {unscheduled.length ? (
          <ul className="mt-3 flex flex-col gap-1.5">
            {unscheduled.map((i) => (
              <CalendarCard key={i.id} idea={i} onSchedule={(d) => onSchedule(i, d)} />
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-muted">Saved and planned ideas without a date show up here. Drop one here to take its date off.</p>
        )}
      </aside>
    </div>
  );
}

/**
 * Instagram profile-grid preview (Planoly's core view): how the next posts will sit on the profile, newest
 * top-left, next to what's already posted from TripTale. Portrait 3:4 tiles like the current profile grid.
 */
export function ProfileGridPreview({ ideas }: { ideas: ContentIdea[] }) {
  const upcoming = ideas
    .filter((i) => i.status === 'planned')
    .sort((a, b) => (b.plannedFor ?? '9999').localeCompare(a.plannedFor ?? '9999'));
  const posted = ideas.filter((i) => i.status === 'completed').sort((a, b) => (b.plannedFor ?? '').localeCompare(a.plannedFor ?? ''));
  const tiles = [...upcoming, ...posted];
  return (
    <section aria-label="Profile grid preview" className="mx-auto max-w-[520px]">
      <div className="mb-4 flex items-center gap-3">
        <span className="h-14 w-14 rounded-full bg-gradient-to-br from-lavender-300 to-peach-300 ring-2 ring-surface" aria-hidden />
        <div>
          <p className="text-sm font-semibold text-charcoal">Your profile, once these are posted</p>
          <p className="text-xs text-muted">
            {upcoming.length} planned · {posted.length} posted from TripTale. Newest first, like Instagram.
          </p>
        </div>
      </div>
      {tiles.length ? (
        <ol className="grid grid-cols-3 gap-0.5 overflow-hidden rounded-xl">
          {tiles.map((i) => {
            const hero = i.clips[0];
            const planned = i.status === 'planned';
            return (
              <li key={i.id} className="relative">
                <Link to={`/ideas/${i.id}`} className="group block" aria-label={`${i.title}, ${planned ? (i.plannedFor ? `planned for ${shortDay(i.plannedFor)}` : 'planned, no date') : 'posted'}`}>
                  {hero ? (
                    <MediaThumb mediaId={hero.mediaId} mediaType={hero.mediaType} alt="" className={cn('aspect-[3/4] w-full transition group-hover:opacity-90', !planned && 'saturate-[0.6]')} />
                  ) : (
                    <div className="aspect-[3/4] bg-stone-100" />
                  )}
                  <span className="absolute right-1.5 top-1.5 text-white drop-shadow" aria-hidden>
                    {i.format === 'carousel' ? <Layers className="h-4 w-4" /> : i.format !== 'post' ? <Film className="h-4 w-4" /> : null}
                  </span>
                  {planned && (
                    <span className="absolute inset-x-1.5 bottom-1.5 truncate rounded bg-white/95 px-1.5 py-0.5 text-center text-[10px] font-semibold text-charcoal" aria-hidden>
                      {i.plannedFor ? shortDay(i.plannedFor) : 'No date'}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="rounded-xl border border-dashed border-line-strong p-8 text-center text-sm text-muted">Plan a few ideas to see how they’ll look together on your profile.</p>
      )}
      <p className="mt-3 text-xs text-muted">Check that neighbouring covers don’t repeat the same colours or scenes. Change the order by changing dates on the calendar.</p>
    </section>
  );
}
