import { env } from '../config/env.js';
import type { NewTrend } from '../db/repos/trends.js';
import { childLogger } from '../lib/logger.js';
import type { TrendProvider, TrendQuery } from './TrendProvider.js';

const log = childLogger('instagram-graph');

interface HashtagMedia {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  permalink?: string;
  like_count?: number;
  comments_count?: number;
  timestamp?: string;
}

/**
 * Official Instagram Graph API hashtag search (requires an Instagram professional account, an app with
 * Instagram Public Content Access, and a valid token). Documented endpoints only:
 *   GET /ig_hashtag_search?user_id=&q=      → hashtag id
 *   GET /{hashtag-id}/top_media?user_id=&fields=…
 * Meta limits each account to 30 unique hashtags per 7 days, so queries are kept small.
 * Output is strictly observational: counts, engagement where Meta returns it, and sample permalinks.
 */
export class InstagramGraphProvider implements TrendProvider {
  readonly id = 'instagram_graph';
  readonly label = 'Instagram Graph API (hashtag top media)';

  isAvailable() {
    return env.instagramConfigured;
  }

  private async get<T>(pathAndQuery: string): Promise<T> {
    const url = `https://graph.facebook.com/${env.INSTAGRAM_GRAPH_VERSION}/${pathAndQuery}${pathAndQuery.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(env.INSTAGRAM_GRAPH_ACCESS_TOKEN)}`;
    const res = await fetch(url);
    const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
    if (!res.ok) throw new Error(body.error?.message ?? `Graph API error ${res.status}`);
    return body;
  }

  static hashtagsFor(q: TrendQuery): string[] {
    const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const dest = slug(q.destination.split(',')[0] ?? '');
    const tags = new Set<string>();
    if (dest) {
      tags.add(dest);
      tags.add(`${dest}travel`);
    }
    tags.add('travelreels');
    for (const t of q.themes.slice(0, 2)) if (dest) tags.add(`${dest}${slug(t)}`);
    return [...tags].filter((t) => t.length >= 3).slice(0, 4);
  }

  async fetch(q: TrendQuery): Promise<NewTrend[]> {
    const userId = env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
    const out: NewTrend[] = [];
    for (const tag of InstagramGraphProvider.hashtagsFor(q)) {
      try {
        const search = await this.get<{ data: Array<{ id: string }> }>(
          `ig_hashtag_search?user_id=${userId}&q=${encodeURIComponent(tag)}`
        );
        const hashtagId = search.data?.[0]?.id;
        if (!hashtagId) continue;
        const media = await this.get<{ data: HashtagMedia[] }>(
          `${hashtagId}/top_media?user_id=${userId}&limit=50&fields=id,caption,media_type,media_product_type,permalink,like_count,comments_count,timestamp`
        );
        const items = media.data ?? [];
        if (!items.length) continue;
        const reels = items.filter((m) => m.media_product_type === 'REELS' || m.media_type === 'VIDEO');
        const carousels = items.filter((m) => m.media_type === 'CAROUSEL_ALBUM');
        const likes = items.map((m) => m.like_count).filter((n): n is number => typeof n === 'number').sort((a, b) => a - b);
        const hooks = items
          .map((m) => m.caption?.split('\n')[0]?.trim())
          .filter((c): c is string => Boolean(c && c.length > 8 && c.length < 140))
          .slice(0, 5);
        const top = [...items].sort((a, b) => (b.like_count ?? 0) - (a.like_count ?? 0)).slice(0, 5);
        out.push({
          userId: null,
          kind: 'verified',
          slug: `hashtag-${tag}`,
          title: `#${tag}: what's in top posts right now`,
          description: `Observed ${items.length} top posts for #${tag}: ${reels.length} Reels/videos, ${carousels.length} carousels.${
            likes.length ? ` Median likes among posts reporting likes: ${likes[Math.floor(likes.length / 2)].toLocaleString()}.` : ''
          }`,
          category: reels.length >= carousels.length ? 'cinematic' : 'carousel',
          format: reels.length >= carousels.length ? 'reel' : 'carousel',
          hookExamples: hooks,
          structure: null,
          destinations: q.destination ? [q.destination] : [],
          tags: [tag],
          sourceProvider: this.id,
          sourceUrl: `https://www.instagram.com/explore/tags/${tag}/`,
          evidence: {
            hashtag: tag,
            sampleSize: items.length,
            reels: reels.length,
            carousels: carousels.length,
            medianLikes: likes.length ? likes[Math.floor(likes.length / 2)] : null,
            topPermalinks: top.map((m) => m.permalink).filter(Boolean),
            note: 'Like counts can be hidden by authors; values cover only posts where Meta returned them.',
          },
          lastVerifiedAt: new Date().toISOString(),
        });
      } catch (err) {
        log.warn({ tag, err: (err as Error).message }, 'Hashtag lookup failed');
      }
    }
    return out;
  }
}
