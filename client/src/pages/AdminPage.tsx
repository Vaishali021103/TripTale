import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Archive, CheckCircle2, ExternalLink, Plus, Radar, RefreshCw, Send, ShieldCheck, Trash2, X } from 'lucide-react';
import { useAuth } from '../components/Auth';
import { Button, Card, EmptyState, ErrorNote, Field, PageHeader, Pill, Spinner, TrendKindBadge, inputClass } from '../components/ui';
import { api } from '../lib/api';
import { label, timeAgo } from '../lib/format';
import { useLoad } from '../lib/hooks';
import { NEED_KEYS, type NeedKey, type RadarPost, type Trend, type TrendRequirements } from '../lib/types';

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
    <div className="space-y-4 rounded-2xl border border-stone-200 p-4">
      <div className="text-sm font-semibold">Footage this format needs</div>
      <div className="flex flex-wrap gap-2 text-sm">
        {(['reel', 'carousel', 'story', 'post'] as const).map((f) => (
          <label key={f} className="flex items-center gap-1.5">
            <input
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
          <select className={inputClass} value={value.media} onChange={(e) => set({ media: e.target.value as TrendRequirements['media'] })}>
            <option value="any">Photos & videos</option>
            <option value="photo">Photos only</option>
            <option value="video">Videos only</option>
          </select>
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={value.vertical} onChange={(e) => set({ vertical: e.target.checked })} />
        Clips must survive a 9:16 crop (Reels / Stories)
      </label>
      <div>
        <div className="mb-2 text-xs font-medium text-muted">Required shots</div>
        <div className="space-y-2">
          {value.needs.map((n, i) => (
            <div key={i} className="flex items-center gap-2">
              <select
                className={inputClass}
                value={n.need}
                onChange={(e) => set({ needs: value.needs.map((x, j) => (j === i ? { ...x, need: e.target.value as NeedKey } : x)) })}
              >
                {NEED_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {NEED_LABELS[k]}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={10}
                className={`${inputClass} w-20`}
                value={n.min}
                onChange={(e) => set({ needs: value.needs.map((x, j) => (j === i ? { ...x, min: Number(e.target.value) } : x)) })}
                aria-label="How many"
              />
              <button onClick={() => set({ needs: value.needs.filter((_, j) => j !== i) })} className="rounded-lg p-2 text-muted hover:bg-stone-100" aria-label="Remove">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          {value.needs.length < 8 && (
            <button onClick={() => set({ needs: [...value.needs, { need: 'landscape', min: 1 }] })} className="text-sm font-medium text-lavender-600">
              + Add required shot
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function TrendEditor({ trend, onClose, onSaved }: { trend?: Trend; onClose: () => void; onSaved: () => void }) {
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
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-charcoal/50 p-4 sm:p-8" onClick={onClose}>
      <div className="w-full max-w-3xl space-y-4 rounded-3xl bg-canvas p-6 shadow-card" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{d.id ? 'Edit trend' : 'New trend'}</h2>
          <button onClick={onClose} className="rounded-full p-2 hover:bg-stone-200" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Kind">
            <select className={inputClass} value={d.kind} onChange={(e) => set({ kind: e.target.value as Draft['kind'] })}>
              <option value="verified">Verified current trend</option>
              <option value="evergreen">Evergreen format</option>
            </select>
          </Field>
          <Field label="Format">
            <select className={inputClass} value={d.format} onChange={(e) => set({ format: e.target.value })}>
              {['reel', 'carousel', 'story', 'post', 'series'].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </Field>
          <Field label="Category">
            <input className={inputClass} value={d.category} onChange={(e) => set({ category: e.target.value })} />
          </Field>
        </div>
        <Field label="Title">
          <input className={inputClass} value={d.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label="What is the format?">
          <textarea rows={2} className={inputClass} value={d.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Structure">
            <textarea rows={2} className={inputClass} value={d.structure} onChange={(e) => set({ structure: e.target.value })} />
          </Field>
          <Field label="Hook examples (one per line)">
            <textarea rows={2} className={inputClass} value={d.hookExamples} onChange={(e) => set({ hookExamples: e.target.value })} />
          </Field>
          <Field label="Pacing">
            <input className={inputClass} placeholder="1s per clip, cut on the beat" value={d.pacing} onChange={(e) => set({ pacing: e.target.value })} />
          </Field>
          <Field label="On-screen text pattern">
            <input className={inputClass} placeholder="POV line on the first clip" value={d.textPattern} onChange={(e) => set({ textPattern: e.target.value })} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Audio">
            <select className={inputClass} value={d.audioKind} onChange={(e) => set({ audioKind: e.target.value as Draft['audioKind'] })}>
              <option value="none">None</option>
              <option value="trending_sound">Trending sound</option>
              <option value="vibe">Vibe only</option>
            </select>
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Source link">
            <input className={inputClass} placeholder="https://www.instagram.com/reel/…" value={d.sourceUrl} onChange={(e) => set({ sourceUrl: e.target.value })} />
          </Field>
          <Field label="More example links (one per line)">
            <textarea rows={2} className={inputClass} value={d.exampleUrls} onChange={(e) => set({ exampleUrls: e.target.value })} />
          </Field>
        </div>
        <RequirementsBuilder value={d.requirements} onChange={(requirements) => set({ requirements })} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => save('archived')} loading={busy} icon={<Archive className="h-4 w-4" />}>
            Archive
          </Button>
          <Button variant="secondary" onClick={() => save(d.id ? undefined : 'draft')} loading={busy}>
            Save {d.id ? '' : 'draft'}
          </Button>
          <Button onClick={() => save('active')} loading={busy} icon={<Send className="h-4 w-4" />}>
            Publish
          </Button>
        </div>
        {d.kind === 'verified' && <p className="text-right text-xs text-muted">Publishing a new verified trend keeps it live for the configured number of days; re-verify to extend it.</p>}
      </div>
    </div>
  );
}

function LibraryTab() {
  const [status, setStatus] = useState<'active' | 'draft' | 'archived'>('active');
  const [q, setQ] = useState('');
  const { data, error, loading, reload } = useLoad(() => api.admin.trends({ status, q: q || undefined }), [status, q]);
  const [editing, setEditing] = useState<Trend | 'new' | null>(null);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-full border border-stone-200 bg-surface p-1 text-sm">
          {(['active', 'draft', 'archived'] as const).map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={`rounded-full px-3.5 py-1.5 ${status === s ? 'bg-charcoal text-canvas' : 'text-muted'}`}>
              {label(s)}
            </button>
          ))}
        </div>
        <input className={`${inputClass} w-56 rounded-full`} placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button className="ml-auto" icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
          New trend
        </Button>
      </div>
      {error && <ErrorNote message={error} onRetry={() => reload()} />}
      {loading && !data && <Spinner />}
      {data && data.length === 0 && <EmptyState icon={<ShieldCheck className="h-6 w-6" />} title={`No ${status} trends`} body="Create one, or turn a radar outlier into a draft." />}
      <div className="space-y-2">
        {data?.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-surface p-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <TrendKindBadge kind={t.kind} freshness={t.status === 'active' ? t.freshness : undefined} />
                <Pill>{t.format}</Pill>
                {t.sourceProvider === 'creator_radar' && <Pill tone="lavender">from radar</Pill>}
              </div>
              <div className="mt-1 truncate font-medium">{t.title}</div>
              <div className="truncate text-xs text-muted">{t.requirementsSummary ?? 'No requirements yet: add them before publishing so trips can be matched.'}</div>
            </div>
            {t.kind === 'verified' && t.status === 'active' && (
              <Button variant="secondary" icon={<RefreshCw className="h-4 w-4" />} onClick={() => api.admin.verifyTrend(t.id).then(() => reload(true))}>
                Still trending
              </Button>
            )}
            <Button variant="ghost" onClick={() => setEditing(t)}>
              Edit
            </Button>
          </div>
        ))}
      </div>
      {editing && <TrendEditor trend={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => reload(true)} />}
    </>
  );
}

function SuggestionsTab() {
  const { data, error, reload } = useLoad(() => api.admin.trends({ status: 'suggested' }), []);
  const [editing, setEditing] = useState<Trend | null>(null);
  if (error) return <ErrorNote message={error} onRetry={() => reload()} />;
  if (!data) return <Spinner />;
  if (!data.length) return <EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title="No suggestions waiting" body="User-suggested trends show up here for review." />;
  return (
    <div className="space-y-2">
      {data.map((t) => (
        <div key={t.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-surface p-3">
          <div className="min-w-0 flex-1">
            <div className="font-medium">{t.title}</div>
            <div className="text-xs text-muted">
              {t.description} · suggested {timeAgo(t.discoveredAt)}
            </div>
            {t.sourceUrl && (
              <a href={t.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-lavender-600">
                example <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <Button
            onClick={async () => {
              setEditing(await api.admin.adoptTrend(t.id));
              void reload(true);
            }}
          >
            Adopt as draft
          </Button>
          <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={() => api.admin.updateTrend(t.id, { status: 'archived' }).then(() => reload(true))}>
            Reject
          </Button>
        </div>
      ))}
      {editing && <TrendEditor trend={editing} onClose={() => setEditing(null)} onSaved={() => reload(true)} />}
    </div>
  );
}

function RadarTab() {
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
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <b>The radar isn’t connected yet.</b> Set <code>INSTAGRAM_GRAPH_ACCESS_TOKEN</code> and <code>INSTAGRAM_BUSINESS_ACCOUNT_ID</code> (from a Meta app in
          development mode where you have a role). You can already add creators to watch.
        </div>
      )}
      {error && <ErrorNote message={error} />}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Creators you watch</h2>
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
        <div className="mt-4 divide-y divide-stone-100">
          {creators.data?.creators.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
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
                <button onClick={() => act(`t-${c.id}`, () => api.admin.setCreatorActive(c.id, !c.active).then(() => creators.reload(true)))} className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-stone-100">
                  {c.active ? 'Pause' : 'Resume'}
                </button>
                <button onClick={() => window.confirm(`Stop watching @${c.username}?`) && act(`r-${c.id}`, () => api.admin.removeCreator(c.id).then(() => creators.reload(true)))} className="rounded-lg p-1 text-muted hover:bg-stone-100" aria-label="Remove">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Outliers to review</h2>
        <p className="mb-4 text-sm text-muted">Posts performing far above their creator’s own median. Turn the format into a draft trend, or dismiss it.</p>
        {queue.data && queue.data.length === 0 && <EmptyState icon={<Radar className="h-6 w-6" />} title="Nothing to review" body="Outliers appear here after a scan." />}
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

export function AdminPage() {
  const { me } = useAuth();
  const [tab, setTab] = useState<'library' | 'suggestions' | 'radar'>('library');
  const overview = useLoad(() => api.admin.overview(), [tab]);
  if (me?.user?.role !== 'admin') return <Navigate to="/dashboard" replace />;
  const o = overview.data;

  return (
    <>
      <PageHeader eyebrow="Admin" title="Trend library" subtitle="Curate what every trip is matched against. Verified trends expire unless you re-verify them, so the library stays current." />
      {o && (
        <div className="mb-6 flex flex-wrap gap-2 text-xs">
          <Pill tone="green">{o.trends.live_verified} live verified trends</Pill>
          <Pill>{o.trends.active} active</Pill>
          <Pill>{o.trends.draft} drafts</Pill>
          <Pill tone={o.trends.suggested ? 'amber' : 'stone'}>{o.trends.suggested} suggestions</Pill>
          <Pill tone={o.radar.newOutliers ? 'lavender' : 'stone'}>{o.radar.newOutliers} radar outliers</Pill>
        </div>
      )}
      <div className="mb-6 flex gap-1 rounded-full border border-stone-200 bg-surface p-1 text-sm w-fit">
        {([
          ['library', 'Library'],
          ['suggestions', `Suggestions${o?.trends.suggested ? ` (${o.trends.suggested})` : ''}`],
          ['radar', `Creator radar${o?.radar.newOutliers ? ` (${o.radar.newOutliers})` : ''}`],
        ] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-full px-4 py-1.5 ${tab === k ? 'bg-charcoal text-canvas' : 'text-muted'}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'library' && <LibraryTab />}
      {tab === 'suggestions' && <SuggestionsTab />}
      {tab === 'radar' && <RadarTab />}
    </>
  );
}
