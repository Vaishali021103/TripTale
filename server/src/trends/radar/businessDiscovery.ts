import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';

/**
 * Instagram Business Discovery API: public metadata of any Business/Creator account by username, queried
 * through our own connected professional account. Documented endpoint only:
 *   GET /{our-ig-user-id}?fields=business_discovery.username(NAME){followers_count,media_count,media{...}}
 * In development mode this works for people with a role on the Meta app (the TripTale admin).
 */
export interface DiscoveredMedia {
  id: string;
  caption: string | null;
  mediaType: string | null;
  productType: string | null;
  permalink: string | null;
  postedAt: string | null;
  likeCount: number | null;
  commentsCount: number | null;
  viewCount: number | null;
}

export interface DiscoveredCreator {
  username: string;
  followersCount: number | null;
  mediaCount: number | null;
  media: DiscoveredMedia[];
}

interface GraphMedia {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  permalink?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
  view_count?: number;
}

const BASE_FIELDS = 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count';

export function radarConfigured(): boolean {
  return env.instagramConfigured;
}

/** Usernames are 1-30 chars of letters, digits, dots and underscores (validated before hitting the API). */
export function normalizeUsername(raw: string): string | null {
  const u = raw.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '').toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(u) ? u : null;
}

export function parseDiscovery(username: string, body: unknown): DiscoveredCreator {
  const bd = (body as { business_discovery?: { followers_count?: number; media_count?: number; media?: { data?: GraphMedia[] } } }).business_discovery;
  if (!bd) throw new AppError(`No public business data for @${username}.`, 404, 'RADAR_NOT_FOUND');
  return {
    username,
    followersCount: bd.followers_count ?? null,
    mediaCount: bd.media_count ?? null,
    media: (bd.media?.data ?? []).map((m) => ({
      id: m.id,
      caption: m.caption ?? null,
      mediaType: m.media_type ?? null,
      productType: m.media_product_type ?? null,
      permalink: m.permalink ?? null,
      postedAt: m.timestamp ?? null,
      likeCount: typeof m.like_count === 'number' ? m.like_count : null,
      commentsCount: typeof m.comments_count === 'number' ? m.comments_count : null,
      viewCount: typeof m.view_count === 'number' ? m.view_count : null,
    })),
  };
}

async function call(username: string, mediaFields: string, limit: number): Promise<unknown> {
  const fields = `business_discovery.username(${username}){followers_count,media_count,media.limit(${limit}){${mediaFields}}}`;
  // access_token as a query parameter is the documented form; this URL is never logged
  const params = new URLSearchParams({ fields, access_token: env.INSTAGRAM_GRAPH_ACCESS_TOKEN });
  const res = await fetch(`https://graph.facebook.com/${env.INSTAGRAM_GRAPH_VERSION}/${env.INSTAGRAM_BUSINESS_ACCOUNT_ID}?${params}`);
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number } };
  if (!res.ok || body.error) {
    const msg = body.error?.message ?? `Graph API error ${res.status}`;
    const err = new AppError(msg, res.status === 404 ? 404 : 502, 'RADAR_API_ERROR');
    (err as AppError & { graphCode?: number }).graphCode = body.error?.code;
    throw err;
  }
  return body;
}

export async function discoverCreator(username: string, limit = 30): Promise<DiscoveredCreator> {
  if (!radarConfigured()) {
    throw new AppError('The creator radar needs INSTAGRAM_GRAPH_ACCESS_TOKEN and INSTAGRAM_BUSINESS_ACCOUNT_ID.', 503, 'RADAR_NOT_CONFIGURED');
  }
  try {
    return parseDiscovery(username, await call(username, `${BASE_FIELDS},view_count`, limit));
  } catch (err) {
    // Some API versions/accounts reject view_count; fall back to likes-only data rather than failing
    if (err instanceof AppError && /view_count/i.test(err.message)) {
      return parseDiscovery(username, await call(username, BASE_FIELDS, limit));
    }
    throw err;
  }
}
