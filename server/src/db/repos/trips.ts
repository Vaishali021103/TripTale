import type { Trip } from '../../types/domain.js';
import { mapRow, mapRows } from '../mappers.js';
import { query, queryOne } from '../pool.js';

export interface TripStats {
  photos: number;
  videos: number;
  ready: number;
  failed: number;
  duplicates: number;
  processing: number;
  analyzed: number;
  analysisPending: number;
  analysisFailed: number;
  segments: number;
  ideas: number;
  savedIdeas: number;
}

export type TripWithStats = Trip & { stats: TripStats; coverThumbnailMediaId: string | null };

const STATS_SQL = `
  SELECT t.*,
    (SELECT json_build_object(
      'photos', count(*) FILTER (WHERE m.media_type = 'photo' AND m.status <> 'duplicate'),
      'videos', count(*) FILTER (WHERE m.media_type = 'video' AND m.status <> 'duplicate'),
      'ready', count(*) FILTER (WHERE m.status = 'ready'),
      'failed', count(*) FILTER (WHERE m.status = 'failed'),
      'duplicates', count(*) FILTER (WHERE m.status = 'duplicate'),
      'processing', count(*) FILTER (WHERE m.status IN ('pending','processing')),
      'analyzed', count(*) FILTER (WHERE m.analysis_status = 'analyzed'),
      'analysisPending', count(*) FILTER (WHERE m.status = 'ready' AND m.analysis_status IN ('pending','queued','analyzing')),
      'analysisFailed', count(*) FILTER (WHERE m.analysis_status = 'failed'),
      'segments', (SELECT count(*) FROM video_segments s WHERE s.trip_id = t.id),
      'ideas', (SELECT count(*) FROM content_ideas i WHERE i.trip_id = t.id AND i.status <> 'dismissed'),
      'savedIdeas', (SELECT count(*) FROM content_ideas i WHERE i.trip_id = t.id AND (i.status IN ('saved','planned','completed') OR i.is_favorite))
    ) FROM media_items m WHERE m.trip_id = t.id) AS stats,
    COALESCE(t.cover_media_id, (SELECT m2.id FROM media_items m2 WHERE m2.trip_id = t.id AND m2.thumbnail_key IS NOT NULL
       ORDER BY m2.created_at LIMIT 1)) AS cover_thumbnail_media_id
  FROM trips t`;

export const tripsRepo = {
  async listForUser(userId: string): Promise<TripWithStats[]> {
    const rows = await query(`${STATS_SQL} WHERE t.user_id = $1 ORDER BY t.created_at DESC`, [userId]);
    return mapRows<TripWithStats>(rows);
  },

  async getForUser(id: string, userId: string): Promise<TripWithStats | null> {
    const row = await queryOne(`${STATS_SQL} WHERE t.id = $1 AND t.user_id = $2`, [id, userId]);
    return row ? mapRow<TripWithStats>(row) : null;
  },

  async getById(id: string): Promise<Trip | null> {
    const row = await queryOne('SELECT * FROM trips WHERE id = $1', [id]);
    return row ? mapRow<Trip>(row) : null;
  },

  async create(
    userId: string,
    input: Pick<Trip, 'name' | 'destination' | 'description' | 'startDate' | 'endDate' | 'albumUrl'>
  ): Promise<Trip> {
    const row = await queryOne(
      `INSERT INTO trips (user_id, name, destination, description, start_date, end_date, album_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [userId, input.name, input.destination, input.description, input.startDate, input.endDate, input.albumUrl]
    );
    return mapRow<Trip>(row!);
  },

  async update(id: string, userId: string, patch: Partial<Trip>): Promise<Trip | null> {
    const columns: Record<string, string> = {
      name: 'name',
      destination: 'destination',
      description: 'description',
      startDate: 'start_date',
      endDate: 'end_date',
      albumUrl: 'album_url',
      coverMediaId: 'cover_media_id',
      aiSummary: 'ai_summary',
    };
    const sets: string[] = [];
    const params: unknown[] = [id, userId];
    for (const [key, col] of Object.entries(columns)) {
      if (key in patch) {
        params.push((patch as Record<string, unknown>)[key]);
        sets.push(`${col} = $${params.length}`);
      }
    }
    if (sets.length === 0) return this.getById(id);
    const row = await queryOne(
      `UPDATE trips SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING *`,
      params
    );
    return row ? mapRow<Trip>(row) : null;
  },

  async delete(id: string, userId: string): Promise<boolean> {
    const rows = await query('DELETE FROM trips WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
    return rows.length > 0;
  },
};
