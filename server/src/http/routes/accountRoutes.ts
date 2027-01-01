import { Router } from 'express';
import { z } from 'zod';
import { getAIProvider } from '../../ai/registry.js';
import { env } from '../../config/env.js';
import { query, queryOne } from '../../db/pool.js';
import { ideasRepo } from '../../db/repos/ideas.js';
import { eventsRepo } from '../../db/repos/media.js';
import { tripsRepo } from '../../db/repos/trips.js';
import { usageRepo } from '../../db/repos/usage.js';
import { connectionsRepo, resetLearned, usersRepo } from '../../db/repos/users.js';
import { revokeToken } from '../../integrations/google/oauth.js';
import { getStorage, storageKeys } from '../../storage/ObjectStorage.js';
import { liveSourceStatus } from '../../trends/trendService.js';
import { endSession, userId } from '../auth.js';
import { jobsFor } from '../jobsSummary.js';
import { handler } from '../util.js';

export const accountRouter = Router();

accountRouter.get(
  '/dashboard',
  handler(async (req, res) => {
    const uid = userId(req);
    const [trips, counts, recentIdeas, activity, jobs, preferences, newIdeas] = await Promise.all([
      tripsRepo.listForUser(uid),
      ideasRepo.countsForUser(uid),
      ideasRepo.list(uid, { status: 'active', sort: 'recent', limit: 6 }),
      eventsRepo.recentForUser(uid, 12),
      jobsFor(uid),
      usersRepo.getPreferences(uid),
      queryOne<{ n: number }>("SELECT count(*)::int AS n FROM content_ideas WHERE user_id = $1 AND status = 'new'", [uid]),
    ]);
    const totals = trips.reduce(
      (acc, t) => ({
        photos: acc.photos + t.stats.photos,
        videos: acc.videos + t.stats.videos,
        analyzed: acc.analyzed + t.stats.analyzed,
        processing: acc.processing + t.stats.processing + t.stats.analysisPending,
        segments: acc.segments + t.stats.segments,
      }),
      { photos: 0, videos: 0, analyzed: 0, processing: 0, segments: 0 }
    );
    const analyzedByType = await queryOne<{ photos: number; videos: number }>(
      `SELECT count(*) FILTER (WHERE media_type = 'photo')::int AS photos, count(*) FILTER (WHERE media_type = 'video')::int AS videos
       FROM media_items WHERE user_id = $1 AND analysis_status = 'analyzed'`,
      [uid]
    );
    res.json({
      totals: { trips: trips.length, ...totals, photosAnalyzed: analyzedByType?.photos ?? 0, videosAnalyzed: analyzedByType?.videos ?? 0 },
      ideas: counts,
      trips: trips.slice(0, 6),
      recentIdeas,
      activity,
      jobs,
      preferences,
      toReview: newIdeas?.n ?? 0,
      // Trips that ended a while ago but still have ideas nobody has made yet
      leftovers: await query(
        `SELECT t.id AS trip_id, t.name AS trip_name, count(i.id)::int AS ideas
         FROM trips t JOIN content_ideas i ON i.trip_id = t.id AND i.status IN ('new', 'saved')
         WHERE t.user_id = $1 AND COALESCE(t.end_date, t.start_date, t.created_at::date) < current_date - 14
         GROUP BY t.id ORDER BY ideas DESC LIMIT 3`,
        [uid]
      ).then((rows) => rows.map((r) => ({ tripId: r.trip_id, tripName: r.trip_name, ideas: r.ideas }))),
      // The activation path, in order; the dashboard checklist mirrors it
      activation: {
        trip: trips.length > 0,
        media: totals.photos + totals.videos > 0,
        analyzed: (analyzedByType?.photos ?? 0) + (analyzedByType?.videos ?? 0) > 0,
        idea: counts.total > 0,
      },
    });
  })
);

/** Polled by the app shell's jobs indicator. */
accountRouter.get(
  '/jobs',
  handler(async (req, res) => {
    res.json(await jobsFor(userId(req)));
  })
);

accountRouter.patch(
  '/account/preferences',
  handler(async (req, res) => {
    const body = z
      .object({
        platforms: z.array(z.enum(['instagram', 'tiktok', 'youtube'])).max(3).optional(),
        postsPerWeek: z.number().int().min(1).max(14).nullable().optional(),
        goal: z.enum(['recap', 'grow']).nullable().optional(),
        formats: z.array(z.enum(['reel', 'carousel', 'story', 'post', 'series'])).max(5).optional(),
        tone: z.enum(['warm', 'funny', 'calm', 'bold']).nullable().optional(),
        avoidTopics: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
      })
      .parse(req.body);
    res.json({ preferences: await usersRepo.setPreferences(userId(req), body) });
  })
);

/** Forgets what dismissals taught the strategist. */
accountRouter.delete(
  '/account/preferences/learned',
  handler(async (req, res) => {
    res.json({ preferences: await resetLearned(userId(req)) });
  })
);

accountRouter.get(
  '/settings',
  handler(async (req, res) => {
    const uid = userId(req);
    const conn = await connectionsRepo.get(uid, 'google');
    const ai = getAIProvider();
    const budget = (await usageRepo.budgetOverride(uid)) ?? env.AI_DAILY_TOKEN_BUDGET;
    res.json({
      google: conn
        ? { connected: conn.status !== 'revoked', status: conn.status, email: conn.providerAccountEmail, scopes: conn.scopes, updatedAt: conn.updatedAt }
        : { connected: false, status: 'not_connected', email: null, scopes: [] },
      ai: { provider: ai.name, model: ai.model, embeddingModel: ai.embeddingModel, isMock: ai.isMock },
      usage: {
        last24hTokens: await usageRepo.tokensLast24h(uid),
        dailyBudgetTokens: budget,
        last30Days: await usageRepo.summary(uid),
      },
      limits: { maxAnalyzedItemsPerTrip: env.AI_MAX_ANALYZED_ITEMS_PER_TRIP, videoMaxAnalysisSec: env.VIDEO_MAX_ANALYSIS_SEC },
      storage: { driver: getStorage().driver },
      trendSources: liveSourceStatus(),
    });
  })
);

accountRouter.patch(
  '/settings/budget',
  handler(async (req, res) => {
    const { dailyBudgetTokens } = z.object({ dailyBudgetTokens: z.number().int().min(0).max(100_000_000).nullable() }).parse(req.body);
    await query('UPDATE users SET ai_budget_tokens_daily = $2 WHERE id = $1', [userId(req), dailyBudgetTokens]);
    res.json({ ok: true });
  })
);

/** Deletes every trip, media derivative, idea, trend, token and the account itself. */
accountRouter.delete(
  '/account',
  handler(async (req, res) => {
    const uid = userId(req);
    // Explicit confirmation guards against accidental calls
    z.object({ confirm: z.literal('DELETE') }).parse(req.body ?? {});
    const conn = await connectionsRepo.get(uid, 'google');
    const token = conn?.refreshToken ?? conn?.accessToken;
    if (token) await revokeToken(token);
    await getStorage().deletePrefix(storageKeys.userPrefix(uid));
    await usersRepo.delete(uid); // cascades to all user-owned rows
    await endSession(req, res);
    res.status(204).end();
  })
);
