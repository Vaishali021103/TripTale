import { Router } from 'express';
import { z } from 'zod';
import { IDEA_CATEGORIES } from '../../types/domain.js';
import { query } from '../../db/pool.js';
import { mapRows } from '../../db/mappers.js';
import { ideasRepo, runsRepo } from '../../db/repos/ideas.js';
import { tripsRepo } from '../../db/repos/trips.js';
import { enqueue } from '../../jobs/queues.js';
import { shotList, type Recipe } from '../../strategist/recipe.js';
import { applyIdeaField, regenerateIdeaField } from '../../strategist/strategistService.js';
import { AppError } from '../../utils/AppError.js';
import { userId } from '../auth.js';
import { handler, idParam } from '../util.js';

export const strategistRouter = Router();
export const ideaRouter = Router();

async function ownTrip(tripId: string, uid: string) {
  const trip = await tripsRepo.getForUser(tripId, uid);
  if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
  return trip;
}

/** Starts a strategist run (one active run per trip). */
strategistRouter.post(
  '/trips/:tripId/runs',
  handler(async (req, res) => {
    const trip = await ownTrip(idParam(req, 'tripId'), userId(req));
    if (trip.stats.analyzed === 0) {
      throw new AppError('I need at least one analyzed photo or video before I can suggest content.', 409, 'NOTHING_ANALYZED');
    }
    if (await runsRepo.hasActive(trip.id)) {
      res.status(202).json({ run: await runsRepo.latestForTrip(trip.id), alreadyRunning: true });
      return;
    }
    const run = await runsRepo.create(trip.id, trip.userId);
    await enqueue.strategist(run.id);
    res.status(202).json({ run });
  })
);

/** The signature "Your Content Strategist" view for one trip. */
strategistRouter.get(
  '/trips/:tripId',
  handler(async (req, res) => {
    const uid = userId(req);
    const trip = await ownTrip(idParam(req, 'tripId'), uid);
    const [latestRun, lastCompleted, ideas] = await Promise.all([
      runsRepo.latestForTrip(trip.id),
      runsRepo.latestCompletedForTrip(trip.id),
      ideasRepo.list(uid, { tripId: trip.id, status: 'active', sort: 'score' }),
    ]);
    const gems = lastCompleted?.hiddenGems ?? [];
    const gemMedia = gems.length
      ? mapRows<{ id: string; filename: string; mediaType: string; durationSec: number | null }>(
          await query('SELECT id, filename, media_type, duration_sec FROM media_items WHERE id = ANY($1)', [gems.map((g) => g.mediaId)])
        )
      : [];
    const gemSegments = gems.some((g) => g.segmentId)
      ? mapRows<{ id: string; startSec: number; endSec: number; description: string }>(
          await query('SELECT id, start_sec, end_sec, description FROM video_segments WHERE id = ANY($1)', [
            gems.map((g) => g.segmentId).filter(Boolean),
          ])
        )
      : [];
    // Recently discovered moments: best segments/photos from the most recent analyses
    const recentMoments = mapRows(
      await query(
        `SELECT * FROM (
           SELECT m.id AS media_id, s.id AS segment_id, m.filename, m.media_type, s.start_sec, s.end_sec, s.description,
                  s.quality_score AS quality, s.potential, s.created_at
           FROM video_segments s JOIN media_items m ON m.id = s.media_id WHERE s.trip_id = $1
           UNION ALL
           SELECT m.id, NULL, m.filename, m.media_type, NULL, NULL, a.description, a.aesthetic_score, a.content_potential, a.created_at
           FROM media_analyses a JOIN media_items m ON m.id = a.media_id
           WHERE a.trip_id = $1 AND m.media_type = 'photo' AND m.analysis_version = a.analysis_version
         ) x WHERE quality >= 60 ORDER BY created_at DESC, quality DESC LIMIT 12`,
        [trip.id]
      )
    );

    res.json({
      trip,
      latestRun,
      lastCompletedRun: lastCompleted,
      sections: {
        bestOpportunities: ideas.slice(0, 6),
        trending: ideas.filter((i) => i.trendKind === 'verified').slice(0, 6),
        evergreenMatches: ideas.filter((i) => i.trendKind === 'evergreen').slice(0, 6),
        hiddenGems: {
          ideas: ideas.filter((i) => i.sections.includes('hidden_gem')).slice(0, 6),
          moments: gems.map((g) => ({
            ...g,
            media: gemMedia.find((m) => m.id === g.mediaId) ?? null,
            segment: gemSegments.find((s) => s.id === g.segmentId) ?? null,
          })),
        },
        nextReels: ideas.filter((i) => ['saved', 'planned'].includes(i.status) && i.format !== 'carousel').slice(0, 6),
        series: ideas.filter((i) => i.sections.includes('series')),
        contentGaps: lastCompleted?.contentGaps ?? [],
        recentMoments,
      },
      totalIdeas: ideas.length,
    });
  })
);

const IdeaQuery = z.object({
  tripId: z.string().uuid().optional(),
  status: z.enum(['new', 'saved', 'planned', 'completed', 'dismissed', 'active']).optional(),
  favorite: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  category: z.enum(IDEA_CATEGORIES).optional(),
  format: z.enum(['reel', 'carousel', 'post', 'story', 'series']).optional(),
  section: z.string().max(40).optional(),
  q: z.string().trim().max(200).optional(),
  sort: z.enum(['score', 'recent']).default('score'),
});

ideaRouter.get(
  '/',
  handler(async (req, res) => {
    const f = IdeaQuery.parse(req.query);
    const uid = userId(req);
    res.json({ ideas: await ideasRepo.list(uid, { ...f, status: f.status ?? 'active', q: f.q || undefined }), counts: await ideasRepo.countsForUser(uid) });
  })
);

ideaRouter.get(
  '/:ideaId',
  handler(async (req, res) => {
    const idea = await ideasRepo.getForUser(idParam(req, 'ideaId'), userId(req));
    if (!idea) throw new AppError('Idea not found', 404, 'IDEA_NOT_FOUND');
    const r = idea.recipe as Partial<Recipe>;
    const kind = r.kind ?? (idea.format === 'series' ? 'reel' : idea.format);
    res.json({
      idea,
      shotList: shotList(
        idea.title,
        {
          kind,
          totalDurationSec: r.totalDurationSec ?? null,
          audio: r.audio ?? { kind: 'vibe', title: idea.audioSuggestion, artist: null, url: null, fromVerifiedTrend: false },
          pacing: r.pacing ?? null,
          hashtags: idea.hashtags,
        },
        idea.clips,
        idea.hook,
        idea.caption
      ),
    });
  })
);

ideaRouter.patch(
  '/:ideaId',
  handler(async (req, res) => {
    const patch = z
      .object({ status: z.enum(['new', 'saved', 'planned', 'completed', 'dismissed']).optional(), isFavorite: z.boolean().optional() })
      .parse(req.body);
    const uid = userId(req);
    if (!(await ideasRepo.updateState(idParam(req, 'ideaId'), uid, patch))) throw new AppError('Idea not found', 404, 'IDEA_NOT_FOUND');
    res.json({ idea: await ideasRepo.getForUser(idParam(req, 'ideaId'), uid) });
  })
);

ideaRouter.post(
  '/:ideaId/regenerate',
  handler(async (req, res) => {
    const body = z.object({ field: z.enum(['hook', 'caption', 'pov']), instruction: z.string().max(300).optional() }).parse(req.body);
    res.json(await regenerateIdeaField(userId(req), idParam(req, 'ideaId'), body.field, body.instruction));
  })
);

ideaRouter.post(
  '/:ideaId/apply',
  handler(async (req, res) => {
    const body = z.object({ field: z.enum(['hook', 'caption', 'pov']), value: z.string().trim().min(1).max(1200) }).parse(req.body);
    res.json({ idea: await applyIdeaField(userId(req), idParam(req, 'ideaId'), body.field, body.value) });
  })
);
