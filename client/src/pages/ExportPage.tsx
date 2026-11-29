import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, Copy, Check, Trash2, Sparkles, ArrowLeft, Info } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { MockBadge } from '../components/MockBadge';
import { api } from '../services/api';
import type { Creation, SystemHealth, Trip } from '../types';

export function ExportPage() {
  const { tripId } = useParams<{ tripId: string }>();

  const [creations, setCreations] = useState<Creation[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [formats, setFormats] = useState<Record<string, 'jpg' | 'png' | 'webp'>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const [creationList, tripList, healthData] = await Promise.all([
          api.listCreations(tripId),
          api.listTrips(),
          api.getHealth().catch(() => null),
        ]);
        if (!active) return;
        setCreations(creationList);
        setTrips(tripList);
        setHealth(healthData);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load exports');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [tripId]);

  const tripNameMap = new Map(trips.map((t) => [t.id, t.name]));

  async function handleDelete(id: string) {
    try {
      await api.deleteCreation(id);
      setCreations((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete creation');
    }
  }

  return (
    <div className="min-h-screen bg-canvas pb-16">
      <Navbar health={health} />

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            {tripId && (
              <Link
                to={`/trips/${tripId}`}
                className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-charcoal"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Trip Workspace
              </Link>
            )}
            <h1 className="text-3xl font-bold tracking-tight text-charcoal">Export Center</h1>
            <p className="mt-1 text-sm text-muted">
              Preview generated reels, photo collages, carousels, and captions, then download in your preferred format.
            </p>
          </div>

          <Link
            to={tripId ? `/trips/${tripId}/studio` : '/studio'}
            className="inline-flex items-center gap-2 rounded-full bg-charcoal px-5 py-2.5 text-xs font-semibold text-canvas hover:bg-stone-800"
          >
            <Sparkles className="h-3.5 w-3.5 text-peach-200" />
            Create in Studio
          </Link>
        </div>

        <div className="mt-6 flex items-center gap-2.5 rounded-2xl border border-stone-200 bg-surface px-4 py-3 text-xs text-muted">
          <Info className="h-4 w-4 shrink-0 text-lavender-600" />
          <span>
            MVP export mode: Download your finished videos, images, and captions directly for manual posting. Automatic social publishing is intentionally excluded.
          </span>
        </div>

        {error && (
          <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {[1, 2].map((n) => (
              <div key={n} className="h-72 animate-pulse rounded-3xl bg-stone-200/60" />
            ))}
          </div>
        ) : creations.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-stone-300 bg-surface p-14 text-center">
            <h2 className="text-lg font-semibold text-charcoal">No creations ready for export yet</h2>
            <p className="mt-1 text-sm text-muted">
              Build a reel, photo collage, carousel, or caption in the AI Content Studio first.
            </p>
            <Link
              to={tripId ? `/trips/${tripId}/studio` : '/studio'}
              className="mt-5 inline-flex rounded-full bg-charcoal px-6 py-2.5 text-sm font-semibold text-canvas"
            >
              Open Content Studio
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {creations.map((c) => {
              const selectedFmt = formats[c.id] || 'jpg';
              const isPhotoAsset = c.type === 'collage' || c.type === 'carousel';

              return (
                <article
                  key={c.id}
                  className="flex flex-col overflow-hidden rounded-3xl border border-stone-200/80 bg-surface shadow-soft"
                >
                  {/* Visual Preview */}
                  <div className="bg-stone-950/95">
                    {c.type === 'reel' && c.outputUrl ? (
                      <video
                        src={c.outputUrl}
                        controls
                        className="max-h-80 w-full object-contain"
                      />
                    ) : c.type === 'carousel' && c.outputUrls && c.outputUrls.length > 0 ? (
                      <div className="flex gap-2 overflow-x-auto bg-stone-900 p-3">
                        {c.outputUrls.map((url, idx) => (
                          <div key={url} className="relative w-44 shrink-0 overflow-hidden rounded-xl">
                            <img src={url} alt={`Slide ${idx + 1}`} className="h-52 w-full object-cover" />
                            <a
                              href={api.getExportDownloadUrl(c.id, selectedFmt, idx)}
                              className="absolute bottom-2 right-2 rounded-full bg-charcoal/85 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-charcoal"
                            >
                              Slide {idx + 1} ↓
                            </a>
                          </div>
                        ))}
                      </div>
                    ) : c.outputUrl ? (
                      <img
                        src={c.outputUrl}
                        alt={c.title}
                        className="max-h-80 w-full object-contain bg-canvas"
                      />
                    ) : (
                      <div className="bg-canvas p-6">
                        <p className="text-sm leading-relaxed text-charcoal">{c.caption}</p>
                        {c.hashtags && c.hashtags.length > 0 && (
                          <p className="mt-3 text-xs text-lavender-600">{c.hashtags.join(' ')}</p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Metadata & Actions */}
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-muted">
                          {c.type} {c.aspectRatio ? `• ${c.aspectRatio}` : ''}
                        </span>
                        <MockBadge
                          isMock={c.isMock}
                          label={c.isMock ? 'Mock Output' : `Rendered: ${c.renderedWith.toUpperCase()}`}
                        />
                      </div>

                      <h2 className="mt-2.5 text-lg font-bold text-charcoal">{c.title}</h2>
                      <p className="text-xs text-muted">
                        Trip: {tripNameMap.get(c.tripId) || 'Saved Trip'}
                      </p>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-stone-100 pt-4">
                      {isPhotoAsset && (
                        <select
                          aria-label={`Export format for ${c.title}`}
                          value={selectedFmt}
                          onChange={(e) =>
                            setFormats((prev) => ({
                              ...prev,
                              [c.id]: e.target.value as 'jpg' | 'png' | 'webp',
                            }))
                          }
                          className="rounded-xl border border-stone-300 bg-canvas px-3 py-2 text-xs font-semibold uppercase text-charcoal"
                        >
                          <option value="jpg">JPG</option>
                          <option value="png">PNG</option>
                          <option value="webp">WEBP</option>
                        </select>
                      )}

                      {c.type === 'caption' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(
                                `${c.caption || ''}\n\n${(c.hashtags || []).join(' ')}`.trim()
                              );
                              setCopiedId(c.id);
                              setTimeout(() => setCopiedId(null), 1800);
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-charcoal px-4 py-2 text-xs font-semibold text-canvas hover:bg-stone-800"
                          >
                            {copiedId === c.id ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedId === c.id ? 'Copied' : 'Copy Caption'}
                          </button>
                          <a
                            href={api.getExportDownloadUrl(c.id)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 px-4 py-2 text-xs font-semibold text-charcoal hover:bg-stone-100"
                          >
                            <Download className="h-3.5 w-3.5" /> .TXT
                          </a>
                        </>
                      ) : (
                        <a
                          href={api.getExportDownloadUrl(
                            c.id,
                            isPhotoAsset ? selectedFmt : undefined
                          )}
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-charcoal px-5 py-2 text-xs font-semibold text-canvas hover:bg-stone-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download {c.type === 'reel' ? 'MP4' : selectedFmt.toUpperCase()}
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDelete(c.id)}
                        aria-label={`Delete ${c.title}`}
                        className="rounded-full border border-stone-200 p-2 text-stone-400 hover:border-red-200 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
