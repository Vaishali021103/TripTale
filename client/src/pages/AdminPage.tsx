import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertTriangle, Archive, ExternalLink, Inbox, Music, Plus, Radar, RefreshCw, Search, Send, ShieldCheck, Sparkles, Telescope, Trash2, TrendingUp, X } from 'lucide-react';
import { useAuth } from '../components/Auth';
import { Sheet, useConfirm, useToast } from '../components/overlay';
import { Alert, Button, Card, cn, EmptyState, ErrorNote, Field, IconButton, PageHeader, Pill, ProgressBar, Segmented, Select, Spinner, Stat, Tabs, TrendKindBadge, inputClass } from '../components/ui';
import { api } from '../lib/api';
import { label, timeAgo } from '../lib/format';
import { useLoad } from '../lib/hooks';
import { NEED_KEYS, type NeedKey, type RadarPost, type ScoutKind, type ScoutReel, type Trend, type TrendRequirements } from '../lib/types';

const NEED_LABELS: Record<NeedKey, string> = {
  opener: 'Scroll-stopping opener',
  reveal: 'Reveal / wide shot',
  walking: 'Walking / POV',
  people: 'People',
  candid: 'Candid moments',
  food: 'Food / café',
  landscape: 'Landscape / nature',
  city: 'City / architecture',
  transport: 'Transport / journey',
  sunset: 'Golden hour / sunset',
  night: 'Night',
  detail: 'Close-up details',
  dynamic: 'High-energy motion',
  calm: 'Calm, steady',
  loop: 'Seamless loop',
};

const EMPTY_REQ: TrendRequirements = { formats: ['reel'], clips: { min: 3, ideal: 6 }, durationSec: { min: 7, max: 30 }, needs: [], vertical: true, media: 'any' };

type Draft = {
  id?: string;
  kind: 'verified' | 'evergreen';
  title: string;
  description: string;
  category: string;
  format: string;
  hookExamples: string;
  structure: string;
  sourceUrl: string;
  exampleUrls: string;
  pacing: string;
  textPattern: string;
  audioKind: 'none' | 'trending_sound' | 'vibe';
  audioTitle: string;
  audioArtist: string;
  audioUrl: string;
  requirements: TrendRequirements;
};

function toDraft(t?: Trend): Draft {
  const req = t && 'formats' in t.requirements ? (t.requirements as TrendRequirements) : EMPTY_REQ;
  return {
    id: t?.id,
    kind: t?.kind === 'evergreen' ? 'evergreen' : 'verified',
    title: t?.title ?? '',
    description: t?.description ?? '',
    category: t?.category ?? 'travel_pov',
    format: t?.format ?? 'reel',
    hookExamples: (t?.hookExamples ?? []).join('\n'),
    structure: t?.structure ?? '',
    sourceUrl: t?.sourceUrl ?? '',
    exampleUrls: (t?.exampleUrls ?? []).join('\n'),
    pacing: t?.pacing ?? '',
    textPattern: t?.textPattern ?? '',
    audioKind: t?.audio?.kind ?? 'none',
    audioTitle: t?.audio?.title ?? '',
    audioArtist: t?.audio?.artist ?? '',
    audioUrl: t?.audio?.url ?? '',
    requirements: { ...EMPTY_REQ, ...req },
  };
}

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

function RequirementsBuilder({ value, onChange }: { value: TrendRequirements; onChange: (r: TrendRequirements) => void }) {
  const set = (patch: Partial<TrendRequirements>) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-sm">
        {(['reel', 'carousel', 'story', 'post'] as const).map((f) => (
          <label key={f} className="flex items-center gap-1.5">
            <input
              className="h-4 w-4 rounded accent-lavender-600"
              type="checkbox"
              checked={value.formats.includes(f)}
              onChange={(e) => set({ formats: e.target.checked ? [...value.formats, f] : value.formats.filter((x) => x !== f) })}
            />
            {f}
          </label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Min clips">
          <input type="number" min={1} max={20} className={inputClass} value={value.clips.min} onChange={(e) => set({ clips: { ...value.clips, min: Number(e.target.value) } })} />
        </Field>
        <Field label="Ideal clips">
          <input type="number" min={1} max={20} className={inputClass} value={value.clips.ideal} onChange={(e) => set({ clips: { ...value.clips, ideal: Number(e.target.value) } })} />
        </Field>
        <Field label="Length (s)">
          <div className="flex gap-1">
            <input
              type="number"
              min={1}
              className={inputClass}
              value={value.durationSec?.min ?? ''}
              placeholder="min"
              onChange={(e) => set({ durationSec: e.target.value ? { min: Number(e.target.value), max: value.durationSec?.max ?? 30 } : null })}
            />
            <input
              type="number"
              max={180}
              className={inputClass}
              value={value.durationSec?.max ?? ''}
              placeholder="max"
              onChange={(e) => set({ durationSec: value.durationSec ? { ...value.durationSec, max: Number(e.target.value) } : null })}
            />
          </div>
        </Field>
        <Field label="Media">
          <Select value={value.media} onChange={(e) => set({ media: e.target.value as TrendRequirements['media'] })}>
            <option value="any">Photos & videos</option>
            <option value="photo">Photos only</option>
            <option value="video">Videos only</option>
          </Select>
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input className="h-4 w-4 rounded accent-lavender-600" type="checkbox" checked={value.vertical} onChange={(e) => set({ vertical: e.target.checked })} />
        Clips must survive a 9:16 crop (Reels / Stories)
      </label>
      <div>
        <div className="mb-2 text-xs font-medium text-muted">Required shots</div>
        <div className="space-y-2">
          {value.needs.map((n, i) => (
            <div key={i} className="flex items-center gap-2">
              <Select
                value={n.need}
                onChange={(e) => set({ needs: value.needs.map((x, j) => (j === i ? { ...x, need: e.target.value as NeedKey } : x)) })}
              >
                {NEED_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {NEED_LABELS[k]}
                  </option>
                ))}
              </Select>
              <input
                type="number"
                min={1}
                max={10}
                className={`${inputClass} w-20`}
                value={n.min}
                onChange={(e) => set({ needs: value.needs.map((x, j) => (j === i ? { ...x, min: Number(e.target.value) } : x)) })}
                aria-label="How many"
              />
              <IconButton label="Remove required shot" size="sm" onClick={() => set({ needs: value.needs.filter((_, j) => j !== i) })}>
                <X />
              </IconButton>
            </div>
          ))}
          {value.needs.length < 8 && (
            <Button variant="secondary" size="sm" icon={<Plus />} onClick={() => set({ needs: [...value.needs, { need: 'landscape', min: 1 }] })}>
              Add required shot
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function EditorSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 border-t border-line pt-6 first:border-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <div>
        <h3 className="text-sm font-semibold text-charcoal">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      {children}
    </fieldset>
  );
}

function TrendEditor({ trend, onClose, onSaved }: { trend?: Trend; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<Draft>(toDraft(trend));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setD({ ...d, ...patch });

  async function save(status?: 'draft' | 'active' | 'archived') {
    setBusy(true);
    setError(null);
    const body: Record<string, unknown> = {
      kind: d.kind,
      title: d.title,
      description: d.description,
      category: d.category,
      format: d.format,
      hookExamples: lines(d.hookExamples),
      structure: d.structure || null,
      sourceUrl: d.sourceUrl || null,
      exampleUrls: lines(d.exampleUrls),
      pacing: d.pacing || null,
      textPattern: d.textPattern || null,
      audio: d.audioKind === 'none' ? null : { kind: d.audioKind, title: d.audioTitle || null, artist: d.audioArtist || null, url: d.audioUrl || null, note: null },
      requirements: d.requirements,
      ...(status ? { status } : {}),
    };
    try {
      if (d.id) await api.admin.updateTrend(d.id, body);
      else await api.admin.createTrend(body);
      if (status === 'archived' && d.id && trend && trend.status !== 'archived') {
        const id = d.id;
        const prev = trend.status;
        toast.success('Trend archived', {
          description: 'It no longer reaches the strategist.',
          action: { label: 'Undo', onClick: async () => (await api.admin.updateTrend(id, { status: prev }), onSaved()) },
        });
      } else toast.success(status === 'active' ? 'Trend published' : status === 'archived' ? 'Trend archived' : 'Trend saved');
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      width="max-w-3xl"
      title={d.id ? 'Edit trend' : 'New trend'}
      description={d.kind === 'verified' ? 'Publishing keeps a verified trend live for the configured number of days; re-verify to extend it.' : 'Evergreen formats stay live until archived.'}
      footer={
        <>
          <Button variant="ghost" onClick={() => save('archived')} loading={busy} icon={<Archive />} className="mr-auto">
            Archive
          </Button>
          <Button variant="secondary" onClick={() => save(d.id ? undefined : 'draft')} loading={busy}>
            {d.id ? 'Save changes' : 'Save draft'}
          </Button>
          <Button onClick={() => save('active')} loading={busy} icon={<Send />}>
            Publish
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {error && <ErrorNote message={error} />}
        <EditorSection title="Basics">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Kind">
              <Select value={d.kind} onChange={(e) => set({ kind: e.target.value as Draft['kind'] })}>
                <option value="verified">Verified current trend</option>
                <option value="evergreen">Evergreen format</option>
              </Select>
            </Field>
            <Field label="Format">
              <Select value={d.format} onChange={(e) => set({ format: e.target.value })}>
                {['reel', 'carousel', 'story', 'post', 'series'].map((f) => (
                  <option key={f} value={f}>
                    {label(f)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Category">
              <input className={inputClass} value={d.category} onChange={(e) => set({ category: e.target.value })} />
            </Field>
          </div>
          <Field label="Title" required>
            <input className={inputClass} value={d.title} onChange={(e) => set({ title: e.target.value })} data-autofocus />
          </Field>
          <Field label="Description" required hint="What is the format? Describe it in your own words (at least 10 characters). Users see this.">
            <textarea rows={3} className={inputClass} value={d.description} onChange={(e) => set({ description: e.target.value })} />
          </Field>
        </EditorSection>

        <EditorSection title="How to make it">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Structure">
              <textarea rows={2} className={inputClass} placeholder="Hook shot → 3 quick cuts → reveal" value={d.structure} onChange={(e) => set({ structure: e.target.value })} />
            </Field>
            <Field label="Hook examples" hint="One per line, paraphrased.">
              <textarea rows={2} className={inputClass} value={d.hookExamples} onChange={(e) => set({ hookExamples: e.target.value })} />
            </Field>
            <Field label="Pacing">
              <input className={inputClass} placeholder="1s per clip, cut on the beat" value={d.pacing} onChange={(e) => set({ pacing: e.target.value })} />
            </Field>
            <Field label="On-screen text pattern">
              <input className={inputClass} placeholder="POV line on the first clip" value={d.textPattern} onChange={(e) => set({ textPattern: e.target.value })} />
            </Field>
          </div>
        </EditorSection>

        <EditorSection title="Audio" description="Only call a sound “trending” when you’ve seen it trending.">
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Audio">
              <Select value={d.audioKind} onChange={(e) => set({ audioKind: e.target.value as Draft['audioKind'] })}>
                <option value="none">None</option>
                <option value="trending_sound">Trending sound</option>
                <option value="vibe">Vibe only</option>
              </Select>
            </Field>
            {d.audioKind !== 'none' && (
              <>
                <Field label={d.audioKind === 'vibe' ? 'Vibe' : 'Sound title'}>
                  <input className={inputClass} value={d.audioTitle} onChange={(e) => set({ audioTitle: e.target.value })} />
                </Field>
                {d.audioKind === 'trending_sound' && (
                  <>
                    <Field label="Artist">
                      <input className={inputClass} value={d.audioArtist} onChange={(e) => set({ audioArtist: e.target.value })} />
                    </Field>
                    <Field label="Audio link">
                      <input className={inputClass} value={d.audioUrl} onChange={(e) => set({ audioUrl: e.target.value })} />
                    </Field>
                  </>
                )}
              </>
            )}
          </div>
        </EditorSection>

        <EditorSection title="Sources">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Source link" hint={d.kind === 'verified' ? 'Required to publish: a verified trend must link to where it was seen. Publishing records today as the check date.' : undefined}>
              <input className={inputClass} placeholder="https://www.instagram.com/reel/…" value={d.sourceUrl} onChange={(e) => set({ sourceUrl: e.target.value })} />
            </Field>
            <Field label="More example links" hint="One per line.">
              <textarea rows={2} className={inputClass} value={d.exampleUrls} onChange={(e) => set({ exampleUrls: e.target.value })} />
            </Field>
          </div>
        </EditorSection>

        <EditorSection title="Footage this format needs" description="Trips are matched against these requirements; only formats a trip can make are offered.">
          <RequirementsBuilder value={d.requirements} onChange={(requirements) => set({ requirements })} />
        </EditorSection>
      </div>
    </Sheet>
  );
}

type SortKey = 'title' | 'kind' | 'format' | 'checked';

/** What an admin should look at: stale or ageing verified trends, missing sources, missing requirements. */
function trendIssues(t: Trend): string[] {
  const out: string[] = [];
  if (t.kind === 'verified' && !t.sourceUrl && !t.exampleUrls.length) out.push('No source link');
  if (t.kind === 'verified' && t.status === 'active' && t.freshness === 'stale') out.push('Stale: re-check or archive');
  else if (t.kind === 'verified' && t.status === 'active' && t.freshness === 'aging') out.push('Ageing: re-check soon');
  if (!('formats' in t.requirements)) out.push('No footage requirements');
  return out;
}

function LibraryTab() {
  const toast = useToast();
  const [status, setStatus] = useState<'active' | 'draft' | 'archived'>('active');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'' | 'verified' | 'evergreen'>('');
  const [attention, setAttention] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'checked', dir: -1 });
  const { data, error, loading, reload } = useLoad(() => api.admin.trends({ status, q: q || undefined }), [status, q]);
  const [editing, setEditing] = useState<Trend | 'new' | null>(null);

  const rows = (data ?? [])
    .filter((t) => !kind || t.kind === kind)
    .filter((t) => !attention || trendIssues(t).length > 0)
    .sort((a, b) => {
      const v = (t: Trend) => (sort.key === 'title' ? t.title.toLowerCase() : sort.key === 'kind' ? t.kind : sort.key === 'format' ? t.format : t.lastVerifiedAt ?? '');
      return v(a) < v(b) ? -sort.dir : v(a) > v(b) ? sort.dir : 0;
    });
  const flagged = (data ?? []).filter((t) => trendIssues(t).length > 0).length;

  const Th = ({ k, children, className }: { k: SortKey; children: string; className?: string }) => (
    <th scope="col" aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} className={cn('px-3 py-2 text-left font-semibold', className)}>
      <button onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : 1 }))} className="inline-flex h-7 items-center gap-1 rounded hover:text-charcoal">
        {children}
        <span aria-hidden className={sort.key === k ? 'text-charcoal' : 'text-line-strong'}>
          {sort.key === k && sort.dir === 1 ? '↑' : '↓'}
        </span>
      </button>
    </th>
  );

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Segmented
          label="Status"
          value={status}
          onChange={setStatus}
          items={[
            { key: 'active', label: 'Live' },
            { key: 'draft', label: 'Drafts' },
            { key: 'archived', label: 'Archived' },
          ]}
        />
        <div className="relative lg:w-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
          <input className={`${inputClass} pl-9`} placeholder="Search trends…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search trends" />
        </div>
        <Select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} wrapperClassName="lg:w-40">
          <option value="">All kinds</option>
          <option value="verified">Verified</option>
          <option value="evergreen">Evergreen</option>
        </Select>
        <button
          aria-pressed={attention}
          onClick={() => setAttention((v) => !v)}
          className={cn('inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium', attention ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-line bg-surface text-muted hover:text-charcoal')}
        >
          <AlertTriangle className="h-4 w-4" aria-hidden /> Needs attention
          <span className="tabular text-xs">{flagged}</span>
        </button>
        <Button className="lg:ml-auto" icon={<Plus />} onClick={() => setEditing('new')}>
          New trend
        </Button>
      </div>
      {error && <ErrorNote message={error} onRetry={() => reload()} />}
      {loading && !data && <Spinner />}
      {data && rows.length === 0 && (
        <EmptyState icon={<ShieldCheck className="h-6 w-6" />} title={attention ? 'Nothing needs attention' : `No ${status} trends`} body={attention ? 'Every trend here has a source, a fresh check and requirements.' : 'Create one, or turn a radar outlier into a draft.'} />
      )}
      {rows.length > 0 && (
        <div className="scroll-thin relative overflow-x-auto rounded-2xl border border-line bg-surface shadow-xs">
          <table className="w-full min-w-[820px] text-[13px]">
            <caption className="sr-only">Trend library, {rows.length} trends. Column headers sort the table.</caption>
            <thead className="border-b border-line bg-canvas text-xs text-muted">
              <tr>
                <Th k="title">Trend</Th>
                <Th k="kind">Kind</Th>
                <Th k="format">Format</Th>
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Source
                </th>
                <Th k="checked">Checked</Th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((t) => {
                const issues = trendIssues(t);
                const src = t.sourceUrl ?? t.exampleUrls[0] ?? null;
                return (
                  <tr key={t.id} className="align-top hover:bg-stone-50/70">
                    <td className="max-w-[320px] px-3 py-2.5">
                      <div className="truncate font-semibold text-charcoal">{t.title}</div>
                      <div className="truncate text-xs text-muted">{t.requirementsSummary ?? '—'}</div>
                      {issues.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {issues.map((i) => (
                            <span key={i} className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
                              <AlertTriangle className="h-3 w-3" aria-hidden /> {i}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <TrendKindBadge kind={t.kind} freshness={t.status === 'active' ? t.freshness : undefined} />
                      {t.sourceProvider === 'creator_radar' && <div className="mt-1 text-[11px] text-muted">from radar</div>}
                      {t.sourceProvider === 'apify_scout' && <div className="mt-1 text-[11px] text-muted">from scout</div>}
                    </td>
                    <td className="px-3 py-2.5 text-charcoal">{label(t.format)}</td>
                    <td className="px-3 py-2.5">
                      {src ? (
                        <a href={src} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-lavender-700 hover:underline">
                          Open <ExternalLink className="h-3 w-3" aria-hidden />
                          <span className="sr-only">source for {t.title}</span>
                        </a>
                      ) : (
                        <span className="text-xs text-muted">{t.kind === 'verified' ? 'Missing' : 'n/a'}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted">{t.lastVerifiedAt ? new Date(t.lastVerifiedAt).toLocaleDateString() : t.kind === 'verified' ? 'Never' : '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      {t.kind === 'verified' && t.status === 'active' && (
                        <Button size="sm" variant="ghost" icon={<RefreshCw />} onClick={() => api.admin.verifyTrend(t.id).then(() => (toast.success('Re-verified', 'Its live window starts again today.'), reload(true)))}>
                          Still trending
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => setEditing(t)}>
                        Edit<span className="sr-only"> {t.title}</span>
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && <TrendEditor trend={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => reload(true)} />}
    </>
  );
}

function SuggestionsTab() {
  const toast = useToast();
  const { data, error, reload } = useLoad(() => api.admin.trends({ status: 'suggested' }), []);
  const [editing, setEditing] = useState<Trend | null>(null);
  if (error) return <ErrorNote message={error} onRetry={() => reload()} />;
  if (!data) return <Spinner />;
  if (!data.length) return <EmptyState icon={<Inbox />} title="Inbox zero" body="User-suggested trends show up here for review." />;
  return (
    <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-xs">
      {data.map((t) => (
        <div key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-charcoal">{t.title}</div>
            <div className="mt-0.5 text-xs text-muted">
              {t.description} · suggested {timeAgo(t.discoveredAt)}
            </div>
            {t.sourceUrl && (
              <a href={t.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-lavender-600">
                example <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <Button
            size="sm"
            onClick={async () => {
              setEditing(await api.admin.adoptTrend(t.id));
              void reload(true);
            }}
          >
            Adopt as draft
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Trash2 />}
            onClick={async () => {
              // Rejecting only archives the suggestion, so it gets an Undo instead of a confirmation
              await api.admin.updateTrend(t.id, { status: 'archived' });
              toast.success('Suggestion rejected', {
                description: t.title,
                action: { label: 'Undo', onClick: async () => (await api.admin.updateTrend(t.id, { status: 'suggested' }), reload(true)) },
              });
              void reload(true);
            }}
          >
            Reject
          </Button>
        </div>
      ))}
      {editing && <TrendEditor trend={editing} onClose={() => setEditing(null)} onSaved={() => reload(true)} />}
    </div>
  );
}

function RadarTab() {
  const toast = useToast();
  const confirm = useConfirm();
  const creators = useLoad(() => api.admin.creators(), []);
  const queue = useLoad(() => api.admin.queue('new'), []);
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Trend | null>(null);
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  async function act(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const configured = creators.data?.configured;
  return (
    <div className="space-y-6">
      {creators.data && !configured && (
        <Alert tone="warning" title="The radar isn’t connected yet">
          Set <code className="text-xs">INSTAGRAM_GRAPH_ACCESS_TOKEN</code> and <code className="text-xs">INSTAGRAM_BUSINESS_ACCOUNT_ID</code> (from a Meta app in development mode where you have a role). You can already add creators to watch.
        </Alert>
      )}
      {error && <ErrorNote message={error} />}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-charcoal">Creators you watch</h2>
            <p className="mt-0.5 text-sm text-muted">Their recent posts are compared with their own median to find outliers.</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              icon={<Radar className="h-4 w-4" />}
              disabled={!configured}
              loading={busy === 'scan'}
              onClick={() =>
                act('scan', async () => {
                  const r = await api.admin.scan();
                  setScanMsg(`Scanned ${r.scanned} creator(s)${r.failed ? `, ${r.failed} failed` : ''}; ${r.outliers} outlier(s) found.`);
                  toast.success('Radar scan finished', `${r.outliers} outlier(s) found`);
                  await Promise.all([creators.reload(true), queue.reload(true)]);
                })
              }
            >
              Scan now
            </Button>
          </div>
        </div>
        {scanMsg && <p className="mt-2 text-sm text-muted">{scanMsg}</p>}
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act('add', async () => {
              await api.admin.addCreator(username);
              setUsername('');
              await creators.reload(true);
            });
          }}
        >
          <input className={inputClass} placeholder="@username or profile link of a travel creator" value={username} onChange={(e) => setUsername(e.target.value)} />
          <Button type="submit" loading={busy === 'add'} icon={<Plus className="h-4 w-4" />}>
            Add
          </Button>
        </form>
        <div className="mt-4 divide-y divide-line">
          {creators.data?.creators.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
              <a href={`https://www.instagram.com/${c.username}/`} target="_blank" rel="noreferrer" className="font-medium hover:text-lavender-600">
                @{c.username}
              </a>
              <span className="text-xs text-muted">
                {c.followersCount !== null ? `${c.followersCount.toLocaleString()} followers` : 'not scanned yet'}
                {c.baselineMedian !== null && ` · median ${Math.round(c.baselineMedian).toLocaleString()} ${c.baselineMetric}`}
                {c.lastCheckedAt && ` · checked ${timeAgo(c.lastCheckedAt)}`}
              </span>
              {c.lastError && <Pill tone="red" title={c.lastError}>error</Pill>}
              <div className="ml-auto flex gap-1">
                <button onClick={() => act(`t-${c.id}`, () => api.admin.setCreatorActive(c.id, !c.active).then(() => creators.reload(true)))} className="h-8 rounded-lg px-2.5 text-xs font-semibold text-muted hover:bg-stone-100 hover:text-charcoal">
                  {c.active ? 'Pause' : 'Resume'}
                </button>
                <IconButton
                  label={`Stop watching @${c.username}`}
                  size="sm"
                  onClick={async () => {
                    if (await confirm({ title: `Stop watching @${c.username}?`, body: 'Their outliers already in the queue stay until you handle them.', confirmLabel: 'Remove', danger: true }))
                      void act(`r-${c.id}`, () => api.admin.removeCreator(c.id).then(() => creators.reload(true)));
                  }}
                >
                  <Trash2 />
                </IconButton>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <section>
        <h2 className="mb-1 text-[17px] font-semibold text-charcoal">Outliers to review</h2>
        <p className="mb-4 text-sm text-muted">Posts performing far above their creator’s own median. Turn the format into a draft trend, or dismiss it.</p>
        {queue.data && queue.data.length === 0 && <EmptyState icon={<Radar />} title="Nothing to review" body="Outliers appear here after a scan." />}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {queue.data?.map((p: RadarPost) => (
            <Card key={p.id} className="flex flex-col p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">@{p.username}</span>
                <Pill tone="green">{p.outlierRatio}× usual</Pill>
              </div>
              <p className="mt-2 line-clamp-3 text-sm">{p.caption ?? '(no caption)'}</p>
              <p className="mt-2 text-xs text-muted">
                {p.viewCount !== null && `${p.viewCount.toLocaleString()} views · `}
                {p.likeCount !== null && `${p.likeCount.toLocaleString()} likes · `}
                {p.postedAt && timeAgo(p.postedAt)}
              </p>
              {p.permalink && (
                <a href={p.permalink} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-lavender-600">
                  Watch on Instagram <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <div className="mt-auto flex gap-2 pt-3">
                <Button
                  className="flex-1"
                  loading={busy === `c-${p.id}`}
                  onClick={() =>
                    act(`c-${p.id}`, async () => {
                      setEditing(await api.admin.trendFromPost(p.id));
                      await queue.reload(true);
                    })
                  }
                >
                  Create trend
                </Button>
                <Button variant="ghost" onClick={() => act(`i-${p.id}`, () => api.admin.setPostStatus(p.id, 'ignored').then(() => queue.reload(true)))}>
                  Dismiss
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </section>
      {editing && <TrendEditor trend={editing} onClose={() => setEditing(null)} onSaved={() => undefined} />}
    </div>
  );
}


const SCOUT_KIND_LABEL: Record<ScoutKind, string> = {
  trending_audio: 'Trending audio',
  trending_reels: 'Trending Reels',
  reels_search: 'Keyword search',
};

const compact = (n: number | null | undefined) =>
  n === null || n === undefined ? '–' : new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const usd = (n: number) => `$${n.toFixed(2)}`;

function ScoutReelLine({ r }: { r: ScoutReel }) {
  return (
    <p className="text-xs text-muted">
      {r.creatorUsername ? `@${r.creatorUsername}` : 'unknown creator'} · {compact(r.plays)} plays · {r.viralRatio !== null ? `${r.viralRatio}× followers` : 'ratio n/a'}
      {r.postedAt && ` · ${timeAgo(r.postedAt)}`}
      {r.country && ` · ${r.country}`}
      {r.keyword && ` · “${r.keyword}”`}
    </p>
  );
}

function ScoutTab() {
  const status = useLoad(() => api.admin.scout.status(), []);
  const suggestions = useLoad(() => api.admin.scout.suggestions(), []);
  const reels = useLoad(() => api.admin.scout.reels({ status: 'new', travel: true, limit: 60 }), []);
  const [country, setCountry] = useState('');
  const audio = useLoad(() => api.admin.scout.audio(country || undefined), [country]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState<Trend | null>(null);

  async function act(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const st = status.data;
  if (status.loading && !st) return <Spinner label="Loading the scout" />;
  if (status.error) return <ErrorNote message={status.error} onRetry={() => status.reload()} />;
  // Warn only about kinds whose latest run went wrong; an older failure that was followed by a success is history
  const latestByKind = new Map<ScoutKind, NonNullable<typeof st>['lastRuns'][number]>();
  for (const r of st?.lastRuns ?? []) if (!latestByKind.has(r.kind)) latestByKind.set(r.kind, r);
  const problems = [...latestByKind.values()].filter((r) => r.status === 'failed' || r.status === 'skipped_budget');

  return (
    <div className="space-y-6">
      <Alert tone="warning" title="Admin-only, third-party data">
        The scout reads public Instagram data collected by Apify actors, which is against Instagram’s terms. Nothing here is shown to users: they only see trends you rewrite in your own words and publish.
        Scouted Reels are deleted after {st?.retentionDays ?? 60} days.
      </Alert>
      {st && !st.configured && (
        <div className="rounded-xl border border-line bg-surface px-4 py-3 text-sm">
          <b>The scout is off.</b> Set {st.missing.map((m, i) => <span key={m}>{i > 0 && ' and '}<code>{m === 'SCOUT_ENABLED' ? 'SCOUT_ENABLED=true' : m}</code></span>)} to run scans. Data
          collected earlier stays browsable until it expires.
        </div>
      )}
      {error && <ErrorNote message={error} />}
      {st?.health
        .filter((h) => h.state === 'degraded' || h.state === 'failing')
        .map((h) => (
          <div key={h.kind} role="alert" className="flex gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />
            <p className="leading-relaxed">
              <b>
                {SCOUT_KIND_LABEL[h.kind]} actor {h.state === 'failing' ? 'is failing' : 'looks broken'}
              </b>{' '}
              (<code>{h.actorId}</code>). {h.message} Other scans are not affected. To swap it, set <code>SCOUT_ACTOR_{h.kind.toUpperCase()}</code>
              {h.inputOverride ? (
                <>
                  ; its input is currently adjusted by <code>{h.inputOverride}</code>
                </>
              ) : (
                <>
                  , or adjust its input with <code>SCOUT_INPUT_{h.kind.toUpperCase()}</code>
                </>
              )}
              .
            </p>
          </div>
        ))}

      {st && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-[14rem] flex-1">
              <div className="flex items-baseline justify-between text-sm">
                <span className="whitespace-nowrap font-semibold">Budget this month</span>
                <span className="ml-3 text-right text-muted">
                  {usd(st.budget.usedThisMonthUsd)} of {usd(st.budget.monthlyUsd)} · max {usd(st.budget.maxPerRunUsd)} per run
                </span>
              </div>
              <div className="mt-2">
                <ProgressBar value={st.budget.usedThisMonthUsd} max={st.budget.monthlyUsd} tone={st.budget.remainingUsd < st.budget.maxPerRunUsd ? 'peach' : 'lavender'} />
              </div>
              <p className="mt-2 text-xs text-muted">
                Weekly scan · countries {st.countries.join(', ') || '–'} · keywords {st.keywords.length ? st.keywords.map((k) => `“${k}”`).join(', ') : '–'} · viral at {st.viralRatio}× followers
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {st.scanKinds.map((k) => (
                <Button
                  key={k}
                  variant="secondary"
                  icon={<Telescope className="h-4 w-4" />}
                  disabled={!st.configured}
                  loading={busy === `run-${k}`}
                  title={`Actor: ${st.actors[k]}`}
                  onClick={() =>
                    act(`run-${k}`, async () => {
                      await api.admin.scout.run(k);
                      setMsg(`${SCOUT_KIND_LABEL[k]} scan queued. Runs take a few minutes; refresh to see results. One run per kind per day.`);
                    })
                  }
                >
                  {SCOUT_KIND_LABEL[k]}
                </Button>
              ))}
              <Button variant="ghost" icon={<RefreshCw className="h-4 w-4" />} onClick={() => Promise.all([status.reload(true), reels.reload(true), audio.reload(true), suggestions.reload(true)])}>
                Refresh
              </Button>
            </div>
          </div>
          {msg && <p className="mt-3 text-sm text-muted">{msg}</p>}
          {problems.map((r) => (
            <p key={r.id} className="mt-3 text-xs text-red-700">
              Latest {SCOUT_KIND_LABEL[r.kind].toLowerCase()} run {r.status === 'skipped_budget' ? 'was skipped' : 'failed'} ({timeAgo(r.startedAt)}): {r.error}
            </p>
          ))}
          {st.lastRuns.length > 0 && (
            <details className="mt-3 text-xs">
              <summary className="cursor-pointer text-muted">Recent runs</summary>
              <div className="mt-2 divide-y divide-stone-100">
                {st.lastRuns.map((r) => (
                  <div key={r.id} className="flex flex-wrap gap-2 py-1.5">
                    <span className="font-medium">{SCOUT_KIND_LABEL[r.kind]}</span>
                    <span className="text-muted">{String(r.input.country ?? r.input.query ?? '')}</span>
                    <Pill tone={r.status === 'succeeded' ? 'green' : r.status === 'running' ? 'lavender' : r.status === 'skipped_budget' ? 'amber' : 'red'}>{label(r.status)}</Pill>
                    <span className="text-muted">
                      {r.itemsValid}/{r.itemsTotal} usable · {usd(r.costUsd)} · {timeAgo(r.startedAt)}
                    </span>
                    {r.itemsTotal > 0 && r.itemsValid / r.itemsTotal < 0.5 && <Pill tone="red" title="The actor's output format may have changed">mostly unusable</Pill>}
                  </div>
                ))}
              </div>
            </details>
          )}
        </Card>
      )}

      <section>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-semibold text-charcoal">Suggested formats</h2>
          <Button
            variant="secondary"
            icon={<Sparkles className="h-4 w-4" />}
            loading={busy === 'suggest'}
            onClick={() =>
              act('suggest', async () => {
                const r = await api.admin.scout.suggest();
                setMsg(
                  r.drafts.length
                    ? `${r.drafts.length} new draft format(s) from ${r.considered} viral travel Reels${r.isMock ? ' (mock grouping: no AI was used)' : ''}.`
                    : `No new formats: ${r.considered} viral travel Reel(s) to work with${r.dropped ? `, ${r.dropped} proposal(s) lacked support` : ''}.`
                );
                await Promise.all([suggestions.reload(true), reels.reload(true)]);
              })
            }
          >
            Suggest formats now
          </Button>
        </div>
        <p className="mb-4 text-sm text-muted">AI groups this fortnight’s viral travel Reels into repeatable formats. Each is a draft: rewrite it, check the requirements, then verify to publish.</p>
        {suggestions.data?.length === 0 && <EmptyState icon={<Sparkles className="h-6 w-6" />} title="No suggested formats" body="They appear after the weekly scan, or when you click “Suggest formats now”." />}
        <div className="grid gap-4 lg:grid-cols-2">
          {suggestions.data?.map(({ trend, reels: support }) => {
            const ev = trend.evidence as { confidence?: number; isMock?: boolean; medianViralRatio?: number | null };
            return (
              <Card key={trend.id} className="flex flex-col p-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Pill>{trend.format}</Pill>
                  <Pill>{label(trend.category)}</Pill>
                  {ev.isMock && <Pill tone="amber">mock</Pill>}
                  {typeof ev.confidence === 'number' && <Pill tone={ev.confidence >= 0.6 ? 'green' : 'stone'}>{Math.round(ev.confidence * 100)}% confidence</Pill>}
                  {ev.medianViralRatio && <Pill tone="lavender">median {ev.medianViralRatio}×</Pill>}
                </div>
                <h3 className="mt-3 font-semibold">{trend.title}</h3>
                <p className="mt-1 text-sm text-muted">{trend.description}</p>
                {trend.structure && <p className="mt-1 text-xs text-muted">Structure: {trend.structure}</p>}
                {trend.audio?.title && (
                  <p className="mt-1 flex items-center gap-1 text-xs">
                    <Music className="h-3.5 w-3.5 text-lavender-600" /> {trend.audio.title}
                    {trend.audio.artist && ` · ${trend.audio.artist}`} ({trend.audio.kind === 'trending_sound' ? 'flagged trending' : 'vibe'})
                  </p>
                )}
                <details className="mt-3 text-xs">
                  <summary className="cursor-pointer text-muted">{support.length} supporting Reels</summary>
                  <ul className="mt-2 space-y-2">
                    {support.map((r) => (
                      <li key={r.id}>
                        <a href={r.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-lavender-600">
                          {r.shortcode} <ExternalLink className="h-3 w-3" />
                        </a>
                        <ScoutReelLine r={r} />
                      </li>
                    ))}
                  </ul>
                </details>
                <div className="mt-auto pt-4">
                  <Button className="w-full" onClick={() => setEditing(trend)}>
                    Review and edit
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-1 text-[17px] font-semibold text-charcoal">Viral travel Reels</h2>
        <p className="mb-4 text-sm text-muted">Viral ones first, then by speed against the rest of their scan. Turn one into a draft trend, or dismiss it.</p>
        {reels.data?.length === 0 && <EmptyState icon={<Telescope className="h-6 w-6" />} title="Nothing to review" body="Travel Reels appear here after a trending-Reels or keyword scan." />}
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-xs empty:hidden">
          {reels.data?.map((r) => (
            <div key={r.id} className="flex flex-wrap items-start gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {r.isViral && <Pill tone="green">{r.viralRatio}× followers</Pill>}
                  {r.velocityRel !== null && r.velocityRel >= 2 && <Pill tone="lavender">{r.velocityRel}× run speed</Pill>}
                  {r.source === 'search' && <Pill>search</Pill>}
                  {r.audioTitle && (
                    <Pill tone={r.audioTrending ? 'peach' : 'stone'} title={r.audioArtist ?? undefined}>
                      ♪ {r.audioTitle}
                    </Pill>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 text-sm">{r.caption ?? '(no caption)'}</p>
                <ScoutReelLine r={r} />
                <a href={r.permalink} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-lavender-600">
                  Watch on Instagram <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <div className="flex gap-2">
                <Button
                  loading={busy === `t-${r.id}`}
                  onClick={() =>
                    act(`t-${r.id}`, async () => {
                      setEditing(await api.admin.scout.trendFromReel(r.id));
                      await reels.reload(true);
                    })
                  }
                >
                  Create trend
                </Button>
                <Button variant="ghost" onClick={() => act(`i-${r.id}`, () => api.admin.scout.setReelStatus(r.id, 'ignored').then(() => reels.reload(true)))}>
                  Dismiss
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-semibold text-charcoal">Rising audio</h2>
          <div className="w-44">
          <Select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country">
            <option value="">All countries</option>
            {st?.countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          </div>
        </div>
        <p className="mb-4 text-sm text-muted">Growth in Reels using each sound since the previous scan. Sounds seen once are ranked by Instagram’s trending flag.</p>
        {audio.data?.length === 0 && <EmptyState icon={<Music className="h-6 w-6" />} title="No audio yet" body="Sounds appear after a trending-audio scan." />}
        {!!audio.data?.length && (
          <div className="relative overflow-x-auto rounded-2xl border border-line bg-surface shadow-xs">
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-canvas/60 text-left text-xs text-muted">
                <tr>
                  <th className="px-4 py-2">Sound</th>
                  <th className="px-4 py-2">Country</th>
                  <th className="px-4 py-2 text-right">Reels</th>
                  <th className="px-4 py-2 text-right">Growth</th>
                  <th className="px-4 py-2">Examples</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {audio.data.map((a) => (
                  <tr key={`${a.audioId}-${a.country}`}>
                    <td className="px-4 py-2">
                      <span className="font-medium">{a.title}</span>
                      {a.artist && <span className="text-muted"> · {a.artist}</span>}
                      {a.trendingFlag && <Pill tone="peach">trending</Pill>}
                    </td>
                    <td className="px-4 py-2">{a.country}</td>
                    <td className="px-4 py-2 text-right">{compact(a.reelCount)}</td>
                    <td className="px-4 py-2 text-right">
                      {a.isNew ? <span className="text-muted">new</span> : a.growth === null ? '–' : `${a.growth >= 0 ? '+' : ''}${compact(a.growth)}${a.growthPct !== null ? ` (${a.growthPct}%)` : ''}`}
                    </td>
                    <td className="px-4 py-2">
                      {a.exampleUrls.slice(0, 3).map((u, i) => (
                        <a key={u} href={u} target="_blank" rel="noreferrer" className="mr-2 text-xs text-lavender-600">
                          #{i + 1}
                        </a>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {editing && (
        <TrendEditor
          trend={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            void suggestions.reload(true);
          }}
        />
      )}
    </div>
  );
}

export function AdminPage() {
  const { me } = useAuth();
  const [tab, setTab] = useState<'library' | 'suggestions' | 'radar' | 'scout'>('library');
  const overview = useLoad(() => api.admin.overview(), [tab]);
  if (me?.user?.role !== 'admin') return <Navigate to="/dashboard" replace />;
  const o = overview.data;

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Trend admin"
        subtitle="Curate what every trip is matched against. Verified trends expire unless you re-verify them, so the library stays current."
      />
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Live verified trends" value={o?.trends.live_verified ?? '–'} icon={<TrendingUp />} tone="green" hint={o ? `${o.trends.active} active formats in total` : undefined} />
        <Stat label="Drafts" value={o?.trends.draft ?? '–'} icon={<ShieldCheck />} hint={o?.scout.drafts ? `${o.scout.drafts} from the scout` : 'Waiting to be published'} />
        <Stat label="User suggestions" value={o?.trends.suggested ?? '–'} icon={<Inbox />} tone="peach" hint="Waiting for review" />
        <Stat
          label="To review"
          value={o ? o.radar.newOutliers + o.scout.newViral : '–'}
          icon={<Radar />}
          tone="stone"
          hint={o ? `${o.radar.newOutliers} radar · ${o.scout.newViral} scout${o.scout.alerts ? ` · ${o.scout.alerts} actor alert${o.scout.alerts === 1 ? '' : 's'}` : ''}` : undefined}
        />
      </div>
      <Tabs
        label="Admin sections"
        value={tab}
        onChange={setTab}
        items={[
          { key: 'library', label: 'Library' },
          { key: 'suggestions', label: 'Suggestions', count: o?.trends.suggested },
          { key: 'radar', label: 'Creator radar', count: o?.radar.newOutliers },
          { key: 'scout', label: <span className="inline-flex items-center gap-1.5">Scout{o?.scout.alerts ? <AlertTriangle className="!h-3.5 !w-3.5 text-red-600" aria-label="Actor alert" /> : null}</span>, count: o?.scout.drafts },
        ]}
      />
      <div className="pt-6">
        {tab === 'library' && <LibraryTab />}
        {tab === 'suggestions' && <SuggestionsTab />}
        {tab === 'radar' && <RadarTab />}
        {tab === 'scout' && <ScoutTab />}
      </div>
    </>
  );
}
