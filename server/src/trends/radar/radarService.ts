import { env } from '../../config/env.js';
import { mapRow, mapRows } from '../../db/mappers.js';
import { query, queryOne } from '../../db/pool.js';
import { trendsRepo } from '../../db/repos/trends.js';
import { childLogger } from '../../lib/logger.js';
import type { Trend } from '../../types/domain.js';
import { AppError } from '../../utils/AppError.js';
import { discoverCreator, normalizeUsername, radarConfigured } from './businessDiscovery.js';
import { findOutliers } from './outliers.js';

const log = childLogger('radar');

export interface RadarCreator {
  id: string;
  username: string;
  niche: string;
  active: boolean;
  followersCount: number | null;
  mediaCount: number | null;
  baselineMetric: string | null;
  baselineMedian: number | null;
  lastCheckedAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface RadarPost {
  id: string;
  creatorId: string;
  username?: string;
  igMediaId: string;
  permalink: string | null;
  caption: string | null;
  mediaProductType: string | null;
  mediaType: string | null;
  postedAt: string | null;
  likeCount: number | null;
  commentsCount: number | null;
  viewCount: number | null;
  outlierRatio: number | null;
  isOutlier: boolean;
  status: 'new' | 'reviewed' | 'converted' | 'ignored';
  trendId: string | null;
}

export const radarService = {
  configured: radarConfigured,

  async listCreators(): Promise<RadarCreator[]> {
    return mapRows<RadarCreator>(await query('SELECT * FROM radar_creators ORDER BY created_at DESC'));
  },

  async addCreator(raw: string, niche: string, adminId: string): Promise<RadarCreator> {
    const username = normalizeUsername(raw);
    if (!username) throw new AppError('That doesn’t look like an Instagram username.', 400, 'INVALID_USERNAME');
    const row = await queryOne(
      `INSERT INTO radar_creators (username, niche, added_by) VALUES ($1, $2, $3)
       ON CONFLICT (username) DO UPDATE SET active = true, niche = EXCLUDED.niche RETURNING *`,
      [username, niche, adminId]
    );
    return mapRow<RadarCreator>(row!);
  },

  async setCreatorActive(id: string, active: boolean) {
    await query('UPDATE radar_creators SET active = $2 WHERE id = $1', [id, active]);
  },

  async removeCreator(id: string): Promise<boolean> {
    return (await query('DELETE FROM radar_creators WHERE id = $1 RETURNING id', [id])).length > 0;
  },

  /** Fetches one creator's recent posts, recomputes their baseline and flags outliers. */
  async scanCreator(creator: Pick<RadarCreator, 'id' | 'username'>): Promise<{ posts: number; outliers: number }> {
    try {
      const data = await discoverCreator(creator.username);
      const { results, baseline } = findOutliers(
        data.media.map((m) => ({ id: m.id, productType: m.productType, mediaType: m.mediaType, postedAt: m.postedAt, likeCount: m.likeCount, viewCount: m.viewCount })),
        { ratio: env.RADAR_OUTLIER_RATIO }
      );
      const byId = new Map(results.map((r) => [r.id, r]));
      let outliers = 0;
      for (const m of data.media) {
        const r = byId.get(m.id)!;
        if (r.isOutlier) outliers++;
        await query(
          `INSERT INTO radar_posts (creator_id, ig_media_id, permalink, caption, media_product_type, media_type, posted_at,
             like_count, comments_count, view_count, outlier_ratio, is_outlier)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           ON CONFLICT (ig_media_id) DO UPDATE SET like_count = EXCLUDED.like_count, comments_count = EXCLUDED.comments_count,
             view_count = EXCLUDED.view_count, outlier_ratio = EXCLUDED.outlier_ratio,
             -- once flagged, a post stays in the queue until an admin handles it
             is_outlier = radar_posts.is_outlier OR EXCLUDED.is_outlier, updated_at = now()`,
          [creator.id, m.id, m.permalink, m.caption, m.productType, m.mediaType, m.postedAt, m.likeCount, m.commentsCount, m.viewCount, r.ratio, r.isOutlier]
        );
      }
      const reels = baseline.reels ?? baseline.carousels ?? baseline.posts;
      await query(
        `UPDATE radar_creators SET followers_count = $2, media_count = $3, baseline_metric = $4, baseline_median = $5,
           last_checked_at = now(), last_error = NULL WHERE id = $1`,
        [creator.id, data.followersCount, data.mediaCount, reels?.metric ?? null, reels?.median ?? null]
      );
      return { posts: data.media.length, outliers };
    } catch (err) {
      await query('UPDATE radar_creators SET last_checked_at = now(), last_error = $2 WHERE id = $1', [
        creator.id,
        (err as Error).message.slice(0, 300),
      ]);
      throw err;
    }
  },

  /** Scans every active creator; one failing creator doesn't stop the rest. */
  async scanAll(): Promise<{ scanned: number; failed: number; outliers: number }> {
    if (!radarConfigured()) return { scanned: 0, failed: 0, outliers: 0 };
    const creators = (await this.listCreators()).filter((c) => c.active);
    let failed = 0;
    let outliers = 0;
    for (const c of creators) {
      try {
        outliers += (await this.scanCreator(c)).outliers;
      } catch (err) {
        failed++;
        log.warn({ username: c.username, err: (err as Error).message }, 'Radar scan failed for creator');
      }
    }
    return { scanned: creators.length - failed, failed, outliers };
  },

  async queue(status: RadarPost['status'] | 'all' = 'new'): Promise<RadarPost[]> {
    const rows = await query(
      `SELECT p.*, c.username FROM radar_posts p JOIN radar_creators c ON c.id = p.creator_id
       WHERE p.is_outlier ${status === 'all' ? '' : 'AND p.status = $1'}
       ORDER BY p.outlier_ratio DESC NULLS LAST, p.posted_at DESC LIMIT 200`,
      status === 'all' ? [] : [status]
    );
    return mapRows<RadarPost>(rows);
  },

  async setPostStatus(id: string, status: RadarPost['status']): Promise<boolean> {
    return (await query('UPDATE radar_posts SET status = $2, updated_at = now() WHERE id = $1 RETURNING id', [id, status])).length > 0;
  },

  /** Turns an outlier into a draft trend pre-filled with the evidence; the admin writes up the format. */
  async createTrendFromPost(postId: string, adminId: string): Promise<Trend> {
    const post = await queryOne<RadarPost & Record<string, unknown>>(
      `SELECT p.*, c.username, c.baseline_metric, c.baseline_median FROM radar_posts p
       JOIN radar_creators c ON c.id = p.creator_id WHERE p.id = $1`,
      [postId]
    );
    if (!post) throw new AppError('Radar post not found', 404, 'NOT_FOUND');
    const p = mapRow<RadarPost & { baselineMetric: string | null; baselineMedian: number | null }>(post);
    const firstLine = (p.caption ?? '').split('\n')[0].trim();
    const trend = await trendsRepo.create({
      userId: null,
      kind: 'verified',
      slug: null,
      title: firstLine ? firstLine.slice(0, 100) : `Outlier ${p.mediaProductType === 'REELS' ? 'Reel' : 'post'} from @${p.username}`,
      description: `Performing ${p.outlierRatio ?? '?'}× above @${p.username}’s usual ${p.baselineMetric ?? 'engagement'}. Describe the format before publishing.`,
      category: 'cinematic',
      format: p.mediaProductType === 'REELS' ? 'reel' : p.mediaType === 'CAROUSEL_ALBUM' ? 'carousel' : 'post',
      hookExamples: firstLine ? [firstLine.slice(0, 160)] : [],
      structure: null,
      destinations: [],
      tags: [],
      sourceProvider: 'creator_radar',
      sourceUrl: p.permalink,
      exampleUrls: p.permalink ? [p.permalink] : [],
      evidence: {
        creator: p.username,
        views: p.viewCount,
        likes: p.likeCount,
        comments: p.commentsCount,
        outlierRatio: p.outlierRatio,
        baselineMetric: p.baselineMetric,
        baselineMedian: p.baselineMedian,
        postedAt: p.postedAt,
        note: 'Observed via the Instagram Business Discovery API. Counts are public metrics at the time of the scan.',
      },
      lastVerifiedAt: new Date().toISOString(),
      status: 'draft',
      createdBy: adminId,
    });
    await query("UPDATE radar_posts SET status = 'converted', trend_id = $2, updated_at = now() WHERE id = $1", [postId, trend.id]);
    return trend;
  },

  async counts() {
    return (await queryOne<{ creators: number; active: number; newOutliers: number }>(
      `SELECT (SELECT count(*)::int FROM radar_creators) AS creators,
              (SELECT count(*)::int FROM radar_creators WHERE active) AS active,
              (SELECT count(*)::int FROM radar_posts WHERE is_outlier AND status = 'new') AS "newOutliers"`
    ))!;
  },
};
