import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { query } from '../../db/pool.js';
import { trendsRepo } from '../../db/repos/trends.js';
import { tripsRepo } from '../../db/repos/trips.js';
import { enqueue } from '../../jobs/queues.js';
import { radarService } from '../../trends/radar/radarService.js';
import { createTrendFromReel, listSuggestions, scoutCounts, suggestFormats } from '../../trends/scout/clusterer.js';
import { REEL_STATUSES, SCAN_KINDS, scoutService } from '../../trends/scout/scoutService.js';
import { IG_FORMATS, TrendRequirementsSchema } from '../../trends/requirements.js';
import { liveSourceStatus, refreshLiveTrends, withFreshness } from '../../trends/trendService.js';
import { AppError } from '../../utils/AppError.js';
import { userId } from '../auth.js';
import { handler, idParam } from '../util.js';

/** Admin area: curate the trend library, run the creator radar and the trend scout. Mounted behind requireAdmin. */
export const adminRouter = Router();

const https = z
  .string()
  .trim()
  .url()
  .refine((u) => u.startsWith('https://'), 'Links must be https');

const Audio = z
  .object({
    kind: z.enum(['trending_sound', 'vibe']),
    title: z.string().trim().max(160).nullable().default(null),
    artist: z.string().trim().max(160).nullable().default(null),
    url: https.nullable().default(null),
    note: z.string().trim().max(300).nullable().default(null),
  })
  .nullable();

const TrendBody = z.object({
  kind: z.enum(['verified', 'evergreen']),
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(10).max(800),
  category: z.string().trim().max(40),
  format: z.enum([...IG_FORMATS, 'series']),
  hookExamples: z.array(z.string().trim().max(160)).max(6).default([]),
  structure: z.string().trim().max(400).nullable().default(null),
  destinations: z.array(z.string().trim().max(80)).max(10).default([]),
  tags: z.array(z.string().trim().max(40)).max(10).default([]),
  sourceUrl: https.nullable().default(null),
  exampleUrls: z.array(https).max(6).default([]),
  requirements: TrendRequirementsSchema,
  audio: Audio.default(null),
  pacing: z.string().trim().max(200).nullable().default(null),
  textPattern: z.string().trim().max(200).nullable().default(null),
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
  reviewNote: z.string().trim().max(500).nullable().default(null),
});

/** "Verified" is a claim about the real world, so it can't go live without a link to where it was seen. */
function requireSourceForVerified(kind: string | undefined, status: string | undefined, sourceUrl: string | null | undefined, exampleUrls: string[] | undefined) {
  if (kind === 'verified' && status === 'active' && !sourceUrl && !(exampleUrls ?? []).length) {
    throw new AppError('A verified trend needs a source link before it can be published.', 400, 'VERIFIED_NEEDS_SOURCE');
  }
}

adminRouter.get(
  '/overview',
  handler(async (_req, res) => {
    res.json({
      trends: await trendsRepo.counts(),
      radar: { configured: radarService.configured(), outlierRatio: env.RADAR_OUTLIER_RATIO, ...(await radarService.counts()) },
      scout: { configured: scoutService.configured(), ...(await scoutCounts()) },
      liveSources: liveSourceStatus(),
      verifiedDays: env.TREND_VERIFIED_DAYS,
    });
  })
);

// ---------- Trend library ----------

adminRouter.get(
  '/trends',
  handler(async (req, res) => {
    const f = z
      .object({
        status: z.enum(['suggested', 'draft', 'active', 'archived']).optional(),
        kind: z.enum(['verified', 'evergreen', 'ai_concept']).optional(),
        q: z.string().max(100).optional(),
      })
      .parse(req.query);
    res.json({ trends: (await trendsRepo.listAdmin(f)).map(withFreshness) });
  })
);

adminRouter.post(
  '/trends',
  handler(async (req, res) => {
    const b = TrendBody.parse(req.body);
    const adminId = userId(req);
    requireSourceForVerified(b.kind, b.status, b.sourceUrl, b.exampleUrls);
    const trend = await trendsRepo.create({
      userId: null,
      slug: null,
      sourceProvider: 'admin',
      evidence: { curatedBy: 'admin' },
      ...b,
      createdBy: adminId,
      // Publishing a verified trend starts its freshness window now
      lastVerifiedAt: b.kind === 'verified' ? new Date().toISOString() : null,
      expiresAt: b.kind === 'verified' ? new Date(Date.now() + env.TREND_VERIFIED_DAYS * 86_400_000).toISOString() : null,
    });
    res.status(201).json({ trend: withFreshness(trend) });
  })
);

adminRouter.patch(
  '/trends/:trendId',
  handler(async (req, res) => {
    // 'suggested' is allowed here so a rejected user suggestion can be put back in the queue (Undo)
    const patch = TrendBody.partial().extend({ status: z.enum(['suggested', 'draft', 'active', 'archived']).optional() }).parse(req.body);
    // Only keys actually sent are applied (zod defaults would otherwise overwrite fields)
    const sent = Object.fromEntries(Object.entries(patch).filter(([k]) => k in (req.body ?? {}))) as typeof patch;
    const current = await trendsRepo.get(idParam(req, 'trendId'));
    if (!current) throw new AppError('Trend not found', 404, 'NOT_FOUND');
    const kind = sent.kind ?? current.kind;
    const status = sent.status ?? current.status;
    requireSourceForVerified(kind, status, sent.sourceUrl !== undefined ? sent.sourceUrl : current.sourceUrl, sent.exampleUrls ?? current.exampleUrls);
    let trend = await trendsRepo.update(current.id, sent);
    // A verified trend goes live with a checked-at date: publishing one that was never checked stamps it now
    if (trend && kind === 'verified' && status === 'active' && !trend.lastVerifiedAt) {
      trend = await trendsRepo.verify(trend.id, userId(req), env.TREND_VERIFIED_DAYS);
    }
    if (!trend) throw new AppError('Trend not found', 404, 'NOT_FOUND');
    res.json({ trend: withFreshness(trend) });
  })
);

adminRouter.post(
  '/trends/:trendId/verify',
  handler(async (req, res) => {
    const { days } = z.object({ days: z.number().int().min(1).max(90).default(env.TREND_VERIFIED_DAYS) }).parse(req.body ?? {});
    const trend = await trendsRepo.verify(idParam(req, 'trendId'), userId(req), days);
    if (!trend) throw new AppError('Trend not found', 404, 'NOT_FOUND');
    res.json({ trend: withFreshness(trend) });
  })
);

/** Accept a user suggestion into the library as a draft (finish requirements, then publish). */
adminRouter.post(
  '/trends/:trendId/adopt',
  handler(async (req, res) => {
    const trend = await trendsRepo.adopt(idParam(req, 'trendId'), userId(req));
    if (!trend) throw new AppError('Only pending suggestions can be adopted', 404, 'NOT_FOUND');
    res.json({ trend: withFreshness(trend) });
  })
);

/** Optional live hashtag research (needs Meta app review); results arrive as drafts. */
adminRouter.post(
  '/trends/refresh-live',
  handler(async (req, res) => {
    const { tripId } = z.object({ tripId: z.string().uuid() }).parse(req.body);
    const trip = await tripsRepo.getById(tripId);
    if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    const themes = await query<{ category: string }>(
      'SELECT category FROM media_analyses WHERE trip_id = $1 GROUP BY category ORDER BY count(*) DESC LIMIT 3',
      [trip.id]
    );
    res.json(await refreshLiveTrends({ destination: trip.destination, themes: themes.map((t) => t.category) }));
  })
);

// ---------- Creator radar ----------

adminRouter.get(
  '/radar/creators',
  handler(async (_req, res) => {
    res.json({ creators: await radarService.listCreators(), configured: radarService.configured() });
  })
);

adminRouter.post(
  '/radar/creators',
  handler(async (req, res) => {
    const b = z.object({ username: z.string().trim().min(1).max(120), niche: z.string().trim().max(40).default('travel') }).parse(req.body);
    res.status(201).json({ creator: await radarService.addCreator(b.username, b.niche, userId(req)) });
  })
);

adminRouter.patch(
  '/radar/creators/:creatorId',
  handler(async (req, res) => {
    const { active } = z.object({ active: z.boolean() }).parse(req.body);
    await radarService.setCreatorActive(idParam(req, 'creatorId'), active);
    res.json({ ok: true });
  })
);

adminRouter.delete(
  '/radar/creators/:creatorId',
  handler(async (req, res) => {
    if (!(await radarService.removeCreator(idParam(req, 'creatorId')))) throw new AppError('Creator not found', 404, 'NOT_FOUND');
    res.status(204).end();
  })
);

adminRouter.post(
  '/radar/scan',
  handler(async (_req, res) => {
    if (!radarService.configured()) {
      throw new AppError('The creator radar needs INSTAGRAM_GRAPH_ACCESS_TOKEN and INSTAGRAM_BUSINESS_ACCOUNT_ID.', 503, 'RADAR_NOT_CONFIGURED');
    }
    res.json(await radarService.scanAll());
  })
);

adminRouter.get(
  '/radar/queue',
  handler(async (req, res) => {
    const { status } = z.object({ status: z.enum(['new', 'reviewed', 'converted', 'ignored', 'all']).default('new') }).parse(req.query);
    res.json({ posts: await radarService.queue(status) });
  })
);

adminRouter.patch(
  '/radar/posts/:postId',
  handler(async (req, res) => {
    const { status } = z.object({ status: z.enum(['new', 'reviewed', 'ignored']) }).parse(req.body);
    if (!(await radarService.setPostStatus(idParam(req, 'postId'), status))) throw new AppError('Post not found', 404, 'NOT_FOUND');
    res.json({ ok: true });
  })
);

adminRouter.post(
  '/radar/posts/:postId/trend',
  handler(async (req, res) => {
    res.status(201).json({ trend: withFreshness(await radarService.createTrendFromPost(idParam(req, 'postId'), userId(req))) });
  })
);

// ---------- Trend scout (third-party Apify actors; off unless SCOUT_ENABLED and APIFY_TOKEN are set) ----------

const Country = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{2}$/, 'Use a two-letter country code')
  .transform((c) => c.toUpperCase());

adminRouter.get(
  '/scout',
  handler(async (_req, res) => {
    res.json(await scoutService.status());
  })
);

adminRouter.get(
  '/scout/audio',
  handler(async (req, res) => {
    const f = z
      .object({ country: Country.optional(), limit: z.coerce.number().int().min(1).max(200).default(100) })
      .parse(req.query);
    res.json({ audio: await scoutService.risingAudio(f), configured: scoutService.configured() });
  })
);

/** Queues a scan; the worker runs it (actor runs take minutes). Idempotent per kind per UTC day. */
adminRouter.post(
  '/scout/run',
  handler(async (req, res) => {
    const b = z
      .object({
        kind: z.enum(SCAN_KINDS),
        countries: z.array(Country).min(1).max(10).optional(),
        keywords: z.array(z.string().trim().min(2).max(80)).min(1).max(12).optional(),
      })
      .parse(req.body ?? {});
    if (!scoutService.configured()) {
      throw new AppError('The trend scout is off. Set SCOUT_ENABLED=true and APIFY_TOKEN to use it.', 503, 'SCOUT_NOT_CONFIGURED');
    }
    const job = await enqueue.scoutScan(b);
    res.status(202).json({ queued: true, jobId: job.id });
  })
);

const boolQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

adminRouter.get(
  '/scout/reels',
  handler(async (req, res) => {
    const f = z
      .object({
        status: z.enum([...REEL_STATUSES, 'all']).default('new'),
        country: Country.optional(),
        keyword: z.string().trim().min(1).max(80).optional(),
        travel: boolQuery.optional(),
        viral: boolQuery.optional(),
        limit: z.coerce.number().int().min(1).max(200).default(100),
      })
      .parse(req.query);
    res.json({ reels: await scoutService.listReels(f), viralRatio: env.SCOUT_VIRAL_RATIO, configured: scoutService.configured() });
  })
);

adminRouter.patch(
  '/scout/reels/:reelId',
  handler(async (req, res) => {
    const { status } = z.object({ status: z.enum(['new', 'reviewed', 'ignored']) }).parse(req.body);
    if (!(await scoutService.setReelStatus(idParam(req, 'reelId'), status))) throw new AppError('Scouted Reel not found or already turned into a trend', 404, 'NOT_FOUND');
    res.json({ ok: true });
  })
);

/** Draft formats suggested from scouted Reels, with the Reels behind each (admin-only view). */
adminRouter.get(
  '/scout/suggestions',
  handler(async (_req, res) => {
    const list = await listSuggestions();
    res.json({ suggestions: list.map((s) => ({ trend: withFreshness(s.trend), reels: s.reels })) });
  })
);

/** Runs the AI grouping now on Reels already collected (no Apify spend; uses the admin's AI budget). */
adminRouter.post(
  '/scout/suggest',
  handler(async (req, res) => {
    const r = await suggestFormats({ userId: userId(req) });
    res.json({ ...r, drafts: r.drafts.map(withFreshness) });
  })
);

adminRouter.post(
  '/scout/reels/:reelId/trend',
  handler(async (req, res) => {
    res.status(201).json({ trend: withFreshness(await createTrendFromReel(idParam(req, 'reelId'), userId(req))) });
  })
);
