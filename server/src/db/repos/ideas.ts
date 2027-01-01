import type { ContentIdea, IdeaClip, IdeaStatus, StrategistRun } from '../../types/domain.js';
import { mapRow, mapRows } from '../mappers.js';
import { query, queryOne, withTransaction } from '../pool.js';

export type NewIdea = Omit<ContentIdea, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'isFavorite' | 'history' | 'editedFields' | 'recipe' | 'warnings' | 'plannedFor' | 'dismissReason'> & {
  recipe?: Record<string, unknown>;
  warnings?: string[];
  clips: Array<Omit<IdeaClip, 'id' | 'ideaId' | 'aiStartSec' | 'aiEndSec' | 'aiDurationSec'>>;
};

export interface IdeaClipView extends IdeaClip {
  filename: string;
  mediaType: 'photo' | 'video';
  /** Length of the whole source video (durationSec is this clip's planned on-screen time) */
  mediaDurationSec: number | null;
  thumbnailKey: string | null;
  previewsExpiredAt: string | null;
  segmentDescription: string | null;
}

export type IdeaWithClips = ContentIdea & { clips: IdeaClipView[]; tripName?: string; trendTitle?: string | null };

export interface IdeaFilter {
  tripId?: string;
  status?: IdeaStatus | 'active';
  favorite?: boolean;
  category?: string;
  format?: string;
  section?: string;
  q?: string;
  sort?: 'score' | 'recent';
  limit?: number;
}

async function attachClips(ideas: Array<ContentIdea & Record<string, unknown>>): Promise<IdeaWithClips[]> {
  if (!ideas.length) return [];
  const rows = await query(
    `SELECT c.*, m.filename, m.media_type, m.duration_sec AS media_duration_sec, m.thumbnail_key, m.previews_expired_at,
            s.description AS segment_description
     FROM idea_clips c JOIN media_items m ON m.id = c.media_id LEFT JOIN video_segments s ON s.id = c.segment_id
     WHERE c.idea_id = ANY($1) ORDER BY c.position`,
    [ideas.map((i) => i.id)]
  );
  const clips = mapRows<IdeaClipView>(rows);
  return ideas.map((i) => ({ ...i, clips: clips.filter((c) => c.ideaId === i.id) }));
}

/** Keeps the recipe's total in step with the clips after a trim or restore. */
async function touchAfterClipChange(ideaId: string) {
  await query(
    `UPDATE content_ideas SET updated_at = now(),
       recipe = CASE WHEN jsonb_typeof(recipe->'totalDurationSec') = 'number'
         THEN jsonb_set(recipe, '{totalDurationSec}', to_jsonb(
           (SELECT round(COALESCE(sum(duration_sec), 0)::numeric, 1) FROM idea_clips WHERE idea_id = $1)))
         ELSE recipe END
     WHERE id = $1`,
    [ideaId]
  );
}

export const runsRepo = {
  async create(tripId: string, userId: string): Promise<StrategistRun> {
    const row = await queryOne('INSERT INTO strategist_runs (trip_id, user_id) VALUES ($1, $2) RETURNING *', [
      tripId,
      userId,
    ]);
    return mapRow<StrategistRun>(row!);
  },
  async get(id: string): Promise<StrategistRun | null> {
    const row = await queryOne('SELECT * FROM strategist_runs WHERE id = $1', [id]);
    return row ? mapRow<StrategistRun>(row) : null;
  },
  async latestForTrip(tripId: string): Promise<StrategistRun | null> {
    const row = await queryOne('SELECT * FROM strategist_runs WHERE trip_id = $1 ORDER BY created_at DESC LIMIT 1', [
      tripId,
    ]);
    return row ? mapRow<StrategistRun>(row) : null;
  },
  async latestCompletedForTrip(tripId: string): Promise<StrategistRun | null> {
    const row = await queryOne(
      "SELECT * FROM strategist_runs WHERE trip_id = $1 AND status = 'completed' ORDER BY created_at DESC LIMIT 1",
      [tripId]
    );
    return row ? mapRow<StrategistRun>(row) : null;
  },
  async hasActive(tripId: string): Promise<boolean> {
    const row = await queryOne(
      "SELECT 1 FROM strategist_runs WHERE trip_id = $1 AND status IN ('queued','running') AND created_at > now() - interval '30 minutes'",
      [tripId]
    );
    return Boolean(row);
  },
  async update(id: string, patch: Partial<StrategistRun>) {
    await query(
      `UPDATE strategist_runs SET
         status = COALESCE($2, status), provider = COALESCE($3, provider), model = COALESCE($4, model),
         is_mock = COALESCE($5, is_mock), summary = COALESCE($6, summary), content_gaps = COALESCE($7, content_gaps),
         hidden_gems = COALESCE($8, hidden_gems), live_trends_available = COALESCE($9, live_trends_available),
         trend_ids = COALESCE($10, trend_ids), dropped_references = COALESCE($11, dropped_references),
         error = $12, completed_at = CASE WHEN $2 IN ('completed','failed') THEN now() ELSE completed_at END
       WHERE id = $1`,
      [
        id,
        patch.status ?? null,
        patch.provider ?? null,
        patch.model ?? null,
        patch.isMock ?? null,
        patch.summary ?? null,
        patch.contentGaps ? JSON.stringify(patch.contentGaps) : null,
        patch.hiddenGems ? JSON.stringify(patch.hiddenGems) : null,
        patch.liveTrendsAvailable ?? null,
        patch.trendIds ?? null,
        patch.droppedReferences ?? null,
        patch.error ?? null,
      ]
    );
  },
};

export const ideasRepo = {
  /** Replaces the un-kept ideas of a trip with a fresh run's ideas; saved/planned/completed/favorites survive. */
  async replaceUnkeptForTrip(tripId: string, ideas: NewIdea[]): Promise<string[]> {
    return withTransaction(async (client) => {
      await client.query(
        // Ideas dismissed as "already posted" stay, so later runs know not to suggest them again
        `DELETE FROM content_ideas WHERE trip_id = $1 AND NOT is_favorite
           AND (status = 'new' OR (status = 'dismissed' AND dismiss_reason IS DISTINCT FROM 'already_posted'))`,
        [tripId]
      );
      const ids: string[] = [];
      for (const idea of ideas) {
        const row = (
          await client.query<{ id: string }>(
            `INSERT INTO content_ideas (trip_id, user_id, run_id, title, category, format, concept, hook, pov, caption,
               hashtags, audio_suggestion, trend_id, trend_kind, reasoning, score, score_breakdown, series_parts,
               sections, is_mock, recipe, warnings)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) RETURNING id`,
            [
              idea.tripId,
              idea.userId,
              idea.runId,
              idea.title,
              idea.category,
              idea.format,
              idea.concept,
              idea.hook,
              idea.pov,
              idea.caption,
              idea.hashtags,
              idea.audioSuggestion,
              idea.trendId,
              idea.trendKind,
              idea.reasoning,
              idea.score,
              JSON.stringify(idea.scoreBreakdown),
              idea.seriesParts ? JSON.stringify(idea.seriesParts) : null,
              idea.sections,
              idea.isMock,
              JSON.stringify(idea.recipe ?? {}),
              idea.warnings ?? [],
            ]
          )
        ).rows[0];
        for (const c of idea.clips) {
          await client.query(
            `INSERT INTO idea_clips (idea_id, media_id, segment_id, position, start_sec, end_sec, role, note, duration_sec,
               on_screen_text, text_position, transition, sticker, crop, warning)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
            [
              row.id,
              c.mediaId,
              c.segmentId,
              c.position,
              c.startSec,
              c.endSec,
              c.role,
              c.note,
              c.durationSec ?? null,
              c.onScreenText ?? null,
              c.textPosition ?? null,
              c.transition ?? null,
              c.sticker ? JSON.stringify(c.sticker) : null,
              c.crop ? JSON.stringify(c.crop) : null,
              c.warning ?? null,
            ]
          );
        }
        ids.push(row.id);
      }
      return ids;
    });
  },

  async list(userId: string, f: IdeaFilter): Promise<IdeaWithClips[]> {
    const where = ['i.user_id = $1'];
    const params: unknown[] = [userId];
    const add = (sql: string, v: unknown) => {
      params.push(v);
      where.push(sql.replaceAll('?', `$${params.length}`));
    };
    if (f.tripId) add('i.trip_id = ?', f.tripId);
    if (f.status === 'active') where.push("i.status <> 'dismissed'");
    else if (f.status) add('i.status = ?', f.status);
    if (f.favorite) where.push('i.is_favorite');
    if (f.category) add('i.category = ?', f.category);
    if (f.format) add('i.format = ?', f.format);
    if (f.section) add('? = ANY(i.sections)', f.section);
    if (f.q) add("i.search_tsv @@ websearch_to_tsquery('english', ?)", f.q);
    params.push(Math.min(f.limit ?? 100, 300));
    const order = f.sort === 'recent' ? 'i.created_at DESC' : 'i.score DESC, i.created_at DESC';
    const rows = await query(
      `SELECT i.*, t.name AS trip_name, tr.title AS trend_title FROM content_ideas i
       JOIN trips t ON t.id = i.trip_id LEFT JOIN trends tr ON tr.id = i.trend_id
       WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT $${params.length}`,
      params
    );
    return attachClips(mapRows<ContentIdea & Record<string, unknown>>(rows));
  },

  async getForUser(id: string, userId: string): Promise<IdeaWithClips | null> {
    const row = await queryOne(
      `SELECT i.*, t.name AS trip_name, tr.title AS trend_title FROM content_ideas i
       JOIN trips t ON t.id = i.trip_id LEFT JOIN trends tr ON tr.id = i.trend_id
       WHERE i.id = $1 AND i.user_id = $2`,
      [id, userId]
    );
    if (!row) return null;
    return (await attachClips([mapRow<ContentIdea & Record<string, unknown>>(row)]))[0];
  },

  /**
   * Status, favorite, publish date and dismiss reason in one update.
   * - plannedFor: a date moves a new/saved/dismissed idea to Planned (a publish date is what Planned means);
   *   null removes the date and leaves the status alone. Omitted = unchanged.
   * - Leaving Dismissed clears the dismiss reason; dismissing without a reason stores none.
   */
  async updateState(
    id: string,
    userId: string,
    patch: { status?: IdeaStatus; isFavorite?: boolean; plannedFor?: string | null; dismissReason?: string | null }
  ) {
    const dateSent = patch.plannedFor !== undefined;
    const row = await queryOne(
      `UPDATE content_ideas SET
         status = CASE
           WHEN $3::text IS NOT NULL THEN $3::text
           WHEN $5::boolean AND $6::date IS NOT NULL AND status IN ('new', 'saved', 'dismissed') THEN 'planned'
           ELSE status END,
         is_favorite = COALESCE($4, is_favorite),
         planned_for = CASE WHEN $5::boolean THEN $6::date ELSE planned_for END,
         dismiss_reason = CASE
           WHEN COALESCE($3::text, status) = 'dismissed' AND $3::text = 'dismissed' THEN $7::text
           WHEN COALESCE($3::text, status) <> 'dismissed' OR ($5::boolean AND $6::date IS NOT NULL) THEN NULL
           ELSE dismiss_reason END,
         updated_at = now()
       WHERE id = $1 AND user_id = $2 RETURNING id`,
      [id, userId, patch.status ?? null, patch.isFavorite ?? null, dateSent, patch.plannedFor ?? null, patch.dismissReason ?? null]
    );
    return Boolean(row);
  },

  /**
   * Replaces one creative field and records the previous value in history.
   * source 'user' marks the field as the user's own text; 'ai' (an applied AI option) clears that mark.
   */
  async replaceField(
    id: string,
    userId: string,
    field: 'hook' | 'caption' | 'pov',
    value: string,
    previous: string,
    source: 'ai' | 'user' = 'ai'
  ) {
    await query(
      `UPDATE content_ideas SET ${field} = $3,
         history = history || jsonb_build_array(jsonb_build_object('field', $4::text, 'value', $5::text, 'replacedAt', now())),
         edited_fields = CASE WHEN $6::text = 'user' THEN array_append(array_remove(edited_fields, $4::text), $4::text)
                              ELSE array_remove(edited_fields, $4::text) END,
         updated_at = now() WHERE id = $1 AND user_id = $2`,
      [id, userId, value, field, previous, source]
    );
  },

  /** Sets a clip's source range, keeping the AI's first pick so restoreClip can bring it back. */
  async trimClip(ideaId: string, clipId: string, startSec: number, endSec: number, durationSec: number | null) {
    const row = await queryOne(
      `UPDATE idea_clips SET
         ai_start_sec = COALESCE(ai_start_sec, start_sec),
         ai_end_sec = COALESCE(ai_end_sec, end_sec),
         ai_duration_sec = COALESCE(ai_duration_sec, duration_sec),
         start_sec = $3, end_sec = $4, duration_sec = $5
       WHERE id = $2 AND idea_id = $1 RETURNING id`,
      [ideaId, clipId, startSec, endSec, durationSec]
    );
    if (row) await touchAfterClipChange(ideaId);
    return Boolean(row);
  },

  async restoreClip(ideaId: string, clipId: string) {
    const row = await queryOne(
      `UPDATE idea_clips SET start_sec = ai_start_sec, end_sec = ai_end_sec, duration_sec = ai_duration_sec,
         ai_start_sec = NULL, ai_end_sec = NULL, ai_duration_sec = NULL
       WHERE id = $2 AND idea_id = $1 AND ai_start_sec IS NOT NULL RETURNING id`,
      [ideaId, clipId]
    );
    if (row) await touchAfterClipChange(ideaId);
    return Boolean(row);
  },

  /** Titles of ideas dismissed as "already posted", so they aren't suggested again. */
  async listAlreadyPostedTitles(tripId: string): Promise<string[]> {
    const rows = await query<{ title: string }>(
      "SELECT title FROM content_ideas WHERE trip_id = $1 AND status = 'dismissed' AND dismiss_reason = 'already_posted'",
      [tripId]
    );
    return rows.map((r) => r.title);
  },

  async listTitlesForTrip(tripId: string): Promise<string[]> {
    const rows = await query<{ title: string }>(
      "SELECT title FROM content_ideas WHERE trip_id = $1 AND status IN ('saved','planned','completed')",
      [tripId]
    );
    return rows.map((r) => r.title);
  },

  async countsForUser(userId: string) {
    return (await queryOne<{ total: number; saved: number; planned: number; completed: number; favorites: number }>(
      `SELECT count(*) FILTER (WHERE status <> 'dismissed')::int AS total,
              count(*) FILTER (WHERE status = 'saved')::int AS saved,
              count(*) FILTER (WHERE status = 'planned')::int AS planned,
              count(*) FILTER (WHERE status = 'completed')::int AS completed,
              count(*) FILTER (WHERE is_favorite)::int AS favorites
       FROM content_ideas WHERE user_id = $1`,
      [userId]
    ))!;
  },
};
