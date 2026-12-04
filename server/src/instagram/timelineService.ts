import { query } from '../db/pool.js';
import { buildTimeline, type Timeline } from './timeline.js';

/** Day/stop timeline for a trip, computed on read (cheap and always consistent with the media). */
export async function getTripTimeline(tripId: string): Promise<Timeline> {
  const rows = await query<{ id: string; media_type: 'photo' | 'video'; captured_at: Date | null; category: string | null; quality: number | null }>(
    `SELECT m.id, m.media_type, m.captured_at, a.category, a.aesthetic_score AS quality
     FROM media_items m
     LEFT JOIN LATERAL (SELECT category, aesthetic_score FROM media_analyses x WHERE x.media_id = m.id
                        ORDER BY analysis_version DESC LIMIT 1) a ON true
     WHERE m.trip_id = $1 AND m.status = 'ready'`,
    [tripId]
  );
  return buildTimeline(
    rows.map((r) => ({
      id: r.id,
      mediaType: r.media_type,
      capturedAt: r.captured_at ? r.captured_at.toISOString() : null,
      category: r.category,
      quality: r.quality,
    }))
  );
}

/** mediaId → 0-based day index, for the strategist catalog. */
export function dayIndexMap(timeline: Timeline): Map<string, number> {
  const map = new Map<string, number>();
  for (const d of timeline.days) for (const s of d.stops) for (const id of s.mediaIds) map.set(id, d.dayIndex);
  return map;
}
