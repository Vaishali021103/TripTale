# Third-Party Providers of Trending Instagram Reel Data (as of Dec 2026)

Research date: 2026-12-16. Method: web search across vendor pages, review aggregators and legal news. Direct page fetches were blocked for some hosts in this session (e.g. socialcrawl.dev did not resolve), so many figures come from search-result summaries of vendor and third-party pages. Prices from third-party aggregators are often inconsistent; each is flagged. Several named providers (Pentos, Tokboard, TrendTok, Trend Hunter, Tagger, Upfluence, CreatorIQ, Social Blade, Iconosquare, Sprout Social, Tailwind, Flick, Data365 pricing, InsightIQ) returned no usable results within the tool budget; they are listed under Gaps.

## Which providers offer an API suitable for embedding in TripTale, and how do they get Instagram data (official vs consented vs scraped)?

### Takeaway
No provider found offers a licensable, *official* "trending Reels / trending audio" API. Meta's own Graph API has no trending endpoint. The embeddable options split into: (a) creator-consented OAuth aggregators (Phyllo; quote-based, ~$199/mo reported entry) that return a connected user's *own* metrics, not trends; (b) influencer databases (Modash, HypeAuditor) that index public creator data without creator consent, priced at $10K–$36K/yr for API; (c) scraping APIs/marketplaces (Apify actors, ScrapeCreators, SocialCrawl, EnsembleData, Bright Data) that do expose "trending reels" or "trending topics" endpoints cheaply, but are built on unauthorised collection; and (d) Exploding Topics, a general (not Instagram-specific) trend API.

### Cited Findings

**Meta / Instagram official**
- Meta's Instagram Graph API has no per-call fee but requires app review and is capped near 200 calls/hour; it has no trending endpoint, and Instagram publishes no trending endpoint or public archive of past trends — [Phyllo: Instagram API pricing 2026](https://www.getphyllo.com/post/instagram-api-pricing-explained-iv); [xpoz.ai guide](https://www.xpoz.ai/blog/guides/instagram-api-pricing-2026/) (both vendor-affiliated blogs)
- Metricool (German page) says a newer Instagram Audio API lets users schedule Reels with music, which was not previously possible; audio features require connecting via Facebook — [Metricool DE](https://metricool.com/de/musik-zu-instagram-reels-stories-und-beitraegen-hinzufuegen/); [Metricool: how to find trending audio](https://metricool.com/trending-audio-on-instagram/). (Unverified against Meta developer docs; whether this API exposes "trending" ranking vs just a licensed music library is unclear.)
- Instagram natively shows trending audio: a top-50 trending songs leaderboard updated every few days, an upward-arrow marker on trending audio in Reels, an Inspiration tab in the professional dashboard showing Reels similar to your content and popular with your followers, and an "Original audio" tab — [Buffer: find trending reels](https://buffer.com/resources/instagram-trending-reels/); [Buffer: trending audio](https://buffer.com/resources/trending-audio-instagram/). These are in-app only, not API-exposed (per the findings above).

**Creator-consented OAuth aggregators**
- Phyllo: creator connects their account via your platform and authorises a data share; the API returns private metrics (including Stories and Reels metrics) directly from the platform. Requires per-creator opt-in, so not suited to public/competitor tracking — [Phyllo pricing & review (Influencer Hero)](https://www.influencer-hero.com/blogs/phyllo-pricing-and-review); [Phyllo: creator data API vs public social APIs (Jul 2026)](https://www.getphyllo.com/post/creator-data-api-vs-public-social-apis-what-should-you-build-on-in-2026)
- Phyllo pricing is custom/quote-based; reported entry ~$199/month, usage-based, scaling with API call volume, connected accounts, endpoints, refresh frequency and webhooks — [Influencer Hero review](https://www.influencer-hero.com/blogs/phyllo-pricing-and-review); [Phyllo pricing page](https://www.getphyllo.com/pricing); [Phyllo: social data API pricing 2026](https://www.getphyllo.com/post/social-data-api-pricing)
- InsightIQ (cited elsewhere as Phyllo's successor/rebrand in some comparisons) appears in API comparison pages — [influencers.club: InsightIQ API vs influencers.club API](https://influencers.club/compare/insightiq-api-vs-influencers-club-api). Pricing/details not retrieved.

**Influencer data platforms (public data, no creator consent)**
- Modash: Discovery API from $16,200/yr; Raw API from $10,000/yr; platform (non-API) plans from $299/month, priced separately — [Modash API coverage](https://www.modash.io/influencer-marketing-api/coverage); [Modash API](https://www.modash.io/api)
- Modash does not require creators to connect accounts, so it covers creators who never used your product (i.e. public-data collection, method not disclosed in results) — [Modash: Instagram Graph API alternatives](https://www.modash.io/build/instagram-graph-api-alternatives)
- HypeAuditor describes its Instagram API as a third-party (not official Instagram) API; API pricing "upon request" — [HypeAuditor Instagram API](https://hypeauditor.com/api-integration/instagram-api/); [HypeAuditor pricing](https://www.hypeauditor.com/pricing). Third-party estimates conflict: "from $200/month" vs "~$30K–$36K/year" — [awisee: 8 best influencer marketing APIs 2026](https://awisee.com/blog/influencer-marketing-apis/); [influencers.club: best influencer marketing APIs 2026](https://influencers.club/blog/influencer-marketing-apis/); a Modash-sponsored comparison cites $399 entry — [Modash vs HypeAuditor](https://www.modash.io/modash-vs-hypeauditor). These are creator-discovery/audience-analytics products; no evidence found of trending-audio or trending-format data.

**Scraping APIs / marketplaces** (described, not recommended)
- Apify official Instagram Scraper from $1.50/1,000 results; Instagram API Scraper from $1.40/1,000; community actors range ~$0.30–$5.00/1,000; some pay-per-event — [Apify Instagram API Scraper](https://apify.com/apify/instagram-api-scraper); [Apify low-cost actor](https://apify.com/sones/instagram-posts-scraper-lowcost)
- Apify hosts actors that explicitly target trends and audio: "Instagram API Scraper With Reel Views & Audio Tracks", "Instagram Trending Scraper – Topics, Creators & Categories" (~$2.20/1,000 trending topics), "Instagram Explore", "Instagram Reels Search & Trend Discovery · No Login" (~$0.40/1,000 reels) — [scrapier actor](https://apify.com/scrapier/instagram-api-scraper); [s-r trending scraper](https://apify.com/s-r/instagram-trending-scraper); [truefetch Explore](https://apify.com/truefetch/instagram-explore); [publicsignallabs reels search](https://apify.com/publicsignallabs/instagram-reels-search)
- Apify's stated position: its official actor uses no login and no official API, so end-users never accept Instagram's ToS; actor listings say the user remains responsible for ToS and GDPR/CCPA compliance, and that Meta actively detects and blocks bot-like traffic — [Apify issue thread on ToS compliance](https://apify.com/apify/instagram-scraper/issues/does-it-comply-with-xGNlYjplqUvcFOrmz); [Apify ToS issue](https://apify.com/apify/instagram-scraper/issues/instagram-terms-of-s-lUydbH4Q0eK13uM1Y)
- SocialCrawl offers an Instagram "reels-trending" endpoint (5 credits/call, 100 free credits on signup) and a "trending-searches" endpoint — [SocialCrawl reels-trending](https://www.socialcrawl.dev/platforms/instagram/reels-trending.md); [SocialCrawl trending searches](https://www.socialcrawl.dev/platforms/instagram/trending-searches.md)
- ScrapeCreators' Instagram trending reels feed is listed at ~$0.002068/credit via OrcaRouter — [OrcaRouter listing](https://www.orcarouter.ai/tools/instagram/trending-list/x-v1-instagram-reels-trending.md)
- EnsembleData: daily-unit pricing, "Wood" plan ~$100/month (~50 units/day) per one comparison; another cites $200–$1,400/month — conflicting, unverified. No documented trending-reels endpoint found; has Instagram hashtag posts — [Capterra: EnsembleData](https://www.capterra.com/p/10042448/EnsembleData/); [SocialCrawl comparison](https://www.socialcrawl.dev/blog/best-instagram-data-apis-2026)
- Third-party Instagram data API pricing broadly ~$0.60–$2.70 per 1,000 calls, plans $10–$1,400/month — [xpoz.ai](https://www.xpoz.ai/blog/guides/instagram-api-pricing-2026/); [Data365 Instagram API pricing](https://data365.co/instagram-api-pricing). (Data365's own offering details were not retrieved.)
- HikerAPI is another listed Instagram data API — [Capterra: HikerAPI](https://capterra.com/p/10039767/HikerAPI/)

**Trend-discovery tools**
- Exploding Topics API: add-on to Pro Business plan (from $249/mo; some third parties say $99/mo); reported request packages 1,000 req/mo for $1,000, 5,000 for $2,000, 25,000 for $4,000, 60 req/min; commercial embedding requires custom pricing; database updated daily; no custom keyword/geo lookups via API. Covers general web/search trends, not Instagram Reels specifically — [Exploding Topics API feature](https://explodingtopics.com/feature/et-api); [Exploding Topics API blog](https://explodingtopics.com/blog/exploding-topics-api); [trendsmcp comparison](https://trendsmcp.ai/trends-api-pricing-comparison)
- Glimpse: REST API returning Google Trends interest plus absolute search volume; enterprise add-on, price not published; third parties cite Hobbyist free (10 lookups/mo), Pro $99/mo, Expert $299/mo (unconfirmed) — [Glimpse Google Trends API](https://meetglimpse.com/google-trends/api/); [OutlierKit: Glimpse pricing](https://outlierkit.com/resources/glimpse-pricing/)
- Exolyt: no published pricing ("contact Exolyt"); no evidence found of a public API — [G2: Exolyt pricing](https://www.g2.com/products/exolyt/pricing)
- Trendpop (short-form video analytics across TikTok, Instagram, YouTube) was acquired by Collab in Feb 2022 (YC lists Jan 2022); no shutdown reported — [Tubefilter](https://www.tubefilter.com/2022/02/15/collab-acquires-trendpop-viral-tiktok-ads/); [YC profile](https://www.ycombinator.com/companies/trendpop)

### Inferences
- For TripTale, the only *consented* route to user-specific data is Phyllo-style OAuth (or Meta's own Graph API), and that yields the user's own content/insights — not their feed or what they consume. No vendor found sells "what's trending in a specific user's feed."
- Every vendor that offers "trending reels" or "trending audio" via API in the results appears to rely on scraping/unauthorised collection. Licensing from them shifts but does not eliminate risk (see legal section).
- Influencer-discovery APIs (Modash, HypeAuditor) are priced and designed for brand/agency creator search, a poor fit (and cost) for trend ideation.

### Gaps
- Could not confirm the exact scope of Meta's "Instagram Audio API" referenced by Metricool (whether it exposes trending rank/usage counts). Needs check against developers.facebook.com.
- InsightIQ, Data365, Bright Data Instagram dataset pricing not retrieved.
- Exolyt, Pentos, Tokboard, TrendTok, Trend Hunter: no API/pricing details found within budget (Pentos and Tokboard are historically TikTok-focused; unverified for 2026).

## Which provide audio-level trend data (song name, usage growth)?

### Takeaway
Audio-level trend data in practice comes from (1) Instagram's own in-app trending-audio surfaces, (2) scheduling tools that surface trending audio inside their planners (Metricool most clearly) or publish weekly human-curated song lists (Later, Buffer, Metricool, SocialPilot, SocialBee), and (3) scraping actors that return audio track fields. None of the licensable, official sources found exposes song-level usage-growth numbers via API.

### Cited Findings
- Metricool lets users browse trending audio for Instagram Reels from within its planner and schedule the Reel with that sound; its app also has a "Reels Trends" section with trending audio clips and hashtags — [Metricool: trending audio](https://metricool.com/trending-audio-on-instagram/); [Metricool: find Reels trends](https://metricool.com/how-to-find-current-instagram-reels-trends)
- Metricool publishes a weekly trending songs post (e.g. "This Week's Trending Songs on Instagram Reels: Dec. 2nd, 2026") — [Metricool](https://metricool.com/trending-instagram-songs/)
- Buffer publishes monthly "13 Trending Sounds on Instagram" posts (Sept, Oct, Nov 2026 editions found) — [Buffer Nov 2026](https://buffer.com/resources/trending-audio-instagram/)
- Later maintains an Instagram Reels trends blog page (trending audio and formats) — [Later: Instagram Reels trends](https://later.com/blog/instagram-reels-trends); Later's pricing lists "Instagram Reels Audio" on the entry plan (adding audio when scheduling), not a trending library — [Later pricing](https://later.com/pricing/)
- SocialPilot (weekly, e.g. Dec 2–10, 2026) and SocialBee (e.g. Nov 19, 2026) publish trending-song lists — [SocialPilot](https://www.socialpilot.co/blog/instagram-reels-trends); [SocialBee](https://socialbee.com/blog/trending-instagram-songs-this-week/)
- These curated lists are inconsistent with one another and sometimes stale/misdated (e.g. a SocialPilot entry dated Sept 2026 listing older songs; a Vista Social page with a 2022 publish date covering 2026) — [SocialPilot](https://www.socialpilot.co/blog/instagram-trends); [Vista Social](https://vistasocial.com/insights/trending-audio-on-instagram/)
- Planoly: its trending music library is limited by copyright rules, so business accounts get restricted music access — [Planoly blog](https://planoly.com/blog/trending-music-ig-reels)
- Apify actor "Instagram API Scraper With Reel Views & Audio Tracks" returns audio track data from scraped Reels — [Apify](https://apify.com/scrapier/instagram-api-scraper)

### Inferences
- A defensible approach for TripTale is to treat human-curated weekly lists (Later/Buffer/Metricool) as a seed signal, plus Instagram's in-app trending-audio indicator surfaced to the user, rather than licensing scraped audio-usage counts.
- Copyright restrictions on music for business accounts (Planoly note) mean any audio suggestion must account for account type.

### Gaps
- No source found giving song-level usage-growth figures from a licensable API. Hootsuite, Flick, Tailwind and Iconosquare trending-audio features not confirmed (search returned nothing specific; a 2022 claim that only Vista Social offered trending audio in scheduling is dated — [Agency Vista 2022](https://agencyvista.com/insights/instagram-reels-scheduling-tools/)).

## Which are personalised vs global?

### Takeaway
Almost everything found is global or niche/category-level. The only personalised trend signals are Instagram's own in-app surfaces (Inspiration tab, recommendations tied to the account) and data a user explicitly connects via OAuth (their own metrics). No third party exposes a user's feed/consumption.

### Cited Findings
- Instagram's professional-dashboard Inspiration tab shows Reels similar to your content and popular with your followers (personalised, in-app only) — [Buffer](https://buffer.com/resources/instagram-trending-reels/)
- Instagram's trending songs leaderboard (top 50, updated every few days) is global/regional — [Buffer](https://buffer.com/resources/trending-audio-instagram/)
- Phyllo returns data for creators who connect their accounts — their own profile and content metrics — [Phyllo](https://www.getphyllo.com/post/creator-data-api-vs-public-social-apis-what-should-you-build-on-in-2026)
- Scraping actors offer trending by category, hashtag, keyword or Explore (logged-out, non-personalised) — [Apify s-r trending scraper](https://apify.com/s-r/instagram-trending-scraper); [Apify Reels search](https://apify.com/data-slayer/instagram-search-reels/api/mcp)
- Blog trend lists (Later, Buffer, Metricool, Sprout, Vista Social) are global/editorial — [Sprout Social Instagram trends](https://sproutsocial.com/insights/instagram-trends/); [Later Instagram trends](https://later.com/blog/instagram-trends/)

### Inferences
- Personalisation in TripTale will have to be built by TripTale itself: combine global/niche trend signals with user-declared interests, the user's own connected-account data (Graph API/Phyllo), and the user's photos — rather than bought from a vendor.

### Gaps
- No evidence of any vendor offering "trends within a user's feed." Not found; likely not possible without logged-in scraping, which carries the highest legal risk.

## What are the legal/ToS risks of relying on scraped data providers?

### Takeaway
Meta v. Bright Data (N.D. Cal., Jan 2024) held Meta's terms did not bar *logged-off* scraping of *public* data, and Meta then dropped the case — but this is a non-binding district court order, at odds with other rulings, and Meta has pursued and settled with other scrapers (BrandTotal/Unimania injunction, Voyager Labs suit). Logged-in scraping, personal-data processing (GDPR/CCPA) and Meta's technical blocking remain material risks; a downstream app licensing such data inherits supply instability and reputational/compliance risk.

### Cited Findings
- On Jan 23, 2024, Judge Edward Chen (N.D. Cal., 3:23-cv-00077-EMC) granted Bright Data summary judgment on breach of contract: Meta's Facebook/Instagram terms do not bar logged-off scraping of public data or its sale; Meta failed to show Bright Data scraped non-public, logged-in data — [TechCrunch](https://techcrunch.com/2024/01/24/court-rules-in-favor-of-a-web-scraper-bright-data-which-meta-had-used-and-then-sued); [Farella Braun + Martel](https://www.fbm.com/technology/publications/major-decision-affects-law-of-scraping-and-online-data-collection-meta-platforms-v-bright-data/); [Proskauer](https://www.proskauer.com/blog/california-court-issues-noteworthy-decision-on-breach-of-contract-claims-in-web-scraping-dispute)
- Meta dropped the remaining lawsuit in Feb 2024; Bright Data characterised it as a concession, not a settlement — [TechCrunch Feb 2024](https://techcrunch.com/2024/02/26/meta-drops-lawsuit-against-web-scraping-firm-bright-data-that-sold-millions-of-instagram-records/); [MediaPost](https://www.mediapost.com/publications/article/393996/meta-abandons-lawsuit-against-bright-data-over-scr.html); [Bright Data press release (advocacy)](https://prnewswire.com/news-releases/court-rules-in-favor-of-bright-data-in-meta-v-bright-data-case-reaffirming-the-right-to-collect-public-web-data-302043730.html)
- Commentators note the ruling was at odds with most other scraping decisions; as a district court order it is not binding precedent — [Proskauer](https://www.proskauer.com/blog/california-court-issues-noteworthy-decision-on-breach-of-contract-claims-in-web-scraping-dispute)
- Meta settled with BrandTotal and Unimania (2022) with a permanent injunction banning them from scraping Facebook/Instagram — [TechCrunch Oct 2022](https://techcrunch.com/2022/10/03/meta-settles-lawsuit-for-significant-sum-against-businesses-scraping-facebook-and-instagram-data); [IAPP](https://iapp.org/news/a/meta-settles-its-lawsuit-against-web-advertisers-for-data-scraping)
- Meta sued a Chinese company's US subsidiary for scraping Facebook/Instagram (2022) — [TechCrunch Jul 2022](https://techcrunch.com/2022/07/06/meta-sues-chinese-companys-us-subsidiary-for-scraping-facebook-and-instagram-data)
- X Corp. separately sued Bright Data over automated collection — per search summaries of [MediaPost](https://www.mediapost.com/publications/article/392920/judge-sides-against-meta-in-battle-over-scraping-p.html)
- Apify actor listings place ToS and GDPR/CCPA responsibility on the user and note Meta blocks bot-like traffic — [Apify issue thread](https://apify.com/apify/instagram-scraper/issues/does-it-comply-with-xGNlYjplqUvcFOrmz)

### Inferences
- Even if logged-off public scraping is defensible in the US, (a) "trending in my feed" inherently requires logged-in, personalised data, which is outside the Bright Data holding; (b) Meta's countermeasures make supply unreliable; (c) EU users trigger GDPR obligations for any personal data in scraped posts; (d) Meta platform-policy enforcement against an app that also uses the Graph API is a business risk (unverified — no source retrieved on Meta Platform Terms prohibitions).

### Gaps
- No 2025–2026 court rulings on Instagram scraping were found in searches; status of Voyager Labs case unknown. Meta's current Platform Terms text on combining scraped data was not retrieved.

## Typical costs for a startup, and human-curated sources that could be licensed

### Takeaway
Cheapest paths: free human-curated weekly lists (Later/Buffer/Metricool blogs and newsletters) and the free Graph API; consented OAuth via Phyllo at a reported ~$199/mo+; general trend API (Exploding Topics) $1K–$4K/mo; influencer-database APIs $10K–$36K/yr; scraping APIs from cents per 1,000 results (but with legal risk). No formal licensing program for Later/Buffer/Hootsuite trend reports was found.

### Cited Findings
- Later plans per Capterra: Starter $25, Growth $50, Scale $110/month plus free version; other sources give different figures (from $16.67) — [Capterra: Later pricing](https://www.capterra.com/p/152254/Later/pricing); [Influencer Marketing Hub](https://influencermarketinghub.com/later/)
- Later says trending content ideas are available free via its blog, resource hub and newsletter — [Later for small businesses](https://later.com/try/later-for-small-businesses/)
- Later published "10 social media trends for 2026"; Sprout Social's Q1 2026 Pulse Survey found 56% of consumers see "AI slop" often/very often; HubSpot's 2026 State of Social found 94% of social marketers use AI — via search summaries of [Later](https://later.com/blog/instagram-trends/), [Sprout Social](https://sproutsocial.com/insights/instagram-trends/)
- Only a 2025 Hootsuite Social Trends report was surfaced (secondhand) — [SocialPilot Instagram stats](https://www.socialpilot.co/instagram-marketing/instagram-stats?facet2=pdf)
- Cost reference points: Phyllo ~$199/mo entry (reported); Modash API $10K–$16.2K/yr; HypeAuditor $200/mo–$36K/yr (conflicting); Exploding Topics API $1K–$4K/mo on top of $249/mo plan; Apify $0.30–$5 per 1,000 results; SocialCrawl 5 credits/call — sources as cited in the first section.

### Inferences
- A pragmatic startup stack: Graph API / Phyllo for the user's own account data; a TripTale-run editorial pipeline that summarises public, human-curated weekly trend lists (with attribution/links, or via a formal content partnership); Instagram in-app deep links for the user to confirm trending audio. Partnership/licensing of curated reports would need direct outreach — no published syndication terms found.

### Gaps
- No published content-licensing or syndication terms found for Later, Buffer, Metricool, Hootsuite or Instagram @creators. Hootsuite OwlyWriter, Tailwind Ghostwriter, Flick, Iconosquare, Sprout Social, Planoly trend-feature details and pricing not retrieved. Creator newsletters (e.g. specific Substack trend newsletters) not researched.
