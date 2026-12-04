import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, ClipboardCopy, Clock, Heart, History, ListChecks, Maximize2, Music, RefreshCw, Type, X } from 'lucide-react';
import { ClipPlayer, MediaDetailModal, MediaThumb, PreviewUnavailable } from '../components/media';
import { Button, Card, ErrorNote, MockBadge, PageHeader, Pill, ScoreRing, Spinner, TrendKindBadge, inputClass } from '../components/ui';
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

function Regenerate({ idea, field, onApplied }: { idea: ContentIdea; field: 'hook' | 'caption' | 'pov'; onApplied: (i: ContentIdea) => void }) {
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
  }

  return (
    <div className="mt-2">
      {!options ? (
        <div className="flex flex-wrap items-center gap-2">
          <input className={`${inputClass} max-w-xs py-1.5 text-xs`} placeholder="Direction (optional), e.g. funnier" value={instruction} onChange={(e) => setInstruction(e.target.value)} />
          <Button variant="ghost" className="px-2 py-1 text-xs" icon={<RefreshCw className="h-3.5 w-3.5" />} loading={busy} onClick={generate}>
            {field === 'pov' ? 'Alternative POVs' : `New ${name}`}
          </Button>
        </div>
      ) : (
        <div className="space-y-2 rounded-2xl bg-lavender-50 p-3">
          {options.map((o) => (
            <div key={o} className="flex items-start gap-2 text-sm">
              <p className="flex-1 whitespace-pre-line">{o}</p>
              <button onClick={() => apply(o)} className="rounded-full bg-charcoal p-1.5 text-white" aria-label="Use this" title="Use this">
                <Check className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <button onClick={() => setOptions(null)} className="text-xs text-muted underline">
            Keep current
          </button>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

function RecipeSummary({ recipe }: { recipe: Recipe }) {
  const onTarget =
    recipe.durationWindow && recipe.totalDurationSec !== null
      ? recipe.totalDurationSec >= recipe.durationWindow.min && recipe.totalDurationSec <= recipe.durationWindow.max
      : null;
  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-1.5 text-xs">
        {recipe.totalDurationSec !== null && (
          <Pill tone={onTarget === false ? 'amber' : 'green'} title={recipe.durationWindow ? `Target ${recipe.durationWindow.min}-${recipe.durationWindow.max}s` : undefined}>
            <Clock className="h-3 w-3" /> {recipe.totalDurationSec}s{recipe.durationWindow ? ` · target ${recipe.durationWindow.min}-${recipe.durationWindow.max}s` : ''}
          </Pill>
        )}
        {recipe.pacing && <Pill>pacing: {recipe.pacing}</Pill>}
        {recipe.textPattern && <Pill>text: {recipe.textPattern}</Pill>}
        {recipe.loop && <Pill tone="lavender">loops seamlessly</Pill>}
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
  const { ideaId = '' } = useParams();
  const { data, setData, error, loading, reload } = useLoad(() => api.getIdea(ideaId), [ideaId]);
  const [activeClip, setActiveClip] = useState(0);
  const [open, setOpen] = useState<{ mediaId: string; segmentId: string | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedShots, setCopiedShots] = useState(false);
  const idea = data?.idea;

  if (loading && !idea) return <Spinner />;
  if (error || !idea) return <ErrorNote message={error ?? 'Idea not found'} onRetry={() => reload()} />;

  /** Local update, then refresh the shot list (it reflects the hook/caption) in the background. */
  function setIdea(next: ContentIdea) {
    setData((d) => (d ? { ...d, idea: next } : d));
    void reload(true);
  }
  async function update(patch: { status?: IdeaStatus; isFavorite?: boolean }) {
    setIdea(await api.updateIdea(idea!.id, patch));
  }
  async function copyShotList() {
    if (!data?.shotList) return;
    await navigator.clipboard.writeText(data.shotList);
    setCopiedShots(true);
    setTimeout(() => setCopiedShots(false), 1500);
  }
  async function applyVariant(field: 'hook' | 'caption', value: string) {
    setIdea(await api.applyField(idea!.id, field, value));
  }
  async function copyCaption() {
    await navigator.clipboard.writeText(`${idea!.caption}\n\n${idea!.hashtags.join(' ')}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const clip = idea.clips[activeClip];
  const b = idea.scoreBreakdown;
  const recipe = 'kind' in idea.recipe ? (idea.recipe as Recipe) : null;
  const unit = recipe?.kind === 'carousel' ? 'Slide' : recipe?.kind === 'story' ? 'Frame' : 'Clip';

  return (
    <>
      <Link to="/ideas" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-charcoal">
        <ArrowLeft className="h-4 w-4" /> All ideas
      </Link>
      <PageHeader
        eyebrow={`${IDEA_CATEGORY_LABELS[idea.category] ?? label(idea.category)} · ${idea.format}${idea.tripName ? ` · ${idea.tripName}` : ''}`}
        title={idea.title}
        actions={
          <>
            <Button variant="secondary" onClick={() => update({ isFavorite: !idea.isFavorite })} icon={<Heart className={`h-4 w-4 ${idea.isFavorite ? 'fill-peach-400 text-peach-400' : ''}`} />}>
              {idea.isFavorite ? 'Favorited' : 'Favorite'}
            </Button>
            {idea.status !== 'saved' && idea.status !== 'planned' && idea.status !== 'completed' && (
              <Button variant="secondary" onClick={() => update({ status: 'saved' })}>
                Save
              </Button>
            )}
            {idea.status !== 'planned' && idea.status !== 'completed' && <Button onClick={() => update({ status: 'planned' })}>Plan it</Button>}
            {idea.status === 'planned' && (
              <Button onClick={() => update({ status: 'completed' })} icon={<CheckCircle2 className="h-4 w-4" />}>
                Mark as posted
              </Button>
            )}
            {idea.status !== 'dismissed' ? (
              <Button variant="ghost" onClick={() => update({ status: 'dismissed' })} icon={<X className="h-4 w-4" />}>
                Dismiss
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => update({ status: 'new' })}>
                Restore
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{recipe ? `Your ${recipe.kind} recipe` : 'Suggested footage, in order'}</h2>
              <Button variant="secondary" className="px-3 py-1.5 text-xs" icon={<ListChecks className="h-3.5 w-3.5" />} onClick={copyShotList}>
                {copiedShots ? 'Copied!' : 'Copy shot list'}
              </Button>
            </div>
            {recipe && <RecipeSummary recipe={recipe} />}
            <p className="mt-2 text-xs text-muted">Every {unit.toLowerCase()} is a real file from your library. Make it in Instagram Edits, CapCut or any editor.</p>
            {clip?.previewsExpiredAt && (
              <div className="mt-4">
                <PreviewUnavailable media={{ status: 'ready', previewsExpiredAt: clip.previewsExpiredAt, provider: 'google_photos' }} />
              </div>
            )}
            {clip &&
              !clip.previewsExpiredAt &&
              (clip.mediaType === 'video' ? (
                <ClipPlayer key={clip.id} mediaId={clip.mediaId} start={clip.startSec} end={clip.endSec} className="mt-4" />
              ) : (
                <img src={`/api/media/${clip.mediaId}/preview`} alt={clip.filename} className="mt-4 max-h-[420px] w-full rounded-2xl bg-stone-100 object-contain" />
              ))}
            <ol className="mt-4 space-y-2">
              {idea.clips.map((c, i) => (
                <li key={c.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveClip(i)}
                    onKeyDown={(e) => e.key === 'Enter' && setActiveClip(i)}
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-2.5 ${i === activeClip ? 'border-lavender-500 bg-lavender-50' : 'border-stone-200 hover:border-stone-300'}`}
                  >
                    <span className="w-10 shrink-0 text-center text-[11px] font-bold uppercase text-muted">
                      {unit}
                      <br />
                      <span className="text-sm">{i + 1}</span>
                    </span>
                    <MediaThumb mediaId={c.mediaId} mediaType={c.mediaType} alt={c.filename} className="h-12 w-16 shrink-0 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="truncate font-medium">{c.filename}</span>
                        {c.startSec !== null && <span className="rounded bg-charcoal px-1.5 py-0.5 font-mono text-[11px] text-white">{range(c.startSec, c.endSec)}</span>}
                        {c.durationSec !== null && <span className="text-xs font-medium">{c.durationSec}s</span>}
                        {c.role && <Pill>{c.role}</Pill>}
                        {c.transition && c.transition !== 'none' && c.transition !== 'cut' && <span className="text-xs text-muted">→ {c.transition.replace('_', ' ')}</span>}
                      </div>
                      {c.onScreenText && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs">
                          <Type className="h-3 w-3 shrink-0 text-lavender-600" />
                          <span className="truncate">“{c.onScreenText}”</span>
                          {c.textPosition && <span className="text-muted">· {c.textPosition}</span>}
                        </p>
                      )}
                      {c.sticker && (
                        <p className="mt-0.5 text-xs text-peach-500">
                          {c.sticker.type} sticker: “{c.sticker.prompt}”{c.sticker.options.length ? ` (${c.sticker.options.join(' / ')})` : ''}
                        </p>
                      )}
                      {c.warning ? <p className="mt-0.5 text-xs text-amber-700">⚠ {c.warning}</p> : <p className="truncate text-xs text-muted">{c.note || c.segmentDescription}</p>}
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpen({ mediaId: c.mediaId, segmentId: c.segmentId });
                      }}
                      className="rounded-lg p-1.5 text-muted hover:bg-stone-100"
                      aria-label="Open original media"
                      title="Open media details"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Card>
            <h2 className="font-semibold">Why these clips work together</h2>
            <p className="mt-2 text-sm leading-relaxed">{idea.reasoning}</p>
            {idea.seriesParts && (
              <ol className="mt-4 grid gap-2 sm:grid-cols-2">
                {idea.seriesParts.map((p) => (
                  <li key={p.part} className="rounded-2xl bg-stone-50 p-3 text-sm">
                    <div className="text-xs font-semibold text-lavender-600">Part {p.part}</div>
                    <div className="font-medium">{p.title}</div>
                    <div className="text-xs text-muted">{p.summary}</div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <TrendKindBadge kind={idea.trendKind} />
              <MockBadge isMock={idea.isMock} />
              {idea.status !== 'new' && <Pill tone="peach">{idea.status}</Pill>}
            </div>
            {idea.trendTitle && <p className="mt-2 text-xs text-muted">Format: {idea.trendTitle}</p>}
            <p className="mt-3 text-sm leading-relaxed">{idea.concept}</p>
          </Card>

          <Card>
            <div className="text-xs font-semibold uppercase tracking-wide text-muted">Opening hook</div>
            <p className="mt-1 text-lg font-semibold leading-snug">“{idea.hook}”</p>
            {recipe && recipe.hookVariants.length > 0 && (
              <div className="mt-2 space-y-1">
                {recipe.hookVariants.map((h) => (
                  <button key={h} onClick={() => applyVariant('hook', h)} className="block w-full rounded-xl bg-stone-50 px-3 py-1.5 text-left text-xs hover:bg-lavender-50" title="Use this hook">
                    “{h}” <span className="text-lavender-600">· use</span>
                  </button>
                ))}
              </div>
            )}
            <Regenerate idea={idea} field="hook" onApplied={setIdea} />
            <div className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">POV</div>
            <p className="mt-1 text-sm">{idea.pov ?? <span className="text-muted">No POV angle for this idea.</span>}</p>
            <Regenerate idea={idea} field="pov" onApplied={setIdea} />
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted">Caption</div>
              <button onClick={copyCaption} className="inline-flex items-center gap-1 text-xs font-medium text-lavender-600">
                <ClipboardCopy className="h-3.5 w-3.5" /> {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <p className="mt-1 whitespace-pre-line text-sm">{idea.caption}</p>
            <p className="mt-2 text-sm text-lavender-600">{idea.hashtags.join(' ')}</p>
            {recipe?.captionAlt && recipe.captionAlt !== idea.caption && (
              <button onClick={() => applyVariant('caption', recipe.captionAlt!)} className="mt-2 block w-full rounded-xl bg-stone-50 px-3 py-2 text-left text-xs hover:bg-lavender-50" title="Use this caption">
                <span className="font-medium">Another tone:</span> {recipe.captionAlt} <span className="text-lavender-600">· use</span>
              </button>
            )}
            <Regenerate idea={idea} field="caption" onApplied={setIdea} />
            {recipe?.audio.title ? (
              <p className="mt-4 flex items-start gap-2 text-sm">
                <Music className="mt-0.5 h-4 w-4 shrink-0 text-lavender-600" />
                {recipe.audio.fromVerifiedTrend ? (
                  <span>
                    Trending sound: <b>{recipe.audio.title}</b>
                    {recipe.audio.artist && ` · ${recipe.audio.artist}`}
                  </span>
                ) : (
                  <span className="text-muted">Audio vibe: {recipe.audio.title} (a style suggestion, not a trending-song claim)</span>
                )}
              </p>
            ) : (
              idea.audioSuggestion && (
                <p className="mt-4 flex items-start gap-2 text-sm text-muted">
                  <Music className="mt-0.5 h-4 w-4 shrink-0" /> {idea.audioSuggestion}
                </p>
              )
            )}
          </Card>

          <Card>
            <div className="flex items-center gap-3">
              <ScoreRing score={idea.score} size={52} />
              <div>
                <div className="font-semibold">Content opportunity score</div>
                <div className="text-xs text-muted">How well your footage supports this idea. It does not predict views or virality.</div>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              {FACTORS.map(([k, name]) => (
                <div key={k} className="flex items-center gap-3 text-xs">
                  <span className="w-28 text-muted">{name}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-100">
                    <div className="h-full rounded-full bg-lavender-500" style={{ width: `${b[k] as number}%` }} />
                  </div>
                  <span className="w-7 text-right font-mono">{b[k] as number}</span>
                </div>
              ))}
            </div>
            <ul className="mt-4 list-disc space-y-1 pl-4 text-xs text-muted">
              {b.explanation.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Card>

          {idea.history.length > 0 && (
            <details className="rounded-2xl border border-stone-200 bg-surface p-4 text-sm">
              <summary className="flex cursor-pointer items-center gap-2 font-medium">
                <History className="h-4 w-4" /> Previous versions ({idea.history.length})
              </summary>
              <ul className="mt-2 space-y-2">
                {[...idea.history].reverse().map((h) => (
                  <li key={h.replacedAt + h.field} className="text-xs">
                    <span className="font-semibold">{h.field}:</span> {h.value}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
      {open && <MediaDetailModal mediaId={open.mediaId} initialSegmentId={open.segmentId} onClose={() => setOpen(null)} />}
    </>
  );
}
