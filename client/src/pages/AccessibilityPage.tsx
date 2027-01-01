import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';

const SECTIONS: Array<{ title: string; body: ReactNode }> = [
  {
    title: 'Our goal',
    body: (
      <p>
        TripTale aims to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA. We check every release with automated tests (axe-core) on each
        screen, keyboard-only walkthroughs, and phone-width layouts down to 320 pixels.
      </p>
    ),
  },
  {
    title: 'What we’ve built in',
    body: (
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Everything works with a keyboard. A “Skip to content” link comes first, focus is always visible, and dialogs keep focus inside until closed.</li>
        <li>Text and controls meet AA colour contrast. Status is never shown by colour alone.</li>
        <li>On phones, buttons and tabs are at least 44 pixels tall. Sticky bars never hide the item you’re focused on.</li>
        <li>Anything you can drag (the ideas board) also has a “Move to…” menu.</li>
        <li>The phone preview never plays on its own, pauses when scrolled away, and has a text version of its script.</li>
        <li>With “reduce motion” turned on in your device settings, we switch off decorative movement.</li>
        <li>Reversible actions offer Undo; permanent deletion always asks first.</li>
        <li>Notifications are announced to screen readers and pause while you hover or focus them.</li>
      </ul>
    ),
  },
  {
    title: 'Known limitations',
    body: (
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Video previews show your own footage, which has no captions. The script view lists each clip and its on-screen text instead.</li>
        <li>AI-written descriptions of photos can be wrong. You can edit any hook, caption or POV, and edited text is labelled “Edited by you”.</li>
        <li>Charts in the admin area summarise numbers that are also shown as text next to them.</li>
      </ul>
    ),
  },
  {
    title: 'Tell us about a problem',
    body: (
      <p>
        If something is hard to use with your setup, please report it through the project’s issue tracker, with the page and the assistive technology you use.
        We aim to reply within five working days.
      </p>
    ),
  },
];

/** Public accessibility statement (linked from the landing page footer and Settings). */
export function AccessibilityPage() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label="TripTale home" className="rounded-lg">
            <Logo size={28} />
          </Link>
          <Link to="/dashboard" className="text-sm font-semibold text-lavender-700 hover:underline">
            Open the app
          </Link>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h1 className="font-serif text-4xl text-charcoal">Accessibility statement</h1>
        <p className="mt-2 text-sm text-muted">Last reviewed December 2026.</p>
        <div className="mt-10 space-y-10 text-[15px] leading-relaxed text-ink-soft">
          {SECTIONS.map((s, i) => (
            <section key={s.title} aria-labelledby={`a11y-${i}`}>
              <h2 id={`a11y-${i}`} className="text-lg font-semibold text-charcoal">
                {s.title}
              </h2>
              <div className="mt-3">{s.body}</div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
