import { useState, type FormEvent } from 'react';
import { CheckCircle2, ExternalLink, Info, Plus, RefreshCw, Trash2, TrendingUp } from 'lucide-react';
import { Button, Card, EmptyState, ErrorNote, Field, PageHeader, Pill, Spinner, TrendKindBadge, inputClass } from '../components/ui';
import { api } from '../lib/api';
import { label, timeAgo } from '../lib/format';
import { useLoad } from '../lib/hooks';
import type { Trend } from '../lib/types';

function TrendCard({ t, onChange }: { t: Trend; onChange: () => void }) {
  const ev = t.evidence as Record<string, unknown>;
  const permalinks = Array.isArray(ev.topPermalinks) ? (ev.topPermalinks as string[]) : [];
  return (
    <Card className="flex flex-col p-5">
      <div className="flex flex-wrap items-center gap-1.5">
        <TrendKindBadge kind={t.kind} freshness={t.freshness} />
        <Pill>{t.format}</Pill>
        <Pill>{label(t.category)}</Pill>
      </div>
      <h3 className="mt-3 font-semibold">{t.title}</h3>
      <p className="mt-1 text-sm text-muted">{t.description}</p>
      {t.structure && <p className="mt-2 text-xs text-muted">Structure: {t.structure}</p>}
      {t.hookExamples.length > 0 && (
        <ul className="mt-3 space-y-1">
          {t.hookExamples.slice(0, 3).map((h) => (
            <li key={h} className="rounded-xl bg-stone-50 px-3 py-1.5 text-xs">
              “{h}”
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-4 text-xs text-muted">
        {t.kind === 'verified' ? (
          <div className="space-y-1">
            <div>
              Source: {t.sourceProvider === 'user_verified' ? 'verified by you' : t.sourceProvider}
              {t.sourceUrl && (
                <>
                  {' · '}
                  <a href={t.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-lavender-600">
                    link <ExternalLink className="h-3 w-3" />
                  </a>
                </>
              )}
            </div>
            <div>
              Discovered {timeAgo(t.discoveredAt)}
              {t.lastVerifiedAt && ` · last verified ${timeAgo(t.lastVerifiedAt)}`}
            </div>
            {typeof ev.sampleSize === 'number' && (
              <div>
                Evidence: {ev.sampleSize as number} top posts observed{ev.medianLikes ? `, median ${(ev.medianLikes as number).toLocaleString()} likes` : ''}
              </div>
            )}
            {typeof ev.observedPopularity === 'string' && ev.observedPopularity && <div>Your note: {ev.observedPopularity as string}</div>}
            {permalinks.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {permalinks.slice(0, 3).map((p, i) => (
                  <a key={p} href={p} target="_blank" rel="noreferrer" className="text-lavender-600">
                    example {i + 1}
                  </a>
                ))}
              </div>
            )}
            {t.userId && (
              <div className="flex gap-3 pt-1">
                <button onClick={() => api.verifyTrend(t.id).then(onChange)} className="inline-flex items-center gap-1 font-medium text-charcoal">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Still trending
                </button>
                <button onClick={() => window.confirm('Delete this trend?') && api.deleteTrend(t.id).then(onChange)} className="inline-flex items-center gap-1 text-red-700">
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            )}
          </div>
        ) : (
          <span>Curated format · not a measurement of current popularity</span>
        )}
      </div>
    </Card>
  );
}

function AddTrendForm({ onAdded }: { onAdded: () => void }) {
  const [f, setF] = useState({ title: '', description: '', sourceUrl: '', format: 'reel', hooks: '', destinations: '', observedPopularity: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.addTrend({
        title: f.title,
        description: f.description,
        sourceUrl: f.sourceUrl,
        format: f.format,
        hookExamples: f.hooks.split('\n').map((s) => s.trim()).filter(Boolean),
        destinations: f.destinations.split(',').map((s) => s.trim()).filter(Boolean),
        observedPopularity: f.observedPopularity || undefined,
      });
      setF({ title: '', description: '', sourceUrl: '', format: 'reel', hooks: '', destinations: '', observedPopularity: '' });
      onAdded();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="font-semibold">Add a trend you’ve seen</h2>
      <p className="mt-1 text-sm text-muted">Spotted a format taking off? Add it with a link to an example Reel, and I’ll match it with your footage. It’s labeled “verified by you”.</p>
      <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
        {error && (
          <div className="sm:col-span-2">
            <ErrorNote message={error} />
          </div>
        )}
        <Field label="Trend name">
          <input required minLength={3} className={inputClass} placeholder="POV: train window views" value={f.title} onChange={set('title')} />
        </Field>
        <Field label="Example link (Reel URL)">
          <input required type="url" className={inputClass} placeholder="https://www.instagram.com/reel/…" value={f.sourceUrl} onChange={set('sourceUrl')} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="What is the format?">
            <textarea required minLength={10} rows={2} className={inputClass} placeholder="Slow window-seat shots with a one-line POV text…" value={f.description} onChange={set('description')} />
          </Field>
        </div>
        <Field label="Example hooks (one per line)">
          <textarea rows={2} className={inputClass} value={f.hooks} onChange={set('hooks')} />
        </Field>
        <div className="space-y-4">
          <Field label="Format">
            <select className={inputClass} value={f.format} onChange={set('format')}>
              {['reel', 'carousel', 'post', 'story', 'series'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          <Field label="Destinations (comma separated, optional)">
            <input className={inputClass} value={f.destinations} onChange={set('destinations')} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="What popularity did you observe? (optional)" hint="e.g. “seen on 5+ accounts this week”. I won’t invent numbers.">
            <input className={inputClass} value={f.observedPopularity} onChange={set('observedPopularity')} />
          </Field>
        </div>
        <div>
          <Button type="submit" loading={busy} icon={<Plus className="h-4 w-4" />}>
            Add trend
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function TrendsPage() {
  const [kind, setKind] = useState<'' | 'verified' | 'evergreen'>('');
  const { data, error, loading, reload } = useLoad(() => api.listTrends(kind ? { kind } : undefined), [kind]);
  const trips = useLoad(() => api.listTrips(), []);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);
  const liveSource = data?.sources.find((s) => s.available);

  async function refresh() {
    const trip = trips.data?.[0];
    if (!trip) return;
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      const r = await api.refreshTrends(trip.id);
      setRefreshMsg(`Pulled ${r.added} observations from ${r.providers.join(', ')}.`);
      await reload(true);
    } catch (e) {
      setRefreshMsg((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  }

  const verified = (data?.trends ?? []).filter((t) => t.kind === 'verified');
  const evergreen = (data?.trends ?? []).filter((t) => t.kind === 'evergreen');

  return (
    <>
      <PageHeader
        eyebrow="Trend Intelligence"
        title="Trends & formats"
        subtitle="Three kinds, always labeled: verified current trends (with source and date), evergreen formats, and original concepts I come up with for your footage."
        actions={
          liveSource && (
            <Button variant="secondary" onClick={refresh} loading={refreshing} icon={<RefreshCw className="h-4 w-4" />}>
              Refresh live trends
            </Button>
          )
        }
      />
      {data && !data.liveDataAvailable && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <b>No live trend data right now.</b>{' '}
            {liveSource
              ? 'Refresh to pull current observations.'
              : 'No live source is configured (Instagram Graph API credentials are needed for hashtag research).'}{' '}
            Ideas will use evergreen formats and original concepts — and will never be presented as trending. You can add trends you’ve verified yourself below.
          </div>
        </div>
      )}
      {refreshMsg && <p className="mb-4 text-sm text-muted">{refreshMsg}</p>}
      {data && (
        <div className="mb-6 flex flex-wrap gap-2 text-xs">
          {data.sources.map((s) => (
            <Pill key={s.id} tone={s.available ? 'green' : 'stone'}>
              {s.label}: {s.available ? 'connected' : 'not configured'}
            </Pill>
          ))}
          <Pill tone="green">Your verified trends: always on</Pill>
          <Pill>Evergreen dataset: built in</Pill>
        </div>
      )}
      <div className="mb-6 flex gap-1 rounded-full border border-stone-200 bg-surface p-1 text-sm w-fit">
        {([['', 'All'], ['verified', 'Verified'], ['evergreen', 'Evergreen']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setKind(k)} className={`rounded-full px-3.5 py-1.5 ${kind === k ? 'bg-charcoal text-canvas' : 'text-muted'}`}>
            {l}
          </button>
        ))}
      </div>
      {error && <ErrorNote message={error} onRetry={() => reload()} />}
      {loading && !data && <Spinner />}
      {data && (
        <div className="space-y-10">
          {kind !== 'evergreen' && (
            <section>
              <h2 className="mb-4 text-lg font-semibold">Verified current trends</h2>
              {verified.length ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {verified.map((t) => (
                    <TrendCard key={t.id} t={t} onChange={() => reload(true)} />
                  ))}
                </div>
              ) : (
                <EmptyState icon={<TrendingUp className="h-6 w-6" />} title="No verified trends yet" body="Add one you’ve seen below, or configure a live trend source." />
              )}
            </section>
          )}
          {kind !== 'verified' && (
            <section>
              <h2 className="mb-4 text-lg font-semibold">Evergreen travel formats</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {evergreen.map((t) => (
                  <TrendCard key={t.id} t={t} onChange={() => reload(true)} />
                ))}
              </div>
            </section>
          )}
          <AddTrendForm onAdded={() => reload(true)} />
        </div>
      )}
    </>
  );
}
