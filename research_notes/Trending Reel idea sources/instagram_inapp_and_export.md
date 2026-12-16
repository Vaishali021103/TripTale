# Instagram in-app trend signals and the "Download/Export your information" data as sources of personalised trending-Reel ideas (as of Dec 2026)

Research note: in this session I could not fetch help.instagram.com, creators.instagram.com, developers.facebook.com, portmap.dtinit.org or several blogs (they were blocked by the network allowlist). Findings from those domains come from search-result snippets, not full-page reads, so treat exact wording as secondhand. Full pages were read only for GitHub repos.

## A. What trend information does Instagram show creators in its own apps, and can a third-party app export or reach it?

### Takeaway
Instagram shows trends inside its apps. The main surfaces are Reels Trends (trending audio, hashtags and topics) in the Professional Dashboard and the Edits app's Inspiration tab with templates. Neither has an export or share-list function, and neither has an official third-party feed, except a new official Instagram Audio API (`GET /ig_audio`, changelog dated June 1, 2026) that returns trending audio cleared for third-party use. All of these signals are global or regional, or based on the creator's own posting. None reflects "what's trending in my personal feed", so TripTale would need to build that layer itself.

### Cited Findings
**Professional Dashboard / Reels Trends**
- Guides say the path is Professional Dashboard → "Tips and resources" → "Trending audio" / "Reels Trends". Buffer states it is limited to US professional accounts on the mobile app. Others give an alternate path: Menu → Settings & activity → Reels Trends, or the profile's three-dot menu → Reels Trends. Menu labels vary by app version. — [Buffer](https://buffer.com/resources/instagram-trending-reels/); [SocialPilot](https://www.socialpilot.co/blog/instagram-reels-trends?format=md); [Metricool](https://metricool.com/how-to-find-current-instagram-reels-trends)
- Trending original audio appears on the Professional Dashboard under an "Original audio" tab. — [Buffer search summary](https://buffer.com/resources//trending-audio-instagram/)
- Reels Trends was announced by Adam Mosseri and started with US creators before expanding. The launch article is about 3.5 years old (roughly 2023), and I could not confirm the exact date. — [RouteNote](https://routenote.com/blog/how-to-see-whats-trending-on-reels-and-other-new-features-on-instagram/)
- The hub lists the top trending sounds with a use count for each, and you can save a sound for later. Availability varies by country. — [Planable](https://planable.io/blog/instagram-reels-trends/)
- The arrow (↗) icon next to an audio name marks trending audio. I found no primary source for this in this session; it is widely repeated by blogs such as [SocialBee](https://socialbee.com/blog/how-to-find-trending-audio-on-instagram/), so treat it as unverified.
- Mosseri has said sends, watch time and likes are the top ranking signals. — [CreatorFlow](https://creatorflow.so/blog/instagram-professional-dashboard-guide/)

**Edits app (launched 2025)**
- Edits was unveiled in January 2025 as a CapCut rival. — [MacRumors](https://www.macrumors.com/2025/01/20/instagram-unveils-edits-app/); [Instagram Creators blog](https://creators.instagram.com/blog/edits-video-creation-app)
- The Inspiration tab shows trending audio, popular topics and ready-to-use templates for trending content. A template carries the original video's text and audio, so the user only adds their own clips. Users can save trending videos or audio to collections, and saved items feed an "Ideas" tab of notes. — [Later](https://later.com/blog/instagram-edits-app/); [Buffer](https://www.buffer.com/resources/instagram-edits)
- The Inspiration tab now has search. A query such as "birthday" or "travel" returns audio, ideas and templates for that moment. — [Instagram Creators blog: video insights and inspiration](https://creators.instagram.com/blog/video-insights/)
- June 11, 2026: Meta announced an AI assistant for Edits and a desktop version. The assistant uses the creator's Instagram data (views, retention) to analyse performance and suggest content ideas, hooks, captions, audio and scripts. Reports say free use has a daily prompt cap and extra access is tied to "Meta One". The same update expanded inspiration based on trending Instagram content and added a Beta tab. — [TechCrunch](https://techcrunch.com/2026/06/11/metas-edits-app-is-getting-an-ai-assistant-and-a-desktop-version/); [TheNextWeb](https://thenextweb.com/news/meta-edits-ai-assistant-desktop-capcut); [Social Media Today](https://www.socialmediatoday.com/news/edits-is-getting-a-desktop-version-and-an-ai-production-assistant/822864/); [Digg](https://digg.com/tech/5lyfr774)
- Sources conflict on whether the assistant is generally available. TechCrunch and TheNextWeb (June 2026) describe it as in testing with event attendees. Android Central and Android Headlines report a later broader launch of the "Edits assistant". — [Android Central](https://www.androidcentral.com/apps-software/meta/meta-launches-edits-assistant-for-instagram-users-stay-in-control-creatively); [Social Media Today](https://socialmediatoday.com/news/meta-adds-ai-assistant-to-edits/831834)
- Competitors offer similar features: YouTube Studio has an AI Inspiration tab, and TikTok has an AI assistant for brainstorming and trends. — [TheNextWeb](https://thenextweb.com/news/meta-edits-ai-assistant-desktop-capcut)

**Official trend reports**
- Instagram publishes yearly Gen-Z trend reports with WGSN: the "2023 Instagram Trend Report" and the "2024 Instagram Trend Talk" (published Dec 2023; covers US, UK, Brazil, India, South Korea). — [Instagram: Trend Talk 2024](https://about.instagram.com/blog/announcements/instagram-trend-talk/); [Instagram: 2023 Trend Report](https://about.instagram.com/blog/announcements/instagram-trends-2023)
- I found no 2025 or 2026 edition in search results.

**Third-party / API access**
- Meta's Instagram Platform changelog lists a new Instagram Audio API, `GET /ig_audio`, available with Instagram Platform via Facebook Login. With no search query it returns trending audio, limited to audio authorised for third-party use. The changelog date is June 1, 2026. — [Instagram Platform changelog](https://developers.facebook.com/documentation/instagram-platform/changelog.md); [Instagram Audio API docs](https://developers.facebook.com/docs/instagram-platform/content-publishing/audio-api/)
- The official Hashtag Search API (top_media / recent_media) needs App Review and the Instagram Public Content Access feature. It allows at most 30 unique hashtags per Business/Creator account per rolling 7 days. — [Hashtag Search docs](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search); [Public Content Access](https://developers.facebook.com/docs/features-reference/instagram-public-content-access)
- I found no documentation of a trending-hashtags or trending-topics endpoint, or of API access to the Reels Trends or Edits Inspiration lists. — (absence noted in the search over [Instagram Platform docs](https://developers.facebook.com/documentation/instagram-platform/changelog))

### Inferences
- The only programmatic, ToS-compliant trend signals are trending audio via `/ig_audio` (if the app passes review and uses Facebook Login with a professional account) and hashtag top media via Hashtag Search (30 hashtags per week). Both are global rather than feed-personalised. TripTale could get personalisation by crossing these global signals with the user's consumption data from the export (Part B).
- Reels Trends and the Edits Inspiration lists have no share or export function. The user would have to screenshot them or tap through manually, which conflicts with the "no time" premise. The Edits AI assistant overlaps directly with TripTale's idea-suggestion value proposition and is a competitive threat.
- Edits templates (text and audio from a trending Reel, with the user adding their own clips) are the closest official analogue to "use my photos for a trend". TripTale could deep-link users into Edits or Instagram with a suggested audio rather than rebuild templating.

### Gaps
- I could not confirm current (late 2026) menu paths, country availability or the exact launch date of Reels Trends from a primary Instagram source.
- I could not read the `/ig_audio` docs in full. Rate limits, required permissions, whether Instagram Login (not only Facebook Login) is supported, and whether trending results are per-country are all unknown.
- I found no evidence on whether Creator Lab or the @creators account publish structured trend lists. I found no source on an "Explore trends" feature.
- I could not verify a 2025 or 2026 Instagram Trend Talk report.

## B. What does the "Download/Export your information" data reveal about consumption, how is it requested, and can third parties receive it officially?

### Takeaway
The JSON export contains consumption signals:
- liked posts (with URLs)
- saved posts (with URLs)
- `posts_viewed` and `videos_watched` under `ads_information/ads_and_topics/` (author plus timestamp; the window is very short, reportedly only a few days)
- story views and likes
- Meta's inferred `recommended_topics` and `interest_categories`
- following lists
- searches

Meta merged Download and Transfer into one "Export Your Information" (EYI) tool. It supports export to external services, recurring and even daily scheduled transfers (driven by the DMA), and a developer onboarding portal so a third party like TripTale can become an EYI destination. Eligibility and scope details could not be verified.

### Cited Findings
**Folder/file paths (JSON export; parser-confirmed)**

This list is from an AGPL parser, updated through v4.0.0, that keeps a schema snapshot of 23 folders and 50 JSON files. — [rmaatougui/instagram-export-parser](https://github.com/rmaatougui/instagram-export-parser)
- `your_instagram_activity/likes/liked_posts.json` and `liked_comments.json`
- `your_instagram_activity/story_interactions/stories_viewed.json` and `story_likes.json`
- `ads_information/ads_and_topics/posts_viewed.json`, `videos_watched.json`, `ads_viewed.json` and `ads_clicked.json`
- `preferences/your_topics/recommended_topics.json` and `preferences/your_topics/your_ads_see_more/see_less_topics.json`
- `your_instagram_activity/ai/interest_categories.json`
- `personal_information/information_about_you/locations_of_interest.json`
- `logged_information/link_history/link_history.json`
- `logged_information/past_instagram_insights/content_interactions.json`, `audience_insights.json` and `profiles_reached.json` (the creator's own performance)
- `your_instagram_activity/threads/word_or_phrase_searches.json` (Threads searches)
- `connections/followers_and_following/close_friends.json` and `blocked_profiles.json`
- `apps_and_websites_off_of_instagram/apps_and_websites/your_activity_off_meta_technologies.json`
- Comments and message summaries are found by path pattern, not a fixed path.
- Top-level folders also include `messages/`, `personal_information/` and `security_and_login_information/`. One guide names an `ads_and_topics/` folder holding ad interests, so naming has varied across export versions. — [TakeoutDay](https://takeoutday.org/guides/how-to-export-instagram-data)

**Saved posts**
- `saved_posts.json` and `saved_collections.json`. The top-level array is `saved_saved_media`. Each entry has a `title` (the account name) and `string_map_data["Saved on"]` with `href` (the post URL) and `timestamp` (Unix epoch). — [ContextBolt guide](https://contextbolt.com/blog/instagram-saved-posts/). This is single-source and secondhand; the folder is likely `your_instagram_activity/saved/`, but that is unconfirmed.

**Record schemas and drift**
- Records use `string_list_data` or `string_map_data`, plus a newer "2025+ `label_values`" schema. Keys and labels are localised per account language. Only the "URL" label keeps its English name in every locale. — [universal-data-donor PR #7, Oct 2026](https://github.com/digital-wellbeing/universal-data-donor/pull/7); [instagram-export-parser](https://github.com/rmaatougui/instagram-export-parser)
- Meta renames files and keys without notice, which silently breaks extractors. One parser ships a schema-check script for this reason. — [instagram-export-parser](https://github.com/rmaatougui/instagram-export-parser)
- HTML exports are poorly parseable. That parser supports HTML in only 8 of 36 extractors, so JSON is strongly preferred. — [instagram-export-parser](https://github.com/rmaatougui/instagram-export-parser)

**Fields in viewed/watched files (conflicting)**
- Portmap (DTI) says `posts_viewed` and `videos_watched` include only the author and the viewing timestamp, with no URLs to the posts. It says `liked_posts` does include links. — [Portmap/DTI](https://portmap.dtinit.org/articles/watch-history1.md/) (snippet; article undated)
- The open-source `instagram-watch-history` tool reads `videos_watched.json` and `posts_viewed.json` and outputs url (`/reel/…` or `/p/…`), watchedAt, title, caption, owner and hashtags. Its docs do not say how URLs are derived. A search summary claimed it "builds links itself". — [PierreRtec/instagram-watch-history](https://github.com/PierreRtec/instagram-watch-history)
- This conflict is unresolved. The newer `label_values` schema may have added a URL and caption, or the tool may reconstruct them.

**Retention of viewing history**
- Instagram keeps viewing history in the export for only a few days, so an old export won't contain your full past. The tool recommends recurring exports to Google Drive. — [instagram-watch-history](https://github.com/PierreRtec/instagram-watch-history)
- The separate in-app Reels "Watch History" (Your Activity → Watch history) launched in late Oct 2025. It covers about 30 days, can be filtered by account or date and sorted, and items can be deleted in batches. It is in-app only; I found no evidence it is exported. — [9to5Mac](https://9to5mac.com/2025/10/24/instagram-adds-new-watch-history-feature-for-revisiting-reels/); [BetaNews](https://betanews.com/2025/10/27/instagram-adds-watch-history-so-you-can-find-reels-again/); [CIOL](https://www.ciol.com/social/instagrams-watch-history-lets-you-revisit-any-reel-with-limits-10598003)

**Requesting an export**
- You request it from Accounts Center (Your information and permissions → Export/Download your information). You can choose to export to your device or to an external service. JSON is recommended for machine parsing. — [Instagram Help](https://help.instagram.com/181231772500920?helpref=faq_content); [Redact](https://redact.dev/blog/instagram-data-file-download)
- Once ready, the file is available for 4 days under "Available downloads". Help text says the email link can take up to 30 days. — [Instagram Help](https://help.instagram.com/181231772500920?helpref=faq_content)
- The external-service flow asks how often you want to export, so recurring exports exist. — [Instagram Help](https://help.instagram.com/181231772500920?helpref=faq_content); [Lilach Bullock](https://www.lilachbullock.com/instagram-data-export/)
- The default date window is reportedly 365 days. One parser infers a "default 365-day window ending on the date in the ZIP name" for HTML exports. Users can choose a date range and pick categories to export only parts. — [instagram-export-parser](https://github.com/rmaatougui/instagram-export-parser). The category-picking part is from general knowledge and secondary guides; I could not verify it in the help center.

**Data portability (DMA)**
- Meta's 2026 DMA compliance summary says Meta merged "Download Your Information" and "Transfer Your Information" into one tool, Export Your Information (EYI). It also launched a dedicated portal for third-party developers onboarding to EYI, after feedback from developers and the European Commission. — [Meta DMA compliance report 2026, non-confidential summary (PDF)](https://ppc.land/content/files/2026/03/Non-confidential-Public-Summary-of-Meta-s-DMA-Compliance-Report--2026.pdf)
- Under DMA Art. 6(9), Meta introduced regular automatic recurring transfers. The 2025 filing mentions daily recurring transfers. — [Meta DMA compliance summary 2025 (PDF)](https://ppc.land/content/files/2025/03/481770322_1578920512785307_385504078597978166_n.pdf); [Meta DMA summary 2024](https://content.mlex.com/Attachments/2024-03-06_69K2JU623XIL53ZE/430022744_1423199094953674_5272390883683653506_n.pdf)
- Meta's Data Portability developer docs describe the onboarding process. Developers onboard via the Developer Portal, complete an OAuth configuration form, and pass testing and review. They are then listed as a destination in EYI. Deep links send users to the Facebook or Instagram Accounts Center EYI page with parameters for data categories. Instagram categories include activity, comments and messages. A changelog entry added a `locale` parameter. — [Data Portability overview](https://developers.facebook.com/documentation/data-portability/overview); [Onboarding guide](https://developers.facebook.com/documentation/data-portability/onboarding-guide); [Deep-link params](https://developers.facebook.com/documentation/data-portability/deep-link-params); [Changelog](https://developers.facebook.com/documentation/data-portability/changelog)
- A Nov 2024 MyData study interviewed developers seeking verification for gatekeepers' portability APIs, including Meta's, and reported verification difficulties. — [MyData report (PDF)](https://mydata.org/wp-content/uploads/2024/11/Interoperability-and-the-DMA-in-Action-Developers-Experiences-of-Data-Portability-API-Access.pdf)
- For comparison, TikTok's DMA Data Portability API (launched March 2024) lets developers request all data or individual categories. — [TechCrunch](https://techcrunch.com/2024/03/04/tiktok-rolls-out-data-portability-api-ahead-of-europes-dma-regulatory-deadline/amp)

**Privacy**
- The full export contains highly sensitive data: DMs (`messages/`), synced contacts, devices, last known location, login and security info, payment and checkout info, and off-Meta activity. — [instagram-export-parser path list](https://github.com/rmaatougui/instagram-export-parser)
- Privacy-focused tools parse locally in the browser with no network calls. — [instagram-export-parser](https://github.com/rmaatougui/instagram-export-parser); [journalismrelay/instagram-data-visualizer](https://github.com/journalismrelay/instagram-data-visualizer)

### Inferences
- The most useful consumption signals for "what's trending in my feed" are:
  - `liked_posts` and `saved_posts`: these have URLs and are long-lived, and they are the strongest intent signals.
  - `videos_watched` and `posts_viewed`: these give authors and timestamps, so they show which creators the user actually watches. They cover only a few days, which suits a "this week" trend view if exported often.
  - `recommended_topics` and `interest_categories`: Meta's own topic profile of the user, which is ready-made niche labels.
  - `following`: the creator graph.
- The short viewing window plus the recurring-export option suggests a "set up a daily or weekly scheduled export to Drive, or to TripTale as an EYI destination" flow. Ask users to tick only the activity, likes, saved, ads_and_topics and your_topics categories, and never messages, to minimise sensitive data.
- When only an author and timestamp are present, the posts themselves are not available without scraping. TripTale can aggregate by author: "creators you watched most this week". It can then pull those creators' public recent Reels only through compliant routes, such as the Business Discovery API, which is limited to Business/Creator accounts, or rely on liked or saved URLs.
- Becoming an EYI destination via Meta's portability portal is the only official path for push delivery of Instagram activity data to a third party. It is DMA-motivated, so it may be EU/EEA-only or require verification and review. Plan for a manual ZIP upload fallback.
- Parsers must be resilient to localisation and schema drift (`string_map_data` vs `label_values`). Do label-agnostic structural parsing, as the open-source tools do.

### Gaps
- I could not confirm whether `videos_watched` and `posts_viewed` currently contain post URLs and captions (Portmap says no; instagram-watch-history outputs URLs). A real 2026 export is needed to settle it.
- The exact retention for viewing history in the export ("a few days") is not documented by Meta. The 30-day in-app Watch History may or may not be in the export.
- I could not confirm whether a separate `following.json` path exists under `connections/followers_and_following/` in 2026 (only the Threads following file and close_friends and blocked appeared in the parser list), or the exact path for searches on Instagram itself (only the Threads `word_or_phrase_searches` was listed).
- I could not confirm whether the EYI third-party destination program is EU/EEA-only, which data categories (including activity and likes) third parties can receive, whether recurring transfers to a third-party destination are allowed, or how long verification takes. The developers.facebook.com docs could not be read in full.
- I could not verify official delivery-time figures beyond "up to 30 days", or the current UI wording for category and date-range selection.
