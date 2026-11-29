import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Sparkles } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { MediaDropzone, type SelectedMediaFile } from '../components/MediaDropzone';
import { api } from '../services/api';

export function CreateTripPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('2026-10-12');
  const [endDate, setEndDate] = useState('2026-10-18');
  const [files, setFiles] = useState<SelectedMediaFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !destination.trim()) {
      setError('Please enter both a trip name and destination.');
      return;
    }

    try {
      setSubmitting(true);
      setUploadProgress(5);
      const trip = await api.createTrip({
        name: name.trim(),
        destination: destination.trim(),
        startDate,
        endDate,
      });

      if (files.length > 0) {
        await api.uploadMediaWithProgress(
          trip.id,
          files.map((f) => f.file),
          (pct) => setUploadProgress(Math.max(10, pct))
        );
      }

      files.forEach((f) => URL.revokeObjectURL(f.previewUrl));
      navigate(`/trips/${trip.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create trip');
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-charcoal"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>

        <div className="mt-4">
          <h1 className="text-3xl font-bold tracking-tight text-charcoal">Create a new trip</h1>
          <p className="mt-1.5 text-sm text-muted">
            Add your trip details and upload photos or videos to start editing in your TripTale workspace.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-8 space-y-8 rounded-3xl border border-stone-200/80 bg-surface p-6 shadow-soft sm:p-8"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="trip-name" className="block text-sm font-semibold text-charcoal">
                Trip name
              </label>
              <input
                id="trip-name"
                type="text"
                required
                placeholder="e.g., Autumn in Hokkaido"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-canvas px-4 py-2.5 text-sm text-charcoal placeholder:text-stone-400"
              />
            </div>

            <div>
              <label htmlFor="trip-destination" className="block text-sm font-semibold text-charcoal">
                Destination
              </label>
              <input
                id="trip-destination"
                type="text"
                required
                placeholder="e.g., Sapporo & Otaru, Japan"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-canvas px-4 py-2.5 text-sm text-charcoal placeholder:text-stone-400"
              />
            </div>

            <div>
              <label htmlFor="trip-start" className="block text-sm font-semibold text-charcoal">
                Start date
              </label>
              <input
                id="trip-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-canvas px-4 py-2.5 text-sm text-charcoal"
              />
            </div>

            <div>
              <label htmlFor="trip-end" className="block text-sm font-semibold text-charcoal">
                End date
              </label>
              <input
                id="trip-end"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-canvas px-4 py-2.5 text-sm text-charcoal"
              />
            </div>
          </div>

          <div className="border-t border-stone-200 pt-6">
            <h2 className="mb-3 text-sm font-semibold text-charcoal">
              Upload photos & videos
            </h2>
            <MediaDropzone
              files={files}
              onFilesChange={setFiles}
              disabled={submitting}
              maxFileSizeMb={50}
              maxFiles={20}
            />
          </div>

          {submitting && (
            <div className="space-y-2 rounded-2xl border border-lavender-200 bg-lavender-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-charcoal">
                <span>
                  {files.length > 0 ? 'Uploading & generating previews...' : 'Creating trip...'}
                </span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-lavender-200">
                <div
                  className="h-full rounded-full bg-lavender-600 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-stone-200 pt-6">
            <button
              type="button"
              disabled={submitting}
              onClick={() => navigate('/dashboard')}
              className="rounded-full border border-stone-300 px-5 py-2.5 text-sm font-medium text-charcoal hover:bg-stone-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-full bg-charcoal px-7 py-2.5 text-sm font-semibold text-canvas shadow-sm hover:bg-stone-800 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating trip...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-peach-200" />
                  Create & Open Workspace
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
