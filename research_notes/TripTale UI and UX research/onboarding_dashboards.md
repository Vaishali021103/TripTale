# Onboarding, Activation/Time-to-Value, and Dashboard Design for Creative/Productivity SaaS (applied to TripTale)

> Method note: Web fetch was blocked for nngroup.com, appcues.com, amplitude.com, lennysnewsletter.com and chrisharrison.net in this session (DNS not allowed), so findings below come from search-result extracts of those pages rather than full-text reads. Numbers were cross-checked across results where possible; treat exact wording as needing verification before direct quotation. Vendor-sourced benchmarks are marked **[vendor data]**.

## 1. Activation, "aha moment", onboarding checklists, empty states, sample data, tours, personalization

### Takeaway
Activation for SaaS typically sits around 25–40%, and the main lever is shortening the path to a milestone that predicts retention. Short (3–4 step) checklists, actionable empty states and 1–2 personalization questions that visibly change the next screen have the best evidence. Front-loaded product tours are usually skipped, and controlled NN/g testing found skipping them did not hurt task success.

### Cited Findings
**Activation definitions and benchmarks**
- Activation rate = share of new users who reach the activation milestone ÷ users who completed signup. The milestone is the earliest onboarding point that predicts long-term retention. Rates vary mostly by how hard the milestone is to reach, and B2C freemium products with low-effort milestones score highest — [Lenny's Newsletter, "What is a good activation rate"](https://www.lennysnewsletter.com/p/what-is-a-good-activation-rate)
- In Lenny's survey of 500+ products, the average activation rate was 34% (median 25%). For SaaS the average was 36% (median 30%) — [Lenny's Newsletter](https://www.lennysnewsletter.com/p/what-is-a-good-activation-rate). A secondhand summary frames 60th percentile as "good" and 80th as "great", which I could not confirm on Lenny's page.
- **[vendor data]** Userpilot 2024 benchmark (62 B2B companies): average activation 37.5%, median 37%. Average time to value was about 1.5 days, and different Userpilot pages report "1 day 1 h 54 min" and "1 day 12 h 23 min", so the figure is inconsistent. Sales-led companies had higher activation, higher checklist completion and shorter TTV than product-led ones. The MarTech segment averaged 24% activation with TTV of about 1 day 20 h — [Userpilot SaaS Product Metrics](https://userpilot.com/saas-product-metrics/); [Userpilot activation benchmark](https://userpilot.com/blog/activation-rate/)
- **[vendor data]** Amplitude's technology B2B SaaS benchmark page lists a day-1 activation figure of 35%, but the search extract's wording was ambiguous. Its mid-size B2B SaaS page shows 47% activation and 38% retention, without stating the time window — [Amplitude Benchmarks B2B SaaS](https://amplitude.com/benchmarks/technology-b2b-saas); [mid-size](https://amplitude.com/benchmarks/technology-b2b-saas/mid-size)

**Checklists and flows**
- **[vendor data]** Appcues 2025 customer data: checklists averaged 3.7 steps and 62% completion, and Appcues recommends 3–4 steps. Web flows averaged 3 steps, 27% completion and 38% dismissal, and Appcues calls 25–30% flow completion "healthy". Its 2025 survey puts typical onboarding completion at 58%, with top performers at 82% — [Appcues product adoption benchmarks](https://www.appcues.com/blog/product-adoption-benchmarks); [Appcues onboarding metrics](https://www.appcues.com/blog/user-onboarding-metrics-and-kpis)
- **[vendor data]** Another Appcues post gives 60–70% onboarding completion as a solid SaaS target and treats below 50% as a sign of structural problems, such as too many steps — [Appcues onboarding optimization](https://appcues.com/blog/onboarding-optimization)
- **[vendor data]** Userpilot's 2024 study of 188 companies found average checklist completion of 19.2% and a median of 10.1%. It measures completion differently from Appcues, so the two are not comparable — [Userpilot checklist benchmark](https://userpilot.com/blog/?p=197841)

**Product tours: evidence of skipping**
- NN/g ran a quantitative test with 70 users on 4 mobile apps that used deck-of-cards tutorials. Users who skipped the tutorials had slightly higher task success (94% vs 91%) and rated tasks significantly easier (p = 0.047). The time difference was not significant (85 s vs 93 s). The authors questioned whether such tutorials are worth building — [NN/g, Mobile tutorials](https://www.nngroup.com/articles/mobile-tutorials/)
- **[vendor data]** UserGuiding (974 tours) found a median tour completion of 19.5%, with the top quartile above 43.2%. Tours of 4–6 steps had a median of 22.5%, against 13.7% for tours of 7+ steps — [UserGuiding data](https://userguiding.com/our-data); [UserGuiding stats](https://userguiding.com/blog/onboarding-statistics/)
- **[vendor data]** Chameleon reported 61% average tour completion in 2019 and 33.5% in 2024. Tours with a lightbox completed at 70%, against 57% without — [Chameleon 2019 report (PDF)](https://www.chameleon.io/assets/chameleon-product-tour-benchmarks-report-2019.pdf); [Chameleon tour metrics](https://www.chameleon.io/blog/effective-product-tour-metrics)
- Opinion and vendor explanations for skipping: tours appear before the user has a question, and users dismiss overlays out of habit — [Worknet](https://www.worknet.ai/blog/why-do-users-skip-product-tours); [Product Fruits](https://productfruits.com/blog/product-tours-need-to-evolve)

**Empty states**
- NN/g: empty states communicate system status, increase learnability and give direct pathways to key tasks. They are very common during onboarding and initial use of complex apps. Totally blank states confuse users about whether the system is working, and a misleading "no items" message shown while the system is still processing or loading is worse — [NN/g, Empty states in complex applications](https://www.nngroup.com/articles/empty-state-interface-design/); [NN/g video](https://www.nngroup.com/videos/empty-states-in-application-design-guidelines/)
- Design systems agree. Empty-state text should give an instruction, advice or a call to action ([Dynatrace](https://barista.dynatrace.com/patterns/empty-states)). Empty states should not be used to communicate errors ([Unity](https://www.foundations.unity.com/patterns/empty-states)). Relatable, encouraging content improves the experience ([SAP Fiori](https://www.sap.com/design-system/fiori-design-web/v1-136/foundations/best-practices/global-patterns/designing-for-empty-states)).

**Personalization at signup**
- Canva asks for the user's primary use case (plus grade level for education users). Its growth team added a goals survey email right after signup and later an in-product interstitial, and reportedly improved activation on one product area by about 10%. This comes from a secondhand case write-up — [Appcues, personalizing onboarding](https://appcues.com/blog/personalizing-user-onboarding); [Appcues 10 best onboarding experiences](https://www.appcues.com/blog/the-10-best-user-onboarding-experiences)
- Notion asks whether the user is there for work, personal use or school, plus their role, and shows a live UI preview that updates as they answer. Its activation event is a structured workspace page that matches the stated intent — [Supademo Notion onboarding](https://supademo.com/content/plg-onboarding-gallery/notion)
- Survey guidance: if fewer than 70% complete it, it is too long. If the answers don't visibly change the next screen, it is a tax on the user — [Userpilot welcome survey](https://userpilot.com/blog/welcome-survey/); [Donux](https://donux.com/blog/saas-onboarding-personalization-guide). Donux's claim that role-based personalization lifts 7-day retention by 35% has no source and is **unverified**.

### Inferences
- TripTale's activation milestone should be the first generated content idea from the user's own media (or "first idea saved"), not "trip created". Signup → idea is a long path with an unavoidable multi-minute AI wait, so TTV is structurally at risk. The design should split it into a fast checkpoint ("media imported, analysis started") and an end checkpoint ("first idea").
- Use a persistent 3–4 step checklist (Create trip → Add media → Analysis done → Generate first idea) on the dashboard empty state, rather than a modal tour. Contextual tooltips should appear only at the point of need.
- Ask one or two signup questions (creator type or platforms such as Instagram Reels, TikTok or YouTube, plus goal) only if the answers change idea formats or defaults the user can see.
- Sample data: offer a "demo trip" with pre-analyzed media and ideas so users can explore results during the analysis wait. Label it clearly and make it removable.
- Every list screen (trips, library, ideas, trends) needs three different states: never had data (educate + CTA), processing (status, not "no items"), and filtered-to-zero (clear filters).

### Gaps
- I found no rigorous, non-vendor A/B evidence on sample/demo data versus blank start for activation. Vendor case studies exist but were not retrieved.
- I could not fetch the full NN/g empty-state article for its exact three guidelines.
- I found no primary Canva or Notion data on how much their welcome surveys lift activation.

## 2. Handling long processing waits (minutes of AI analysis) and perceived wait time

### Takeaway
For operations over about 10 seconds, show a percent-done or step-based indicator and let the user leave. Visible work ("operational transparency") increases perceived value. Progress-bar behavior measurably changes perceived duration. For multi-minute waits, stream partial results, allow navigation away, and notify (in-app and email) when done.

### Cited Findings
- NN/g response-time limits: 0.1 s feels instantaneous, 1 s keeps the flow of thought, and 10 s is the limit of attention. Operations longer than 10 s need a percent-done indicator and a clearly signposted way to interrupt — [NN/g response-time topic](https://www.nngroup.com/topic/response-time/); [NN/g video, 3 response time limits](https://www.nngroup.com/videos/3-response-time-limits-interaction-design/)
- Jakob Nielsen (UX Tigers) refines this. Show nothing for about the first second, use a spinner or skeleton from 1 to 10 s, and use a percent-done bar with a time estimate from 10 s to 1 min and beyond — [UX Tigers, progress indicators](https://www.uxtigers.com/post/progress-indicators). A critique argues the thresholds are a synthesis (Miller 1968; Card et al. 1983) and should be treated as cognitive transitions, not hard budgets — [feelsfast](https://feelsfast.vercel.app/concepts/canonical-thresholds)
- Labor illusion (Buell & Norton, *Management Science* 2011, 5 experiments with travel and dating sites): when a site shows the work being done, people can prefer it to an instant result even when the results are identical. Perceived effort creates reciprocity, which raises valuation — [INFORMS](https://pubsonline.informs.org/doi/fpi/10.1287/mnsc.1110.1376); [RePEc](https://ideas.repec.org/a/inm/ormnsc/v57y2011i9p1564-1579.html). The 2017 follow-up in food service found transparency also raised perceived service quality — same RePEc record listing.
- Harrison et al., "Rethinking the Progress Bar" (UIST 2007), classified progress behaviors that perceptually speed up or slow down a process. "Faster Progress Bars" (CHI 2010) quantified gains over solid bars and reported that backwards-moving ribbing feels faster. A 2022 Bayesian replication found constant and speeding-up bars are perceived as faster and that the final segment matters most for time perception — [FIGLab, Faster progress bars](https://www.figlab.com/research/2010/faster-progress-bars); [Wang et al., arXiv 2211.13909](https://web3.arxiv.org/abs/2211.13909); [Oxford Internet Institute summary](https://www.oii.ox.ac.uk/progress-bar-blues-2/)
- SAP Fiori: if a process takes more than 10 s, show a more detailed progress animation, such as placeholder content — [SAP Fiori timing](https://www.sap.com/design-system/fiori-design-web/v1-154/foundations/interaction/timing)
- NN/g warns against showing "no items" while the system is still processing (see Q1) — [NN/g](https://www.nngroup.com/articles/empty-state-interface-design/)

### Inferences
- Replace a single spinner with a stepped pipeline view: "Uploading 34/120 → Analyzing scenes (n/120) → Detecting highlights → Drafting ideas". This works as a per-item percent-done indicator and also uses the labor illusion (e.g., "Found 12 sunsets, 4 food moments").
- Progressive reveal: show thumbnails and per-item tags as each item finishes, and unlock "Generate ideas from analyzed media so far" once a threshold is reached (for example ≥10 items), rather than gating on 100%.
- Make the wait non-blocking. Add a global background-jobs indicator in the app shell, a toast or notification when done, and an optional "email me when ready" (default on for first-run). Let users fill the wait with productive setup such as trip details, tone and target platforms, or the demo trip.
- Avoid a misleading ETA. Prefer step plus count, and add a time estimate only once throughput is known. Keep motion steady or slightly accelerating toward the end, and never move backwards.

### Gaps
- I found no SaaS-specific benchmark on how notifications or emails sent when a long job finishes affect return rates.
- I could not access full texts of the Harrison papers, so their exact percentage gains are not reported here.

## 3. Permission and OAuth flows (Google sign-in, Google Photos access)

### Takeaway
Google's own guidance is to request minimal scopes at sign-in, ask for extra scopes incrementally at the moment of intent with context, and handle partial grants. The Google Photos Picker API needs only a narrow read-only picker scope. Evidence that "pre-permission priming" increases opt-in is mostly anecdotal or vendor-sourced, and it mainly helps by reducing surprise.

### Cited Findings
- Google OAuth best practices: request scopes incrementally, only when the feature is needed, and not all at sign-in. Give context and justification before asking. Prompt only after the user has signalled intent to use the feature. Avoid multiple scopes at sign-in unless they are core. Use `include_granted_scopes=true`. Request the smallest scope set — [Google OAuth best practices](https://developers.google.com/identity/protocols/oauth2/resources/best-practices); [Granular permissions](https://developers.google.com/identity/protocols/oauth2/resources/granular-permissions); [Incremental auth](https://developers.google.com/identity/sign-in/web/incremental-auth)
- Since granular consent, users can approve some scopes and deny others. Apps must check which scopes were granted and disable only the dependent features — [Google granular permissions](https://developers.google.com/identity/protocols/oauth2/resources/granular-permissions); [Google Developers Blog 2021](https://developers.googleblog.com/2021/10/granular-google-account-update.html)
- Google Photos Picker API: sessions require only `photospicker.mediaitems.readonly`. Creating a session returns a `pickerUri`, which the app opens or shows as a link or QR code. The app then polls the session until `mediaItemsSet` is true. Sessions expire — [Picker sessions guide](https://developers.google.com/photos/picker/guides/sessions); [sessions REST](https://developers.google.com/photos/picker/reference/rest/v1/sessions)
- Library API changes took effect on March 31, 2025. The broad photoslibrary read scope was removed, and apps needing user selection from the whole library must use the Picker API — [Google Photos API updates](https://developers.google.cn/photos/support/updates?hl=en)
- Priming evidence: Cluster's photo-access acceptance rose from 67% to 89% when the system prompt appeared only after the user tapped "Choose Photos" (an uncontrolled before/after case) — [TechCrunch, The right way to ask users for iOS permissions](https://techcrunch.com/?p=983056). **[vendor data]** Vendors claim 2–3× opt-in with priming — [Plotline](https://www.plotline.so/blog/how-to-improve-push-notification-opt-in-rates). A 950-participant MTurk study of iOS ATT prompts found a priming page appeared to *reduce* authorization — [Pomona tech report](https://ebac2018.sites.pomona.edu/docs/ETAA21-ATT-techreport.pdf). Adjust: the pre-prompt must not act as a consent prompt itself — [Adjust](https://adjust.com/blog/opt-in-design-for-apple-app-tracking-transparency-att-ios14/)

### Inferences
- Sign in with basic Google profile scopes only. Request the Photos picker scope when the user clicks "Import from Google Photos" inside a trip, after one line of explanation ("You choose specific photos — TripTale never sees the rest of your library"). The least-privilege picker model is itself a trust message worth stating.
- Always offer a local "Upload files" option side by side, so users who decline OAuth are not blocked.
- The picker opens in a Google-hosted window or tab. Show a waiting state ("Finish selecting in Google Photos… we'll pick up automatically"), plus a cancel or retry control and a handled expired-session state. Add a QR code for selecting on a phone, since many travel photos live on mobile.
- If scope is denied, show an inline recoverable state that explains what's disabled, with a re-request button. Don't use a dead-end error.

### Gaps
- I found no published drop-off rates for Google OAuth consent screens or for the Photos Picker specifically.
- I found no controlled web-app study on priming before OAuth consent. The existing evidence is mobile, mostly anecdotal, and mixed.

## 4. Dashboard design: what to show, density, scanning patterns, cards vs tables, next best action

### Takeaway
A good dashboard fits the most important, actionable information on one screen. It ranks elements by importance through size and position, uses restrained color, and is structured with clear headings so users scan efficiently ("layer-cake"), not haphazardly (F-pattern). Metrics should drive action. Vanity counts belong in secondary positions.

### Cited Findings
- Stephen Few: the fundamental challenge is displaying the required information on a single screen, readable at a glance. Because short-term memory is limited, avoid scrolling or switching screens. Make the most important elements largest and most prominent. Use restrained color, mostly grays with a few accents, since too much color is a common problem. Use compact encodings such as bullet graphs (a bar, a target marker and qualitative bands) — [Few, "Why most dashboards fail" (PDF)](https://blogs.ischool.berkeley.edu/i247s13/files/2013/02/WhyMostDashboardsFail.pdf); [UXmatters review of *Information Dashboard Design*](https://www.uxmatters.com/mt/archives/2007/04/book-review-information-dashboard-design.php); [Esri dashboard guidance](https://gis.mrcc.purdue.edu/arcgis/help/en/dashboards/10.9.1/reference/author-effective-dashboards.htm); [insightsoftware](https://www.insightsoftware.com/simba/blog/the-dos-and-donts-of-dashboard-design/)
- NN/g F-pattern (found 2006, re-confirmed in later eyetracking on desktop and mobile): users read across the top, then scan down the left, and miss large chunks of content. The remedy is strong structure. The "layer-cake" pattern, with fixations on headings and subheadings, is the most effective way to scan — [NN/g F-shaped pattern](https://www.nngroup.com/articles/F-shaped-pattern-reading-web-content/); [NN/g text scanning patterns](https://www.nngroup.com/articles/text-scanning-patterns-eyetracking/); [Smashing Magazine 2024](https://smashingmagazine.com/2024/04/f-shape-pattern-how-users-read)
- **[vendor data]** Userpilot distinguishes vanity metrics (raw totals that only grow) from actionable metrics that are tied to decisions — [Userpilot vanity metrics](https://userpilot.com/blog/vanity-metrics/)

### Inferences
- TripTale dashboard hierarchy, top-left first:
  1. A "Next best action" hero that changes with state: finish import, view analysis, generate ideas, review drafts, or a trend that matches your media.
  2. In-progress jobs with live status.
  3. Recent ideas as visual cards, since content is media-first.
  4. Trips as a compact list or grid.
  5. Activity feed in a narrow secondary column or collapsed.
- KPIs should be few (3–4) and actionable, for example "Ideas ready to review", "Media analyzed this week" or "Ideas published or scheduled". Add trend deltas or sparklines and put them in a row under the hero. Avoid raw lifetime totals as primary KPIs. For new users, replace KPIs with the onboarding checklist, because zeros are meaningless.
- Cards suit visual, heterogeneous objects (ideas, trips with cover images). Tables or dense lists suit homogeneous items users compare and sort (media library metadata, trend admin, activity). The trends admin page should be tabular with sorting and filters.
- Use clear section headings with "View all" links to support layer-cake scanning. Keep color mostly neutral with one accent for status and CTAs, and fit the critical content above the fold on a typical laptop viewport (about 1440×900).
- Recency: sort recent ideas and activity by last-modified time and use relative timestamps ("2h ago"). Cap each module at about 4–6 items.

### Gaps
- No search results gave quantitative evidence (A/B or eyetracking) comparing cards with tables specifically in SaaS dashboards. This guidance is convention and expert opinion.
- I found no primary research on "next best action" modules in productivity SaaS. The pattern recommendation is an inference.
- The NN/g dashboard-specific articles (for example on dashboard information density) were not retrieved.

## 5. Benchmarks and metrics to track (onboarding completion, D1/D7 retention, activation)

### Takeaway
Reasonable targets for a product-led creator SaaS: activation of about 30–40% (SaaS median about 30%), onboarding checklist completion of about 60% with 3–4 steps (vendor data), and tour completion of only about 20–35%. Short-window return-rate benchmarks are highly skewed: Amplitude's cross-industry medians are below 1% while the top 10% reach about 10%. Track a funnel from signup to first idea, plus TTV and early retention cohorts.

### Cited Findings
- Activation: Lenny says SaaS averages 36% (median 30%), and all products average 34% (median 25%) — [Lenny's Newsletter](https://www.lennysnewsletter.com/p/what-is-a-good-activation-rate). **[vendor data]** Userpilot B2B: 37.5% average and 37% median, with TTV of about 1.1–1.5 days — [Userpilot](https://userpilot.com/saas-product-metrics/)
- **[vendor data]** Amplitude cross-industry return rates by day, labeled "activation" and measured as the share of new users returning on day N: medians about 0.70% (D1), 0.45% (D7) and 0.64% (D14), and top 10% about 10.8%, 9.5% and 9.2%. Month-1 retention has a median of 5.57%, a top quartile of 13.02% and a top decile of 25.08% — [Amplitude Benchmarks](https://amplitude.com/benchmarks). Mid-size B2B SaaS: 47% activation and 38% retention, window unspecified — [Amplitude mid-size B2B](https://amplitude.com/benchmarks/technology-b2b-saas/mid-size). Note: these medians look very low because they include every acquired user across all products. They are not comparable with Lenny's or Userpilot's definitions.
- Bounded (day-N exact) and unbounded (on or after day N) retention give different numbers, so state the definition when you compare — [Permutable Analytics on Medium](https://medium.com/p/d500a77eae04)
- **[vendor data]** Onboarding and checklist completion: Appcues reports 58% typical and 82% for top performers, and checklists of 3.7 steps at 62% completion. Userpilot reports a 10.1% median checklist completion under a different definition — [Appcues](https://www.appcues.com/blog/product-adoption-benchmarks); [Userpilot](https://userpilot.com/blog/?p=197841)
- **[vendor data]** Tour completion: UserGuiding reports a 19.5% median, Chameleon 33.5% in 2024, and Intercom a median of about 34% for 5-step tours — [UserGuiding](https://userguiding.com/blog/onboarding-statistics/); [Chameleon](https://www.chameleon.io/blog/effective-product-tour-metrics); [Appcues onboarding statistics summary](https://www.appcues.com/blog/onboarding-statistics)
- Survey completion threshold: below 70% means the survey is too long — [Userpilot welcome survey](https://userpilot.com/blog/welcome-survey/)

### Inferences
- Suggested TripTale event funnel: signup → trip created → media import started (picker opened or upload started) → OAuth granted or upload done → analysis complete → first idea generated (**activation**) → first idea saved, edited or exported (**engaged**) → returns within 7 days with a new trip or more ideas (**retained**).
- Key metrics:
  - Activation rate (first idea within 24 h and within 7 days).
  - Median TTV from signup to first idea, with a target under 15 minutes including analysis.
  - Drop-off at the OAuth consent step and the picker-abandonment rate.
  - Analysis wait time (p50 and p90) and the share of users who leave during analysis and return after notification.
  - Checklist completion and survey completion.
  - D1, D7 and D30 retention by acquisition cohort, using one stated retention definition.
  - Ideas per active user per week.
- When reporting KPIs on the user-facing dashboard, show user-value metrics (ideas ready, media analyzed), not these internal growth metrics.

### Gaps
- I found no benchmark specific to creator tools or AI content-generation SaaS for activation, TTV or D7 retention.
- I did not retrieve Mixpanel's benchmark report or Pendo's onboarding benchmarks, which were blocked or absent from results. I found no SaaS-specific D30 benchmark from a non-vendor source.
- I could not resolve the ambiguous wording of Amplitude's "35% day-1 activation" for B2B SaaS without a full fetch.
