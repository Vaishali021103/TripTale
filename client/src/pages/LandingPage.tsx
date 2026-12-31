import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Camera, Clapperboard, Clock, Crop, Film, Images, Layers, Lock, Search, ShieldCheck, Sparkles, TrendingUp, Type, Wand2 } from 'lucide-react';
import { useAuth } from '../components/Auth';
import { Logo } from '../components/Logo';
import { Pill, ScoreRing } from '../components/ui';

const STEPS = [
  { icon: Images, title: 'Bring your trip', body: 'Pick your trip album in Google Photos, or upload files directly.' },
  { icon: Clapperboard, title: 'I watch everything', body: 'Every photo and video: scenes, usable moments, timestamps, audio and crop safety.' },
  { icon: TrendingUp, title: 'I match formats', body: 'Verified trends and proven travel formats, checked against the footage you actually have.' },
  { icon: Sparkles, title: 'You get a plan', body: 'Reel and carousel ideas with hooks, captions and the exact clips to use.' },
];

/** Static product preview, built from real UI pieces (no screenshots needed). */
function HeroPreview() {
  const clips = [
    { from: '#5878B4', to: '#F0B98C', t: '00:03–00:07', role: 'Hook' },
    { from: '#2C7FA0', to: '#B4DCE0', t: '00:12–00:15', role: 'Reveal' },
    { from: '#B4462A', to: '#F5C25A', t: '00:01–00:04', role: 'Detail' },
    { from: '#E66E46', to: '#3C285A', t: '00:20–00:26', role: 'Payoff' },
  ];
  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden>
      <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-lavender-200/60 via-transparent to-peach-200/60 blur-2xl" />
      <div className="relative rounded-3xl border border-line bg-surface p-4 shadow-pop">
        <div className="grid aspect-[16/10] grid-cols-3 grid-rows-2 gap-1.5 overflow-hidden rounded-2xl">
          {clips.slice(0, 3).map((c, i) => (
            <div key={c.t} className={`relative ${i === 0 ? 'col-span-2 row-span-2' : ''}`} style={{ background: `linear-gradient(160deg, ${c.from}, ${c.to})` }}>
              <svg viewBox="0 0 100 60" className="absolute inset-x-0 bottom-0 w-full opacity-40" preserveAspectRatio="none">
                <path d="M0 60 L25 30 L45 45 L70 20 L100 50 L100 60Z" fill="#000" />
              </svg>
              {i === 0 && (
                <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-charcoal/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  <Film className="h-3 w-3" /> {c.t}
                </span>
              )}
            </div>
          ))}
        </div>
        <div className="flex items-start gap-3 px-1 pt-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1.5">
              <Pill tone="lavender">Cinematic</Pill>
              <Pill>Reel</Pill>
              <Pill tone="green" dot>
                Verified · fresh
              </Pill>
            </div>
            <p className="mt-2.5 text-[15px] font-semibold leading-snug text-charcoal">The window-seat reveal: Swiss rails in 20 seconds</p>
            <p className="mt-1 text-[13px] text-muted">“POV: the train does all the work”</p>
          </div>
          <ScoreRing score={86} size={46} />
        </div>
        <ol className="mt-4 space-y-1.5 border-t border-line px-1 pt-3">
          {clips.map((c, i) => (
            <li key={c.t} className="flex items-center gap-2.5 text-xs">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-stone-100 text-[10px] font-bold text-muted">{i + 1}</span>
              <span className="h-6 w-8 rounded" style={{ background: `linear-gradient(160deg, ${c.from}, ${c.to})` }} />
              <span className="rounded bg-charcoal px-1 py-px font-mono text-[10px] text-white">{c.t}</span>
              <span className="font-medium text-charcoal">{c.role}</span>
              {i === 0 && (
                <span className="ml-auto inline-flex items-center gap-1 text-emerald-700">
                  <Crop className="h-3 w-3" /> 9:16 safe
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
      <div className="absolute -left-10 top-10 hidden rotate-[-4deg] rounded-xl border border-line bg-surface px-3 py-2 shadow-card sm:block">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-charcoal">
          <Search className="h-3.5 w-3.5 text-lavender-600" /> “clips from my train journey”
        </p>
        <p className="mt-0.5 text-[11px] text-muted">14 moments found</p>
      </div>
      <div className="absolute -bottom-5 -right-6 hidden rotate-[3deg] rounded-xl border border-line bg-surface px-3 py-2 shadow-card sm:block">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-charcoal">
          <Type className="h-3.5 w-3.5 text-peach-600" /> Hook, caption & shot list
        </p>
        <p className="mt-0.5 text-[11px] text-muted">Ready to make in Edits or CapCut</p>
      </div>
    </div>
  );
}

export function LandingPage() {
  const { me } = useAuth();
  const signedIn = Boolean(me?.user);
  const cta = signedIn ? '/dashboard' : '/login';

  return (
    <div className="min-h-screen bg-canvas text-charcoal">
      <a href="#content" className="sr-only z-50 rounded-lg bg-charcoal px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-transparent bg-canvas/80 backdrop-blur-md supports-[backdrop-filter]:bg-canvas/70">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label="TripTale home">
            <Logo />
          </Link>
          <nav aria-label="Primary" className="hidden items-center gap-8 text-sm font-medium text-muted md:flex">
            <a href="#how" className="hover:text-charcoal">
              How it works
            </a>
            <a href="#features" className="hover:text-charcoal">
              Features
            </a>
            <a href="#principles" className="hover:text-charcoal">
              Principles
            </a>
          </nav>
          <div className="flex items-center gap-2">
            {!signedIn && (
              <Link to="/login" className="hidden h-9 items-center rounded-lg px-3 text-sm font-semibold text-muted hover:text-charcoal sm:inline-flex">
                Sign in
              </Link>
            )}
            <Link to={cta} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-charcoal px-4 text-sm font-semibold text-white shadow-xs hover:bg-ink-soft">
              {signedIn ? 'Open app' : 'Get started'} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main id="content">
        <section className="relative overflow-hidden">
          <div className="editorial-gradient-subtle absolute inset-0" aria-hidden />
          <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" aria-hidden />
          <div className="relative mx-auto grid max-w-6xl items-center gap-16 px-4 pb-24 pt-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pb-32 lg:pt-24">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1 text-xs font-semibold text-ink-soft shadow-xs backdrop-blur">
                <Camera className="h-3.5 w-3.5 text-lavender-600" aria-hidden /> Your footage. Your edit. We do the planning.
              </span>
              <h1 className="mt-6 text-[44px] font-bold leading-[1.02] tracking-[-0.03em] text-charcoal sm:text-6xl lg:text-[68px]">
                Your trip is over.{' '}
                <span className="font-serif text-[1.08em] font-normal italic tracking-normal text-lavender-700">Your content is just getting started.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
                Came back with 3,000 photos and hundreds of videos? TripTale goes through the ones you pick and tells you exactly what to post next, with the clips and timestamps to use. You stay the creator.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link to={cta} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-charcoal px-6 text-[15px] font-semibold text-white shadow-card hover:bg-ink-soft">
                  {signedIn ? 'Open your dashboard' : 'Start with your trip'} <ArrowRight className="h-4 w-4" />
                </Link>
                <a href="#how" className="inline-flex h-12 items-center justify-center rounded-xl border border-line-strong bg-surface px-6 text-[15px] font-semibold text-charcoal shadow-xs hover:bg-stone-50">
                  See how it works
                </a>
              </div>
              <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-muted">
                {[
                  { icon: Lock, text: 'You pick the photos; it never sees the rest of your library' },
                  { icon: BadgeCheck, text: 'Trends always labeled' },
                  { icon: ShieldCheck, text: 'Never posts for you' },
                ].map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-1.5">
                    <Icon className="h-4 w-4 text-faint" aria-hidden /> {text}
                  </li>
                ))}
              </ul>
            </div>
            <HeroPreview />
          </div>
        </section>

        <section id="how" className="scroll-mt-16 border-y border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-lavender-700">How it works</p>
            <h2 className="mt-2 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">From camera roll to content plan in four steps.</h2>
            <ol className="relative mt-14 grid gap-10 md:grid-cols-4 md:gap-6">
              <span className="absolute left-0 right-0 top-5 hidden h-px bg-gradient-to-r from-transparent via-line-strong to-transparent md:block" aria-hidden />
              {STEPS.map(({ icon: Icon, title, body }, i) => (
                <li key={title} className="relative">
                  <span className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-lavender-700 shadow-soft">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <p className="mt-5 text-xs font-semibold text-faint">Step {i + 1}</p>
                  <h3 className="mt-1 text-[17px] font-semibold text-charcoal">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className="scroll-mt-16">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-lavender-700">Features</p>
            <h2 className="mt-2 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Built for travelers who create, not editors who render.</h2>
            <div className="mt-12 grid gap-4 md:grid-cols-6">
              <article className="rounded-3xl border border-line bg-surface p-7 shadow-xs md:col-span-4">
                <Search className="h-5 w-5 text-lavender-600" aria-hidden />
                <h3 className="mt-4 text-lg font-semibold">Search your memories in plain words</h3>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">“Show me the best opening shots” or “clips from my train journey”. Everything is analyzed once, so search is instant.</p>
                <div className="mt-6 rounded-2xl border border-line bg-canvas p-3" aria-hidden>
                  <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-muted shadow-xs">
                    <Search className="h-4 w-4 text-faint" /> best opening shots for a travel reel
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {['#5878B4,#F0B98C', '#2C7FA0,#B4DCE0', '#B4462A,#F5C25A', '#E66E46,#3C285A'].map((g) => (
                      <div key={g} className="aspect-video rounded-lg" style={{ background: `linear-gradient(160deg, ${g})` }} />
                    ))}
                  </div>
                </div>
              </article>
              <article className="rounded-3xl border border-line bg-surface p-7 shadow-xs md:col-span-2">
                <BadgeCheck className="h-5 w-5 text-emerald-600" aria-hidden />
                <h3 className="mt-4 text-lg font-semibold">Honest about trends</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">Verified trends, evergreen formats and original concepts are always labeled. Never passed off as viral.</p>
                <div className="mt-6 flex flex-wrap gap-1.5" aria-hidden>
                  <Pill tone="green" dot>
                    Verified · fresh
                  </Pill>
                  <Pill>Evergreen</Pill>
                  <Pill tone="lavender">Original</Pill>
                </div>
              </article>
              <article className="rounded-3xl border border-line bg-surface p-7 shadow-xs md:col-span-2">
                <Clock className="h-5 w-5 text-peach-600" aria-hidden />
                <h3 className="mt-4 text-lg font-semibold">Exact timestamps</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">Every recommended clip links to a real file and a validated moment, not a vague “use a sunset shot”.</p>
              </article>
              <article className="rounded-3xl border border-line bg-surface p-7 shadow-xs md:col-span-2">
                <Layers className="h-5 w-5 text-lavender-600" aria-hidden />
                <h3 className="mt-4 text-lg font-semibold">Ready-to-make recipes</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">Clip order, on-screen text, pacing, hook variants and a copyable shot list for Instagram Edits or CapCut.</p>
              </article>
              <article className="rounded-3xl border border-line bg-surface p-7 shadow-xs md:col-span-2">
                <Wand2 className="h-5 w-5 text-peach-600" aria-hidden />
                <h3 className="mt-4 text-lg font-semibold">You stay the creator</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">TripTale doesn’t render or publish anything. It finds the moments; you make the content.</p>
              </article>
            </div>
          </div>
        </section>

        <section id="principles" className="scroll-mt-16 px-4 pb-20 sm:px-6 lg:pb-24">
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-charcoal px-8 py-14 text-white sm:px-14">
            <div className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-lavender-500/30 blur-3xl" aria-hidden />
            <div className="pointer-events-none absolute -bottom-28 left-10 h-72 w-72 rounded-full bg-peach-400/20 blur-3xl" aria-hidden />
            <div className="relative grid gap-12 lg:grid-cols-[1fr_1.3fr]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-lavender-200">Principles</p>
                <h2 className="mt-3 font-serif text-4xl leading-tight sm:text-5xl">
                  Honest by design, <span className="italic text-peach-200">private by default.</span>
                </h2>
              </div>
              <dl className="grid gap-8 sm:grid-cols-2">
                {[
                  { t: 'Only what you select', d: 'Google Photos access is limited to the items you pick in Google’s own Picker.' },
                  { t: 'No invented facts', d: 'Locations are only claimed when visible; otherwise they’re marked as assumed from your trip.' },
                  { t: 'Scores, not predictions', d: 'Ideas are ranked by how well your footage supports them, never by promised views.' },
                  { t: 'Delete anytime', d: 'Remove a trip or your whole account and everything in it is gone.' },
                ].map((p) => (
                  <div key={p.t}>
                    <dt className="font-semibold text-white">{p.t}</dt>
                    <dd className="mt-1.5 text-sm leading-relaxed text-stone-300">{p.d}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        <section className="border-t border-line bg-surface">
          <div className="mx-auto flex max-w-6xl flex-col items-center px-4 py-20 text-center sm:px-6">
            <h2 className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Find the content hiding in your last trip.</h2>
            <p className="mt-3 max-w-xl text-muted">Set up a trip in about two minutes. Your first ideas arrive as soon as your media is analyzed.</p>
            <Link to={cta} className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-charcoal px-6 text-[15px] font-semibold text-white shadow-card hover:bg-ink-soft">
              {signedIn ? 'Open your dashboard' : 'Start with your trip'} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:px-6">
          <Logo size={26} />
          <p>TripTale finds the moments. You make the content.</p>
          <Link to="/accessibility" className="font-medium text-muted underline-offset-2 hover:text-charcoal hover:underline">
            Accessibility
          </Link>
        </div>
      </footer>
    </div>
  );
}
