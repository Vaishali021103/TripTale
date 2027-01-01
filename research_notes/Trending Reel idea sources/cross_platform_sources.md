# Cross-platform, non-Instagram sources for trending short-form ideas (as of Dec 2026)

Research note: WebFetch could not reach developers.tiktok.com or developers.google.com from this session, because those hosts are blocked by the network allowlist. Findings for those sites come from search-result snippets of the official pages, not from full-page reads. Points marked "unverified" need checking on the live docs.

## 1. TikTok Creative Center (Trend Discovery, Top Ads, Keyword Insights)

### Takeaway
TikTok publishes no official API or bulk export for Creative Center trend data. Every automated option found is an unofficial scraper of Creative Center's internal JSON endpoints, which the brief rules out. Creative Center works only as a free manual browsing tool or as a human-curated input.

### Cited Findings
- TikTok describes Creative Center as a free, public hub for trends and ad examples. Its separate Symphony API is for embedding AI video production, not for trend data. — [TikTok Ads Help: About Creative Center](https://ads.tiktok.com/resources/help/article/creative-center)
- Third-party actors state that TikTok has no public API for Creative Center trends. They intercept or modify the page's internal API calls (country, period, count) or call its undocumented JSON API directly. — [Apify: TikTok Creative Center Scraper](https://apify.com/automation-lab/tiktok-creative-center-scraper); [Apify: TikTok Trends Scraper](https://apify.com/automation-lab/tiktok-trends-scraper)
- The scraper vendors tell users to check TikTok's ToS before any commercial use, so they disclaim compliance themselves. — [Apify: TikTok Trends Scraper](https://apify.com/automation-lab/tiktok-trends-scraper)

### Inferences
- Because no export or API exists, any in-app "TikTok trending" feed would need a person to curate it (for example, an editor reviewing Creative Center weekly for travel sounds and hashtags) or a licensed third-party trend vendor that has its own agreement with TikTok. No such vendor was verified in this research.
- From prior knowledge, not re-verified in Dec 2026: Creative Center lets you filter Trend Discovery by country/region and by a 7/30/120-day window, and the Hashtags tab filters by industry (including "Travel"). Songs carry an "approved for business use" flag. This matters for licensing (see section 8).

### Gaps
- I could not retrieve TikTok's exact ToS wording on automated access to Creative Center, because the fetch was blocked and searches surfaced only scraper pages.
- Not confirmed whether Keyword Insights or Top Ads have any official export (for example, CSV download for logged-in ads accounts).

## 2. TikTok developer APIs (Research, Commercial Content, Display, Login Kit, Content Posting, Data Portability, TikTok One)

### Takeaway
None of TikTok's APIs gives a commercial app a "what's trending" feed. The Research API is limited to non-commercial, public-interest researchers. The Commercial Content API is an ads-transparency library for researchers. Display API and Login Kit return only the logged-in user's own profile and public videos. The Data Portability API is the only official way to get a user's own TikTok activity, including watch history, and it works only for EEA/UK users.

### Cited Findings
- **Research API eligibility:** applicants must be "independent of commercial interests" and research on a "not-for-profit or non-commercial basis in pursuit of a public-interest mission", and must disclose funding. A developer account alone does not grant access. — [TikTok Research API FAQ](https://developers.tiktok.com/docs/en/research-api-faq)
- Research API: the codebook describes eligible users as academic researchers at non-profit universities in the US and Europe. Ethics-committee approval and the Research API Terms are required. — [Research API codebook](https://developers.tiktok.com/docs/en/research-api-codebook); [TikTok privacy: data sharing with researchers](https://www.tiktok.com/legal/page/global/privacy-data-sharing-with-researchers/en)
- Research Tools are open to qualified researchers in the US, Europe, Canada and Brazil. — [TikTok Research Tools](https://developers.tiktok.com/products/research-api)
- Third-party summaries say commercial use, including brand, agency or marketing tools, is not allowed. — [Shortsintel](https://www.shortsintel.com/guides/tiktok-api-vs-scraping.md); [apiserpent](https://apiserpent.com/blog/tiktok-research-api-2026). These are vendor pages but match the official "non-commercial" wording.
- **Commercial Content API:** lets the public and researchers search ads and commercial content by advertiser name or keyword. It needs a developer account plus an approved application before a client key is issued. — [TikTok Commercial Content API](https://developers.tiktok.com/products/commercial-content-api); [Getting started](https://developers.tiktok.com/docs/en/commercial-content-api-getting-started)
- Commercial Content API: it launched in 2023 for EU countries under DSA transparency rules, and applications are reviewed to prevent misuse. — [TikTok Newsroom, Jul 2023](https://newsroom.tiktok.com/tiktoks-research-api-and-commercial-content-library?lang=en-GB); [TechCrunch](https://techcrunch.com/2023/07/20/tiktok-ads-transparency)
- A third-party guide says creators, advertisers and commercial users are ineligible for the Commercial Content API. Unverified against TikTok's FAQ text. — [DEV Community](https://dev.to/odeeb/the-tiktok-ad-library-api-a-developers-honest-guide-to-the-dsa-commercial-content-library-5446)
- **Display API / Login Kit:** `user.info.basic` returns profile data (open_id, avatar, display name) and is added by default with Login Kit. `video.list` returns the user's own public videos. The endpoints are `/v2/user/info/` and `/v2/video/list/`, sorted newest first. Each user must authorize the scopes. — [TikTok API scopes](https://developers.tiktok.com/docs/en/tiktok-api-scopes); [Display API get started](https://developers.tiktok.com/docs/en/display-api-get-started)
- **Data Portability API:** it has 8 scopes, `portability.{all|activity|directmessages|postsandprofile}.{single|ongoing}`. — [Data Portability API get started](https://developers.tiktok.com/docs/en/data-portability-api-get-started)
- Data Portability: the data types list includes **Watch History** (date plus video landing page link). — [Data Portability data types](https://developers.tiktok.com/docs/en/data-portability-data-types)
- Data Portability eligibility: qualified applicants worldwide may apply, but the API covers only data of TikTok users in the **EEA and UK**. Apps must serve EEA/UK users and be able to tell them apart from other users, and must have a well-defined use case for each scope. Approval for Data Portability and approval for Login Kit are both required. — [Data Portability application guidelines](https://developers.tiktok.com/docs/en/data-portability-api-application-guidelines)
- The Data Portability API was introduced in 2024 in response to EU DMA obligations. — [TikTok dev blog, 2024](https://developers.tiktok.com/blog/2024-introducing-tiktok-data-portability-api)
- TikTok's developer changelog was last updated on 19 Aug 2026. — [TikTok changelog](https://developers.tiktok.com/docs/en/changelog)

### Inferences
- The Data Portability API is the only compliant path to personalised signals from a user's TikTok consumption (watch history, and from prior knowledge likes, favorites and search history under "activity"). It covers EEA/UK users only. Watch history appears to provide only video links and dates, not hashtags or sounds, so the app would still need video metadata it cannot officially fetch for others' videos. That makes it of limited direct value. Even so, the link list could feed topic inference if the user also shares context.
- Content Posting API helps only on the publishing side (posting to TikTok), not with trend discovery. It is not covered further here.
- From prior knowledge, unverified: the TikTok One / Creator Marketplace API is for brand–creator campaign management by approved partners and exposes creator performance data, not trend feeds.

### Gaps
- I could not confirm which portability scope covers watch history ("activity" is likely), or its look-back window and data format.
- No 2025–2026 change to Research API eligibility was found, and none was confirmed absent.
- TikTok One / Creator Marketplace API: no current documentation was retrieved.
- Rate limits for each TikTok API were not retrieved.

## 3. YouTube: Data API v3, Culture & Trends, Data Portability API

### Takeaway
The YouTube Data API v3 is the most accessible official source for trending short-form video: free, a 10,000 units/day default quota, region filters, and commercial use under the YouTube API Services Terms. Shorts cannot be filtered natively. The Google Data Portability API can export a consenting user's YouTube activity, but it requires OAuth app verification and may involve restricted-scope security assessments.

### Cited Findings
- Default quota: 10,000 units/day, shared across endpoints. `videos.list` costs 1 unit and `search.list` costs 100 units. — [YouTube Data API quota calculator](https://developers.google.com/youtube/v3/determine_quota_cost)
- A third-party note says `search.list` costs 100x as much as `videos.list`. A common pattern is to fetch `chart=mostPopular` by `regionCode` and filter client-side. — [DEV Community: regional trending videos](https://dev.to/ahmet_gedik778845/how-to-use-youtube-data-api-for-regional-trending-videos-119m)
- A quota extension can be requested through YouTube's API audit/compliance form. — [YouTube API form](https://support.google.com/youtube/contact/yt_api_form)
- No official parameter for Shorts-only results was found. Community posts filter by duration or aspect ratio after fetching. — [DEV Community](https://dev.to/ahmet_gedik778845/api-rate-limiting-strategies-for-youtube-data-api-26dp)
- **Culture & Trends:** YouTube published its 2026 year-end report on 1 Dec 2026. It covers trending topics, creators, songs, **Shorts audio** and podcasts across 12 markets. Most of 2026's top-100 fastest-growing channels were newcomers focused on Shorts. — [YouTube Blog: 2026 top creators, songs, trends](https://blog.youtube/culture-and-trends/youtube-2026-top-creators-songs-podcasts-trends/); [NetInfluencer](https://www.netinfluencer.com/youtubes-2026-culture-report-the-world-cup-gta-vi-and-a-wave-of-new-creators/)
- YouTube reported that microdramas passed 6.5B views in H1 2026, and launched a Shorts "series" feature in October 2026. — [NetInfluencer](https://www.netinfluencer.com/youtubes-2026-culture-report-the-world-cup-gta-vi-and-a-wave-of-new-creators/)
- Metricool's third-party analysis of 799,718 videos: more than 61% of organic views came from the Shorts feed. — [Metricool](https://metricool.com/youtube-trends/)
- Epidemic Sound lists non-verbal Shorts as a 2026 trend. — [Epidemic Sound](https://www.epidemicsound.com/blog/youtube-trends-2026/)
- **Data Portability API:** it covers Google products including YouTube. Scopes include `https://www.googleapis.com/auth/dataportability.myactivity.youtube`. — [Data Portability API overview](https://developers.google.com/data-portability/user-guide/overview); [Scopes](https://developers.google.com/data-portability/user-guide/scopes)
- Data Portability: apps must pass verification (identity, privacy policy, data-use description, demo video). Restricted scopes add security assessments. Re-verification is annual or on app changes. — [Client verification](https://developers.google.com/data-portability/user-guide/client-verification)
- Data Portability does not support users under 18. — [Data Portability API overview](https://developers.google.com/data-portability/user-guide/overview)

### Inferences
- YouTube mostPopular, filtered to short durations and travel-relevant categories or keywords per region, is a workable compliant "trending short-form" seed feed at near-zero cost. Topic or keyword queries through `search.list` cap out at about 100 searches/day on default quota.
- The Culture & Trends reports are annual or periodic editorial inputs. They help seed idea templates (for example, non-verbal Shorts, series formats) but are not a live feed.
- The YouTube Data Portability scope is the only official path in this research to a user's own short-form consumption history, outside the EU-only TikTok option. Unlike TikTok's, it is not limited to the EU (prior knowledge, unverified). Its verification cost and security assessment are significant for an early-stage app.

### Gaps
- I could not confirm whether `dataportability.myactivity.youtube` is classed as Restricted or Sensitive, or whether the API is now available outside the EEA. From prior knowledge it was originally a DMA-driven product, so availability must be checked.
- I could not confirm whether `chart=mostPopular` results now include Shorts, or whether YouTube added a Shorts flag in 2025–2026.
- Earlier editions of the YouTube Trends/Culture site offered country trending pages. Its current form was not checked.

## 4. Google Trends (official API alpha, pytrends)

### Takeaway
Google launched an official Google Trends API in alpha on 24 July 2025. As of late 2026 it still appears to be limited to approved testers. It provides consistently scaled search-interest time series with region/subregion breakdowns over a rolling 5-year window. It is useful for validating travel-destination and topic momentum, not short-form formats.

### Cited Findings
- Announced 24 Jul 2025. Access rolls out to a limited set of developers, expanding over the following months. — [Google Search Central blog](https://developers.google.com/search/blog/2025/07/trends-api)
- Data: a rolling 5-year window, region and subregion (ISO 3166-2) breakdowns, and consistently scaled values, so results are not re-normalised to 0–100 per request. — [Google Trends API alpha page](https://developers.google.com/search/apis/trends)
- No 1:1 support. Feedback from all alpha testers is reviewed in aggregate. — [Alpha program support](https://developers.google.com/search/apis/trends/help)
- A secondary source says that as of October 2026 the API was still alpha-only, for approved testers who apply through Google's form. — [Lilach Bullock](https://www.lilachbullock.com/google-trends-api/)

### Inferences
- For a travel app, Google Trends is a strong signal for which destinations, events and seasonal topics are rising in a user's country. That can be combined with the user's photo locations (for example, "searches for Kyoto autumn are rising, and you have Kyoto photos").
- pytrends is an unofficial wrapper around Google Trends' web endpoints, which amounts to scraping. Under the no-scraping constraint it should not be used.

### Gaps
- Pricing, quotas and commercial-use terms for the alpha were not retrieved, and no GA date was found.
- I could not confirm whether the API exposes "rising/related queries" or "Trending Now" data.
- The current maintenance status of pytrends was not verified.

## 5. Pinterest (Trends API, Trends tool, Pinterest Predicts)

### Takeaway
Pinterest has an official trending-keywords endpoint (`GET /v5/trends/keywords/{region}/top/{trend_type}`) with growing, monthly, yearly and seasonal trend types. Access has been restricted and not generally available. Pinterest Predicts is an annual, free editorial trend report. Pinterest is relevant for aesthetic and travel-inspiration topics.

### Cited Findings
- The endpoint is `GET /v5/trends/keywords/{region}/top/{trend_type}`. Region and trend_type are required, and the example is `.../US/top/growing?limit=1`. Trend types cover newly popular, evergreen or seasonal keywords. Results are ranked, so `limit=50` returns the top 50. The API is "limited in scope" compared with trends.pinterest.com. — [Pinterest Developers: Trends](https://developers.pinterest.com/docs/analytics-and-reports/trends/)
- A 2024 Pinterest community post said the endpoint was "not widely available" and gave no timeline for broader access. — [Pinterest developer community](https://community.pinterest.biz/t/list-trending-keywords-access/2617.md)
- Pinterest Predicts 2026 was published on 9 Dec 2025 with 21 trends built from search increases between Sep 2024 and Aug 2025. Pinterest claims 88% accuracy over six years. — [Pinterest Newsroom](https://newsroom.pinterest.com/news/pinterest-predicts-nonconformity-self-preservation-and-escapism-drive-21-trends-for-2026/); [Axios](https://axios.com/2025/12/09/2026-pinterest-trend-report)

### Inferences
- If TripTale can get access, `trends/keywords` filtered by region is a compliant, low-volume feed of rising aesthetics and destinations, a good fit for travel. Without access, Predicts can seed seasonal idea templates by hand.

### Gaps
- I could not confirm whether access widened in 2025–2026, the approval criteria, or rate limits.
- Pinterest Trends tool country coverage was not retrieved.
- I could not confirm whether a Pinterest Predicts 2027 report was released in December 2026.

## 6. Reddit API

### Takeaway
Reddit's free API tier is for non-commercial use. Commercial use requires approval or a contract. The widely cited rate is $0.24 per 1,000 calls, but every source found is third-party. Reddit is useful for travel-topic signals (r/travel, destination subs) but not for short-form formats.

### Cited Findings
- Commercial use is reported at $0.24 per 1,000 API calls, a rate that has held since the pricing change enforced on 1 Jul 2023. — [TechTarget](https://www.techtarget.com/whatis/feature/Reddit-pricing-API-charge-explained); [Octolens](https://octolens.com/blog/reddit-api-pricing)
- The free tier is about 100 QPM per OAuth client, for non-commercial use only. Commercial use needs a contract or written approval. Third-party sources disagree on tiers (for example, a reported $12,000/month for 50M calls). — [redditapis.com](https://www.redditapis.com/blogs/reddit-api-pricing-2026); [DEV Community](https://dev.to/agenthustler/reddit-data-api-2026-after-the-pricing-change-heres-what-developers-actually-use-4o2h)
- Some pages claim new access requests close and public access ends in March 2027. This is unverified and conflicts with other sources. — [redditapis.com](https://www.redditapis.com/answers/reddit-api-commercial-tier-cost)

### Inferences
- For a commercial app, plan on applying for commercial access. Volume needs are small (a handful of travel subreddits daily), so cost should be low if Reddit approves.

### Gaps
- No official Reddit page confirming current 2026 pricing or the Responsible Builder Policy was retrieved.

## 7. X (Twitter), Threads, Snapchat

### Takeaway
X moved to pay-per-use API pricing in February 2026, but X is a weak signal for travel Reels. No official Threads trending-topics API was found. Snapchat has a public web "Snapchat Trends" tool but no documented API for trends or Spotlight.

### Cited Findings
- X API is pay-per-use with prepaid credits and a cap of 3M post reads per month on pay-per-use. Higher volume needs Enterprise. — [X docs: pricing](https://docs.x.com/x-api/getting-started/pricing)
- The move to pay-per-use was dated 6 Feb or 9 Feb 2026 depending on source. Third-party pages cite about $0.005 per post read, and Basic legacy plans were retired. — [Gigazine](https://gigazine.net/gsc_news/en/20260209-x-api-pay-per-use); [Open Terms Archive](https://opentermsarchive.org/en/memos/x-replaces-its-dollar200-entry-level-api-plan-with-a-pay-per-use-model/); [TechCrunch, Oct 2025](https://techcrunch.com/2025/10/21/x-is-testing-a-pay-per-use-pricing-model-for-its-api)
- Snapchat Trends launched in 2021 as a public web tool showing trending words and phrases in Stories, with example Snaps and a searchable history. No API was mentioned. Snap said it may handle custom requests case by case. — [Social Media Today](https://www.socialmediatoday.com/news/snapchat-launches-snapchat-trends-to-highlight-key-topics-of-discussion-i/605143); [Engadget](https://www.engadget.com/snapchat-trends-announcement-192010876.html)
- Spotlight trend data is available only through third-party scrapers. — [Bright Data](https://brightdata.com/products/web-scraper/snapchat/hashtag); [Apify](https://apify.com/crawlerbros/snapchat-topic-scraper)

### Inferences
- These sources are low priority for an MVP aimed at travel Reels.

### Gaps
- Threads API trending or topic endpoints were not found, and their absence is not confirmed.
- I could not confirm whether the X trends endpoint (`/trends/by/woeid`) is priced under pay-per-use.

## 8. Music and audio trend proxies (Spotify, Apple Music/Shazam) and licensing for Reels

### Takeaway
Official music APIs have become harder for new apps to use. Spotify cut access to editorial and algorithmic playlists, including chart playlists, for new apps in November 2024, and tightened Development Mode in 2026. Apple Music API has a catalog charts endpoint that needs a developer token. No official Shazam charts API was found. Licensing is the bigger issue: a trending song on TikTok or Spotify may not be usable in Reels by business or commercial accounts.

### Cited Findings
- On 27 Nov 2024, Spotify removed new apps' access to Related Artists, Recommendations, Audio Features/Analysis, Featured/Category Playlists, and algorithmic and Spotify-owned editorial playlists. Existing extended-mode apps were unaffected. — [Spotify dev blog, Nov 2024](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api)
- From 15 May 2025, Spotify reserves extended access for "established, scalable, and impactful" use cases. — [Spotify dev blog, Apr 2025](https://developer.spotify.com/blog/2025-04-15-updating-the-criteria-for-web-api-extended-access)
- In February 2026, Spotify restricted Development Mode to a smaller set of endpoints. This applied to existing Dev Mode apps from 9 Mar 2026, while extended-quota apps were unaffected. — [Spotify dev blog, Feb 2026](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security); [Feb 2026 migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide)
- Apple Music API: `GET /v1/catalog/{storefront}/charts` with `types`, `genre` and `limit`. Every request requires an ES256 JWT developer token, which needs an Apple Developer Program membership. — [Apple Music API: Charts](https://developer.apple.com/documentation/applemusicapi/charts-api.md); [Generating developer tokens](https://developer.apple.com/documentation/applemusicapi/generating-developer-tokens.md)
- Developer forums report intermittent 500/401 errors on catalog and charts endpoints. — [Apple Dev Forums](https://developer.apple.com/forums/thread/804023)
- Licensing for Reels: Instagram business accounts are reportedly limited to Meta Sound Collection and the commercial music library. Content that promotes a brand counts as commercial use whatever the account type. "Original audio" is commonly treated as safer. These are vendor or agency sources, not Meta's policy text. — [Planoly](https://www.planoly.com/blog/commercially-licensed-vs-trending-sounds-what-can-brands-use.md); [Uppbeat](https://uppbeat.io/blog/royalty-free-and-copyright-free-music/can-brands-use-trending-sounds-on-tiktok-and-instagram); [Sprintlaw UK](https://sprintlaw.co.uk/articles/how-to-add-music-to-instagram-reels-without-copyright-issues-the-definitive-guide-for-uk-businesses-creators/)

### Inferences
- Music charts show songs rising generally, not sounds trending in short-form. Treat them as a weak proxy. TripTale should suggest audio by name or mood and tell users to pick it from Instagram's in-app audio library, which handles licensing for personal and creator accounts. Creators doing paid partnerships should be warned that trending tracks may be unavailable or unlicensed for them.
- YouTube's Culture & Trends "top Shorts audio" lists are an official, citable audio-trend input, though infrequent.

### Gaps
- No official Shazam charts API or feed was found.
- Spotify's current list of supported Dev Mode endpoints and the MAU threshold for extended access were not confirmed.
- Meta's own Sound Collection and music-licensing policy text was not retrieved.
