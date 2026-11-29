import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Sparkles,
  Film,
  Images,
  MessageSquareQuote,
  Upload,
  Wand2,
  Download,
  Play,
  Heart,
  Bookmark,
  Compass,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-canvas text-charcoal">
      <Navbar variant="landing" />

      {/* Hero Section */}
      <section className="editorial-gradient-subtle border-b border-stone-200/60">
        <div className="mx-auto max-w-7xl px-4 pb-20 pt-14 sm:px-6 lg:px-8 lg:pb-28 lg:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-lavender-200 bg-surface/90 px-3.5 py-1.5 text-xs font-medium text-charcoal shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-lavender-600" />
                Your personal AI travel editor
              </div>

              <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight text-charcoal sm:text-5xl lg:text-[3.4rem]">
                Your memories deserve more than{' '}
                <span className="font-serif italic font-normal text-lavender-600">
                  sitting in your gallery.
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
                Return from a trip with hundreds of photos and clips—and turn them into curated
                reels, editorial photo carousels, and grounded captions in minutes, without
                complicated timelines.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2.5 rounded-full bg-charcoal px-7 py-3.5 text-sm font-semibold text-canvas shadow-card transition hover:bg-stone-800"
                >
                  Start creating
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/trips/new"
                  className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-surface px-6 py-3.5 text-sm font-semibold text-charcoal transition hover:border-stone-400 hover:bg-stone-50"
                >
                  Upload a trip
                </Link>
              </div>
            </div>

            {/* Visual Transformation Showcase: Raw Photos -> Social Content */}
            <div className="lg:col-span-6">
              <div className="relative rounded-3xl border border-stone-200/80 bg-surface p-6 shadow-card">
                <div className="grid items-center gap-5 sm:grid-cols-11">
                  {/* Left: Raw Gallery Stack */}
                  <div className="space-y-3 sm:col-span-5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Raw Camera Roll
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-br from-slate-200 via-sky-100 to-stone-100 p-2.5">
                        <div className="aspect-square rounded-xl bg-gradient-to-b from-slate-400/40 to-white/70 p-2 flex flex-col justify-between">
                          <span className="self-end rounded-full bg-white/80 px-1.5 py-0.5 text-[9px] font-medium">
                            MP4 • 4s
                          </span>
                          <span className="text-[11px] font-semibold text-charcoal">snowfall_01.mov</span>
                        </div>
                      </div>
                      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-br from-amber-100 via-peach-100 to-rose-100 p-2.5">
                        <div className="aspect-square rounded-xl bg-gradient-to-t from-amber-500/30 to-peach-200/40 p-2 flex flex-col justify-between">
                          <span className="self-end rounded-full bg-white/80 px-1.5 py-0.5 text-[9px] font-medium">
                            JPG
                          </span>
                          <span className="text-[11px] font-semibold text-charcoal">ridge_sunset.jpg</span>
                        </div>
                      </div>
                      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-br from-emerald-100 via-stone-100 to-teal-100 p-2.5">
                        <div className="aspect-square rounded-xl bg-gradient-to-t from-emerald-600/20 to-white/40 p-2 flex flex-col justify-between">
                          <span className="self-end rounded-full bg-white/80 px-1.5 py-0.5 text-[9px] font-medium">
                            JPG
                          </span>
                          <span className="text-[11px] font-semibold text-charcoal">alpine_trail.jpg</span>
                        </div>
                      </div>
                      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-br from-orange-100 via-amber-50 to-stone-100 p-2.5">
                        <div className="aspect-square rounded-xl bg-gradient-to-t from-orange-400/25 to-white/50 p-2 flex flex-col justify-between">
                          <span className="self-end rounded-full bg-white/80 px-1.5 py-0.5 text-[9px] font-medium">
                            JPG
                          </span>
                          <span className="text-[11px] font-semibold text-charcoal">street_cafe.jpg</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Center Transform Arrow */}
                  <div className="flex flex-col items-center justify-center gap-1 sm:col-span-1">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full accent-pill-gradient border border-lavender-200 shadow-sm">
                      <Sparkles className="h-4 w-4 text-lavender-600" />
                    </div>
                  </div>

                  {/* Right: Curated Social Reel */}
                  <div className="sm:col-span-5">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      TripTale Reel (9:16)
                    </p>
                    <div className="relative aspect-[9/14] overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-b from-slate-800 via-stone-700 to-amber-900 p-4 text-white shadow-soft">
                      <div className="flex items-center justify-between text-[10px] text-white/80">
                        <span className="rounded-full bg-white/15 px-2 py-0.5 backdrop-blur-sm">
                          Warm Film
                        </span>
                        <Play className="h-3.5 w-3.5 fill-white" />
                      </div>
                      <div className="mt-10 rounded-xl border border-white/20 bg-white/10 p-3 backdrop-blur-md">
                        <p className="text-[10px] uppercase tracking-wider text-peach-200">
                          AI Moment Detected
                        </p>
                        <p className="mt-0.5 font-serif text-lg italic leading-tight">
                          First snowfall
                        </p>
                      </div>
                      <div className="absolute inset-x-4 bottom-4 space-y-2">
                        <p className="text-xs leading-snug text-white/95">
                          "The first snowfall. A moment worth remembering."
                        </p>
                        <div className="flex items-center gap-2 text-[10px] text-white/75">
                          <span>#FirstSnowfall</span>
                          <span>•</span>
                          <span>0:14 Reel</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-lavender-600">
            How it works
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-charcoal">
            From raw folder to story-ready in three calm steps.
          </h2>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            {
              step: '01',
              icon: Upload,
              title: 'Upload your trip gallery',
              body: 'Drop dozens of photos and videos from your phone or camera. TripTale organizes everything by trip and previews every clip.',
            },
            {
              step: '02',
              icon: Wand2,
              title: 'AI spots real moments',
              body: 'Scene analysis inspects your actual media to surface highlights—first snowfall, sunsets, local meals—without inventing fake details.',
            },
            {
              step: '03',
              icon: Download,
              title: 'Polish & export',
              body: 'Sequence reels, design photo collages and carousels, fine-tune captions by tone, and export crisp files ready to post.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-3xl border border-stone-200/80 bg-surface p-7 shadow-soft transition hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lavender-50 text-lavender-600">
                  <item.icon className="h-5 w-5" />
                </div>
                <span className="font-serif text-2xl italic text-stone-300">{item.step}</span>
              </div>
              <h3 className="mt-5 text-lg font-semibold text-charcoal">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-y border-stone-200/70 bg-surface/70 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-peach-500">
              Built like a creative studio
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-charcoal">
              Everything you need to finish a trip story.
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Sparkles,
                title: 'Scene Understanding',
                desc: 'Automatically categorizes landscapes, snow, sunsets, food, and city walks from your media.',
              },
              {
                icon: Film,
                title: 'Reel Creator',
                desc: 'Arrange clips, add timed text overlays, choose 9:16 or 4:5, and render with FFmpeg.',
              },
              {
                icon: Images,
                title: 'Photo Studio',
                desc: 'Build editorial collages and multi-slide carousels with warmth and contrast adjustments.',
              },
              {
                icon: MessageSquareQuote,
                title: 'Caption Studio',
                desc: 'Craft aesthetic, funny, emotional, minimal, or storytelling captions grounded in your clips.',
              },
            ].map((feat) => (
              <div
                key={feat.title}
                className="rounded-3xl border border-stone-200/80 bg-canvas p-6"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-peach-50 text-peach-500">
                  <feat.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-charcoal">{feat.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Example Showcase */}
      <section id="examples" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-lavender-600">
              Showcase examples
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-charcoal">
              See what TripTale helps you craft
            </h2>
          </div>
          <Link
            to="/trips/new"
            className="inline-flex items-center gap-2 text-sm font-semibold text-charcoal hover:text-lavender-600"
          >
            Try with your own photos <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {/* Example 1 */}
          <article className="overflow-hidden rounded-3xl border border-stone-200 bg-surface shadow-soft">
            <div className="relative aspect-[4/5] bg-gradient-to-b from-sky-900 via-slate-700 to-stone-300 p-6 text-white flex flex-col justify-between">
              <span className="self-start rounded-full bg-white/15 px-3 py-1 text-xs backdrop-blur-sm">
                Example Reel • 9:16
              </span>
              <div>
                <p className="font-serif text-2xl italic">First snowfall</p>
                <p className="mt-1 text-xs text-white/80">3 clips • Warm Film • 11s</p>
              </div>
            </div>
            <div className="p-5">
              <p className="text-sm font-medium text-charcoal">
                "The first snowfall. A moment worth remembering."
              </p>
              <div className="mt-3 flex items-center justify-between text-xs text-muted">
                <span>Tone: Emotional</span>
                <span className="flex items-center gap-2">
                  <Heart className="h-3.5 w-3.5" /> <Bookmark className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          </article>

          {/* Example 2 */}
          <article className="overflow-hidden rounded-3xl border border-stone-200 bg-surface shadow-soft">
            <div className="aspect-[4/5] bg-canvas p-4 flex flex-col gap-3">
              <div className="flex-1 rounded-2xl bg-gradient-to-br from-amber-300 via-peach-200 to-rose-200 p-4 flex items-end">
                <span className="rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-medium text-charcoal">
                  Editorial Collage
                </span>
              </div>
              <div className="grid h-1/3 grid-cols-2 gap-3">
                <div className="rounded-2xl bg-gradient-to-br from-orange-200 to-amber-100" />
                <div className="rounded-2xl bg-gradient-to-br from-violet-200 to-peach-100" />
              </div>
            </div>
            <div className="p-5">
              <p className="text-sm font-medium text-charcoal">
                "Chasing golden hour across slow coastal roads."
              </p>
              <div className="mt-3 flex items-center justify-between text-xs text-muted">
                <span>3-up Photo Collage • 4:5</span>
                <span>Golden Hour preset</span>
              </div>
            </div>
          </article>

          {/* Example 3 */}
          <article className="overflow-hidden rounded-3xl border border-stone-200 bg-surface shadow-soft">
            <div className="aspect-[4/5] bg-gradient-to-br from-stone-800 via-stone-700 to-amber-800 p-6 text-white flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs">Carousel • 1 / 5</span>
                <span className="text-xs text-white/75">1:1</span>
              </div>
              <div className="rounded-2xl bg-charcoal/55 p-4 backdrop-blur-sm">
                <p className="text-xs uppercase tracking-wider text-peach-200">Local Food</p>
                <p className="mt-1 text-sm font-medium">Late-night market bowls & quiet alleys</p>
              </div>
            </div>
            <div className="p-5">
              <p className="text-sm font-medium text-charcoal">
                "Tasting the city one small table at a time."
              </p>
              <div className="mt-3 flex items-center justify-between text-xs text-muted">
                <span>Tone: Storytelling</span>
                <span>5 Carousel Slides</span>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-stone-200/80 bg-surface/80">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-semibold text-charcoal">
            <Compass className="h-4 w-4 text-peach-500" />
            TripTale
          </div>
          <p className="text-xs text-muted">
            Personal AI travel editor • Grounded in your real photos and videos.
          </p>
          <div className="flex items-center gap-5 text-xs font-medium">
            <Link to="/dashboard" className="hover:text-charcoal">
              Dashboard
            </Link>
            <Link to="/trips/new" className="hover:text-charcoal">
              Create Trip
            </Link>
            <Link to="/studio" className="hover:text-charcoal">
              Studio
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
