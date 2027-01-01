import { Router } from 'express';
import { z } from 'zod';
import { DISMISS_REASONS, IDEA_CATEGORIES } from '../../types/domain.js';
import { learnNotMyStyle } from '../../db/repos/users.js';
import { query } from '../../db/pool.js';
import { mapRows } from '../../db/mappers.js';
import { ideasRepo, runsRepo } from '../../db/repos/ideas.js';
import { tripsRepo } from '../../db/repos/trips.js';
import { enqueue } from '../../jobs/queues.js';
import { shotList, type Recipe } from '../../strategist/recipe.js';
import { applyIdeaField, regenerateIdeaField } from '../../strategist/strategistService.js';
import { AppError } from '../../utils/AppError.js';
import { getAIProvider } from '../../ai/registry.js';
import { env } from '../../config/env.js';
import { usageRepo } from '../../db/repos/usage.js';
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

    // What a run costs: recent average, against the rolling daily budget (failed runs are refunded)
    const provider = getAIProvider();
    const [avgTokens, usedToday, override] = await Promise.all([
      usageRepo.recentStrategistAverage(uid),
      usageRepo.tokensLast24h(uid),
      usageRepo.budgetOverride(uid),
    ]);
    const budget = override ?? env.AI_DAILY_TOKEN_BUDGET;
    res.json({
      cost: { isMock: provider.isMock, estimatedTokens: provider.isMock ? 0 : avgTokens, usedToday, budget },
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
      .object({
        status: z.enum(['new', 'saved', 'planned', 'completed', 'dismissed']).optional(),
        isFavorite: z.boolean().optional(),
        plannedFor: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), 'Invalid date')
          .nullable()
          .optional(),
        dismissReason: z.enum(DISMISS_REASONS).optional(),
      })
      .parse(req.body);
    const uid = userId(req);
    const id = idParam(req, 'ideaId');
    const before = await ideasRepo.getForUser(id, uid);
    if (!before || !(await ideasRepo.updateState(id, uid, patch))) throw new AppError('Idea not found', 404, 'IDEA_NOT_FOUND');
    // "Not my style" teaches the strategist to suggest fewer ideas of this category
    if (patch.status === 'dismissed' && patch.dismissReason === 'not_my_style' && before.status !== 'dismissed') {
      await learnNotMyStyle(uid, before.category);
    }
    res.json({ idea: await ideasRepo.getForUser(id, uid) });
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
    const body = z
      .object({
        field: z.enum(['hook', 'caption', 'pov']),
        value: z.string().trim().min(1).max(1200),
        /** 'user' when the person typed it; 'ai' (default) when they applied an AI option */
        source: z.enum(['ai', 'user']).default('ai'),
      })
      .parse(req.body);
    res.json({ idea: await applyIdeaField(userId(req), idParam(req, 'ideaId'), body.field, body.value, body.source) });
  })
);

const MIN_CLIP_SEC = 0.5;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Trims a video clip's source range, or restores the AI's pick with { restore: true }. */
ideaRouter.patch(
  '/:ideaId/clips/:clipId',
  handler(async (req, res) => {
    const uid = userId(req);
    const ideaId = idParam(req, 'ideaId');
    const clipId = idParam(req, 'clipId');
    const body = z
      .union([
        z.object({ restore: z.literal(true) }),
        z.object({ startSec: z.number().min(0), endSec: z.number().positive() }),
      ])
      .parse(req.body);
    const idea = await ideasRepo.getForUser(ideaId, uid);
    if (!idea) throw new AppError('Idea not found', 404, 'IDEA_NOT_FOUND');
    const clip = idea.clips.find((c) => c.id === clipId);
    if (!clip) throw new AppError('Clip not found', 404, 'CLIP_NOT_FOUND');
    if ('restore' in body) {
      await ideasRepo.restoreClip(ideaId, clipId);
    } else {
      if (clip.mediaType !== 'video') throw new AppError('Only video clips can be trimmed.', 400, 'CLIP_NOT_VIDEO');
      const max = clip.mediaDurationSec ?? Infinity;
      const start = round1(body.startSec);
      const end = round1(Math.min(body.endSec, max));
      if (end - start < MIN_CLIP_SEC) {
        throw new AppError(`A clip needs to be at least ${MIN_CLIP_SEC}s long, inside the video.`, 400, 'CLIP_TOO_SHORT');
      }
      // On-screen time follows the new range (clips play at normal speed); photos-only beats keep null
      const planned = clip.aiDurationSec ?? clip.durationSec;
      const duration = planned === null ? null : round1(end - start);
      await ideasRepo.trimClip(ideaId, clipId, start, end, duration);
    }
    res.json({ idea: await ideasRepo.getForUser(ideaId, uid) });
  })
);
