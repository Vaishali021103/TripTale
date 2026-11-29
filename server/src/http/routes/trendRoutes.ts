import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../db/pool.js';
import { trendsRepo } from '../../db/repos/trends.js';
import { tripsRepo } from '../../db/repos/trips.js';
import { liveSourceStatus, refreshLiveTrends, withFreshness } from '../../trends/trendService.js';
import { AppError } from '../../utils/AppError.js';
import { userId } from '../auth.js';
import { handler, idParam } from '../util.js';

export const trendRouter = Router();

trendRouter.get(
  '/',
  handler(async (req, res) => {
    const f = z
      .object({
        kind: z.enum(['verified', 'evergreen', 'ai_concept']).optional(),
        category: z.string().max(40).optional(),
        q: z.string().max(100).optional(),
      })
      .parse(req.query);
    const trends = (await trendsRepo.listVisible(userId(req), f)).map(withFreshness);
    res.json({
      trends,
      sources: liveSourceStatus(),
      liveDataAvailable: trends.some((t) => t.kind === 'verified' && (t.freshness === 'fresh' || t.freshness === 'aging')),
    });
  })
);

/** A trend the user observed themselves, with a link to the source. Labeled "verified by you". */
const UserTrend = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(10).max(800),
  sourceUrl: z
    .string()
    .trim()
    .url()
    .refine((u) => u.startsWith('https://'), 'Source link must be https'),
  category: z.string().trim().max(40).default('travel_pov'),
  format: z.enum(['reel', 'carousel', 'post', 'story', 'series']).default('reel'),
  hookExamples: z.array(z.string().trim().max(160)).max(5).default([]),
  destinations: z.array(z.string().trim().max(80)).max(5).default([]),
  audioNote: z.string().trim().max(200).optional(),
  observedPopularity: z.string().trim().max(200).optional(),
});

trendRouter.post(
  '/',
  handler(async (req, res) => {
    const t = UserTrend.parse(req.body);
    const host = new URL(t.sourceUrl).hostname.replace(/^www\./, '');
    const trend = await trendsRepo.createForUser({
      userId: userId(req),
      kind: 'verified',
      slug: null,
      title: t.title,
      description: t.description,
      category: t.category,
      format: t.format,
      hookExamples: t.hookExamples,
      structure: null,
      destinations: t.destinations,
      tags: [],
      sourceProvider: 'user_verified',
      sourceUrl: t.sourceUrl,
      evidence: {
        verifiedBy: 'user',
        sourceHost: host,
        audioNote: t.audioNote ?? null,
        observedPopularity: t.observedPopularity ?? null,
        note: 'Added by you from a source you checked. TripTale did not measure its popularity.',
      },
      lastVerifiedAt: new Date().toISOString(),
    });
    res.status(201).json({ trend: withFreshness(trend) });
  })
);

trendRouter.post(
  '/:trendId/verify',
  handler(async (req, res) => {
    if (!(await trendsRepo.markVerified(idParam(req, 'trendId'), userId(req)))) {
      throw new AppError('Only trends you added can be re-verified', 404, 'TREND_NOT_FOUND');
    }
    res.json({ ok: true });
  })
);

trendRouter.delete(
  '/:trendId',
  handler(async (req, res) => {
    if (!(await trendsRepo.deleteOwned(idParam(req, 'trendId'), userId(req)))) {
      throw new AppError('Only trends you added can be deleted', 404, 'TREND_NOT_FOUND');
    }
    res.status(204).end();
  })
);

/** Pulls fresh observations from configured live sources for a trip's destination and themes. */
trendRouter.post(
  '/refresh',
  handler(async (req, res) => {
    const { tripId } = z.object({ tripId: z.string().uuid() }).parse(req.body);
    const trip = await tripsRepo.getForUser(tripId, userId(req));
    if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    const themes = await query<{ category: string }>(
      'SELECT category FROM media_analyses WHERE trip_id = $1 GROUP BY category ORDER BY count(*) DESC LIMIT 3',
      [trip.id]
    );
    res.json(await refreshLiveTrends({ destination: trip.destination, themes: themes.map((t) => t.category) }));
  })
);
