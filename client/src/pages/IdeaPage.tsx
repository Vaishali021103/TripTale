import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { Check, CheckCircle2, ClipboardCopy, Clock, Heart, History, ListChecks, Maximize2, MoreHorizontal, Music, RefreshCw, RotateCcw, Type, Wand2, X } from 'lucide-react';
import { formatLabel } from '../components/instagram';
import { MediaDetailModal, MediaThumb } from '../components/media';
import { RecipeTimeline, ReelPreview } from '../components/ReelPreview';
import { Menu, useToast } from '../components/overlay';
import { Button, Card, cn, ErrorNote, IconButton, MockBadge, PageHeader, Pill, ProgressBar, ScoreRing, Skeleton, TrendKindBadge, inputClass } from '../components/ui';
import { api } from '../lib/api';
import { IDEA_CATEGORY_LABELS, label, range } from '../lib/format';
import { useLoad } from '../lib/hooks';
import type { ContentIdea, IdeaStatus, Recipe } from '../lib/types';

const FACTORS: Array<[keyof ContentIdea['scoreBreakdown'], string]> = [
  ['footageQuality', 'Footage quality'],
  ['conceptRelevance', 'Concept fit'],
  ['storytelling', 'Storytelling'],
  ['visualVariety', 'Visual variety'],
  ['trendRelevance', 'Trend relevance'],
  ['uniqueness', 'Uniqueness'],
  ['clipAvailability', 'Clip availability'],
];

const WORKFLOW: Array<{ key: IdeaStatus; label: string }> = [
  { key: 'new', label: 'New' },
  { key: 'saved', label: 'Saved' },
  { key: 'planned', label: 'Planned' },
  { key: 'completed', label: 'Posted' },
];

/** New → Saved → Planned → Posted, as one control. */
function StatusStepper({ status, onChange }: { status: IdeaStatus; onChange: (s: IdeaStatus) => void }) {
  const idx = WORKFLOW.findIndex((w) => w.key === status);
  return (
    <div role="radiogroup" aria-label="Idea status" className="inline-flex items-center rounded-xl border border-line bg-surface p-1 shadow-xs">
      {WORKFLOW.map((w, i) => {
        const active = w.key === status;
        const passed = idx >= 0 && i < idx;
        return (
          <button
            key={w.key}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(w.key)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors',
              active ? (w.key === 'completed' ? 'bg-emerald-600 text-white' : 'bg-charcoal text-white') : passed ? 'text-charcoal hover:bg-stone-100' : 'text-muted hover:bg-stone-100 hover:text-charcoal'
            )}
          >
            {passed && <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden />}
            {w.label}
          </button>
        );
      })}
    </div>
  );
}

function CopyBlock({ label: title, children, onCopy, action }: { label: string; children: ReactNode; onCopy?: () => void; action?: ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{title}</h3>
        <div className="flex items-center gap-1">
          {action}
          {onCopy && (
            <button onClick={onCopy} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold text-lavender-700 hover:bg-lavender-50">
              <ClipboardCopy className="h-3.5 w-3.5" aria-hidden /> Copy
            </button>
          )}
        </div>
      </div>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function Regenerate({ idea, field, onApplied }: { idea: ContentIdea; field: 'hook' | 'caption' | 'pov'; onApplied: (i: ContentIdea) => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [error, setError] = useState<string | null>(null);
  const name = { hook: 'hooks', caption: 'captions', pov: 'POVs' }[field];

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      setOptions((await api.regenerate(idea.id, field, instruction || undefined)).options);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function apply(value: string) {
    onApplied(await api.applyField(idea.id, field, value));
    setOptions(null);
    setOpen(false);
    toast.success(`${label(field === 'pov' ? 'POV' : field)} updated`, 'The previous version is kept in history.');
  }

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-md px-1.5 text-xs font-semibold text-muted hover:bg-stone-100 hover:text-charcoal">
        <Wand2 className="h-3.5 w-3.5" aria-hidden /> Rewrite
      </button>
    );

  return (
    <div className="mt-3 rounded-xl border border-line bg-canvas p-3">
      {!options ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void generate();
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input autoFocus className={`${inputClass} py-2 text-[13px]`} placeholder="Direction (optional), e.g. funnier, shorter" value={instruction} onChange={(e) => setInstruction(e.target.value)} aria-label={`Direction for new ${name}`} />
          <div className="flex gap-1.5">
            <Button type="submit" size="sm" icon={<RefreshCw />} loading={busy}>
              {field === 'pov' ? 'Alternatives' : `New ${name}`}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted">Pick one to use:</p>
          {options.map((o) => (
            <button key={o} onClick={() => apply(o)} className="group flex w-full items-start gap-2 rounded-lg border border-line bg-surface p-2.5 text-left text-sm transition hover:border-lavender-300 hover:bg-lavender-50">
              <p className="flex-1 whitespace-pre-line">{o}</p>
              <span className="mt-0.5 rounded-md bg-charcoal p-1 text-white opacity-0 transition group-hover:opacity-100" aria-hidden>
                <Check className="h-3 w-3" />
              </span>
            </button>
          ))}
          <button onClick={() => setOptions(null)} className="text-xs font-medium text-muted hover:text-charcoal">
            Keep current
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}

function RecipeSummary({ recipe }: { recipe: Recipe }) {
  const onTarget = recipe.durationWindow && recipe.totalDurationSec !== null ? recipe.totalDurationSec >= recipe.durationWindow.min && recipe.totalDurationSec <= recipe.durationWindow.max : null;
  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {recipe.totalDurationSec !== null && (
          <Pill tone={onTarget === false ? 'amber' : 'green'} title={recipe.durationWindow ? `Target ${recipe.durationWindow.min}-${recipe.durationWindow.max}s` : undefined}>
            <Clock /> {recipe.totalDurationSec}s{recipe.durationWindow ? ` · target ${recipe.durationWindow.min}–${recipe.durationWindow.max}s` : ''}
          </Pill>
        )}
        {recipe.pacing && <Pill>Pacing: {recipe.pacing}</Pill>}
        {recipe.textPattern && <Pill>Text: {recipe.textPattern}</Pill>}
        {recipe.loop && <Pill tone="lavender">Loops seamlessly</Pill>}
      </div>
      {recipe.notes.length > 0 && (
        <ul className="space-y-0.5 text-xs text-muted">
          {recipe.notes.map((n) => (
            <li key={n}>• {n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function IdeaPage() {
  const toast = useToast();
  const { ideaId = '' } = useParams();
  const { data, setData, error, loading, reload } = useLoad(() => api.getIdea(ideaId), [ideaId]);
  const [activeClip, setActiveClip] = useState(0);
  const [playhead, setPlayhead] = useState(0);
  const [open, setOpen] = useState<{ mediaId: string; segmentId: string | null } | null>(null);
  const idea = data?.idea;

  if (loading && !idea)
    return (
      <div role="status" aria-label="Loading idea">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="mt-4 h-9 w-2/3" />
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-[520px] rounded-2xl lg:col-span-7" />
          <Skeleton className="h-[520px] rounded-2xl lg:col-span-5" />
        </div>
      </div>
    );
  if (error || !idea) return <ErrorNote message={error ?? 'Idea not found'} onRetry={() => reload()} />;

  /** Local update, then refresh the shot list (it reflects the hook/caption) in the background. */
  function setIdea(next: ContentIdea) {
    setData((d) => (d ? { ...d, idea: next } : d));
    void reload(true);
  }
  async function update(patch: { status?: IdeaStatus; isFavorite?: boolean }, message?: string) {
    setIdea(await api.updateIdea(idea!.id, patch));
    if (message) toast.success(message);
  }
  async function copy(text: string, what: string) {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  }
  async function applyVariant(field: 'hook' | 'caption', value: string) {
    setIdea(await api.applyField(idea!.id, field, value));
    toast.success(`${label(field)} updated`);
  }

  const b = idea.scoreBreakdown;
  const recipe = 'kind' in idea.recipe ? (idea.recipe as Recipe) : null;
  const unit = recipe?.kind === 'carousel' ? 'Slide' : recipe?.kind === 'story' ? 'Frame' : 'Clip';
  const next: { status: IdeaStatus; label: string; icon?: ReactNode } | null =
    idea.status === 'new' || idea.status === 'dismissed'
      ? { status: 'saved', label: 'Save idea' }
      : idea.status === 'saved'
        ? { status: 'planned', label: 'Plan it' }
        : idea.status === 'planned'
          ? { status: 'completed', label: 'Mark as posted', icon: <CheckCircle2 /> }
          : null;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Content ideas', to: '/ideas' }, ...(idea.tripName ? [{ label: idea.tripName, to: `/trips/${idea.tripId}` }] : []), { label: 'Idea' }]}
        title={idea.title}
        meta={
          <>
            <Pill tone="lavender">{IDEA_CATEGORY_LABELS[idea.category] ?? label(idea.category)}</Pill>
            <Pill>{label(formatLabel(idea.format))}</Pill>
            <TrendKindBadge kind={idea.trendKind} />
            <MockBadge isMock={idea.isMock} />
            {idea.status === 'dismissed' && <Pill tone="stone">Dismissed</Pill>}
          </>
        }
        actions={
          <>
            <IconButton
              label={idea.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              variant="secondary"
              aria-pressed={idea.isFavorite}
              onClick={() => update({ isFavorite: !idea.isFavorite }, idea.isFavorite ? 'Removed from favorites' : 'Added to favorites')}
            >
              <Heart className={idea.isFavorite ? 'fill-peach-500 text-peach-500' : ''} />
            </IconButton>
            {next && (
              <Button onClick={() => update({ status: next.status }, next.status === 'completed' ? 'Nice! Marked as posted' : `Moved to ${label(next.status)}`)} icon={next.icon}>
                {next.label}
              </Button>
            )}
            <Menu
              items={[
                idea.status !== 'dismissed'
                  ? { label: 'Dismiss idea', icon: <X />, onSelect: () => void update({ status: 'dismissed' }, 'Idea dismissed') }
                  : { label: 'Restore idea', icon: <RotateCcw />, onSelect: () => void update({ status: 'new' }, 'Idea restored') },
                ...(data?.shotList ? [{ label: 'Copy shot list', icon: <ListChecks />, onSelect: () => void copy(data.shotList, 'Shot list') }] : []),
              ]}
              trigger={(p) => (
                <IconButton {...p} label="More actions" variant="secondary">
                  <MoreHorizontal />
                </IconButton>
              )}
            />
          </>
        }
      />

      {idea.status !== 'dismissed' && (
        <div className="-mt-2 mb-8 flex flex-wrap items-center gap-3">
          <StatusStepper status={idea.status} onChange={(s) => update({ status: s }, `Moved to ${s === 'completed' ? 'Posted' : label(s)}`)} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-charcoal">{recipe ? `Your ${recipe.kind} recipe` : 'Suggested footage, in order'}</h2>
                <p className="mt-0.5 text-xs text-muted">Every {unit.toLowerCase()} is a real file from your library. Make it in Instagram Edits, CapCut or any editor.</p>
              </div>
              {data?.shotList && (
                <Button variant="secondary" size="sm" icon={<ListChecks />} onClick={() => void copy(data.shotList, 'Shot list')}>
                  Copy shot list
                </Button>
              )}
            </div>
            {recipe && <RecipeSummary recipe={recipe} />}

            <div className="mt-6 grid gap-6 md:grid-cols-[260px_minmax(0,1fr)] md:items-start">
              <ReelPreview clips={idea.clips} hook={idea.hook} kind={recipe?.kind ?? idea.format} active={activeClip} onActiveChange={setActiveClip} onProgress={setPlayhead} />
              <div className="min-w-0">
            <ol className="space-y-2" aria-label={`${unit}s`}>
              {idea.clips.map((c, i) => {
                const active = i === activeClip;
                return (
                  <li key={c.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      aria-pressed={active}
                      aria-label={`${unit} ${i + 1}: ${c.filename}`}
                      onClick={() => setActiveClip(i)}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setActiveClip(i))}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition',
                        active ? 'border-lavender-300 bg-lavender-50/70 ring-2 ring-lavender-100' : 'border-line hover:border-line-strong hover:bg-stone-50'
                      )}
                    >
                      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold tabular', active ? 'bg-charcoal text-white' : 'bg-stone-100 text-muted')}>{i + 1}</span>
                      <MediaThumb mediaId={c.mediaId} mediaType={c.mediaType} alt={c.filename} className="h-12 w-16 shrink-0 rounded-lg md:hidden" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm">
                          <span className="truncate font-medium text-charcoal">{c.filename}</span>
                          {c.startSec !== null && <span className="rounded-md bg-charcoal px-1.5 py-0.5 font-mono text-[11px] text-white">{range(c.startSec, c.endSec)}</span>}
                          {c.durationSec !== null && <span className="text-xs font-medium text-muted">{c.durationSec}s</span>}
                          {c.role && <Pill>{c.role}</Pill>}
                          {c.transition && c.transition !== 'none' && c.transition !== 'cut' && <span className="text-xs text-muted">→ {c.transition.replace('_', ' ')}</span>}
                        </div>
                        {c.onScreenText && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-charcoal">
                            <Type className="h-3 w-3 shrink-0 text-lavender-600" aria-hidden />
                            <span className="truncate">“{c.onScreenText}”</span>
                            {c.textPosition && <span className="text-muted">· {c.textPosition}</span>}
                          </p>
                        )}
                        {c.sticker && (
                          <p className="mt-0.5 text-xs text-peach-700">
                            {c.sticker.type} sticker: “{c.sticker.prompt}”{c.sticker.options.length ? ` (${c.sticker.options.join(' / ')})` : ''}
                          </p>
                        )}
                        {c.warning ? <p className="mt-0.5 text-xs text-amber-700">⚠ {c.warning}</p> : <p className="truncate text-xs text-muted">{c.note || c.segmentDescription}</p>}
                      </div>
                      <IconButton
                        label="Open media details"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpen({ mediaId: c.mediaId, segmentId: c.segmentId });
                        }}
                      >
                        <Maximize2 />
                      </IconButton>
                    </div>
                  </li>
                );
              })}
            </ol>
              </div>
            </div>
            {idea.clips.length > 1 && (recipe?.kind ?? idea.format) !== 'carousel' && (
              <div className="mt-6 border-t border-line pt-5">
                <RecipeTimeline clips={idea.clips} active={activeClip} onSelect={setActiveClip} playhead={playhead} />
              </div>
            )}
          </Card>

          <Card>
            <h2 className="text-[15px] font-semibold text-charcoal">Why these clips work together</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{idea.reasoning}</p>
            {idea.seriesParts && (
              <ol className="mt-4 grid gap-2 sm:grid-cols-2">
                {idea.seriesParts.map((p) => (
                  <li key={p.part} className="rounded-xl border border-line bg-canvas p-3.5 text-sm">
                    <div className="text-xs font-semibold text-lavender-700">Part {p.part}</div>
                    <div className="mt-0.5 font-medium text-charcoal">{p.title}</div>
                    <div className="mt-0.5 text-xs text-muted">{p.summary}</div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-6 lg:sticky lg:top-8">
            <Card>
              <p className="text-sm leading-relaxed text-ink-soft">{idea.concept}</p>
              {idea.trendTitle && <p className="mt-2 text-xs text-muted">Format: {idea.trendTitle}</p>}
              <div className="mt-5 space-y-6 border-t border-line pt-5">
                <CopyBlock label="Opening hook" onCopy={() => void copy(idea.hook, 'Hook')}>
                  <p className="text-lg font-semibold leading-snug text-charcoal">“{idea.hook}”</p>
                  {recipe && recipe.hookVariants.length > 0 && (
                    <div className="mt-2.5 space-y-1">
                      {recipe.hookVariants.map((h) => (
                        <button key={h} onClick={() => applyVariant('hook', h)} className="group flex w-full items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-left text-[13px] hover:border-lavender-300 hover:bg-lavender-50">
                          <span>“{h}”</span>
                          <span className="shrink-0 text-xs font-semibold text-lavender-700 opacity-0 group-hover:opacity-100">Use</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <Regenerate idea={idea} field="hook" onApplied={setIdea} />
                </CopyBlock>

                <CopyBlock label="POV" onCopy={idea.pov ? () => void copy(idea.pov!, 'POV') : undefined}>
                  <p className="text-sm text-charcoal">{idea.pov ?? <span className="text-muted">No POV angle for this idea.</span>}</p>
                  <Regenerate idea={idea} field="pov" onApplied={setIdea} />
                </CopyBlock>

                <CopyBlock label="Caption" onCopy={() => void copy(`${idea.caption}\n\n${idea.hashtags.join(' ')}`, 'Caption and hashtags')}>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-charcoal">{idea.caption}</p>
                  {idea.hashtags.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {idea.hashtags.map((h) => (
                        <span key={h} className="rounded-md bg-lavender-50 px-1.5 py-0.5 text-xs font-medium text-lavender-700">
                          {h}
                        </span>
                      ))}
                    </div>
                  )}
                  {recipe?.captionAlt && recipe.captionAlt !== idea.caption && (
                    <button onClick={() => applyVariant('caption', recipe.captionAlt!)} className="group mt-3 block w-full rounded-lg border border-line px-3 py-2 text-left text-xs hover:border-lavender-300 hover:bg-lavender-50">
                      <span className="font-semibold text-charcoal">Another tone:</span> <span className="text-ink-soft">{recipe.captionAlt}</span>{' '}
                      <span className="font-semibold text-lavender-700 opacity-0 group-hover:opacity-100">Use</span>
                    </button>
                  )}
                  <Regenerate idea={idea} field="caption" onApplied={setIdea} />
                </CopyBlock>

                {(recipe?.audio.title || idea.audioSuggestion) && (
                  <div className="flex items-start gap-2.5 rounded-xl bg-canvas p-3 text-sm">
                    <Music className="mt-0.5 h-4 w-4 shrink-0 text-lavender-600" aria-hidden />
                    {recipe?.audio.title ? (
                      recipe.audio.fromVerifiedTrend ? (
                        <span>
                          Trending sound: <b>{recipe.audio.title}</b>
                          {recipe.audio.artist && ` · ${recipe.audio.artist}`}
                        </span>
                      ) : (
                        <span className="text-muted">
                          Audio vibe: <span className="text-charcoal">{recipe.audio.title}</span> (a style suggestion, not a trending-song claim)
                        </span>
                      )
                    ) : (
                      <span className="text-muted">{idea.audioSuggestion}</span>
                    )}
                  </div>
                )}
              </div>
            </Card>

            <Card>
              <div className="flex items-center gap-4">
                <ScoreRing score={idea.score} size={60} />
                <div>
                  <h2 className="text-[15px] font-semibold text-charcoal">Content opportunity score</h2>
                  <p className="text-xs leading-relaxed text-muted">How well your footage supports this idea. It does not predict views or virality.</p>
                </div>
              </div>
              <dl className="mt-5 space-y-2.5">
                {FACTORS.map(([k, name]) => (
                  <div key={k} className="grid grid-cols-[112px_1fr_28px] items-center gap-3 text-xs">
                    <dt className="text-muted">{name}</dt>
                    <dd>
                      <ProgressBar value={b[k] as number} max={100} size="sm" tone={(b[k] as number) >= 75 ? 'lavender' : (b[k] as number) >= 55 ? 'peach' : 'amber'} label={name} />
                    </dd>
                    <dd className="tabular text-right font-semibold text-charcoal">{b[k] as number}</dd>
                  </div>
                ))}
              </dl>
              <ul className="mt-5 space-y-1.5 border-t border-line pt-4 text-xs leading-relaxed text-muted">
                {b.explanation.map((e) => (
                  <li key={e} className="flex gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-faint" aria-hidden />
                    {e}
                  </li>
                ))}
              </ul>
            </Card>

            {idea.history.length > 0 && (
              <Card padding="sm">
                <details>
                  <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-charcoal">
                    <History className="h-4 w-4 text-faint" aria-hidden /> Previous versions ({idea.history.length})
                  </summary>
                  <ul className="mt-3 space-y-2">
                    {[...idea.history].reverse().map((h) => (
                      <li key={h.replacedAt + h.field} className="rounded-lg bg-canvas p-2.5 text-xs">
                        <span className="font-semibold capitalize text-charcoal">{h.field}:</span> <span className="text-ink-soft">{h.value}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              </Card>
            )}
          </div>
        </div>
      </div>
      {open && <MediaDetailModal mediaId={open.mediaId} initialSegmentId={open.segmentId} onClose={() => setOpen(null)} />}
    </>
  );
}
