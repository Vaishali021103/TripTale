# Official Meta/Instagram APIs and Data Programs for Trending Reel Signals (as of Dec 2026)

> Method note: This session could not fetch developers.facebook.com directly (the network blocked the host). The findings below come from web-search result extracts of Meta's own doc pages (URLs cited) plus secondary write-ups. Treat exact field names and numbers as "per Meta docs via search extract" and re-check them on the live docs before building. Where sources conflict, both are noted.

## 1. Instagram Graph API (Facebook Login and Instagram Login): what can signal trends?

### Takeaway
The only official ways to see other accounts' content are **Hashtag Search** (capped at 30 unique hashtags per rolling 7 days per account) and **Business Discovery** (public Business/Creator profiles by username, including Reels `view_count`). Both work **only with Facebook Login** and need App Review. The one officially "trending" signal Meta exposes is the new **Audio API (`GET /ig_audio`)**, which returns trending music and original sounds when you give no search query (Facebook Login only, mid-2026). **No official endpoint exposes a user's home feed, Explore, Reels tab, watch history, or following list.** "Trending in *my* feed" is not available from any official Instagram API.

### Cited Findings

**Account and login prerequisites**
- The Instagram Platform APIs serve professional accounts (Business/Creator) only. The Instagram API with Facebook Login "cannot access consumer accounts (i.e., non-Business or non-Creator Instagram accounts)" — [Meta Business Discovery / Facebook Login docs](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/business-discovery)
- The overview describes the API's purpose as letting apps publish images, videos, Reels and carousels on behalf of professional accounts, plus insights, comments, messaging and discovery. It does not describe consumption of a user's feed — [Instagram Platform Overview](https://developers.facebook.com/documentation/instagram-platform/overview)
- Meta's overview table lists Hashtag Search as **not supported** with Instagram Login. It is supported only with Facebook Login (and "Unified Login") — [Instagram Platform Overview](https://developers.facebook.com/documentation/instagram-platform/overview.md); [Hashtag Search](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/hashtag-search)
- Business Discovery is documented under "Instagram API with Facebook Login". The search extracts did not show a clear Instagram-Login row for it, so treat it as Facebook Login only — [Business Discovery](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery)

**Hashtag Search (`ig_hashtag_search`, `/{hashtag-id}/top_media`, `/{hashtag-id}/recent_media`)**
- Requires App Review approval for the **Instagram Public Content Access** feature and the `instagram_basic` permission — [Meta Hashtag Search](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search)
- Limit: at most **30 unique hashtags per Business/Creator account in a rolling 7-day period**. Calls to `top_media` and `recent_media` count as querying the hashtag even if you already have its ID — [Meta Hashtag Search](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/hashtag-search); [IG Hashtag Top Media](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-hashtag/top-media). Ayrshare (third party) says repeat queries of the same tag within the window don't count again — [Ayrshare](https://ayrshare.com/docs/apis/hashtags/search-hashtags). This is consistent with "unique" hashtags.
- You **cannot request `username`** on returned media, and you cannot comment on hashtagged media found through the API — [Meta Hashtag Search](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search)
- Responses are paginated, max 50 per page — [Meta Hashtag Search via search extract](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/hashtag-search.md)
- **Announced change: from February 16, 2027**, `top_media` moves to a newer search algorithm, returns up to 200 results per query, and **includes Reels** along with photos and carousels. This implies Reels coverage in `top_media` is limited or absent before then — [IG Hashtag Top Media](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-hashtag/top-media); [Releasebot summary of Meta changelog, Dec 2026](https://releasebot.io/updates/meta/instagram-platform)
- Hashtag Search and Business Discovery reportedly fall under Platform rate limits rather than BUC limits (secondary source) — [adaptlypost](https://adaptlypost.com/blog/instagram-api-rate-limit-4800-impressions)

**Business Discovery (`/{ig-user-id}?fields=business_discovery.username(X){...}`)**
- Returns public profile data and media for **other Business/Creator accounts by username**. Example: `business_discovery.username(bluebottle){media{comments_count,like_count,view_count}}` — [Meta Business Discovery](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/business-discovery)
- `view_count` on IG Media is **only available through Business Discovery, for Reels**, and includes paid and organic views — [IG Media reference](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media)
- Conflict on crossposted video: one changelog entry says `view_count` returns combined IG+FB views for crossposted video. A later entry says it reflects only Instagram views — [Instagram Platform changelog](https://developers.facebook.com/documentation/instagram-platform/changelog.md)
- Data about **age-gated** professional accounts is not returned. Personal (consumer) accounts are not reachable — [Business Discovery](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery)
- Rate limits conflict: one source puts Business Discovery under Platform limits. bundle.social (Aug 2026) cites "Calls within one hour = 200 * Number of Users" — [adaptlypost](https://adaptlypost.com/blog/instagram-api-rate-limit-4800-impressions); [bundle.social](https://bundle.social/blog/instagram-api-rate-limits)

**Audio / music: the one official "trending" endpoint**
- **Instagram Audio API**: `GET /ig_audio?audio_type={music|original_sound}&user_id=...` searches audio and **returns trending audio by default when no search query is given**. `GET /{ig_audio_id}` returns metadata for one track. The audio ID can be attached to a new Reel through `audio_configuration` (with separate volume settings, 1–100) when creating a `REELS` container — [Meta Instagram Audio API](https://developers.secure.facebook.com/documentation/instagram-platform/content-publishing/audio-api); [Instagram Platform changelog](https://developers.facebook.com/documentation/instagram-platform/changelog/)
- Available **only with Instagram API with Facebook Login**, not Instagram Login — [Meta Audio API](https://developers.secure.facebook.com/documentation/instagram-platform/content-publishing/audio-api). A secondary source says it needs a professional account linked to a Page plus `instagram_basic` and `instagram_content_publish`, and that audio download URLs are temporary (about 1.5 days) — [search extract summarizing third-party notes](https://www.socialcrawl.dev/platforms/instagram/music-trending) (unverified)
- The changelog also added a `media_audio_type` field on IG Media that returns `MUSIC` or `ORIGINAL_SOUND` for Reels — [Instagram Platform changelog](https://developers.facebook.com/documentation/instagram-platform/changelog/)
- Launch date is uncertain: a GitHub issue cites a changelog entry dated 2026-06-01. A blog describes a May 2026 update — [genfeed.ai issue #11247](https://github.com/genfeedai/genfeed.ai/issues/11247); [noobclaw blog](https://noobclaw.com/blog/schedule-reels-trending-audio-api-2026/)
- Some vendors say licensed music is stripped when Reels are auto-published. This conflicts with Meta's docs and is unverified — [postoria](https://postoria.io/blog/trending-audio-scheduled-posts)

**Own-account Insights (the creator's own performance)**
- `GET /{ig-media-id}/insights` with metrics such as `views`, `reach`, `saved`, `shares`, `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time` (in development), and **`reels_skip_rate`** (share of views skipped in the first 3 seconds; estimated, in development; announced Dec 2025). Crossposted Reels also expose `crossposted_views` and `facebook_views`. Insights are unavailable for album media — [Instagram Media Insights](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights); [Meta dev blog, Dec 3 2025](https://developers.facebook.com/blog/post/2025/12/03/instragram-api-updates/)
- In v22.0 (Jan 21, 2025), `views` replaced `impressions` and `plays`. Those metrics and `clips_replays_count` / `ig_reels_aggregated_all_plays_count` were deprecated for all versions from April 21, 2025 — [Instagram Platform changelog](https://developers.facebook.com/docs/instagram-platform/changelog); [adaptlypost](https://adaptlypost.com/blog/instagram-impressions-vs-views)
- The Dec 2026 changelog summary lists four new Account Insights metrics and two new Media Insights metrics (including "viewers") — [Releasebot](https://releasebot.io/updates/meta/instagram-platform)
- An April 2026 Meta API post covers partnerships metrics, collaboration and engagement updates — [Meta dev blog, Apr 22 2026](https://developers.facebook.com/blog/post/2026/04/22/instagram-api-updates-for-partnerships-metrics-collaboration-and-engagement/)
- Account-level insights such as follower demographics come from `/{ig-user-id}/insights` — [Instagram Account Insights](https://developers.facebook.com/docs/instagram-platform/api-reference/instagram-user/insights)

**Feed, Explore, Reels tab, following list**
- No official endpoint was found for a user's home feed, Explore, Reels tab, watch or like history, or the accounts a user follows. Projects offering these rely on scraping or private APIs — [search across Instagram Platform reference & changelog](https://developers.facebook.com/documentation/instagram-platform/changelog); [instagram-user-feed (scraper)](https://github.com/Afonin/instagram-user-feed)

### Inferences
- An app can build a proxy for "trends in my niche" only indirectly: (a) the user picks up to roughly 30 niche hashtags per week → `top_media`/`recent_media`; (b) the user picks creators they watch (by username) → Business Discovery for Reels `view_count`, `like_count`, `comments_count`, captions and timestamps, computing outliers such as views relative to that creator's median; (c) `GET /ig_audio` for trending sounds. None of these reflect the user's actual algorithmic feed.
- Business Discovery is the strongest signal for "what's working for accounts I follow", but the user must type or choose usernames, since the following list is not exposed.
- Every trend-discovery feature requires the user to have a Business/Creator account and the app to use Facebook Login (a connected Page). That matters for part-time creators who may still be on personal accounts.
- Hashtag `top_media` becomes much more useful for Reels after Feb 16, 2027.

### Gaps
- Could not read the live docs to confirm the full Business Discovery media field list (e.g., whether `media_url`, `media_product_type`, `media_audio_type` and `thumbnail_url` are returnable there).
- Could not confirm whether `/ig_audio` trending results are global or per-country/per-user, how fresh they are, or what rate limits apply.
- Exact current Business Discovery rate limit: sources conflict.

## 2. Basic Display API deprecation and its replacement

### Takeaway
Basic Display API (the only consumer/personal-account API) shut down on **December 4, 2024**. Meta said there would no longer be any Instagram API for consumer apps. The replacements are the Instagram API with Instagram Login or with Facebook Login, both for professional accounts only.

### Cited Findings
- Meta's Sep 4, 2024 post: "Starting on December 4th, 2024, Instagram Basic Display API will no longer be available… there will no longer be a set of Instagram APIs for consumer developer apps." It recommends migrating to the Instagram API with Instagram Login (no Facebook Page needed) or with Facebook Login — [Meta dev blog, Sep 4 2024](https://developers.facebook.com/blog/post/2024/09/04/update-on-instagram-basic-display-api)
- Auth0 and Strapi updated their Instagram connectors because of this. Strapi calls the replacement "Instagram Business Login" — [Auth0](https://auth0.com/docs/troubleshoot/product-lifecycle/past-migrations/instagram-connection-deprecation); [Strapi](https://docs.strapi.io/cms/configurations/users-and-permissions-providers/instagram.md)

### Inferences
- TripTale cannot read a personal account's own posts through any official API. Users would have to switch to a free Creator account. Otherwise TripTale must work only from on-device photos.

### Gaps
- None material.

## 3. Instagram Messaging API: users sharing Reels to a business account by DM

### Takeaway
If a user DMs a Reel to a TripTale-owned Instagram business account, the messaging webhook delivers an **`ig_reel`** attachment. Per Meta's changelog, it carries the reel's title, URL and `reel_video_id`. Post shares are moving from `share` to **`ig_post`**. This is an official, user-initiated way to collect Reels the user sees in their feed. It requires `instagram_business_manage_messages` (Advanced Access via App Review) and obeys a 24-hour reply window.

### Cited Findings
- Reels shared in DMs arrive as attachment type `ig_reel` with title, URL and a `reel_video_id`. Post shares carry an `id` for the shared post — [Instagram Messaging changelog](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/changelog/); [Instagram Messaging Webhooks](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/webhooks)
- Meta is adding a new `ig_post` attachment for post shares (from **Nov 3, 2025**), replacing the legacy `share` type. Sources differ on the cutoff: "supported until Feb 1, 2026" vs. "deprecated after Feb 2026". The rollout is gradual — [Instagram Post Shares: New Attachment Type](https://developers.facebook.com/docs/instagram-platform/webhooks/new); [Webhook examples](https://developers.facebook.com/documentation/instagram-platform/webhooks/examples)
- Developers report some Reel shares arriving as `is_unsupported: true` (unresolved community thread) — [Meta dev community](https://developers.facebook.com/community/threads/251833023990842/)
- Permissions (Instagram Login): `instagram_business_basic` + `instagram_business_manage_messages`. The Human Agent feature is a separate optional request. Apps serving other businesses also need `business_management` — [Instagram Login Messaging API](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api); [App Review: apps for other businesses](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/app-review/apps-for-other-businesses)
- Standard messaging window: **24 hours** after the user's last message. The `human_agent` tag extends manual replies to 7 days, only for genuine human-agent escalation — [Instagram Messaging overview](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/overview)
- Messaging apps must offer an escalation path to a human agent — [Messenger/IG Messaging Policy Overview](https://developers.facebook.com/docs/messenger-platform/policy/policy-overview)
- Conversations API reportedly limited to 2 calls/sec per professional account. Send API: 100 calls/sec for text and links (secondary source) — [adaptlypost](https://adaptlypost.com/blog/instagram-api-rate-limit-4800-impressions)

### Inferences
- A "DM a Reel to @TripTale to analyze it" flow is the most policy-friendly way to capture the user's actual feed content. The user acts, the app owns the receiving business account, and only Meta APIs are used. Because users message TripTale's own account, the app may only need "apps for your own business" review, a lighter path.
- The webhook gives a URL and ID, not full metrics. The shared Reel's creator is likely a business/creator account, so TripTale could enrich it with Business Discovery (view_count) if it can resolve the username. Media URLs in webhooks are typically CDN links that expire.
- Storage: Platform Terms allow processing to provide the user-requested service but require deletion when no longer needed (see Section 5). Store derived features (format, hook text, audio type), not the video itself.

### Gaps
- Could not view the exact JSON schema of the `ig_reel` payload (whether it includes the creator's username, caption, or audio).
- No explicit Meta statement found on retention limits for message attachments beyond the general Platform Terms.

## 4. Meta Content Library and Content Library API

### Takeaway
Content Library (MCL) and its API cover broad public Instagram data, but access is **restricted to researchers affiliated with qualified academic or non-profit research institutions**. Applications are reviewed by ICPSR (and reportedly CASD in France). Data cannot be downloaded and must be used inside a clean room. **It is not usable by a commercial consumer app like TripTale.**

### Cited Findings
- Eligibility: applicants must be affiliated with a qualified academic institution or qualified research institution. Academic criteria include being not-for-profit — [Meta Content Library: Get access](https://developers.facebook.com/docs/content-library-and-api/get-access); [FAQ](https://developers.facebook.com/docs/content-library-and-api/support/faqs)
- Meta committed (to the Oversight Board) that qualified researchers, civil society groups and **journalists affiliated with a qualified non-profit or academic institution** can access it — [Oversight Board case](https://transparency.meta.com/oversight/oversight-board-cases/from-the-river-to-the-sea-bundle)
- Applications are processed by ICPSR (University of Michigan). A later Meta page says CASD (France) also reviews them — [Get access](https://developers.facebook.com/docs/content-library-and-api/get-access); [ICPSR SOMAR](https://www.icpsr.umich.edu/sites/somar/meta-content-library)
- Instagram scope: public Business and Creator accounts, plus personal accounts that are verified or have at least 100 followers (the threshold varies by API version). A separate downloadable-data feature covers accounts that are verified or have at least 25,000 followers, for approved third-party clean rooms only — [Meta Content Library (transparency)](https://transparency.meta.com/researchtools/meta-content-library)
- No fees. API use happens in the Meta Secure Research Environment or SOMAR Virtual Data Enclave. Downloading IG/FB data from the API is not permitted. Only aggregate research outputs (tables, graphs) may be published, with no personal data — [Meta Content Library](https://transparency.meta.com/researchtools/meta-content-library); [FAQ](https://developers.facebook.com/docs/content-library-and-api/support/faqs)
- Engadget on the "clean room" model — [Engadget](https://www.engadget.com/metas-content-library-provides-researchers-with-digital-clean-room-for-data-access-190829440.html)

### Inferences
- Unusable for product features, because data can't leave the clean room and access is for non-commercial research. At most, it could support one-off academic research on Reels trends if TripTale partnered with a university, and even then it couldn't feed the product.

### Gaps
- Did not retrieve the "Product Terms for Meta Research Tools" text, which likely contains the explicit commercial-use prohibition.

## 5. Platform Terms, Developer Policies and rate limits

### Takeaway
Meta's Platform Terms and Developer Policies (which incorporate the developer docs) limit Platform Data to the purpose the user authorized, require deletion when data is no longer needed, and prohibit transferring data, including aggregate or derived data, to ad networks or data brokers. Instagram APIs use **Business Use Case (BUC)** rate limits (roughly 4,800 × impressions per 24 hours per account). Hashtag Search and Business Discovery reportedly use Platform limits.

### Cited Findings
- Platform Terms incorporate the Developer Policies and Developer Docs. You must not provide content that infringes third-party rights — [Meta Platform Terms](https://developers.facebook.com/terms); [Developer Policies](https://developers.facebook.com/devpolicy)
- 2020 restructure: "Platform Data" vs. "Restricted Platform Data". You must delete data when it's no longer needed for a legitimate business purpose, when you stop operating the product, or when Meta requests it — [Meta dev blog, Jul 1 2020](https://developers.facebook.com/blog/post/2020/07/01/platform-terms-developer-policies); updated Oct 2024 — [Meta dev blog, Oct 15 2024](https://developers.facebook.com/blog/post/2024/10/15/platform-terms-and-developer-policies-updates/)
- Older (pre-2020) Instagram Platform Policy text: don't transfer data from Instagram, including anonymous, aggregate or derived data, to ad networks or data brokers. Store or cache User Content only as long as needed to provide the service. Developers are responsible for respecting content owners' restrictions. **Historical, possibly superseded** — [Instagram platform policy in court filing](https://www.lb7.uscourts.gov/documents/19-1861URL3platformpolicy.pdf)
- Rate limits: Instagram Platform requests are subject to **BUC rate limits**. When both Platform and BUC limits could apply, BUC applies. Usage is reported in the `X-Business-Use-Case-Usage` header — [Meta Graph API Rate Limiting](https://developers.facebook.com/docs/graph-api/overview/rate-limiting/)
- Instagram BUC formula (as reported): Calls within 24 hours = 4800 × number of impressions, where impressions = times the account's content appeared on screen in the last 24 hours — [adaptlypost](https://adaptlypost.com/blog/instagram-api-rate-limit-4800-impressions); [Phyllo](https://www.getphyllo.com/post/navigating-instagram-api-rate-limit-errors-a-comprehensive-guide)
- Cost: no API fees were found for any Instagram Graph API endpoint. Costs are App Review effort and business verification (for Advanced Access) — inferred from the absence of pricing in docs searched. No explicit source found.

### Inferences
- Showing users "these Reels are performing well among creators you chose" (with links and metrics) and generating ideas from them appears to be within the purpose users authorize. Building a reusable cross-user trend database or reselling it is riskier under the deletion and no-transfer rules. Design the pipeline to keep short-lived, per-user caches and store only derived, non-identifying features.
- Small creators have few impressions, so a 4,800 × impressions budget is fine for per-user lookups. But the Platform-limited Hashtag and Business Discovery calls are per app/user token. Batch and cache.

### Gaps
- The current Developer Policies text was not retrievable verbatim. Need a direct read for any clause on "aggregating content across users" or "competitive analysis".
- The App Review use-case wording Meta currently accepts for Instagram Public Content Access was not found.

## 6. Newer Meta offerings (2025–2026) relevant to trends

### Takeaway
The notable 2025–2026 additions are (a) the **Audio API with trending audio** (mid-2026), (b) **Reels skip rate and views-based insights** for one's own content, (c) the upcoming **hashtag `top_media` overhaul with Reels** (Feb 2027), and (d) the **Creator Marketplace / Content Discovery APIs**, which surface "top-performing organic creator content" but are built for **brands and ad-tech partners**, not consumer creator tools. No general official "Instagram Trends API" was found.

### Cited Findings
- **Creator Marketplace Discovery API** (Facebook Login): brands and partners search creators. In 2026 it gained Facebook creators (opt-in), more filters and fields, higher rate limits, and a Creator Marketplace **Messaging API**. It needs a Page token for the brand's Page. Real creator data requires App Review + Advanced Access — [Meta Creator Marketplace Discovery API](https://developers.secure.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/creator-marketplace); [Releasebot](https://releasebot.io/updates/meta/instagram-platform)
- **Content Discovery API** expansion (announced at IAB Global Creator Week, Sep 2026, rolling out through end of 2026): partners get "recommendations on top-performing organic creator content along with advanced filters, keyword search, organic insights, and a clear view of which content is ready to run as an ad" — [Meta for Business](https://business.meta.com/news/iab-global-creator-week-making-it-easier-for-businesses-to-partner-with-creators/); [Social Media Today](https://www.socialmediatoday.com/news/meta-adds-more-creator-partnership-tools/830480/); [Marketing Dive](https://www.marketingdive.com/news/meta-streamlines-creator-brand-tie-ups-with-new-marketing-hub/830593/)
- Timeline conflict: one guide says the Creator Marketplace API reached GA for partners in Oct 2025. Others say Facebook-creator onboarding was still in progress as of Oct 2026 — [storika](https://www.storika.ai/guides/instagram-creator-marketplace); [checkoutdm](https://checkoutdm.com/blog/meta-creator-marketplace-api-explained)
- In-app Insights were rebuilt in April 2026 with share rate, skip rate and views over time (app UI, not API) — [inro.social](https://www.inro.social/blog/instagram-insights-update)
- Audio API, `reels_skip_rate`, and the `top_media` change are covered in Section 1.

### Inferences
- The Content Discovery API is the closest official "what's performing" feed. But its eligibility (advertisers and Meta partners), purpose (finding content for partnership ads) and token model (brand Page) make it a poor and likely non-approvable fit for a creator-facing ideation app. It might be worth exploring only if TripTale later adds a brand-side product.
- The realistic official stack for TripTale: Facebook Login + Business/Creator account → `ig_audio` (trending sounds), Business Discovery on user-selected creators (Reels outliers by `view_count`), Hashtag Search on user-selected niche tags (≤30/week), own-account Insights (what works for *this* user), plus a "DM a Reel to us" capture via the Messaging API for feed-specific signals.

### Gaps
- No eligibility, application process or pricing found for the Content Discovery API. Unclear whether non-advertiser apps can get it.
- Did not research Meta's "Download Your Information" export (Accounts Center), which may let a user export their own activity, possibly including viewed/liked content and topics, for user-uploaded analysis. Worth a separate check as a consent-based way to get personal feed and consumption signals.
- No sign of an official Instagram "Trends" data partner program comparable to TikTok Creative Center was found.
