import { useState, type ReactNode } from 'react';
import { Check, ClipboardCopy, PenLine, RefreshCw, RotateCcw, Scissors, Sparkles, Wand2 } from 'lucide-react';
import { api } from '../lib/api';
import { range } from '../lib/format';
import type { ContentIdea, IdeaClip } from '../lib/types';
import { useToast } from './overlay';
import { Button, cn, inputClass } from './ui';

export type CopyField = 'hook' | 'caption' | 'pov';
const FIELD_NAME: Record<CopyField, string> = { hook: 'Hook', caption: 'Caption', pov: 'POV' };
const FIELD_PLURAL: Record<CopyField, string> = { hook: 'hooks', caption: 'captions', pov: 'POVs' };

/** One-tap directions for a rewrite; the free-text box covers everything else. */
const TWEAKS: Array<{ label: string; instruction: string }> = [
  { label: 'Shorter', instruction: 'Make it noticeably shorter and punchier.' },
  { label: 'Funnier', instruction: 'Make it funnier, with a light, self-aware tone.' },
  { label: 'More curious', instruction: 'Open a curiosity gap so people want to keep watching.' },
  { label: 'Calmer', instruction: 'Make it calmer and more reflective.' },
  { label: 'More specific', instruction: 'Use a concrete detail from the place or moment.' },
];

/** Applies a value and offers an Undo that restores the previous text and its AI/you label. */
function useApplyWithUndo(idea: ContentIdea, onChange: (i: ContentIdea) => void) {
  const toast = useToast();
  return async (field: CopyField, value: string, source: 'ai' | 'user') => {
    const prev = idea[field] ?? '';
    const prevSource = idea.editedFields?.includes(field) ? 'user' : 'ai';
    onChange(await api.applyField(idea.id, field, value, source));
    toast.success(`${FIELD_NAME[field]} updated`, {
      description: 'The previous version is kept in history.',
      action: prev
        ? { label: 'Undo', onClick: async () => onChange(await api.applyField(idea.id, field, prev, prevSource)) }
        : undefined,
    });
  };
}

/** Says whose words these are: the AI's draft, or the person's own edit. */
export function SourceChip({ edited }: { edited: boolean }) {
  return edited ? (
    <span className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-1.5 py-0.5 text-[11px] font-semibold text-ink-soft">
      <PenLine className="h-3 w-3" aria-hidden /> Edited by you
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-md bg-lavender-50 px-1.5 py-0.5 text-[11px] font-semibold text-lavender-800">
      <Sparkles className="h-3 w-3" aria-hidden /> AI draft
    </span>
  );
}

/**
 * A creative field (hook, POV, caption) the person can edit in place, copy, or rewrite with the AI.
 * Typed edits are labelled "Edited by you"; every change can be undone from the toast.
 */
export function EditableCopy({
  idea,
  field,
  title,
  onChange,
  onCopy,
  display,
  extra,
  multiline = false,
}: {
  idea: ContentIdea;
  field: CopyField;
  title: string;
  onChange: (i: ContentIdea) => void;
  onCopy?: () => void;
  display: ReactNode;
  extra?: ReactNode;
  multiline?: boolean;
}) {
  const apply = useApplyWithUndo(idea, onChange);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const value = idea[field] ?? '';
  const edited = Boolean(idea.editedFields?.includes(field));
  const id = `edit-${field}`;

  async function save() {
    const v = draft.trim();
    if (!v) return setError(`${FIELD_NAME[field]} can’t be empty.`);
    if (v === value) return setEditing(false);
    setBusy(true);
    setError(null);
    try {
      await apply(field, v, 'user');
      setEditing(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 id={`${id}-title`} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            {title}
          </h3>
          {value && <SourceChip edited={edited} />}
        </div>
        {!editing && (
          <div className="flex items-center gap-0.5">
            <button
              onClick={() => (setDraft(value), setError(null), setEditing(true))}
              className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold text-muted hover:bg-stone-100 hover:text-charcoal"
              aria-label={`Edit ${FIELD_NAME[field].toLowerCase()}`}
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden /> Edit
            </button>
            {onCopy && (
              <button
                onClick={onCopy}
                className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold text-lavender-700 hover:bg-lavender-50"
                aria-label={`Copy ${FIELD_NAME[field].toLowerCase()}`}
              >
                <ClipboardCopy className="h-3.5 w-3.5" aria-hidden /> Copy
              </button>
            )}
          </div>
        )}
      </div>
      <div className="mt-1.5">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label htmlFor={id} className="sr-only">
              {title}
            </label>
            <textarea
              id={id}
              autoFocus
              rows={multiline ? 6 : 2}
              maxLength={1200}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(false);
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void save();
              }}
              className={cn(inputClass, 'resize-y py-2 text-sm leading-relaxed')}
            />
            {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
            <div className="mt-2 flex items-center gap-1.5">
              <Button type="submit" size="sm" icon={<Check />} loading={busy}>
                Save
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <span className="ml-auto text-[11px] text-muted tabular">{draft.length}/1200</span>
            </div>
          </form>
        ) : (
          display
        )}
      </div>
      {!editing && extra}
      {!editing && <Rewrite idea={idea} field={field} apply={apply} />}
    </section>
  );
}

/** "Rewrite" with one-tap tweak chips and an optional free-text direction. */
function Rewrite({ idea, field, apply }: { idea: ContentIdea; field: CopyField; apply: (f: CopyField, v: string, s: 'ai' | 'user') => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [instruction, setInstruction] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function generate(direction: string | undefined, key: string) {
    setBusy(key);
    setError(null);
    try {
      setOptions((await api.regenerate(idea.id, field, direction || undefined)).options);
    } catch (e) {
      setError(`Couldn’t write new ${FIELD_PLURAL[field]} just now. ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }
  async function pick(value: string) {
    await apply(field, value, 'ai');
    setOptions(null);
    setOpen(false);
  }

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-md px-1.5 text-xs font-semibold text-muted hover:bg-stone-100 hover:text-charcoal">
        <Wand2 className="h-3.5 w-3.5" aria-hidden /> Rewrite with AI
      </button>
    );

  return (
    <div className="mt-3 rounded-xl border border-line bg-canvas p-3">
      {!options ? (
        <>
          <p className="text-xs font-medium text-muted" id={`tweak-${field}`}>
            Quick tweaks
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-labelledby={`tweak-${field}`}>
            {TWEAKS.map((t) => (
              <button
                key={t.label}
                disabled={Boolean(busy)}
                onClick={() => void generate(t.instruction, t.label)}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-charcoal transition hover:border-lavender-300 hover:bg-lavender-50 disabled:opacity-50"
              >
                {busy === t.label && <RefreshCw className="h-3 w-3 animate-spin" aria-hidden />}
                {t.label}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void generate(instruction, 'custom');
            }}
            className="mt-3 flex flex-col gap-2 sm:flex-row"
          >
            <input
              className={`${inputClass} py-2 text-[13px]`}
              placeholder="Or describe it, e.g. mention the sunrise"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              aria-label={`Direction for new ${FIELD_PLURAL[field]}`}
            />
            <div className="flex gap-1.5">
              <Button type="submit" size="sm" icon={<RefreshCw />} loading={busy === 'custom'} disabled={Boolean(busy) && busy !== 'custom'}>
                Write
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </>
      ) : (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted">Pick one to use. You can undo it afterwards.</p>
          {options.map((o) => (
            <button key={o} onClick={() => void pick(o)} className="group flex w-full items-start gap-2 rounded-lg border border-line bg-surface p-2.5 text-left text-sm transition hover:border-lavender-300 hover:bg-lavender-50">
              <p className="flex-1 whitespace-pre-line">{o}</p>
              <span className="mt-0.5 shrink-0 text-xs font-semibold text-lavender-700">Use</span>
            </button>
          ))}
          <div className="flex gap-3">
            <button onClick={() => setOptions(null)} className="h-8 text-xs font-medium text-muted hover:text-charcoal">
              Try another tweak
            </button>
            <button onClick={() => (setOptions(null), setOpen(false))} className="h-8 text-xs font-medium text-muted hover:text-charcoal">
              Keep current
            </button>
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}

/** A short label for the angle a hook takes, so the alternatives read as real choices. */
export function hookStyle(h: string): string {
  const t = h.trim();
  if (/^pov\b/i.test(t)) return 'POV';
  if (/\?\s*$/.test(t)) return 'Question';
  if (/^\d+|\b(top|things|reasons|ways)\b/i.test(t)) return 'List';
  if (/\b(nobody|no one|never|secret|didn’t expect|didn't expect|wait|until)\b/i.test(t) || /…|\.\.\./.test(t)) return 'Curiosity';
  if (/^(i|we|my)\b/i.test(t)) return 'Personal';
  return 'Statement';
}

/** The current hook plus up to three alternatives, each labelled with its angle. */
export function HookVariants({ idea, variants, onChange }: { idea: ContentIdea; variants: string[]; onChange: (i: ContentIdea) => void }) {
  const apply = useApplyWithUndo(idea, onChange);
  if (!variants.length) return null;
  return (
    <div className="mt-3">
      <p className="text-xs font-medium text-muted">Other angles</p>
      <ul className="mt-1.5 space-y-1.5">
        {variants.slice(0, 3).map((h) => (
          <li key={h}>
            <button
              onClick={() => void apply('hook', h, 'ai')}
              className="group flex w-full items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-left text-[13px] hover:border-lavender-300 hover:bg-lavender-50"
            >
              <span className="w-[72px] shrink-0 text-[11px] font-semibold uppercase tracking-wide text-muted">{hookStyle(h)}</span>
              <span className="min-w-0 flex-1">“{h}”</span>
              <span className="shrink-0 text-xs font-semibold text-lavender-700">Use</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const MIN_CLIP = 0.5;

/** In/out points for one video clip, with the AI's pick one tap away. */
export function ClipTrim({ idea, clip, onChange }: { idea: ContentIdea; clip: IdeaClip; onChange: (i: ContentIdea) => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(String(clip.startSec ?? 0));
  const [end, setEnd] = useState(String(clip.endSec ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (clip.mediaType !== 'video' || clip.startSec === null || clip.endSec === null) return null;
  const max = clip.mediaDurationSec ?? undefined;
  const trimmed = clip.aiStartSec !== null && clip.aiStartSec !== undefined;
  const fid = `trim-${clip.id}`;

  async function save() {
    const s = Number(start);
    const e = Number(end);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e - s < MIN_CLIP) return setError(`Make the clip at least ${MIN_CLIP}s long.`);
    if (max !== undefined && s >= max) return setError(`The video is ${max}s long.`);
    setBusy(true);
    setError(null);
    try {
      onChange(await api.trimClip(idea.id, clip.id, { startSec: s, endSec: e }));
      setOpen(false);
      toast.success('Clip trimmed', {
        description: `Now ${range(s, Math.min(e, max ?? e))}.`,
        action: { label: 'Restore AI pick', onClick: async () => onChange(await api.trimClip(idea.id, clip.id, { restore: true })) },
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function restore() {
    setBusy(true);
    try {
      onChange(await api.trimClip(idea.id, clip.id, { restore: true }));
      setOpen(false);
      toast.success('AI pick restored');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-1.5" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-1.5">
        {trimmed && (
          <span className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-1.5 py-0.5 text-[11px] font-semibold text-ink-soft">
            <Scissors className="h-3 w-3" aria-hidden /> Trimmed by you · AI picked {range(clip.aiStartSec!, clip.aiEndSec ?? null)}
          </span>
        )}
        {!open && (
          <button
            onClick={() => (setStart(String(clip.startSec)), setEnd(String(clip.endSec)), setError(null), setOpen(true))}
            className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-semibold text-muted hover:bg-stone-100 hover:text-charcoal"
          >
            <Scissors className="h-3.5 w-3.5" aria-hidden /> Trim
          </button>
        )}
        {!open && trimmed && (
          <button onClick={() => void restore()} disabled={busy} className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-semibold text-lavender-700 hover:bg-lavender-50">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Restore AI pick
          </button>
        )}
      </div>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="mt-1.5 flex flex-wrap items-end gap-2 rounded-lg border border-line bg-canvas p-2.5"
        >
          <label className="text-[11px] font-semibold text-muted" htmlFor={`${fid}-in`}>
            In (s)
            <input id={`${fid}-in`} type="number" inputMode="decimal" step={0.1} min={0} max={max} value={start} onChange={(e) => setStart(e.target.value)} className={cn(inputClass, 'mt-0.5 h-9 w-20 py-1 text-sm tabular')} />
          </label>
          <label className="text-[11px] font-semibold text-muted" htmlFor={`${fid}-out`}>
            Out (s)
            <input id={`${fid}-out`} type="number" inputMode="decimal" step={0.1} min={0} max={max} value={end} onChange={(e) => setEnd(e.target.value)} className={cn(inputClass, 'mt-0.5 h-9 w-20 py-1 text-sm tabular')} />
          </label>
          <span className="pb-2 text-[11px] text-muted tabular">
            {Number.isFinite(Number(end) - Number(start)) ? `${Math.max(0, Math.round((Number(end) - Number(start)) * 10) / 10)}s` : ''}
            {max !== undefined ? ` of ${max}s` : ''}
          </span>
          <div className="flex gap-1.5">
            <Button type="submit" size="sm" loading={busy}>
              Apply
            </Button>
            {trimmed && (
              <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={() => void restore()}>
                Restore AI pick
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
          {error && <p className="w-full text-xs text-red-700">{error}</p>}
        </form>
      )}
    </div>
  );
}
