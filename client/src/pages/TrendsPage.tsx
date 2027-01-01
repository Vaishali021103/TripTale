import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, CircleDashed, ExternalLink, Info, Lightbulb, Music, Search, Send, Sparkles, Trash2, TrendingUp } from 'lucide-react';
import { formatLabel } from '../components/instagram';
import { MediaThumb } from '../components/media';
import { Dialog, Sheet, useConfirm, useToast } from '../components/overlay';
import { Alert, Button, Card, cn, DescriptionList, EmptyState, ErrorNote, Field, PageHeader, Pill, ProgressBar, SectionHeader, Segmented, Select, Skeleton, Switch, TrendKindBadge, inputClass } from '../components/ui';
import { api } from '../lib/api';
import { checkedLabel, trendEvidence } from '../lib/trendEvidence';
import { label, plural, range, timeAgo } from '../lib/format';
import { useLoad } from '../lib/hooks';
import type { Trend, TrendFit } from '../lib/types';

function FitPanel({ fit }: { fit: TrendFit }) {
  return (
    <div className={cn('rounded-xl border p-4 text-sm', fit.makeable ? 'border-emerald-200 bg-emerald-50/70' : 'border-amber-200 bg-amber-50/70')}>
      <div className={cn('flex items-center gap-2 font-semibold', fit.makeable ? 'text-emerald-900' : 'text-amber-900')}>
        {fit.makeable ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <CircleDashed className="h-4 w-4" aria-hidden />}
        {fit.makeable ? 'You can make this with your footage' : `Your footage covers ${fit.coverage}%`}
      </div>
      {!fit.makeable && fit.missing.length > 0 && <p className="mt-1.5 text-amber-900/90">Missing: {fit.missing.join('; ')}</p>}
      {fit.needs.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {fit.needs.map((n) => (
            <li key={n.need} className="flex items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-charcoal">
                {n.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden /> : <CircleDashed className="h-3.5 w-3.5 text-amber-600" aria-hidden />}
                {n.label}
              </span>
              <span className="tabular text-muted">
                {n.have}/{n.min}
              </span>
            </li>
          ))}
        </ul>
      )}
      {fit.suggestedClips.length > 0 && (
        <>
          <p className="mt-4 text-xs font-semibold text-charcoal">Best candidate clips</p>
          <div className="scroll-thin relative mt-2 flex gap-2 overflow-x-auto pb-1">
            {fit.suggestedClips.slice(0, 8).map((c) => (
              <MediaThumb key={`${c.mediaId}-${c.segmentId}`} mediaId={c.mediaId} mediaType={c.mediaType} alt={c.filename} className="h-20 w-16 shrink-0 rounded-lg" badge={c.startSec !== null ? range(c.startSec, c.endSec) : undefined} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function TrendCard({ t, fit, onOpen }: { t: Trend; fit?: TrendFit; onOpen: () => void }) {
  const ev = trendEvidence(t);
  return (
    <button onClick={onOpen} className="group flex flex-col rounded-2xl border border-line bg-surface p-4 text-left shadow-xs transition-all hover:-translate-y-px hover:border-line-strong hover:shadow-card">
      <div className="flex flex-wrap items-center gap-1.5">
        {t.status === 'suggested' ? <Pill tone="amber">Awaiting review</Pill> : <TrendKindBadge kind={t.kind} freshness={t.kind === 'verified' ? t.freshness : undefined} />}
        <Pill>{label(formatLabel(t.format))}</Pill>
        <Pill tone="lavender">{label(t.category)}</Pill>
      </div>
      <h3 className="mt-3 text-[15px] font-semibold leading-snug text-charcoal transition-colors group-hover:text-lavender-700">{t.title}</h3>
      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">{t.description}</p>
      {ev && (
        <div className="mt-3 rounded-lg bg-sunken px-2.5 py-2 text-xs">
          <p className="font-semibold text-charcoal">
            {ev.source} · <span className="font-medium text-muted">{checkedLabel(ev.checkedAt)}</span>
          </p>
          {ev.reasons.length > 0 && <p className="mt-0.5 line-clamp-2 text-muted">{ev.reasons.join(' · ')}</p>}
        </div>
      )}
      {t.audio?.title && t.audio.kind === 'trending_sound' && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-charcoal">
          <Music className="h-3.5 w-3.5 text-lavender-600" aria-hidden /> <span className="truncate">{t.audio.title}</span>
        </p>
      )}
      <div className="mt-auto pt-4">
        {fit ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className={cn('font-semibold', fit.makeable ? 'text-emerald-700' : 'text-muted')}>{fit.makeable ? 'Ready to make' : 'Footage coverage'}</span>
              <span className="tabular text-muted">{fit.coverage}%</span>
            </div>
            <ProgressBar value={fit.coverage} max={100} size="sm" tone={fit.makeable ? 'green' : fit.coverage >= 50 ? 'amber' : 'red'} label={`${t.title} footage coverage`} />
          </div>
        ) : (
          t.requirementsSummary && <p className="line-clamp-1 text-xs text-muted">Needs: {t.requirementsSummary}</p>
        )}
      </div>
    </button>
  );
}

function TrendDetail({ t, fit, onClose, onChange }: { t: Trend; fit?: TrendFit; onClose: () => void; onChange: () => void }) {
  const confirm = useConfirm();
  const toast = useToast();
  const ev = t.evidence as Record<string, unknown>;
  const evidence = trendEvidence(t);
  const links = [...new Set([...(t.sourceUrl ? [t.sourceUrl] : []), ...t.exampleUrls])].slice(0, 4);
  async function withdraw() {
    if (!(await confirm({ title: 'Withdraw this suggestion?', body: 'It will be removed from the review queue.', confirmLabel: 'Withdraw', danger: true }))) return;
    await api.deleteSuggestion(t.id);
    toast.success('Suggestion withdrawn');
    onClose();
    onChange();
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={t.title}
      description={t.kind === 'verified' ? 'Verified current trend' : t.kind === 'evergreen' ? 'Proven evergreen format: not a measurement of current popularity' : 'Original concept'}
      footer={
        t.status === 'suggested' ? (
          <Button variant="danger" icon={<Trash2 />} onClick={withdraw}>
            Withdraw suggestion
          </Button>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap gap-1.5">
          {t.status === 'suggested' ? <Pill tone="amber">Your suggestion · awaiting review</Pill> : <TrendKindBadge kind={t.kind} freshness={t.kind === 'verified' ? t.freshness : undefined} />}
          <Pill>{label(formatLabel(t.format))}</Pill>
          <Pill tone="lavender">{label(t.category)}</Pill>
        </div>
        <p className="text-sm leading-relaxed text-ink-soft">{t.description}</p>
        {fit && <FitPanel fit={fit} />}
        <DescriptionList
          items={[
            ...(t.requirementsSummary ? [{ label: 'Needs', value: t.requirementsSummary }] : []),
            ...(t.structure ? [{ label: 'Structure', value: t.structure }] : []),
            ...(t.pacing ? [{ label: 'Pacing', value: t.pacing }] : []),
            ...(t.textPattern ? [{ label: 'On-screen text', value: t.textPattern }] : []),
          ]}
        />
        {t.audio?.title && (
          <div className="flex items-start gap-2.5 rounded-xl bg-canvas p-3 text-sm">
            <Music className="mt-0.5 h-4 w-4 shrink-0 text-lavender-600" aria-hidden />
            {t.audio.kind === 'trending_sound' ? (
              <span>
                Sound Instagram marked as trending: <b>{t.audio.title}</b>
                {t.audio.artist && ` · ${t.audio.artist}`}
              </span>
            ) : (
              <span className="text-muted">
                Audio vibe: <span className="text-charcoal">{t.audio.title}</span>
              </span>
            )}
          </div>
        )}
        {t.hookExamples.length > 0 && (
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Hook examples</h3>
            <ul className="mt-2 space-y-1.5">
              {t.hookExamples.map((h) => (
                <li key={h} className="rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-charcoal">
                  “{h}”
                </li>
              ))}
            </ul>
          </div>
        )}
        {evidence && (
          <div className="rounded-xl border border-line bg-canvas p-3.5 text-sm">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Why it’s labelled verified</h3>
            <p className="mt-1.5 font-semibold text-charcoal">{evidence.source}</p>
            <p className="text-xs text-muted">{checkedLabel(evidence.checkedAt)}</p>
            {evidence.reasons.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-ink-soft">
                {evidence.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-muted">Past performance of other creators’ posts. It can’t promise how yours will do.</p>
          </div>
        )}
        {t.kind === 'verified' && (
          <div className="space-y-2 border-t border-line pt-5 text-sm">
            {links.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {links.map((u, i) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-xs font-semibold text-lavender-700 hover:bg-lavender-50">
                    Example {i + 1} <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                ))}
              </div>
            )}
            {t.lastVerifiedAt && (
              <p className="text-xs text-muted">
                Verified {timeAgo(t.lastVerifiedAt)}
                {t.expiresAt && t.status === 'active' ? ` · live until ${new Date(t.expiresAt).toLocaleDateString()}` : ''}
              </p>
            )}
            {typeof ev.outlierRatio === 'number' && (
              <p className="text-xs text-muted">
                Evidence: performing {ev.outlierRatio as number}× above the creator’s usual {String(ev.baselineMetric ?? 'engagement')}.
              </p>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

function SuggestDialog({ open, onClose, onSent }: { open: boolean; onClose: () => void; onSent: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ title: '', sourceUrl: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.suggestTrend({ title: f.title, sourceUrl: f.sourceUrl, description: f.description || undefined });
      setF({ title: '', sourceUrl: '', description: '' });
      toast.success('Thanks! Your suggestion is in the review queue');
      onSent();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Suggest a format"
      description="Seen a format taking off? Send it with an example Reel. The TripTale team reviews suggestions and adds the good ones."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="suggest-form" loading={busy} icon={<Send />}>
            Send suggestion
          </Button>
        </>
      }
    >
      <form id="suggest-form" onSubmit={submit} className="space-y-4">
        {error && <ErrorNote message={error} />}
        <Field label="What’s the format?" required>
          <input required minLength={3} maxLength={140} className={inputClass} placeholder="POV: hotel balcony mornings" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} data-autofocus />
        </Field>
        <Field label="Example Reel link" required hint="A public instagram.com link where you saw it.">
          <input required type="url" className={inputClass} placeholder="https://www.instagram.com/reel/…" value={f.sourceUrl} onChange={(e) => setF({ ...f, sourceUrl: e.target.value })} />
        </Field>
        <Field label="Anything else?">
          <textarea rows={3} maxLength={800} className={inputClass} placeholder="Why it works, how often you’ve seen it…" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
      </form>
    </Dialog>
  );
}

const Grid = ({ children }: { children: React.ReactNode }) => <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>;

export function TrendsPage() {
  const [kind, setKind] = useState<'' | 'verified' | 'evergreen'>('');
  const [format, setFormat] = useState('');
  const [tripId, setTripId] = useState('');
  const [q, setQ] = useState('');
  const [onlyMakeable, setOnlyMakeable] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const trips = useLoad(() => api.listTrips(), []);
  const { data, error, loading, reload } = useLoad(() => api.listTrends({ kind: kind || undefined, format: format || undefined, tripId: tripId || undefined }), [kind, format, tripId]);

  const fit = (t: Trend) => data?.fits?.[t.id];
  const all = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.trends ?? [])
      .filter((t) => !onlyMakeable || !data?.fits || data.fits[t.id]?.makeable)
      .filter((t) => !term || `${t.title} ${t.description} ${t.category} ${t.tags.join(' ')}`.toLowerCase().includes(term));
  }, [data, q, onlyMakeable]);
  const mine = all.filter((t) => t.status === 'suggested');
  const verified = all.filter((t) => t.status === 'active' && t.kind === 'verified');
  const evergreen = all.filter((t) => t.status === 'active' && t.kind === 'evergreen');
  const opened = data?.trends.find((t) => t.id === openId);
  const makeable = data?.fits ? Object.values(data.fits).filter((f) => f.makeable).length : 0;

  return (
    <>
      <PageHeader
        title="Trends & formats"
        subtitle="Always labeled: verified current trends with a source and a live-until date, and proven evergreen formats. Pick a trip to see which ones your footage can make."
        actions={
          <Button variant="secondary" icon={<Lightbulb />} onClick={() => setSuggesting(true)}>
            Suggest a format
          </Button>
        }
      />
      {data && !data.liveDataAvailable && (
        <Alert tone="warning" className="mb-6" title="No verified current trends right now">
          Ideas use proven evergreen formats and original concepts, and are never presented as trending.
        </Alert>
      )}

      <Card padding="sm" className="mb-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
            <input className={`${inputClass} pl-9`} placeholder="Search formats…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search formats" />
          </div>
          <Segmented
            label="Kind"
            value={kind}
            onChange={setKind}
            items={[
              { key: '', label: 'All' },
              { key: 'verified', label: 'Verified' },
              { key: 'evergreen', label: 'Evergreen' },
            ]}
          />
          <Select value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Format" wrapperClassName="lg:w-40">
            <option value="">Any format</option>
            {['reel', 'carousel', 'story', 'post', 'series'].map((f) => (
              <option key={f} value={f}>
                {label(f)}
              </option>
            ))}
          </Select>
          <Select value={tripId} onChange={(e) => setTripId(e.target.value)} aria-label="Check against a trip" wrapperClassName="lg:ml-auto lg:w-60">
            <option value="">Check against a trip…</option>
            {trips.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </div>
        {tripId && data?.fits && (
          <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 text-sm text-charcoal">
              <Sparkles className="h-4 w-4 text-lavender-600" aria-hidden />
              <span>
                <b>{makeable}</b> of {Object.keys(data.fits).length} formats can be made with this trip’s footage.
              </span>
            </p>
            <div className="sm:w-56">
              <Switch checked={onlyMakeable} onChange={setOnlyMakeable} label="Only what I can make" />
            </div>
          </div>
        )}
      </Card>

      {error && <ErrorNote message={error} onRetry={() => reload()} />}
      {loading && !data && (
        <Grid>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </Grid>
      )}
      {data && (
        <div className="space-y-12">
          {mine.length > 0 && (
            <section>
              <SectionHeader title="Your suggestions" description="Formats you sent in, waiting for review." className="mb-4" />
              <Grid>
                {mine.map((t) => (
                  <TrendCard key={t.id} t={t} onOpen={() => setOpenId(t.id)} />
                ))}
              </Grid>
            </section>
          )}
          {kind !== 'evergreen' && (
            <section>
              <SectionHeader icon={<TrendingUp />} title={`Verified current trends${verified.length ? ` · ${verified.length}` : ''}`} description="Observed on Instagram recently, each with a source and an expiry date." className="mb-4" />
              {verified.length ? (
                <Grid>
                  {verified.map((t) => (
                    <TrendCard key={t.id} t={t} fit={fit(t)} onOpen={() => setOpenId(t.id)} />
                  ))}
                </Grid>
              ) : (
                <EmptyState compact icon={<Info />} title="Nothing verified right now" body="The TripTale team adds current trends as they verify them. Meanwhile, the evergreen formats below always work." />
              )}
            </section>
          )}
          {kind !== 'verified' && (
            <section>
              <SectionHeader title={`Proven formats · ${evergreen.length}`} description="Long-standing formats that keep working. Not a measurement of current popularity." className="mb-4" />
              {evergreen.length ? (
                <Grid>
                  {evergreen.map((t) => (
                    <TrendCard key={t.id} t={t} fit={fit(t)} onOpen={() => setOpenId(t.id)} />
                  ))}
                </Grid>
              ) : (
                <EmptyState
                  compact
                  icon={<Search />}
                  title="No formats match"
                  body={q ? `Nothing matches “${q}”.` : onlyMakeable ? 'Your footage doesn’t fully cover any format with these filters yet.' : 'Try a different filter.'}
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setQ('');
                        setFormat('');
                        setOnlyMakeable(false);
                      }}
                    >
                      Clear filters
                    </Button>
                  }
                />
              )}
            </section>
          )}
          <p className="text-center text-xs text-muted">{plural(all.length, 'format')} shown</p>
        </div>
      )}
      {opened && <TrendDetail t={opened} fit={fit(opened)} onClose={() => setOpenId(null)} onChange={() => reload(true)} />}
      <SuggestDialog open={suggesting} onClose={() => setSuggesting(false)} onSent={() => reload(true)} />
    </>
  );
}
