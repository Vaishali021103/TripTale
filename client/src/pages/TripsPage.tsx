import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, Images, Map, MapPin, Plus } from 'lucide-react';
import { MediaThumb } from '../components/media';
import { Button, Card, EmptyState, ErrorNote, Field, PageHeader, ProgressBar, Spinner, inputClass } from '../components/ui';
import { api } from '../lib/api';
import { dateRange } from '../lib/format';
import { useLoad } from '../lib/hooks';

export function TripsPage() {
  const { data: trips, error, loading, reload } = useLoad(() => api.listTrips(), []);
  if (loading && !trips) return <Spinner />;
  if (error) return <ErrorNote message={error} onRetry={() => reload()} />;
  return (
    <>
      <PageHeader
        eyebrow="My Trips"
        title="Your trips"
        actions={
          <Link to="/trips/new" className="inline-flex items-center gap-2 rounded-full bg-charcoal px-5 py-2.5 text-sm font-semibold text-canvas">
            <Plus className="h-4 w-4" /> New trip
          </Link>
        }
      />
      {!trips?.length ? (
        <EmptyState icon={<Map className="h-6 w-6" />} title="No trips yet" body="Create a trip for each journey you want content from." />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {trips.map((t) => {
            const total = t.stats.photos + t.stats.videos;
            return (
              <Link key={t.id} to={`/trips/${t.id}`} className="group overflow-hidden rounded-3xl border border-stone-200 bg-surface shadow-soft transition hover:shadow-card">
                {t.coverThumbnailMediaId ? (
                  <MediaThumb mediaId={t.coverThumbnailMediaId} mediaType="photo" alt={t.name} className="aspect-[16/10]" />
                ) : (
                  <div className="accent-pill-gradient flex aspect-[16/10] items-center justify-center">
                    <Images className="h-8 w-8 text-lavender-500" />
                  </div>
                )}
                <div className="p-5">
                  <h3 className="font-semibold group-hover:text-lavender-600">{t.name}</h3>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
                    {t.destination && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {t.destination}
                      </span>
                    )}
                    {t.startDate && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> {dateRange(t.startDate, t.endDate)}
                      </span>
                    )}
                  </div>
                  <div className="mt-4 text-xs text-muted">
                    {t.stats.photos} photos · {t.stats.videos} videos · {t.stats.ideas} ideas
                  </div>
                  {total > 0 && t.stats.analyzed < total && (
                    <div className="mt-2">
                      <ProgressBar value={t.stats.analyzed} max={total} />
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}

export function NewTripPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', destination: '', description: '', startDate: '', endDate: '', albumUrl: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { trip } = await api.createTrip({
        name: form.name,
        destination: form.destination,
        description: form.description,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        albumUrl: form.albumUrl || null,
      });
      navigate(`/trips/${trip.id}?new=1`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader eyebrow="New trip" title="Tell me about your trip" subtitle="A little context helps me understand your footage. Dates and notes are optional." />
      <Card className="max-w-2xl">
        <form onSubmit={submit} className="space-y-5">
          {error && <ErrorNote message={error} />}
          <Field label="Trip name">
            <input required maxLength={120} className={inputClass} placeholder="15 days in Switzerland & Italy" value={form.name} onChange={set('name')} />
          </Field>
          <Field label="Destination" hint="Used as context only — I won't claim exact locations I can't see.">
            <input className={inputClass} placeholder="Switzerland, Italy" value={form.destination} onChange={set('destination')} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start date">
              <input type="date" className={inputClass} value={form.startDate} onChange={set('startDate')} />
            </Field>
            <Field label="End date">
              <input type="date" className={inputClass} value={form.endDate} min={form.startDate || undefined} onChange={set('endDate')} />
            </Field>
          </div>
          <Field label="Anything I should know?">
            <textarea rows={3} maxLength={1000} className={inputClass} placeholder="Trip with my best friend, lots of train rides, we loved the food…" value={form.description} onChange={set('description')} />
          </Field>
          <Field
            label="Google Photos album link (optional)"
            hint="Paste the share link of your trip album. Next, I'll help you connect Google Photos and select its contents."
          >
            <input type="url" className={inputClass} placeholder="https://photos.app.goo.gl/…" value={form.albumUrl} onChange={set('albumUrl')} />
          </Field>
          <Button type="submit" loading={busy} className="px-6 py-3">
            Create trip
          </Button>
        </form>
      </Card>
    </>
  );
}
