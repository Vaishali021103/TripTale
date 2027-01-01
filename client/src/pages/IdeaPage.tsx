import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { Check, CheckCircle2, Clock, Heart, History, ListChecks, Maximize2, MoreHorizontal, Music, RotateCcw, Type } from 'lucide-react';
import { formatLabel } from '../components/instagram';
import { MediaDetailModal, MediaThumb } from '../components/media';
import { RecipeTimeline, ReelPreview } from '../components/ReelPreview';
import { ClipTrim, EditableCopy, HookVariants } from '../components/ideaEditing';
import { ScoreBand, ScoreReasons } from '../components/score';
import { FirstIdeaBanner, HandOffCard } from '../components/handoff';
import { DismissMenu, dismissEffect } from '../components/dismiss';
import { formatTradeoff, ideaSource } from '../components/strategistCard';
import { useAuth } from '../components/Auth';
import { Menu, useToast } from '../components/overlay';
import { MockExplainer } from '../components/mock';
import { Button, Card, cn, ErrorNote, IconButton, PageHeader, Pill, ProgressBar, Skeleton, TrendKindBadge } from '../components/ui';
import { api } from '../lib/api';
import { IDEA_CATEGORY_LABELS, label, range } from '../lib/format';
import { useLoad } from '../lib/hooks';
import type { ContentIdea, DismissReason, IdeaStatus, Recipe } from '../lib/types';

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

/** The recipe's second caption tone, one tap to use (undoable). */
function CaptionAlt({ idea, alt, onChange }: { idea: ContentIdea; alt: string; onChange: (i: ContentIdea) => void }) {
  const toast = useToast();
  async function use() {
    const prev = idea.caption;
    const prevSource = idea.editedFields?.includes('caption') ? 'user' : 'ai';
    onChange(await api.applyField(idea.id, 'caption', alt, 'ai'));
    toast.success('Caption updated', { action: { label: 'Undo', onClick: async () => onChange(await api.applyField(idea.id, 'caption', prev, prevSource)) } });
  }
  return (
    <button onClick={() => void use()} className="group mt-3 block w-full rounded-lg border border-line px-3 py-2 text-left text-xs hover:border-lavender-300 hover:bg-lavender-50">
      <span className="font-semibold text-charcoal">Another tone:</span> <span className="text-ink-soft">{alt}</span> <span className="font-semibold text-lavender-700">Use</span>
    </button>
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
  const { me } = useAuth();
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
  /** Status and favorite changes are reversible, so they get an Undo rather than a confirmation. */
  async function update(patch: { status?: IdeaStatus; isFavorite?: boolean; dismissReason?: DismissReason; plannedFor?: string | null }, message?: string) {
    const before = { status: idea!.status, isFavorite: idea!.isFavorite };
    const undo: typeof patch = {};
    if (patch.status !== undefined) undo.status = before.status;
    if (patch.isFavorite !== undefined) undo.isFavorite = before.isFavorite;
    setIdea(await api.updateIdea(idea!.id, patch));
    if (message)
      toast.success(message, {
        action: {
          label: 'Undo',
          onClick: async () => setIdea(await api.updateIdea(idea!.id, undo)),
        },
      });
  }
  async function copy(text: string, what: string) {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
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
            <MockExplainer isMock={idea.isMock} what="this idea" />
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
            {idea.status !== 'dismissed' && (
              <DismissMenu
                onPick={(r) => void update({ status: 'dismissed', dismissReason: r }, `Dismissed · ${dismissEffect(r)}`)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-muted shadow-xs hover:text-charcoal"
              />
            )}
            <Menu
              items={[
                ...(idea.status === 'dismissed' ? [{ label: 'Restore idea', icon: <RotateCcw />, onSelect: () => void update({ status: 'new' }, 'Idea restored') }] : []),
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

      <FirstIdeaBanner />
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
                    {/* The whole row selects on click; the numbered button is the keyboard and screen-reader control */}
                    <div
                      onClick={() => setActiveClip(i)}
                      className={cn(
                        'flex cursor-pointer items-start gap-3 rounded-xl border p-2.5 transition',
                        active ? 'border-lavender-300 bg-lavender-50/70 ring-2 ring-lavender-100' : 'border-line hover:border-line-strong hover:bg-stone-50'
                      )}
                    >
                      <button
                        type="button"
                        aria-pressed={active}
                        aria-label={`Preview ${unit.toLowerCase()} ${i + 1}: ${c.filename}`}
                        onClick={(e) => (e.stopPropagation(), setActiveClip(i))}
                        className={cn('flex h-8 w-8 shrink-0 items-center justify-center self-start rounded-lg text-sm font-bold tabular', active ? 'bg-charcoal text-white' : 'bg-stone-100 text-muted hover:bg-stone-200')}
                      >
                        {i + 1}
                      </button>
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
                        <ClipTrim key={`${c.id}-${c.startSec}-${c.endSec}`} idea={idea} clip={c} onChange={setIdea} />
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
          <div className="space-y-6">
            <Card>
              <p className="text-sm leading-relaxed text-ink-soft">{idea.concept}</p>
              <p className="mt-2 text-xs text-muted">
                <span className="font-semibold text-charcoal">{formatTradeoff(idea)}</span> · {ideaSource(idea)}
              </p>
              <div className="mt-5 space-y-6 border-t border-line pt-5">
                <EditableCopy
                  idea={idea}
                  field="hook"
                  title="Opening hook"
                  onChange={setIdea}
                  onCopy={() => void copy(idea.hook, 'Hook')}
                  display={<p className="text-lg font-semibold leading-snug text-charcoal">“{idea.hook}”</p>}
                  extra={recipe ? <HookVariants idea={idea} variants={recipe.hookVariants} onChange={setIdea} /> : null}
                />

                <EditableCopy
                  idea={idea}
                  field="pov"
                  title="POV"
                  onChange={setIdea}
                  onCopy={idea.pov ? () => void copy(idea.pov!, 'POV') : undefined}
                  display={<p className="text-sm text-charcoal">{idea.pov ?? <span className="text-muted">No POV angle for this idea.</span>}</p>}
                />

                <EditableCopy
                  idea={idea}
                  field="caption"
                  title="Caption"
                  multiline
                  onChange={setIdea}
                  onCopy={() => void copy(`${idea.caption}\n\n${idea.hashtags.join(' ')}`, 'Caption and hashtags')}
                  display={
                    <>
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
                    </>
                  }
                  extra={
                    recipe?.captionAlt && recipe.captionAlt !== idea.caption ? (
                      <CaptionAlt idea={idea} alt={recipe.captionAlt} onChange={setIdea} />
                    ) : null
                  }
                />

                {(recipe?.audio.title || idea.audioSuggestion) && (
                  <div className="flex items-start gap-2.5 rounded-xl bg-canvas p-3 text-sm">
                    <Music className="mt-0.5 h-4 w-4 shrink-0 text-lavender-600" aria-hidden />
                    {recipe?.audio.title ? (
                      recipe.audio.fromVerifiedTrend ? (
                        <span>
                          Sound from a verified trend: <b>{recipe.audio.title}</b>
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

            <HandOffCard idea={idea} preferences={me?.preferences} />

            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-charcoal">How well your footage fits</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">Ranked against the other ideas for this trip. It does not predict views or virality.</p>
                </div>
                <ScoreBand score={idea.score} />
              </div>
              <ScoreReasons idea={idea} max={3} className="mt-3" />
              <p className="mt-4 text-xs text-muted">
                Relative score within this trip: <span className="tabular font-semibold text-charcoal">{idea.score}</span>/100
              </p>
              <dl className="mt-3 space-y-2.5">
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
