# TripTale QA report

Full test pass of the `claude/ui-redesign` branch (redesign plus the P0–P2 UX work), January 2027. All checks ran locally against PostgreSQL 16 + Redis with the **mock AI provider**; no real Gemini, Google Photos or Apify calls were made.

## Summary

| Area | Result |
|---|---|
| Typecheck and production builds (server + client) | Pass |
| Server test suite | **215 / 215** (was 206; 9 new tests) |
| Server line coverage | **77.7%** (was 67.0%); media processing 0% → 100%, media routes 25% → 90% |
| New-user journey in the browser, real files | **35 / 35** |
| Error handling (500, 429, offline, API down) | **8 / 8** after fixes |
| Phones (iPhone 13, Pixel 7, touch) + reduced motion | **28 / 28** |
| Trend admin + Trends page | **17 / 17** after fixes |
| Keyboard only (existing suite + new features) | All pass |
| Earlier P0 / P1 / P2 suites | 19 / 25 / 25, all pass |
| Accessibility (axe-core, WCAG 2.2 AA + best practice), 16 routes and views at 320, 390, 1440 px | 0 violations after fixes |
| Horizontal overflow at 320 px | None |
| Performance (built client, 390 px, 4× CPU slowdown, ~1.6 Mbps) | LCP 1.2–2.6 s, CLS ≤ 0.008 |

**Thirteen bugs were found and fixed** (below). Nothing found is left open, apart from the recommendations at the end.

The complete browser batch was run three times. The last two runs were fully green. The first had three failures that didn't reproduce when rerun on their own or in the next full batch. One of them, the duplicate count, led to bug 13 (a real race).

## What was tested

### Automated server tests (Vitest)
- Existing suite (auth, trips, media search, strategist, trends, scout S1–S4, P0–P2 endpoints).
- **New `pipeline.test.ts`**: real files made with ffmpeg go through upload → processing (sharp/ffmpeg) → analysis → search → strategist → streaming → delete:
  - a portrait photo keeps its orientation, a PNG and a 6-second video with scene changes are processed;
  - a byte-identical copy is marked as a duplicate, including when both copies are processed at the same time;
  - a corrupt "jpg" fails with an error message and can be retried;
  - an unsupported `.txt` upload is refused before anything is stored;
  - video previews answer HTTP Range requests (206), so seeking works;
  - another user gets 404 on thumbnails;
  - deleting a trip removes its files from storage.
- **New `security.test.ts`**:
  - every new write endpoint rejects requests without the CSRF header;
  - one user can't change another's ideas, clips, dates, dismissals or jobs;
  - admin routes stay admin-only;
  - bad input on new endpoints gets a 400, including a date string shaped like an SQL injection;
  - script text is stored verbatim and returned only as JSON (React escapes it when rendering).

### Browser tests (Playwright, Chromium)
- **New-user journey:**
  - Sign-up, then the trip form, including its validation (empty name; end date before start date).
  - Upload of 5 real files. The app's background workers process them: 3 analyzed, 1 failed, 1 duplicate.
  - Progress, findings and the failed item shown on the trip; the media grid and the media viewer.
  - A strategist run and its "ideas ready" announcement.
  - On the idea: hook edit labelled "Edited by you", preview playback, clip trim, clip download (HTTP 200 with a real file), caption copied to the clipboard.
  - Then: planned by date on the calendar, marked as posted, library search and URL filters, the activation checklist disappearing.
  - Account deletion with typed confirmation.
  - Signed-out deep link → login → back to the deep link; unknown routes; a missing idea.
  - The run checks for console errors and for unexpected failed API calls.
- **Error handling:**
  - a server 500 (plain message, internal text hidden, "Try again" recovers);
  - a 429 on an action; offline; a validation error;
  - the API process stopped.
- **Phones** (iPhone 13 and Pixel 7 profiles with touch):
  - tab bar and More drawer;
  - editing and Undo by tap;
  - tap-to-play preview;
  - selection bar and notifications sitting above the tab bar;
  - no sideways scroll;
  - reduced motion (no autoplay, entrance animations off).
- **Admin and Trends:**
  - field-level validation;
  - a verified trend can't be published without a source, and publishing stamps the check date;
  - the trend table;
  - user-side evidence panel and fit check;
  - suggestion with an https check, then reject and Undo;
  - radar and scout tabs;
  - archive with Undo;
  - non-admins kept out of the page and the API.
- **Keyboard:**
  - skip link and palette; menus; dialog focus trap; tabs;
  - dismiss menu by arrow keys and Undo from a toast;
  - board "Move to…" and typing a date;
  - library selection by Space, cleared with Escape;
  - settings reachable by Tab.
- **Production build:**
  - the compiled server starts only with its secrets set, and refuses developer login in production;
  - the built client is served and measured for load performance.

## Bugs found and fixed

| # | Bug | Fix |
|---|---|---|
| 1 | A failed action (save, favorite, move) showed nothing: the error became an uncaught promise rejection | App-wide safety net: any unhandled API error in an action shows a plain-language toast |
| 2 | With the API down, opening the app looked like being signed out and landed on the marketing page | Signed-in routes show a "Can't reach TripTale right now" screen with Try again |
| 3 | The dev proxy's plain-text 500 was reported as a generic server error | A 5xx without the API's JSON body is treated as "temporarily unavailable" |
| 4 | Validation errors said only "Some of that input wasn't accepted" (a P0 regression) | Messages name the field and the problem, e.g. "Description needs at least 10 characters." |
| 5 | The admin trend editor labelled the description "What is the format?" while errors said "Description" | Label renamed to "Description", with the old text as its hint |
| 6 | **Undo after rejecting a user suggestion failed** (server refused the status change back to "suggested") | The update endpoint accepts "suggested"; integration test added |
| 7 | Trip progress said "1 duplicates" | Correct singular/plural |
| 8 | Trip progress said "All caught up · every item processed" with failed items | "Done, with some problems" plus a count; the header badge shows "N failed" instead of "Up to date" |
| 9 | A finished strategist run showed two "ideas ready" toasts | Only the app-wide announcement remains |
| 10 | The calendar's sideways-scrolling area on phones couldn't be reached by keyboard when a week was empty (axe: serious) | Scroll areas for the calendar and board are focusable, labelled regions |
| 11 | Landing page layout shift 0.103 (over the 0.1 "good" limit) from the headline reflowing when web fonts arrived | Fonts use `display=optional` → CLS 0 |
| 12 | One 660 KB JavaScript bundle (build warning); Ideas LCP 2.67 s | Route-level code splitting (main bundle 361 KB, warning gone) and high-priority loading for the first two idea images |
| 13 | **Duplicate detection race:** two identical files processed at the same time were both kept (the hash was only saved at the end of processing) | The hash is claimed right after it's computed, under a per-(trip, hash) database lock; a test that processes both copies concurrently fails before the fix and passes after |

## Performance (built client)

390 px viewport, 4× CPU slowdown, 150 ms latency, ~1.6 Mbps. Median of runs after the fixes:

| Page | LCP | CLS | First paint |
|---|---|---|---|
| Landing | 1.2 s | 0 | 1.2 s |
| Dashboard | 2.1 s | 0 | 1.0 s |
| Ideas | 2.5–2.6 s | 0.001 | 1.0 s |
| Library | 1.7 s | 0.003 | 1.1 s |
| Strategist | 2.2–2.3 s | 0.008 | 1.0 s |

Ideas sits at the 2.5 s line under this harsh profile. The remaining time is a chain of sequential requests (sign-in check → page code → idea list → first image). Prefetching the page's code and data while the sign-in check runs would remove most of it.

## Not tested, and recommendations

- **Only Chromium.** Firefox and Safari/WebKit aren't installed in this environment; run the same scripts there before release. Safari is the likely source of surprises: video Range requests, `display=optional` fonts, and `Notification` permissions.
- **No real external services:**
  - Gemini: real analysis quality and cost estimates aren't tested.
  - Google Photos Picker: OAuth, the picker session, expiry handling and the QR hand-off on a real phone.
  - Apify scout: covered only by mocked HTTP in the server tests.
- **Security headers for the web page.** The API sends `nosniff` and `Referrer-Policy`, but the repository has no config for whatever will serve the client HTML. Add a Content-Security-Policy, `frame-ancestors 'none'` and HSTS there.
- **Lower-coverage areas:**
  - `tripRoutes.ts` (51%), mostly the Google Photos picker routes;
  - `ObjectStorage.ts` (54%), the S3 driver, which is only used in production;
  - `GeminiProvider.ts` (21%).
- **Turn the browser scripts into a maintained suite.** They currently rely on the local dev seed data and live outside the repository. A Playwright project with its own seeding, run in CI, would keep these checks alive.
