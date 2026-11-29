import { Link } from 'react-router-dom';
import { ArrowRight, Clapperboard, Compass, Images, Search, Sparkles, TrendingUp } from 'lucide-react';
import { useAuth } from '../components/Auth';

const STEPS = [
  { icon: Images, title: 'Bring your trip', body: 'Connect Google Photos and pick the album from your trip — or upload files directly.' },
  { icon: Clapperboard, title: 'I watch everything', body: 'Every photo and video is analyzed: scenes, moments, timestamps, audio, and what makes each shot special.' },
  { icon: TrendingUp, title: 'I research formats', body: 'Verified trends and proven travel formats are matched against the footage you actually have.' },
  { icon: Sparkles, title: 'You get a plan', body: 'Reel and carousel ideas with hooks, captions, and the exact clips and timestamps to use.' },
];

export function LandingPage() {
  const { me } = useAuth();
  const cta = me?.user ? '/dashboard' : '/login';
  return (
    <div className="min-h-screen bg-canvas text-charcoal">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-charcoal">
            <Compass className="h-5 w-5 text-peach-200" />
          </div>
          <span className="text-lg font-bold tracking-tight">TripTale</span>
        </div>
        <Link to={cta} className="rounded-full bg-charcoal px-5 py-2 text-sm font-semibold text-canvas hover:bg-stone-800">
          {me?.user ? 'Open app' : 'Sign in'}
        </Link>
      </header>

      <section className="editorial-gradient-subtle">
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 lg:pt-24">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-lavender-200 bg-surface/90 px-3.5 py-1.5 text-xs font-medium shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-lavender-600" /> Your personal travel content strategist
            </span>
            <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Your trip is over.{' '}
              <span className="font-serif font-normal italic text-lavender-600">Your content journey is just getting started.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
              Came back with 3,000 photos and hundreds of videos? TripTale watches all of it, understands your trip, and tells you
              exactly what to post next — with the clips and timestamps to use. You stay the creator.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={cta} className="inline-flex items-center gap-2 rounded-full bg-charcoal px-6 py-3 text-sm font-semibold text-canvas shadow-sm hover:bg-stone-800">
                Start with your trip <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="mt-14 max-w-xl rounded-3xl border border-stone-200 bg-surface p-5 shadow-card">
            <p className="text-sm text-muted">TripTale</p>
            <p className="mt-1 text-base">
              “I went through your Switzerland footage and found something interesting: <b>6 clips</b> that could make a beautiful
              cinematic Reel. Start with the mountain reveal at <span className="font-mono">00:03–00:08</span>…”
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight">How it works</h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-3xl border border-stone-200 bg-surface p-6 shadow-soft">
              <Icon className="h-6 w-6 text-lavender-600" />
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-muted">{body}</p>
            </div>
          ))}
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[
            { icon: Search, t: 'Search your memories', b: '“Show me the best opening shots” or “clips from my train journey”.' },
            { icon: TrendingUp, t: 'Honest about trends', b: 'Verified trends, evergreen formats and original ideas are always labeled — never passed off as viral.' },
            { icon: Clapperboard, t: 'No auto-editing', b: 'TripTale doesn’t render or publish anything. It finds the moments; you make the content.' },
          ].map(({ icon: Icon, t, b }) => (
            <div key={t} className="flex gap-4">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-peach-500" />
              <div>
                <h3 className="font-semibold">{t}</h3>
                <p className="text-sm text-muted">{b}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
