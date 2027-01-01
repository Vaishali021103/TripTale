# Accessibility & Mobile-First UI Guidance for TripTale (as of Dec 2026)

> Method note: in this session, fetching was blocked for w3.org, webaim.org, web.dev, nngroup.com and design-system.service.gov.uk (DNS refused by the sandbox network policy). The findings come from web-search result extracts of those pages and from secondary sources. Where a value is normative WCAG text that I could not re-read here, it carries a "(verify)" tag and links the canonical W3C page. Those values are long-stable parts of WCAG 2.x, but they should be checked against the primary page before anyone quotes them in legal or compliance material.

## 1. WCAG 2.2 requirements most relevant to TripTale

### Takeaway
WCAG 2.2 AA adds six criteria at A/AA that directly affect TripTale's UI:
- **Focus Not Obscured (2.4.11):** watch sticky headers, toasts and bottom sheets.
- **Dragging Movements (2.5.7):** the ideas kanban needs a non-drag alternative.
- **Target Size Minimum (2.5.8):** at least 24×24 CSS px.
- **Consistent Help (3.2.6)**
- **Redundant Entry (3.3.7)**
- **Accessible Authentication (3.3.8):** no paste blocking; allow password managers and passkeys.

The older contrast, reflow and status-message rules are still where most real sites fail.

### Cited Findings
- WCAG 2.2 added nine new success criteria. 2.4.11 Focus Not Obscured (Minimum) is Level AA. 2.4.12 Focus Not Obscured (Enhanced) and 2.4.13 Focus Appearance are AAA. One secondary source (BOIA) wrongly labels 2.4.11 as "Focus Appearance", so don't rely on that summary. — [W3C: What's New in WCAG 2.2](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/); [Deque WCAG 2.2 Updates](https://dequeuniversity.com/resources/wcag-2.2); [BOIA](https://www.boia.org/blog/whats-new-in-wcag-2.2-new-success-criteria-for-digital-accessibility)
- **2.4.11 Focus Not Obscured (Minimum):** a focused component must not be hidden by author-created content such as a sticky footer, so keyboard users can always see where focus is. — [W3C What's New](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/); [Deque](https://dequeuniversity.com/resources/wcag-2.2)
- **2.5.8 Target Size (Minimum), AA:** pointer targets must be at least 24×24 CSS px, with exceptions. The best-known exception is spacing: an undersized target passes if a 24 px-diameter circle centred on it does not intersect another target or its circle. Other exceptions cover an equivalent control elsewhere, inline text links, user-agent controls, and cases where the presentation is essential (verify). The AAA criterion 2.5.5 is 44×44. — [Usablenet WCAG 2.2](https://blog.usablenet.com/wcag-2.2); [Google Android a11y: touch target size](https://support.google.com/accessibility/android/answer/7101858?hl=en); [W3C What's New](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- **2.5.7 Dragging Movements, AA:** any function that uses dragging must also be operable with a single pointer without dragging, unless dragging is essential. — [Penn State WCAG 2.2 update](https://accessibility.psu.edu/wcag2update); [W3C What's New](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- **3.3.8 Accessible Authentication (Minimum), AA:**
  - No authentication step may require a cognitive function test, such as recalling or transcribing a password, unless an alternative or mechanism is provided. Supporting password managers and copy-paste satisfies the criterion. — [W3C Understanding 3.3.8](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html); [Deque](https://dequeuniversity.com/resources/wcag-2.2)
  - A page fails if it blocks password-manager autofill or blocks copy-paste. These are two separate failure modes: password managers fill fields directly and depend on correct input naming and autocomplete. — [W3C editor's draft Understanding](https://w3c.github.io/wcag/understanding/accessible-authentication-minimum); [w3c/wcag PR #1898](https://github.com/w3c/wcag/pull/1898); [W3C Technique H100: properly marked-up email/password inputs](https://www.w3.org/WAI/WCAG22/Techniques/html/H100)
  - Passkeys and WebAuthn avoid the memory test entirely. — [Auth0 guide to 3.3.8](https://auth0.com/blog/an-accessible-guide-to-wcag-3-3-8-authentication-without-frustration/)
  - Biometrics are also acceptable non-password methods. — [Cornell guidelines](https://wa-reviews.hosting.cornell.edu/guidelines/86)
  - 3.3.9 (AAA) removes the object- and personal-content-recognition exceptions. — [Auth0 3.3.9](https://auth0.com/blog/an-accessible-guide-to-wcag-3-3-9/)
- **3.3.7 Redundant Entry, A:** within a single process, information the user already entered must be auto-populated or available to select, unless re-entry is essential (for example, password confirmation for security). — [W3C Understanding 3.3.7](https://www.w3.org/WAI/WCAG22/understanding/redundant-entry.html); [Deque](https://dequeuniversity.com/resources/wcag-2.2)
- **3.2.6 Consistent Help, A:** if a help mechanism (contact link, chat, FAQ link) repeats across pages, it must appear in the same relative order. The criterion does not require help to exist. — [Deque](https://dequeuniversity.com/resources/wcag-2.2); [UK DfE design: WCAG 2.2](https://design.education.gov.uk/accessibility/understanding-wcag/draft-2-2)
- **Contrast and reflow values (verify):**
  - 1.4.3 Contrast (Minimum), AA: 4.5:1 for body text, 3:1 for large text (≥24 px regular or ≥18.66 px bold).
  - 1.4.11 Non-text Contrast, AA: 3:1 for UI component boundaries, states, focus indicators and meaningful graphics. This applies to chart lines and bars, progress-bar fills against their track, and input borders.
  - 1.4.10 Reflow, AA: content works at 320 CSS px width (400% zoom on a 1280 px screen) without two-dimensional scrolling. Data tables, maps and editing timelines are exempt where 2D layout is essential.
  - 4.1.3 Status Messages, AA: status messages must be programmatically determinable (role/properties) so assistive tech announces them without a focus move.
  - Source: [WCAG 2.2 Recommendation](https://www.w3.org/TR/WCAG22/); [W3C What's New](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/). The page itself could not be fetched in this session.
- **Real-world failure rates (WebAIM Million):**
  - 2025: low-contrast text appeared on 79.1% of the top 1M home pages, averaging 29.6 instances per page (down from 34.5 in 2024). Secondary sources quoting "81%" are reusing the 2024 figure. — [WebAIM Million 2025](https://webaim.org/projects/million/2025)
  - 2026 (scanned Feb 2026): 95.9% of home pages had detectable WCAG 2 failures, up from 94.8% in 2025. Average errors per page rose to 56.1 (+10.1%), the first reversal in seven editions.
  - The same six error types have topped the list for seven years: low contrast, missing alt text, missing form labels, empty links, empty buttons and missing document language. These account for about 96% of detected errors (2025 data).
  - Sources for 2026: [WebAIM Million](https://webaim.org/projects/million/); [Nexer Digital on 2026 report](https://www.nexerdigital.com/news-and-thoughts/the-webaim-million-report-2026-what-it-tells-us); [Zurb Radar](https://radar.zurb.com/article/webaim-959-of-home-pages-failed-on-contrast-and-labels-the-same-six-errors-for-seven-years); [Priority Pixels](https://prioritypixels.co.uk/insights/web-accessibility-is-getting-worse-according-to-the-2026-webaim-million-report/)
  - One secondary source mentions low contrast at 83.9% in 2026. — [DEV Community](https://dev.to/pablo_difilippo/why-color-contrast-keeps-failing-j55). Unverified against the primary report.

### Inferences (TripTale checklist)

**Focus (2.4.11 / 2.4.13)**
- Use a 2px+ solid violet focus ring with a 2px offset, at ≥3:1 against both the warm-neutral background and the component.
- Set `scroll-padding-top` and `scroll-padding-bottom` equal to the sticky header and bottom-nav heights, so tabbing never hides focus behind them.
- Toasts must not cover focused elements. Place them where they don't sit over primary controls, such as top-right on desktop and above the bottom nav on mobile.

**Target size (2.5.8)**
- Use 24 px as the hard floor (the legal AA minimum).
- Design to 44 px for mobile tap areas (Apple) or 48 px (Material) for primary controls, nav items and card actions.
- Icon-only buttons in dense toolbars can stay visually small (20 px icon) if the hit area is padded to ≥24 px, or ≥44 px on touch via `@media (pointer: coarse)`.

**Dragging (2.5.7)**
- Every kanban card needs a non-drag path, such as a "Move to…" menu or a status select on the card or in the detail sheet.
- The same applies to timeline reordering and any slider: provide up/down buttons or arrow keys.

**Contrast**
- With a warm-neutral palette, placeholder text, muted captions and disabled-looking secondary text are the likely failures. Check every `text-muted` token for 4.5:1 on cream and stone surfaces.
- Violet at the 500 level often fails 4.5:1 as text on white. Use about 600–700 for text links and the 500 shade only for fills that carry white text, and check that pairing too.

**Charts and progress bars (1.4.11)**
- The track and fill need 3:1 between them, or the fill needs 3:1 against the background.
- Don't encode series by colour alone. Add labels, patterns or direct value text.

**Reflow (1.4.10)**
- Test all 13 screens at 320 px width.
- The sidebar collapses. Tables become stacked cards, or keep horizontal scroll only for genuinely 2D data.
- The 9:16 phone preview scales to the container width.

**Authentication (3.3.8)**
- The login form uses `autocomplete="email"` / `"current-password"` and never blocks paste.
- Consider passkeys or magic links.

**Help and entry (3.2.6 / 3.3.7)**
- Keep Help/Support in a fixed sidebar position on every screen.
- Multi-step flows (create trip → add idea) should carry forward data already entered, such as destination and dates.

### Gaps
- Could not fetch the normative WCAG 2.2 text or the Understanding pages for 2.4.11/2.4.13/1.4.10 (w3.org blocked). The exact exception lists for 2.5.8 and 1.4.10 and the 2.4.13 area formula (focus indicator at least as large as a 2 CSS px perimeter, with 3:1 change of contrast) are given from general knowledge and should be verified.
- The 2026 WebAIM per-error-type percentages were not available in the search extracts.

## 2. Touch targets, thumb zones, mobile navigation (hamburger vs visible)

### Takeaway
Platform guidance is 44×44 pt (Apple) and 48×48 dp (Material/Android), with 1 dp ≈ 1 CSS px. Both are well above the WCAG AA 24 px floor. NN/g evidence shows that hiding navigation behind a hamburger roughly halves its discoverability on desktop and also hurts on mobile. So on mobile, use a visible bottom tab bar for the 4–5 primary destinations and a "More" sheet for the rest.

### Cited Findings
- **Apple:** "create controls that measure at least 44 points x 44 points so they can be accurately tapped with a finger." — [Apple Developer design tips](https://developer.apple.com/design/tips)
- **Android/Material:** touch targets should be at least 48dp × 48dp, and 1 dp is equivalent to 1 CSS px on the web. — [Google Android Accessibility Help: Touch target size](https://support.google.com/accessibility/android/answer/7101858?hl=en)
- **WCAG comparison:** 24×24 CSS px at AA (2.5.8) and 44×44 at AAA (2.5.5). — [Usablenet](https://blog.usablenet.com/wcag-2.2); [Adrian Roselli, Target Size and 2.5.5](https://adrianroselli.com/2019/06/target-size-and-2-5-5.html)
- **Spacing:** no source in my results gave a specific Material spacing number (the commonly cited "8dp between targets" was not confirmed). Guidance is generic: leave space between targets to prevent mis-taps. — [Google Android Accessibility Help](https://support.google.com/accessibility/android/answer/7101858?hl=en); [Siteimprove on motor impairments and touch targets](https://www.siteimprove.com/blog/motor-impairments-and-mobile-ui-the-touch-target-problem)
- **Hidden vs visible navigation (NN/g, 179 participants, 6 live sites, 2015–16):**
  - On desktop, hidden navigation was used in 27% of cases, against 48% for visible and 50% for combo navigation. Hiding the main nav cut discoverability almost in half and raised task time and perceived difficulty.
  - The effect is larger on desktop than on mobile, but is still negative on mobile.
  - Low-salience styling (Slate) made hidden nav worse.
  - Sources: [NN/g Hamburger Menus and Hidden Navigation](https://www.nngroup.com/articles/hamburger-menus/); [NN/g desktop finding](https://www.nngroup.com/articles/find-navigation-desktop-not-hamburger/); [NN/g mobile finding](https://www.nngroup.com/articles/find-navigation-mobile-even-hamburger/); [NN/g video](https://www.nngroup.com/videos/hamburger-menus/); [Methodology](https://www.nngroup.com/articles/hidden-navigation-methodology/)
- **Hamburger icon recognition:** most users now recognise the icon as a menu. That study measured recognition, not task success. — [NN/g hamburger icon recognizability](https://www.nngroup.com/articles/hamburger-menu-icon-recognizability/)
- **Phone grips (Hoober, ~1,300 observations, 2013):**
  - 49% held the phone one-handed, 36% cradled it, 15% used two thumbs. — [A List Apart (Hoober)](https://alistapart.com/1-2-phone-grips-jpg/); [Smashing: The Thumb Zone](https://smashingmagazine.com/2016/09/the-thumb-zone-designing-for-mobile-users)
  - Only about a third of the screen is "effortless" reach, at the bottom and on the side opposite the thumb. — [A List Apart via search extract](https://alistapart.com/1-8-phablet-choke-2x-jpg/)
- **Bottom navigation:**
  - Bottom navigation bars sit closer to the thumb and give comfortable access to key actions. — [Addy Osmani, Modern Touch-Friendly Design](https://addyosmani.com/blog/touch-friendly-design/); [Smashing: Bottom navigation on mobile web](https://smashingmagazine.com/2019/08/bottom-navigation-pattern-mobile-web-pages); [Smashing: One-hand usage](https://smashingmagazine.com/2020/02/design-mobile-apps-one-hand-usage/)
  - Osmani calls the "75% of interactions are thumb-driven" claim slightly misleading. — [Addy Osmani](https://addyosmani.com/blog/touch-friendly-design/)

### Inferences (TripTale checklist)

**Mobile (<768 px)**
- Replace the sidebar with a fixed bottom tab bar of 4–5 items: Dashboard, Trips, Ideas, Library, plus a "More" or profile sheet for Strategist, Trends, Settings and Admin.
- Size each item at ≥48 px tall with icon and text label. Don't use icon-only items.
- Add `padding-bottom: env(safe-area-inset-bottom)` for iOS home-indicator devices.
- Put the primary CTA (New trip / New idea) within thumb reach, either as a bottom-right FAB or a sticky bottom action bar in forms. Don't put it top-right only.

**Tablet and desktop**
- Keep the sidebar visible: persistent on desktop, collapsible to an icon rail on tablet.
- In the icon rail, give each icon a tooltip and an `aria-label`. Hidden nav costs more on desktop.

**Command palette**
- The palette is an accelerator, not a replacement for visible navigation.

**Touch targets**
- Use `@media (pointer: coarse)` to enlarge hit areas for row actions, chips and icon buttons to ≥44 px. Add spacing of about 8 px between adjacent targets (a team convention, not a sourced standard).

### Gaps
- Material 3's exact current spacing and target guidance pages (m3.material.io) were not reached. The 8dp spacing figure is unconfirmed.
- No 2024–2026 NN/g update on hamburger menus was found. The core evidence dates from 2015–16.

## 3. Motion and media: reduced motion, autoplay, captions

### Takeaway
Under WCAG 2.2.2, any auto-starting motion that lasts more than 5 s alongside other content (looping video previews, carousels, animated charts) needs a visible pause/stop/hide control. Muting alone does not satisfy it. Honour `prefers-reduced-motion` by not autoplaying video previews and by cutting non-essential transitions. Pre-recorded video with audio needs captions (1.2.2, Level A).

### Cited Findings
- **The 5-second rule (2.2.2, Level A):** moving content that starts automatically, lasts more than 5 seconds and is shown in parallel with other content must be pausable, stoppable or hideable. — [Yale Usability: animated content and timing](https://usability.yale.edu/digital-accessibility/accessibility-resources/accessibility-articles/animated-content-and-timing); [UW dynamic content checklist](https://www.washington.edu/accessibility/checklist/dynamic-content/)
  - SMU's brand guidelines use a stricter 3-second threshold. That is an internal policy, not WCAG. — [SMU guidelines](https://www.smu.edu/brand-web-guidelines/seo-and-accessibility/best-practices/videos-and-motion)
- **Reduced motion:**
  - If the user has expressed a reduced-motion preference, video should not autoplay. The preference can be detected with the `prefers-reduced-motion` media query or `matchMedia()` in JS. — [SDSU Video Accessibility](https://omnicms.sdsu.edu/accessibility/videos)
  - A practical pattern: keep a muted looping video for users who accept motion, show a paused video with controls for reduced-motion users, and still give everyone a pause control. — [thoughtbot: Can auto-playing videos be accessible?](https://thoughtbot.com/blog/can-auto-playing-videos-be-accessible)
- **Pause controls:** put pause/stop/hide controls among the first elements users encounter, make them keyboard-accessible and label them clearly. — [Section508.gov: Avoid auto-playing content](https://www.section508.gov/blog/avoid-auto-playing-content/)
- **Government guidance:** NZ government guidance says autoplay should be disabled. — [digital.govt.nz: Autoplay is disabled](https://digital.govt.nz/standards-and-guidance/design-and-ux/accessibility/accessible-videos/what-makes-a-video-accessible/autoplay-is-disabled)
- **Captions:** UW and SDSU guidance require captions for video. — [SDSU](https://omnicms.sdsu.edu/accessibility/videos); [UW dynamic content](https://www.washington.edu/accesstech/guide/dynamic-content/)
  - WCAG 1.2.2 Captions (Prerecorded) is Level A (verify). — [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- **GIF alternatives:** animated GIFs can't be paused natively. Use `<video>` or `<picture>` with a reduced-motion source instead. — [Cloud Four: Accessible animated GIF alternatives](https://cloudfour.com/thinks/accessible-animated-gif-alternatives/)

### Inferences (TripTale checklist)

**9:16 phone-frame previews**
- Default to a poster frame. Play on hover/focus or tap, not on load.
- If you autoplay, it must be `muted playsinline` and paused when off-screen (IntersectionObserver), with a visible ≥44 px play/pause button inside the frame.
- Under `prefers-reduced-motion: reduce`, never autoplay.

**Generated reels and voiceovers**
- Expose a caption track (`<track kind="captions">`). Burned-in captions are a common short-form convention, but they are not adjustable. Offer a text transcript or script view as well. The idea detail page likely already has the script.

**Animation**
- Wrap Tailwind transitions in a `motion-safe:` variant, or set a global reduced-motion override: durations near 0 and no parallax, scale or zoom.
- Keep opacity fades. They are generally acceptable.
- Skeleton shimmer counts as motion: use a static skeleton under reduced motion.

**Charts**
- Animate on first render only, briefly (under 5 s), and never in a loop.

### Gaps
- The 2.3.3 Animation from Interactions (AAA) text was not retrieved.
- No authoritative ruling was found on whether muted, short (<5 s) looping previews in a grid count as "presented in parallel". Conservative practice is to give them controls.

## 4. Accessible component patterns: dialogs, toasts, tabs, command palette, drag-and-drop, skeletons

### Takeaway
- Follow the WAI-ARIA APG for dialogs, tabs and comboboxes. The command palette is a modal dialog containing a combobox with `aria-activedescendant`.
- Toasts should be `role="status"` (polite), never steal focus and never be the only place an error or a required action appears.
- Kanban drag-and-drop needs keyboard dragging with live announcements plus a non-drag menu alternative.

### Cited Findings
- **Modal dialog (APG):**
  - Use `role="dialog"`, `aria-modal="true"`, `aria-labelledby` pointing at the title, and optionally `aria-describedby`.
  - On open, move focus into the dialog: to the first focusable element, or to a static element at the top if the content is long.
  - Tab and Shift+Tab cycle within the dialog. Escape closes it. On close, return focus to the element that invoked the dialog.
  - Source: [APG Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). Could not be fetched in this session; this is standard APG content (verify).
- **Combobox (APG), for the command palette:**
  - DOM focus stays on the input. `aria-activedescendant` points to the visually focused option.
  - Scripts must scroll the active option into view. Browsers don't do this for activedescendant, which matters for zoom users.
  - Escape closes the popup and Enter accepts the active option.
  - The popup may be a listbox, grid, tree or dialog.
  - Sources: [APG Combobox Pattern](https://w3.org/WAI/ARIA/apg/patterns/combobox); [APG list autocomplete example](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-autocomplete-list/); [eBay Evo combobox a11y](https://opensource.ebay.com/evo-web/components/combobox/accessibility)
  - A palette wraps this in `role="dialog"` with `aria-modal="true"` and a label. — [third-party command-palette spec (secondary)](https://cdn.jsdelivr.net/npm/@hegemonart/get-design-done@1.60.4/reference/components/command-palette.md)
- **Toasts:**
  - `role="status"` is polite and atomic and suits toasts. `role="alert"` is assertive and only for urgent messages; overusing it over-announces. — [Scott O'Hara: A toast to a11y toasts](https://www.scottohara.me/blog/2019/07/08/a-toast-to-a11y-toasts.html); [Harvard Digital Accessibility: Notifications and Alerts](https://accessibility.huit.harvard.edu/notifications-and-alerts); [Adrian Roselli: Defining toast messages](https://adrianroselli.com/2020/01/defining-toast-messages.html)
  - Toasts shouldn't take focus. A toast with interactive content behaves more like a non-modal dialog, and keyboard users must be able to reach its actions. — [Red Hat Design System: Alert accessibility](https://ux.redhat.com/patterns/alert/accessibility/); [Scott O'Hara](https://www.scottohara.me/blog/2019/07/08/a-toast-to-a11y-toasts.html)
  - Don't put critical errors or required fixes only in a toast. Offer persistence or manual dismiss. — [Red Hat](https://ux.redhat.com/patterns/alert/accessibility/)
  - Use longer timeouts for longer content. — [Access*Ability: designing toast messages](https://buttondown.com/access-ability/archive/designing-toast-messages-for-accessibility-5277)
  - Provide a notification history (`role="log"`). — [universaldesign.ie live regions](https://universaldesign.ie/communications-digital/web-and-mobile-accessibility/web-accessibility-techniques/developers-introduction-and-index/use-aria-appropriately/use-aria-to-announce-updates-and-messaging)
  - Live regions must already exist in the DOM before content is injected into them. — [universaldesign.ie](https://universaldesign.ie/communications-digital/web-and-mobile-accessibility/web-accessibility-techniques/developers-introduction-and-index/use-aria-appropriately/use-aria-to-announce-updates-and-messaging)
  - Whether auto-dismissing toasts violate 2.2.1 Timing Adjustable is **contested** on the W3C WAI-IG list (2025). Some argue toasts almost always fail. Others say purely informational, no-action toasts pass. Steve Green notes the "20-hour" exception. — [WAI-IG thread](https://lists.w3.org/Archives/Public/w3c-wai-ig/2025AprJun/0074.html); [reply](https://lists.w3.org/Archives/Public/w3c-wai-ig/2025AprJun/0085.html); [reply](https://lists.w3.org/Archives/Public/w3c-wai-ig/2025AprJun/0083.html)
  - Some design systems suggest replacing toasts with inline feedback. — [DEV: Replacing toasts](https://dev.to/miasalazar/replacing-toasts-with-accessible-user-feedback-patterns-1p8l); [UK ICDS toast accessibility](https://design.sis.gov.uk/components/feedback-progress/toast/accessibility); [Carbon notification a11y](https://v10.carbondesignsystem.com/components/notification/accessibility)
- **Drag-and-drop (dnd-kit):**
  - dnd-kit provides keyboard sensors (Space or Enter to pick up, arrows to move, Escape to cancel) and screen-reader live-region announcements with customisable text. There is an accessible kanban example. — [dnd-kit accessibility guide](https://docs.dndkit.com/guides/accessibility); [dnd-kit accessibility examples](https://mintlify.com/clauderic/dnd-kit/examples/accessibility-features)
  - The newer API offers an Accessibility plugin (default announcement debounce 500 ms) and Shift+Arrow for faster movement. — [mintlify dnd-kit guide](https://mintlify.com/clauderic/dnd-kit/guides/accessibility)
  - The legacy `@dnd-kit/core` uses `@dnd-kit/accessibility`. Since core v6 the live region is no longer portaled to `document.body` by default. — [@dnd-kit/accessibility changelog](https://cdn.jsdelivr.net/npm/@dnd-kit/accessibility@3.1.1/CHANGELOG.md)
  - Keyboard dragging serves keyboard users. 2.5.7 is about *pointer* users who can't drag, so a single-pointer alternative is still required, such as a "Move to column" menu or buttons. — [PSU WCAG 2.2](https://accessibility.psu.edu/wcag2update)
  - Screen-reader guidance for board patterns is also in the hello-pangea/dnd docs. — [hello-pangea/dnd screen reader guide](https://raw.githubusercontent.com/hello-pangea/dnd/HEAD//docs/guides/screen-reader.md)

### Inferences (TripTale checklist)

**Dialogs and side sheets**
- Use Radix/shadcn Dialog and Sheet, which implement the APG pattern.
- Always render a visible or `sr-only` `DialogTitle`.
- Return focus to the trigger on close.
- Don't nest a modal inside a modal.
- On mobile, side sheets become bottom sheets, also at full height. Make sure the sticky sheet footer doesn't cover focused fields (2.4.11).

**Toasts**
- Mount the `aria-live="polite"` region at app start.
- Use `role="status"` for success messages. Use `role="alert"` only for failures, and preferably show the failure inline as well.
- Pause the timer on hover or focus. Allow at least about 5–7 s, longer for text over about 10 words; this is a practitioner heuristic, not normative.
- Give the toast a close button.
- Any "Undo" action must be keyboard-reachable. Also offer undo in a persistent place (an activity or notifications panel) so the timeout never removes the only path.

**Tabs (APG)**
- Use `role="tablist"`, `tab` and `tabpanel`.
- Arrow keys move between tabs. Tab moves into the panel.
- Use `aria-selected` and roving `tabindex`.
- Radix Tabs implements this. Don't hand-roll it. (APG tabs page not fetched; verify.)

**Command palette**
- Use cmdk or Radix Dialog with `role="combobox"` on the input, `aria-expanded`, `aria-controls` pointing to the listbox, and `aria-activedescendant`.
- Group options with `role="group"` and `aria-label`.
- Announce the result count through a polite region ("5 results").
- Show the shortcut (⌘K / Ctrl K) in visible UI as well, and also provide a visible search button so it's discoverable.

**Kanban**
- Use dnd-kit's KeyboardSensor with custom announcements ("Picked up idea X in column Draft. Moved to Scheduled, position 2 of 4. Dropped.").
- Give each card a "⋯ Move to…" menu.
- Give each drag handle an `aria-label` ("Drag Idea X") and size it at ≥24 px (≥44 px on coarse pointers).

**Skeletons and loading**
- Set `aria-busy="true"` on the region being loaded and hide skeleton shapes from AT (`aria-hidden`).
- Announce completion only when it's meaningful ("Loaded 24 photos"), via the status region.
- Reserve exact dimensions to avoid CLS.
- These are standard ARIA techniques, but no source was fetched this session. See Gaps.

### Gaps
- APG tabs, dialog and alert pages and MDN `aria-busy` docs could not be fetched (w3.org blocked; no MDN fetch attempted within the budget). Skeleton/aria-busy screen-reader support data (`aria-busy` support is inconsistent across screen readers) is unverified here.
- The GOV.UK notification-banner guidance (use `role="alert"` and move focus to the banner after a form submission) could not be fetched.

## 5. Mobile web performance and perceived performance

### Takeaway
"Good" Core Web Vitals, measured at the 75th percentile of real page loads, are:
- LCP ≤ 2.5 s
- INP ≤ 200 ms (INP replaced FID in March 2024)
- CLS ≤ 0.1

For image-heavy grids: never lazy-load the LCP image, give it `fetchpriority="high"`, lazy-load everything below the fold, and reserve dimensions so nothing shifts.

### Cited Findings
- **Thresholds:**
  - LCP ≤ 2.5 s good, INP ≤ 200 ms good, CLS ≤ 0.1 good, each assessed at the 75th percentile of page loads. — [web.dev: Defining CWV thresholds](https://web.dev/articles/defining-core-web-vitals-thresholds); [Mintlify CWV reference](https://www.mintlify.com/addyosmani/web-quality-skills/reference/core-web-vitals-metrics); [corewebvitals.io](https://corewebvitals.io/core-web-vitals)
  - "Poor" bands are LCP > 4 s, INP > 500 ms and CLS > 0.25 (verify; widely documented but not seen in these extracts).
- **INP:** INP replaced First Input Delay in March 2024. — [Vercel: Optimizing CWV](https://vercel.com/kb/guide/optimizing-core-web-vitals-in-2024)
- **Tighter-threshold claim:** a DEV Community post claims "tighter 2025 thresholds" (LCP < 2.0 s, CLS < 0.08). This is not supported by web.dev. Disregard. — [DEV post (unreliable)](https://dev.to/linou518/core-web-vitals-2025-complete-guide-how-to-handle-inp-and-tighter-thresholds-24hf) vs [web.dev thresholds](https://web.dev/articles/defining-core-web-vitals-thresholds)
- **LCP image:**
  - Add `fetchpriority="high"` to the LCP `<img>` or its preload.
  - Remove `loading="lazy"` from the LCP image.
  - Use `loading="lazy"` for other images so bandwidth goes to the LCP first.
  - Source: [web.dev: Most effective ways to improve CWV](https://web.dev/articles/top-cwv)
- **INP and third-party scripts:** web.dev says INP has some of the largest remaining improvement opportunities. Third-party scripts and long main-thread tasks are common culprits. — [web.dev top-cwv](https://web.dev/articles/top-cwv); [Hyvä CWV docs](https://docs.hyva.io/hyva-themes/performance/core-web-vitals.html)
- **Vendor guidance:** Vercel's guidance covers image optimisation (responsive `srcset`, modern formats) and font loading. — [Vercel: How to improve CWV](https://vercel.com/kb/guide/how-to-improve-core-web-vitals)

### Inferences (TripTale checklist)

**Photo grids and media library**
- First-row thumbnails load eagerly, with `fetchpriority="high"` on the hero or first image only.
- Everything else uses `loading="lazy"` and `decoding="async"`.
- Set explicit `width`/`height` or `aspect-ratio` on every tile, such as `aspect-square` and `aspect-[9/16]`.
- Serve AVIF/WebP thumbnails sized to the grid cell via `srcset`/`sizes`. Never use full-resolution originals.
- Virtualise grids with more than a few hundred items.

**Video previews**
- Use `preload="none"` or `"metadata"` plus a poster image. The poster is the LCP candidate, so treat it like the LCP image.

**INP**
- Debounce command-palette filtering. Keep drag handlers off the main thread's heavy paths.
- Use React transitions (`startTransition`) for filter, tab and board re-renders.
- Avoid synchronous work on keypress in search.

**CLS**
- Skeletons must match final layout dimensions.
- Toasts are overlaid (fixed), not pushing layout.
- Web fonts use `font-display: swap` with size-adjusted fallbacks.

**Perceived performance**
- Use optimistic UI for kanban moves and toggles (show the result immediately, roll back with a toast on error).
- Use skeletons for loads expected to take more than about 300 ms and spinners only for short inline actions. This is a common practitioner heuristic, not sourced here.

### Gaps
- No current (2025–26) HTTP Archive / CrUX mobile pass-rate statistics were retrieved.
- NN/g response-time limits (0.1 s / 1 s / 10 s) were not fetched.

## 6. Legal and market context: European Accessibility Act, ADA

### Takeaway
- **EU (EAA):** enforceable since 28 June 2025 for in-scope products and services, including e-commerce and consumer-facing digital services sold to EU consumers, even by non-EU companies. Conformity is presumed via EN 301 549, which currently maps to WCAG 2.1 AA; a WCAG 2.2-based version is in progress.
- **US (ADA):** the DOJ Title II rule (WCAG 2.1 AA for state and local government) had its deadlines extended by a year in April 2026. Private businesses still face Title III litigation risk, with no codified technical standard.
- **Practical target for TripTale:** WCAG 2.2 AA.

### Cited Findings
- **Scope:** EAA (Directive (EU) 2019/882) has applied since 28 June 2025. It covers e-commerce broadly, including non-EU businesses selling to EU consumers. — [Davis Wright Tremaine](https://www.dwt.com/insights/2025/07/european-accessibility-act-digital-products); [Bird & Bird guide for online retailers/platforms](https://www.twobirds.com/en/insights/2025/a-guide-to-navigating-the-european-accessibility-act-for-online-retailers-service-providers-and-plat); [Freshfields](https://www.freshfields.com/en/our-thinking/blogs/technology-quotient/inclusivity-by-design-the-european-accessibility-act-as-a-new-imperative-for-e-102lu76)
- **Enforcement:**
  - Netherlands: the ACM is enforcing on e-commerce.
  - France: formal notices went to major retailers soon after June 2025, and the first EAA lawsuits were filed in November 2025.
  - Sweden: market surveillance began in October 2025.
  - Sources: [Taylor Wessing: The EAA takes shape (Mar 2026)](https://www.taylorwessing.com/en/insights-and-events/insights/2026/03/the-eaa-takes-shape); [Taylor Wessing: EAA & BFSG recap (Jun 2026)](https://www.taylorwessing.com/en/insights-and-events/insights/2026/06/the-eaa-and-bfsg-recap-and-update); [Level Access EAA overview](https://www.levelaccess.com/compliance-overview/european-accessibility-act/)
  - Secondary commentary says accessibility metrics got worse a year into EAA enforcement. — [Agiledrop](https://www.agiledrop.com/blog/web-accessibility-just-got-worse-a-year-into-eaa-enforcement)
- **Standard:** EN 301 549 is the harmonised standard, giving a presumption of conformity under Art. 15. Its Chapter 9 references WCAG 2.1 A/AA. — [Acquia: EAA and EN 301 549](https://www.acquia.com/blog/european-accessibility-act-and-en-301-549-your-complete-compliance-guide); [Level Access](https://www.levelaccess.com/blog/eu-accessibility-requirements-and-eaa-compliance/)
  - **Conflict:** one source reports EN 301 549 v4.1.1 (incorporating WCAG 2.2) published on 2 Sep 2026, with Official Journal citation pending. Others still describe v3.2.1 (WCAG 2.1) as current. Unresolved. — search extract across [Taylor Wessing](https://www.taylorwessing.com/en/insights-and-events/insights/2026/06/the-eaa-and-bfsg-recap-and-update) and [UserWay](https://userway.org/compliance/european-accessibility-act)
- **Transition periods (conflict):**
  - BCLP: a transition until 28 June 2030 for services using products already in use before June 2025. — [BCLP](https://www.bclplaw.com/en-US/events-insights-news/what-is-the-european-accessibility-act-and-what-impact-will-it-have-on-your-business.html)
  - Level Access cites 28 June 2027 for pre-existing service contracts. — [Level Access](https://www.levelaccess.com/blog/european-accessibility-act/)
  - Check national transposition law.
- **Microenterprises:** the EAA exempts microenterprises providing services (fewer than 10 staff and ≤ €2M turnover). This is from general knowledge of the Directive, not in the retrieved extracts. Verify.
- **ADA Title II:**
  - The DOJ's April 2024 rule requires WCAG 2.1 AA for state and local government web content and apps. An Interim Final Rule published and effective 20 April 2026 extended the compliance dates by one year. The technical standard is unchanged. — [Federal Register 2026-07663 (govinfo)](https://www.govinfo.gov/content/pkg/FR-2026-04-20/html/2026-07663.htm); [UNC School of Government: deadlines extended](https://www.sog.unc.edu/blogs/coates-canons/deadlines-comply-ada-web-accessibility-requirements-extended-one-year); [Consumer Financial Services Law Monitor](https://www.consumerfinancialserviceslawmonitor.com/2026/04/doj-extends-title-ii-ada-web-accessibility-rule-compliance-deadlines-for-state-and-local-governments/)
  - The IFR doesn't change obligations for private public accommodations (Title III). — [Consumer Financial Services Law Monitor](https://www.consumerfinancialserviceslawmonitor.com/2026/04/doj-extends-title-ii-ada-web-accessibility-rule-compliance-deadlines-for-state-and-local-governments/)
- **Lawsuit trends:** 2026 web-accessibility lawsuit statistics are compiled by secondary sources, which were not verified here. — [Digital Applied 2026 stats](https://www.digitalapplied.com/blog/web-accessibility-statistics-2026-wcag-lawsuit-data); [QuashBugs 2026 stats](https://quashbugs.com/blog/web-accessibility-statistics)

### Inferences
- TripTale is a creator tool that may serve EU consumers. Designing to WCAG 2.2 AA covers EN 301 549 (2.1 AA) today and the expected 2.2-based revision.
- Publish an accessibility statement and a feedback route. The EAA expects service information on accessibility; verify the specific Annex requirements.
- Automated checks (axe, Lighthouse) catch only a subset of failures. WebAIM says full conformance is "certainly lower" than its pass rate, because it only counts automatable failures. Add manual keyboard and screen-reader passes (VoiceOver iOS, NVDA or JAWS on Windows, TalkBack) to QA. — [WebAIM Million](https://webaim.org/projects/million/)

### Gaps
- The exact revised Title II compliance dates by population tier weren't in the extracts (see Federal Register 2026-07663).
- Whether TripTale (B2C or B2B creator SaaS) falls in the EAA's service categories ("e-commerce services" vs. business-only tools) needs legal review. B2B-only tools may be out of scope.
- EN 301 549 v4.1.1 publication status and Official Journal citation are unconfirmed.
