import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Image as ImageIcon,
  Film,
  Sparkles,
  ArrowRight,
  Calendar,
  MapPin,
  Download,
  FolderOpen,
  Wand2,
  MessageSquareQuote,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { MockBadge } from '../components/MockBadge';
import { api } from '../services/api';
import type { Creation, SystemHealth, Trip } from '../types';

export function DashboardPage() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [creations, setCreations] = useState<Creation[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const [tripsData, creationsData, healthData] = await Promise.all([
          api.listTrips(),
          api.listCreations(),
          api.getHealth().catch(() => null),
        ]);
        if (!active) return;
        setTrips(tripsData);
        setCreations(creationsData);
        setHealth(healthData);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const totalPhotos = trips.reduce((sum, t) => sum + (t.photoCount || 0), 0);
  const totalVideos = trips.reduce((sum, t) => sum + (t.videoCount || 0), 0);

  return (
    <div className="min-h-screen bg-canvas">
      <Navbar health={health} />

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {/* Welcome Header */}
        <div className="flex flex-col justify-between gap-6 rounded-3xl border border-stone-200/80 bg-surface p-7 shadow-soft sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-lavender-600">
              TripTale Studio
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-charcoal sm:text-3xl">
              Welcome back, traveler.
            </h1>
            <p className="mt-1.5 text-sm text-muted">
              Organize recent trips, detect standout moments, and turn raw clips into ready-to-share stories.
            </p>
          </div>
          <Link
            to="/trips/new"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-charcoal px-6 py-3 text-sm font-semibold text-canvas shadow-sm transition hover:bg-stone-800"
          >
            <Plus className="h-4 w-4" />
            Create a new trip
          </Link>
        </div>

        {/* Summary Metrics & Quick Actions */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-stone-200/80 bg-surface p-5">
            <div className="flex items-center justify-between text-xs font-medium text-muted">
              <span>Photos Uploaded</span>
              <ImageIcon className="h-4 w-4 text-peach-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-charcoal">{totalPhotos}</p>
          </div>

          <div className="rounded-2xl border border-stone-200/80 bg-surface p-5">
            <div className="flex items-center justify-between text-xs font-medium text-muted">
              <span>Videos Uploaded</span>
              <Film className="h-4 w-4 text-lavender-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-charcoal">{totalVideos}</p>
          </div>

          <div className="rounded-2xl border border-stone-200/80 bg-surface p-5">
            <div className="flex items-center justify-between text-xs font-medium text-muted">
              <span>Trips Created</span>
              <MapPin className="h-4 w-4 text-stone-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-charcoal">{trips.length}</p>
          </div>

          <div className="rounded-2xl border border-stone-200/80 bg-surface p-5">
            <div className="flex items-center justify-between text-xs font-medium text-muted">
              <span>Saved Creations</span>
              <Sparkles className="h-4 w-4 text-lavender-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-charcoal">{creations.length}</p>
          </div>
        </div>

        {/* Quick Actions */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Quick actions</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                to: '/trips/new',
                icon: Plus,
                title: 'New Trip Upload',
                desc: 'Add photos & videos',
              },
              {
                to: '/studio?tab=reel',
                icon: Film,
                title: 'Reel Creator',
                desc: 'Sequence & overlay clips',
              },
              {
                to: '/studio?tab=photo',
                icon: Wand2,
                title: 'Photo Studio',
                desc: 'Collages & carousels',
              },
              {
                to: '/studio?tab=caption',
                icon: MessageSquareQuote,
                title: 'Caption Studio',
                desc: 'Generate toned copy',
              },
            ].map((action) => (
              <Link
                key={action.title}
                to={action.to}
                className="group flex items-center gap-3.5 rounded-2xl border border-stone-200/80 bg-surface p-4 transition hover:border-stone-300 hover:shadow-soft"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lavender-50 text-lavender-600 transition group-hover:bg-charcoal group-hover:text-canvas">
                  <action.icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-charcoal">{action.title}</p>
                  <p className="text-xs text-muted">{action.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {error && (
          <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Recent Trips */}
        <section className="mt-10">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-tight text-charcoal">Recent trips</h2>
            <Link to="/trips/new" className="text-sm font-medium text-lavender-600 hover:underline">
              + Add trip
            </Link>
          </div>

          {loading ? (
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-64 animate-pulse rounded-3xl bg-stone-200/60" />
              ))}
            </div>
          ) : trips.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-3xl border border-dashed border-stone-300 bg-surface px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-peach-50 text-peach-500">
                <FolderOpen className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-charcoal">No trips uploaded yet</h3>
              <p className="mt-1 max-w-md text-sm text-muted">
                Start by creating a trip and uploading your travel photos or video clips.
              </p>
              <Link
                to="/trips/new"
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-charcoal px-6 py-2.5 text-sm font-semibold text-canvas hover:bg-stone-800"
              >
                <Plus className="h-4 w-4" /> Create your first trip
              </Link>
            </div>
          ) : (
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {trips.map((trip) => (
                <Link
                  key={trip.id}
                  to={`/trips/${trip.id}`}
                  className="group overflow-hidden rounded-3xl border border-stone-200/80 bg-surface shadow-soft transition hover:-translate-y-0.5 hover:shadow-card"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-stone-100">
                    {trip.coverImageUrl ? (
                      <img
                        src={trip.coverImageUrl}
                        alt={trip.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-lavender-50 to-peach-50 text-xs font-medium text-muted">
                        No cover media yet
                      </div>
                    )}
                  </div>
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-charcoal group-hover:text-lavender-600">
                          {trip.name}
                        </h3>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                          <MapPin className="h-3.5 w-3.5" /> {trip.destination}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" />
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3 text-xs text-muted">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {trip.startDate} → {trip.endDate}
                      </span>
                      <span>
                        {trip.photoCount || 0}P • {trip.videoCount || 0}V
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Recent Creations */}
        <section className="mt-12">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-tight text-charcoal">Recent creations</h2>
            <Link to="/export" className="text-sm font-medium text-lavender-600 hover:underline">
              View all exports
            </Link>
          </div>

          {creations.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-stone-200/80 bg-surface p-6 text-sm text-muted">
              No reels, collages, or captions saved yet. Open a trip workspace or visit the AI Content Studio to create one.
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {creations.slice(0, 6).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center gap-4 rounded-2xl border border-stone-200/80 bg-surface p-4 shadow-sm"
                >
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                    {c.thumbnailUrl ? (
                      <img src={c.thumbnailUrl} alt={c.title} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-lavender-50 text-lavender-600">
                        <Sparkles className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-charcoal">{c.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium uppercase text-muted">
                        {c.type}
                      </span>
                      <MockBadge
                        isMock={c.isMock}
                        label={c.isMock ? 'Mock' : c.renderedWith.toUpperCase()}
                      />
                    </div>
                  </div>
                  <Link
                    to={`/trips/${c.tripId}/export`}
                    aria-label={`Export ${c.title}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-charcoal hover:bg-stone-100"
                  >
                    <Download className="h-4 w-4" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
