import { useState, type FormEvent } from 'react';
import { CheckCircle2, CircleDashed, ExternalLink, Info, Music, Send, Trash2 } from 'lucide-react';
import { MediaThumb } from '../components/media';
import { Button, Card, EmptyState, ErrorNote, Field, PageHeader, Pill, Spinner, TrendKindBadge, inputClass } from '../components/ui';
import { api } from '../lib/api';
import { label, range, timeAgo } from '../lib/format';
import { useLoad } from '../lib/hooks';
import type { Trend, TrendFit } from '../lib/types';

function FitPanel({ fit }: { fit: TrendFit }) {
  return (
    <div className={`mt-3 rounded-2xl p-3 text-xs ${fit.makeable ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>
      <div className="flex items-center gap-1.5 font-semibold">
        {fit.makeable ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleDashed className="h-3.5 w-3.5" />}
        {fit.makeable ? 'You can make this with your footage' : `Your footage covers ${fit.coverage}%`}
      </div>
      {!fit.makeable && fit.missing.length > 0 && <p className="mt-1">Missing: {fit.missing.join('; ')}</p>}
      {fit.suggestedClips.length > 0 && (
        <div className="mt-2 flex gap-1.5 overflow-x-auto">
          {fit.suggestedClips.slice(0, 6).map((c) => (
            <MediaThumb
              key={`${c.mediaId}-${c.segmentId}`}
              mediaId={c.mediaId}
              mediaType={c.mediaType}
              alt={c.filename}
              className="h-14 w-11 shrink-0 rounded-lg"
              badge={c.startSec !== null ? range(c.startSec, c.endSec) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TrendCard({ t, fit, onChange }: { t: Trend; fit?: TrendFit; onChange: () => void }) {
  const ev = t.evidence as Record<string, unknown>;
  return (
    <Card className="flex flex-col p-5">
      <div className="flex flex-wrap items-center gap-1.5">
        {t.status === 'suggested' ? <Pill tone="amber">Your suggestion · awaiting review</Pill> : <TrendKindBadge kind={t.kind} freshness={t.freshness} />}
        <Pill>{t.format}</Pill>
        <Pill>{label(t.category)}</Pill>
      </div>
      <h3 className="mt-3 font-semibold">{t.title}</h3>
      <p className="mt-1 text-sm text-muted">{t.description}</p>
      {t.requirementsSummary && <p className="mt-2 text-xs text-muted">Needs: {t.requirementsSummary}</p>}
      {t.structure && <p className="mt-1 text-xs text-muted">Structure: {t.structure}</p>}
      {(t.pacing || t.textPattern) && (
        <p className="mt-1 text-xs text-muted">
          {t.pacing && <>Pacing: {t.pacing}. </>}
          {t.textPattern && <>On-screen text: {t.textPattern}.</>}
        </p>
      )}
      {t.audio?.title && (
        <p className="mt-2 flex items-center gap-1.5 text-xs">
          <Music className="h-3.5 w-3.5 text-lavender-600" />
          {t.audio.kind === 'trending_sound' ? (
            <span>
              Trending sound: <b>{t.audio.title}</b>
              {t.audio.artist && ` · ${t.audio.artist}`}
            </span>
          ) : (
            <span className="text-muted">Audio vibe: {t.audio.title}</span>
          )}
        </p>
      )}
      {t.hookExamples.length > 0 && (
        <ul className="mt-3 space-y-1">
          {t.hookExamples.slice(0, 2).map((h) => (
            <li key={h} className="rounded-xl bg-stone-50 px-3 py-1.5 text-xs">
              “{h}”
            </li>
          ))}
        </ul>
      )}
      {fit && <FitPanel fit={fit} />}
      <div className="mt-auto pt-4 text-xs text-muted">
        {t.kind === 'verified' ? (
          <div className="space-y-1">
            <div className="flex flex-wrap gap-x-3">
              {[...new Set([...(t.sourceUrl ? [t.sourceUrl] : []), ...t.exampleUrls])].slice(0, 3).map((u, i) => (
                <a key={u} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-lavender-600">
                  example {i + 1} <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>
            {t.lastVerifiedAt && <div>Verified {timeAgo(t.lastVerifiedAt)}{t.expiresAt && t.status === 'active' ? ` · live until ${new Date(t.expiresAt).toLocaleDateString()}` : ''}</div>}
            {typeof ev.outlierRatio === 'number' && (
              <div>
                Evidence: performing {ev.outlierRatio as number}× above the creator’s usual {String(ev.baselineMetric ?? 'engagement')}
              </div>
            )}
            {t.status === 'suggested' && (
              <button onClick={() => window.confirm('Withdraw this suggestion?') && api.deleteSuggestion(t.id).then(onChange)} className="inline-flex items-center gap-1 text-red-700">
                <Trash2 className="h-3.5 w-3.5" /> Withdraw
              </button>
            )}
          </div>
        ) : (
          <span>Proven format · not a measurement of current popularity</span>
        )}
      </div>
    </Card>
  );
}

function SuggestForm({ onSent }: { onSent: () => void }) {
  const [f, setF] = useState({ title: '', sourceUrl: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.suggestTrend({ title: f.title, sourceUrl: f.sourceUrl, description: f.description || undefined });
      setF({ title: '', sourceUrl: '', description: '' });
      setSent(true);
      onSent();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="font-semibold">Seen a format taking off?</h2>
      <p className="mt-1 text-sm text-muted">Send it with a link to an example Reel. The TripTale team reviews suggestions and adds the good ones to the library.</p>
      <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
        {error && (
          <div className="sm:col-span-2">
            <ErrorNote message={error} />
          </div>
        )}
        <Field label="What’s the format?">
          <input required minLength={3} maxLength={140} className={inputClass} placeholder="POV: hotel balcony mornings" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Example Reel link">
          <input required type="url" className={inputClass} placeholder="https://www.instagram.com/reel/…" value={f.sourceUrl} onChange={(e) => setF({ ...f, sourceUrl: e.target.value })} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Anything else? (optional)">
            <textarea rows={2} maxLength={800} className={inputClass} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </Field>
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" loading={busy} icon={<Send className="h-4 w-4" />}>
            Send suggestion
          </Button>
          {sent && <span className="text-sm text-emerald-700">Thanks! It’s in the review queue.</span>}
        </div>
      </form>
    </Card>
  );
}

export function TrendsPage() {
  const [kind, setKind] = useState<'' | 'verified' | 'evergreen'>('');
  const [format, setFormat] = useState('');
  const [tripId, setTripId] = useState('');
  const trips = useLoad(() => api.listTrips(), []);
  const { data, error, loading, reload } = useLoad(
    () => api.listTrends({ kind: kind || undefined, format: format || undefined, tripId: tripId || undefined }),
    [kind, format, tripId]
  );
  const [onlyMakeable, setOnlyMakeable] = useState(false);

  const all = (data?.trends ?? []).filter((t) => !onlyMakeable || !data?.fits || data.fits[t.id]?.makeable);
  const mine = all.filter((t) => t.status === 'suggested');
  const verified = all.filter((t) => t.status === 'active' && t.kind === 'verified');
  const evergreen = all.filter((t) => t.status === 'active' && t.kind === 'evergreen');
  const fit = (t: Trend) => data?.fits?.[t.id];

  return (
    <>
      <PageHeader
        eyebrow="Trends"
        title="Instagram formats & trends"
        subtitle="Always labeled: verified current trends (with a source and a live-until date) and proven evergreen formats. Pick a trip to see which ones your footage can make."
      />
      {data && !data.liveDataAvailable && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <b>No verified current trends right now.</b> Ideas will use proven evergreen formats and original concepts, and will never be presented as trending.
          </div>
        </div>
      )}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <select className={`${inputClass} w-auto rounded-full`} value={tripId} onChange={(e) => setTripId(e.target.value)} aria-label="Check against a trip">
          <option value="">Check against my trip…</option>
          {trips.data?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        {tripId && (
          <button onClick={() => setOnlyMakeable(!onlyMakeable)} className={`rounded-full border px-3 py-2 text-sm ${onlyMakeable ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-stone-200 bg-surface text-muted'}`}>
            Only what I can make
          </button>
        )}
        <div className="flex gap-1 rounded-full border border-stone-200 bg-surface p-1 text-sm">
          {([['', 'All'], ['verified', 'Verified'], ['evergreen', 'Evergreen']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setKind(k)} className={`rounded-full px-3.5 py-1.5 ${kind === k ? 'bg-charcoal text-canvas' : 'text-muted'}`}>
              {l}
            </button>
          ))}
        </div>
        <select className={`${inputClass} w-auto rounded-full`} value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Format">
          <option value="">Any format</option>
          {['reel', 'carousel', 'story', 'post', 'series'].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </div>
      {error && <ErrorNote message={error} onRetry={() => reload()} />}
      {loading && !data && <Spinner />}
      {data && (
        <div className="space-y-10">
          {mine.length > 0 && (
            <section>
              <h2 className="mb-4 text-lg font-semibold">Your suggestions</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {mine.map((t) => (
                  <TrendCard key={t.id} t={t} onChange={() => reload(true)} />
                ))}
              </div>
            </section>
          )}
          {kind !== 'evergreen' && (
            <section>
              <h2 className="mb-4 text-lg font-semibold">Verified current trends</h2>
              {verified.length ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {verified.map((t) => (
                    <TrendCard key={t.id} t={t} fit={fit(t)} onChange={() => reload(true)} />
                  ))}
                </div>
              ) : (
                <EmptyState icon={<Info className="h-6 w-6" />} title="Nothing verified right now" body="The TripTale team adds current trends as they verify them. Meanwhile, the evergreen formats below always work." />
              )}
            </section>
          )}
          {kind !== 'verified' && (
            <section>
              <h2 className="mb-4 text-lg font-semibold">Proven formats</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {evergreen.map((t) => (
                  <TrendCard key={t.id} t={t} fit={fit(t)} onChange={() => reload(true)} />
                ))}
              </div>
            </section>
          )}
          <SuggestForm onSent={() => reload(true)} />
        </div>
      )}
    </>
  );
}
