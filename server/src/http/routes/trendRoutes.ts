import { Router } from 'express';
import { z } from 'zod';
import { trendsRepo } from '../../db/repos/trends.js';
import { tripsRepo } from '../../db/repos/trips.js';
import { buildCatalog, toFootage, type Catalog } from '../../strategist/catalog.js';
import { matchTrends, withFreshness } from '../../trends/trendService.js';
import type { Fulfillment } from '../../trends/requirements.js';
import { AppError } from '../../utils/AppError.js';
import { userId } from '../auth.js';
import { handler, idParam } from '../util.js';

export const trendRouter = Router();

/** Fulfillment for the UI: catalog refs are internal, so suggested clips are returned as real media. */
function fitForUi(f: Fulfillment, catalog: Catalog) {
  return {
    makeable: f.makeable,
    coverage: f.coverage,
    missing: f.missing,
    needs: f.needs.map(({ need, label, min, have, ok }) => ({ need, label, min, have, ok })),
    suggestedClips: f.suggestedRefs
      .map((ref) => catalog.byRef.get(ref))
      .filter((e): e is NonNullable<typeof e> => Boolean(e))
      .map((e) => ({ mediaId: e.mediaId, segmentId: e.segmentId, filename: e.filename, mediaType: e.mediaType, startSec: e.startSec, endSec: e.endSec })),
  };
}

trendRouter.get(
  '/',
  handler(async (req, res) => {
    const f = z
      .object({
        kind: z.enum(['verified', 'evergreen', 'ai_concept']).optional(),
        format: z.enum(['reel', 'carousel', 'story', 'post', 'series']).optional(),
        category: z.string().max(40).optional(),
        q: z.string().max(100).optional(),
        tripId: z.string().uuid().optional(),
      })
      .parse(req.query);
    const uid = userId(req);
    const trends = await trendsRepo.listForUser(uid, f);

    // "Does this fit my trip?": check every trend's requirements against the trip's analyzed footage
    let fits: Record<string, ReturnType<typeof fitForUi>> | null = null;
    if (f.tripId) {
      const trip = await tripsRepo.getForUser(f.tripId, uid);
      if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
      const catalog = await buildCatalog(trip.id);
      fits = {};
      for (const m of matchTrends(trends.filter((t) => t.status === 'active'), toFootage(catalog.entries))) {
        if (m.fulfillment) fits[m.trend.id] = fitForUi(m.fulfillment, catalog);
      }
    }
    const shaped = trends.map(withFreshness);
    res.json({
      trends: shaped,
      fits,
      liveDataAvailable: shaped.some((t) => t.status === 'active' && t.kind === 'verified' && (t.freshness === 'fresh' || t.freshness === 'aging')),
    });
  })
);

/** A user spotted a format: it goes to the admin review queue, not straight into the live library. */
const Suggestion = z.object({
  sourceUrl: z
    .string()
    .trim()
    .url()
    .refine((u) => u.startsWith('https://'), 'Link must be https'),
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(800).default(''),
  destinations: z.array(z.string().trim().max(80)).max(5).default([]),
  observedPopularity: z.string().trim().max(200).optional(),
});

trendRouter.post(
  '/suggestions',
  handler(async (req, res) => {
    const s = Suggestion.parse(req.body);
    const uid = userId(req);
    const trend = await trendsRepo.create({
      userId: uid,
      kind: 'verified',
      slug: null,
      title: s.title,
      description: s.description || 'Suggested by a user. Awaiting review.',
      category: 'travel_pov',
      format: 'reel',
      hookExamples: [],
      structure: null,
      destinations: s.destinations,
      tags: [],
      sourceProvider: 'user_suggestion',
      sourceUrl: s.sourceUrl,
      exampleUrls: [s.sourceUrl],
      evidence: { suggestedBy: 'user', observedPopularity: s.observedPopularity ?? null },
      status: 'suggested',
      createdBy: uid,
    });
    res.status(201).json({ trend: withFreshness(trend) });
  })
);

trendRouter.delete(
  '/suggestions/:trendId',
  handler(async (req, res) => {
    if (!(await trendsRepo.deleteOwnSuggestion(idParam(req, 'trendId'), userId(req)))) {
      throw new AppError('Suggestion not found', 404, 'NOT_FOUND');
    }
    res.status(204).end();
  })
);
