import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, Film, Image as ImageIcon, Images, Lightbulb, Loader2, Map, MapPin, Plus, Search, Sparkles, Upload, Wand2 } from 'lucide-react';
import { MediaThumb } from '../components/media';
import { useToast } from '../components/overlay';
import { Button, ButtonLink, Card, EmptyState, ErrorNote, Field, PageHeader, Pill, ProgressBar, Segmented, Spinner, inputClass } from '../components/ui';
import { api } from '../lib/api';
import { dateRange } from '../lib/format';
import { useLoad } from '../lib/hooks';
import type { Trip } from '../lib/types';

type Sort = 'recent' | 'name' | 'ideas';

function tripStatus(t: Trip): { label: string; tone: 'lavender' | 'green' | 'stone' | 'amber'; busy?: boolean } {
  const total = t.stats.photos + t.stats.videos;
  if (total === 0) return { label: 'Needs media', tone: 'amber' };
  if (t.stats.analyzed < total - t.stats.failed) return { label: 'Analyzing', tone: 'lavender', busy: true };
  if (t.stats.ideas > 0) return { label: `${t.stats.ideas} ideas`, tone: 'green' };
  return { label: 'Ready for ideas', tone: 'stone' };
}

function TripCard({ t }: { t: Trip }) {
  const total = t.stats.photos + t.stats.videos;
  const status = tripStatus(t);
  return (
    <Link to={`/trips/${t.id}`} className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xs transition-all duration-150 hover:-translate-y-px hover:border-line-strong hover:shadow-card">
      <div className="relative">
        {t.coverThumbnailMediaId ? (
          <MediaThumb mediaId={t.coverThumbnailMediaId} mediaType="photo" alt="" className="aspect-[16/9]" />
        ) : (
          <div className="accent-pill-gradient flex aspect-[16/9] items-center justify-center">
            <Images className="h-8 w-8 text-lavender-500/70" aria-hidden />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/25 to-transparent" aria-hidden />
        <div className="absolute left-3 top-3">
          <Pill tone={status.tone} className="bg-surface/95 backdrop-blur">
            {status.busy && <Loader2 className="animate-spin" aria-hidden />}
            {status.label}
          </Pill>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-[15px] font-semibold text-charcoal transition-colors group-hover:text-lavender-700">{t.name}</h3>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          {t.destination && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-faint" aria-hidden /> {t.destination}
            </span>
          )}
          {t.startDate && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-faint" aria-hidden /> {dateRange(t.startDate, t.endDate)}
            </span>
          )}
        </div>
        <div className="mt-auto pt-4">
          {status.busy && (
            <div className="mb-3">
              <ProgressBar value={t.stats.analyzed} max={total} size="sm" label={`${t.name} analysis progress`} />
            </div>
          )}
          <dl className="grid grid-cols-3 divide-x divide-line rounded-xl bg-canvas text-center">
            {[
              { icon: <ImageIcon />, label: 'Photos', value: t.stats.photos },
              { icon: <Film />, label: 'Videos', value: t.stats.videos },
              { icon: <Lightbulb />, label: 'Ideas', value: t.stats.ideas },
            ].map((s) => (
              <div key={s.label} className="px-2 py-2">
                <dt className="flex items-center justify-center gap-1 text-[11px] text-muted [&_svg]:h-3 [&_svg]:w-3">
                  {s.icon}
                  {s.label}
                </dt>
                <dd className="tabular mt-0.5 text-sm font-semibold text-charcoal">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Link>
  );
}

export function TripsPage() {
  const { data: trips, error, loading, reload } = useLoad(() => api.listTrips(), []);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('recent');

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = (trips ?? []).filter((t) => !term || `${t.name} ${t.destination}`.toLowerCase().includes(term));
    return [...list].sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'ideas' ? b.stats.ideas - a.stats.ideas : Date.parse(b.createdAt) - Date.parse(a.createdAt)));
  }, [trips, q, sort]);

  return (
    <>
      <PageHeader
        title="Trips"
        subtitle="Each trip holds its photos and videos, what I learned from them, and the ideas built from them."
        actions={
          <ButtonLink to="/trips/new" icon={<Plus />}>
            New trip
          </ButtonLink>
        }
      />
      {loading && !trips ? (
        <Spinner label="Loading trips" />
      ) : error ? (
        <ErrorNote message={error} onRetry={() => reload()} />
      ) : !trips?.length ? (
        <EmptyState
          icon={<Map />}
          title="No trips yet"
          body="Create a trip for each journey you want content from. You can add media from Google Photos or upload files."
          action={
            <ButtonLink to="/trips/new" icon={<Plus />}>
              Create your first trip
            </ButtonLink>
          }
        />
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search trips or destinations" aria-label="Search trips" className={`${inputClass} pl-9`} />
            </div>
            <Segmented
              label="Sort trips"
              value={sort}
              onChange={setSort}
              items={[
                { key: 'recent', label: 'Recent' },
                { key: 'name', label: 'Name' },
                { key: 'ideas', label: 'Most ideas' },
              ]}
            />
          </div>
          {shown.length ? (
            <>
              <h2 className="sr-only">Your trips</h2>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {shown.map((t) => (
                  <TripCard key={t.id} t={t} />
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              compact
              icon={<Search />}
              title="No matching trips"
              body={`Nothing matches “${q}”. Try a trip name or destination.`}
              action={
                <Button variant="secondary" size="sm" onClick={() => setQ('')}>
                  Clear search
                </Button>
              }
            />
          )}
        </>
      )}
    </>
  );
}

export function NewTripPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', destination: '', description: '', startDate: '', endDate: '', albumUrl: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const nameError = touched && !form.name.trim() ? 'Give your trip a name' : null;
  const dateError = form.startDate && form.endDate && form.endDate < form.startDate ? 'The end date is before the start date' : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!form.name.trim() || dateError) return;
    setBusy(true);
    setError(null);
    try {
      const { trip } = await api.createTrip({
        name: form.name.trim(),
        destination: form.destination.trim(),
        description: form.description,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        albumUrl: form.albumUrl || null,
      });
      toast.success('Trip created', 'Next, add your photos and videos.');
      navigate(`/trips/${trip.id}?new=1`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Trips', to: '/trips' }, { label: 'New trip' }]}
        title="Tell me about your trip"
        subtitle="A little context helps me understand your footage. Only the name is required."
      />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card padding="lg">
          <form onSubmit={submit} noValidate className="space-y-8">
            {error && <ErrorNote message={error} />}
            <fieldset className="space-y-5">
              <legend className="mb-1 text-[15px] font-semibold text-charcoal">Basics</legend>
              <Field label="Trip name" required error={nameError}>
                <input
                  autoFocus
                  maxLength={120}
                  className={inputClass}
                  placeholder="15 days in Switzerland & Italy"
                  value={form.name}
                  onChange={set('name')}
                  onBlur={() => setTouched(true)}
                  aria-invalid={Boolean(nameError)}
                />
              </Field>
              <Field label="Destination" hint="Used as context only. I won’t claim exact locations I can’t see.">
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
                  <input className={`${inputClass} pl-9`} placeholder="Switzerland, Italy" value={form.destination} onChange={set('destination')} />
                </div>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Start date">
                  <input type="date" className={inputClass} value={form.startDate} onChange={set('startDate')} />
                </Field>
                <Field label="End date" error={dateError}>
                  <input type="date" className={inputClass} value={form.endDate} min={form.startDate || undefined} onChange={set('endDate')} aria-invalid={Boolean(dateError)} />
                </Field>
              </div>
            </fieldset>
            <fieldset className="space-y-5 border-t border-line pt-7">
              <legend className="mb-1 text-[15px] font-semibold text-charcoal">Context (optional)</legend>
              <Field label="Anything I should know?" hint="Who you travelled with, the vibe, what you loved. It shapes hooks and captions.">
                <textarea rows={3} maxLength={1000} className={inputClass} placeholder="Trip with my best friend, lots of train rides, we loved the food…" value={form.description} onChange={set('description')} />
              </Field>
              <Field label="Google Photos album link" hint="Paste the share link of your trip album. I’ll help you connect Google Photos next.">
                <input type="url" className={inputClass} placeholder="https://photos.app.goo.gl/…" value={form.albumUrl} onChange={set('albumUrl')} />
              </Field>
            </fieldset>
            <div className="flex flex-col-reverse gap-2 border-t border-line pt-6 sm:flex-row sm:justify-end">
              <ButtonLink to="/trips" variant="ghost">
                Cancel
              </ButtonLink>
              <Button type="submit" loading={busy} size="lg">
                Create trip
              </Button>
            </div>
          </form>
        </Card>

        <aside aria-label="What happens next" className="lg:pt-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-faint">What happens next</h2>
          <ol className="mt-4 space-y-5">
            {[
              { icon: <Upload />, title: 'Add media', body: 'Select from Google Photos or upload files. Nothing is posted anywhere.' },
              { icon: <Wand2 />, title: 'I watch everything', body: 'Scenes, usable moments with exact timestamps, audio and crop safety.' },
              { icon: <Sparkles />, title: 'Get ideas', body: 'Reels and carousels with hooks, captions and the clips to use.' },
            ].map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-lavender-700 shadow-xs [&_svg]:h-4 [&_svg]:w-4">{s.icon}</span>
                <div>
                  <p className="text-sm font-semibold text-charcoal">
                    {i + 1}. {s.title}
                  </p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </>
  );
}
