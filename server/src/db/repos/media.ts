import type {
  AnalysisStatus,
  MediaAnalysis,
  MediaItem,
  MediaProviderId,
  MediaSource,
  MediaStatus,
  MediaType,
  VideoSegment,
} from '../../types/domain.js';
import { mapRow, mapRows } from '../mappers.js';
import { pool, query, queryOne, toVector, withTransaction, type Queryable } from '../pool.js';

export interface NewMediaItem {
  tripId: string;
  userId: string;
  sourceId: string | null;
  provider: MediaProviderId;
  sourceMediaId: string;
  filename: string;
  mediaType: MediaType;
  mimeType: string;
  fileSize?: number | null;
  width?: number | null;
  height?: number | null;
  capturedAt?: string | null;
  stagingKey?: string | null;
  sourceMetadata?: Record<string, unknown>;
}

export interface MediaListFilter {
  tripId?: string;
  mediaType?: MediaType;
  status?: MediaStatus;
  category?: string;
  /** true: only media already used in a (non-dismissed) idea; false: only unused media */
  used?: boolean;
  limit?: number;
  offset?: number;
}

export type MediaWithAnalysis = MediaItem & { analysis: MediaAnalysis | null; segments?: VideoSegment[] };

export const mediaSourcesRepo = {
  async create(input: Omit<MediaSource, 'id' | 'createdAt' | 'updatedAt' | 'itemsDiscovered' | 'error'>) {
    const row = await queryOne(
      `INSERT INTO media_sources (trip_id, user_id, provider, status, external_session_id, picker_uri,
         picker_expires_at, poll_interval_ms) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        input.tripId,
        input.userId,
        input.provider,
        input.status,
        input.externalSessionId,
        input.pickerUri,
        input.pickerExpiresAt,
        input.pollIntervalMs,
      ]
    );
    return mapRow<MediaSource>(row!);
  },
  async get(id: string): Promise<MediaSource | null> {
    const row = await queryOne('SELECT * FROM media_sources WHERE id = $1', [id]);
    return row ? mapRow<MediaSource>(row) : null;
  },
  async listForTrip(tripId: string): Promise<MediaSource[]> {
    return mapRows<MediaSource>(
      await query('SELECT * FROM media_sources WHERE trip_id = $1 ORDER BY created_at DESC', [tripId])
    );
  },
  async update(id: string, patch: Partial<Pick<MediaSource, 'status' | 'itemsDiscovered' | 'error'>>) {
    await query(
      `UPDATE media_sources SET status = COALESCE($2, status), items_discovered = COALESCE($3, items_discovered),
         error = $4, updated_at = now() WHERE id = $1`,
      [id, patch.status ?? null, patch.itemsDiscovered ?? null, patch.error ?? null]
    );
  },
};

export const mediaRepo = {
  /** Idempotent: re-importing the same provider item for a trip returns the existing row. */
  async upsertDiscovered(item: NewMediaItem, client: Queryable = pool): Promise<{ item: MediaItem; created: boolean }> {
    const params = [
      item.tripId,
      item.userId,
      item.sourceId,
      item.provider,
      item.sourceMediaId,
      item.filename,
      item.mediaType,
      item.mimeType,
      item.fileSize ?? null,
      item.width ?? null,
      item.height ?? null,
      item.capturedAt ?? null,
      item.stagingKey ?? null,
      item.sourceMetadata ?? {},
    ];
    const row = await queryOne<Record<string, unknown> & { inserted: boolean }>(
      `INSERT INTO media_items (trip_id, user_id, source_id, provider, source_media_id, filename, media_type,
         mime_type, file_size, width, height, captured_at, staging_key, source_metadata)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       ON CONFLICT (trip_id, provider, source_media_id) DO UPDATE SET
         source_id = EXCLUDED.source_id,
         -- a failed item, or one whose previews expired, is processed again when re-picked
         -- (analysis is cached per version, so re-picking costs no AI tokens)
         status = CASE WHEN media_items.status = 'failed' OR media_items.previews_expired_at IS NOT NULL
                       THEN 'pending' ELSE media_items.status END,
         attempts = CASE WHEN media_items.status = 'failed' OR media_items.previews_expired_at IS NOT NULL
                         THEN 0 ELSE media_items.attempts END,
         source_metadata = EXCLUDED.source_metadata,
         updated_at = now()
       RETURNING *, (xmax = 0) AS inserted`,
      params,
      client
    );
    const { inserted, ...rest } = row!;
    return { item: mapRow<MediaItem>(rest), created: Boolean(inserted) };
  },

  async get(id: string): Promise<MediaItem | null> {
    const row = await queryOne('SELECT * FROM media_items WHERE id = $1', [id]);
    return row ? mapRow<MediaItem>(row) : null;
  },

  async getForUser(id: string, userId: string): Promise<MediaWithAnalysis | null> {
    const row = await queryOne('SELECT * FROM media_items WHERE id = $1 AND user_id = $2', [id, userId]);
    if (!row) return null;
    const item = mapRow<MediaItem>(row);
    const analysis = await analysesRepo.getLatest(id);
    const segments = item.mediaType === 'video' ? await segmentsRepo.listForMedia(id) : [];
    return { ...item, analysis, segments };
  },

  async listForUser(userId: string, f: MediaListFilter): Promise<{ items: MediaWithAnalysis[]; total: number }> {
    const where = ['m.user_id = $1', "m.status <> 'duplicate'"];
    const params: unknown[] = [userId];
    const add = (sql: string, v: unknown) => {
      params.push(v);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (f.tripId) add('m.trip_id = ?', f.tripId);
    if (f.mediaType) add('m.media_type = ?', f.mediaType);
    if (f.status) add('m.status = ?', f.status);
    if (f.category) add('a.category = ?', f.category);
    if (f.used !== undefined) where.push(f.used ? "EXISTS (SELECT 1 FROM idea_clips c JOIN content_ideas i ON i.id = c.idea_id WHERE c.media_id = m.id AND i.status <> 'dismissed')" : "NOT EXISTS (SELECT 1 FROM idea_clips c JOIN content_ideas i ON i.id = c.idea_id WHERE c.media_id = m.id AND i.status <> 'dismissed')");
    const from = `FROM media_items m LEFT JOIN LATERAL (
        SELECT * FROM media_analyses x WHERE x.media_id = m.id ORDER BY x.analysis_version DESC LIMIT 1) a ON true
      WHERE ${where.join(' AND ')}`;
    const total = (await queryOne<{ n: number }>(`SELECT count(*)::int AS n ${from}`, params))!.n;
    params.push(Math.min(f.limit ?? 60, 200), f.offset ?? 0);
    const rows = await query(
      `SELECT m.*, to_jsonb(a) - 'embedding' - 'search_tsv' - 'search_document' AS analysis_json,
         (SELECT count(DISTINCT c.idea_id)::int FROM idea_clips c JOIN content_ideas i ON i.id = c.idea_id
          WHERE c.media_id = m.id AND i.status <> 'dismissed') AS idea_count ${from}
       ORDER BY COALESCE(m.captured_at, m.created_at), m.filename
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    return {
      total,
      items: rows.map((r) => {
        const { analysis_json, ...rest } = r as Record<string, unknown>;
        return {
          ...mapRow<MediaItem>(rest),
          analysis: analysis_json ? mapRow<MediaAnalysis>(analysis_json as Record<string, unknown>) : null,
        };
      }),
    };
  },

  async listIdsByStatus(tripId: string, statuses: MediaStatus[]): Promise<string[]> {
    const rows = await query<{ id: string }>('SELECT id FROM media_items WHERE trip_id = $1 AND status = ANY($2)', [
      tripId,
      statuses,
    ]);
    return rows.map((r) => r.id);
  },

  async listIdsNeedingAnalysis(tripId: string, version: number): Promise<string[]> {
    const rows = await query<{ id: string }>(
      `SELECT id FROM media_items WHERE trip_id = $1 AND status = 'ready'
         AND (analysis_version IS DISTINCT FROM $2 OR analysis_status IN ('pending','failed'))
       ORDER BY created_at`,
      [tripId, version]
    );
    return rows.map((r) => r.id);
  },

  /**
   * Records this item's content hash unless an identical item in the trip already holds it, and returns
   * that item if so. A per-(trip, hash) transaction lock serializes identical files processed in parallel,
   * so exactly one of them wins and the rest become duplicates.
   */
  async claimHash(itemId: string, tripId: string, hash: string): Promise<MediaItem | null> {
    return withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${tripId}:${hash}`]);
      const existing = await client.query(
        `SELECT * FROM media_items WHERE trip_id = $1 AND content_hash = $2 AND id <> $3
           AND status IN ('ready','processing') ORDER BY created_at LIMIT 1`,
        [tripId, hash, itemId]
      );
      if (existing.rows[0]) return mapRow<MediaItem>(existing.rows[0]);
      await client.query('UPDATE media_items SET content_hash = $2, updated_at = now() WHERE id = $1', [itemId, hash]);
      return null;
    });
  },

  async findByHash(tripId: string, hash: string, excludeId: string): Promise<MediaItem | null> {
    const row = await queryOne(
      `SELECT * FROM media_items WHERE trip_id = $1 AND content_hash = $2 AND id <> $3
         AND status IN ('ready','processing') ORDER BY created_at LIMIT 1`,
      [tripId, hash, excludeId]
    );
    return row ? mapRow<MediaItem>(row) : null;
  },

  async update(id: string, patch: Partial<MediaItem>) {
    const columns: Record<string, string> = {
      status: 'status',
      analysisStatus: 'analysis_status',
      analysisVersion: 'analysis_version',
      fileSize: 'file_size',
      width: 'width',
      height: 'height',
      durationSec: 'duration_sec',
      fps: 'fps',
      hasAudio: 'has_audio',
      capturedAt: 'captured_at',
      contentHash: 'content_hash',
      duplicateOf: 'duplicate_of',
      thumbnailKey: 'thumbnail_key',
      previewKey: 'preview_key',
      previewsExpiredAt: 'previews_expired_at',
      previewsCreatedAt: 'previews_created_at',
      stagingKey: 'staging_key',
      error: 'error',
      mimeType: 'mime_type',
    };
    const sets: string[] = [];
    const params: unknown[] = [id];
    for (const [key, col] of Object.entries(columns)) {
      if (key in patch) {
        params.push((patch as Record<string, unknown>)[key]);
        sets.push(`${col} = $${params.length}`);
      }
    }
    if (!sets.length) return;
    await query(`UPDATE media_items SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, params);
  },

  async incrementAttempts(id: string) {
    await query('UPDATE media_items SET attempts = attempts + 1, updated_at = now() WHERE id = $1', [id]);
  },

  /** Atomically claims analysis so two workers never analyze the same item. */
  async claimForAnalysis(id: string, version: number): Promise<boolean> {
    const rows = await query(
      `UPDATE media_items SET analysis_status = 'analyzing', updated_at = now()
       WHERE id = $1 AND status = 'ready' AND analysis_status <> 'analyzing'
         AND NOT (analysis_status = 'analyzed' AND analysis_version = $2)
       RETURNING id`,
      [id, version]
    );
    return rows.length > 0;
  },

  async countAnalyzedForTrip(tripId: string): Promise<number> {
    return (await queryOne<{ n: number }>(
      "SELECT count(*)::int AS n FROM media_items WHERE trip_id = $1 AND analysis_status = 'analyzed'",
      [tripId]
    ))!.n;
  },

  async delete(id: string, userId: string): Promise<MediaItem | null> {
    const row = await queryOne('DELETE FROM media_items WHERE id = $1 AND user_id = $2 RETURNING *', [id, userId]);
    return row ? mapRow<MediaItem>(row) : null;
  },

  /** Recover from crashes: anything stuck mid-flight is reset so a resume can re-enqueue it. */
  async resetStuck(tripId: string) {
    await query("UPDATE media_items SET status = 'pending' WHERE trip_id = $1 AND status = 'processing'", [tripId]);
    await query(
      "UPDATE media_items SET analysis_status = 'pending' WHERE trip_id = $1 AND analysis_status IN ('analyzing','queued')",
      [tripId]
    );
  },
};

export interface NewAnalysis {
  mediaId: string;
  tripId: string;
  analysisVersion: number;
  provider: string;
  model: string;
  isMock: boolean;
  description: string;
  category: string;
  tags: string[];
  locationName: string | null;
  locationConfidence: number | null;
  locationBasis: string;
  visualQuality: string;
  aestheticScore: number;
  openingShotScore: number;
  contentPotential: string[];
  transcript: string | null;
  data: Record<string, unknown>;
  searchDocument: string;
  /** Instagram signals (analysis v2+) */
  hookStrength: number | null;
  crop9x16: number | null;
  crop4x5: number | null;
  textSpace: string | null;
  emotion: string | null;
  formatFit: string[];
  subjectBox: Record<string, number> | null;
}

export interface NewSegment {
  startSec: number;
  endSec: number;
  description: string;
  potential: string[];
  shotType: string | null;
  cameraMovement: string | null;
  qualityScore: number;
  tags: string[];
  searchDocument: string;
  hookStrength: number | null;
  crop9x16: number | null;
  energy: 'static' | 'gentle' | 'dynamic' | null;
  loopable: boolean | null;
  subjectBox: Record<string, number> | null;
}

export const analysesRepo = {
  async getLatest(mediaId: string): Promise<MediaAnalysis | null> {
    const row = await queryOne(
      'SELECT * FROM media_analyses WHERE media_id = $1 ORDER BY analysis_version DESC LIMIT 1',
      [mediaId]
    );
    return row ? mapRow<MediaAnalysis>(row) : null;
  },

  /** Persists an analysis and its segments atomically, replacing any previous row for the same version. */
  async save(a: NewAnalysis, segments: NewSegment[]): Promise<{ analysisId: string; segmentIds: string[] }> {
    return withTransaction(async (client) => {
      await client.query('DELETE FROM media_analyses WHERE media_id = $1 AND analysis_version = $2', [
        a.mediaId,
        a.analysisVersion,
      ]);
      const row = (
        await client.query<{ id: string }>(
          `INSERT INTO media_analyses (media_id, trip_id, analysis_version, provider, model, is_mock, description,
             category, tags, location_name, location_confidence, location_basis, visual_quality, aesthetic_score,
             opening_shot_score, content_potential, transcript, data, search_document, hook_strength, crop_9x16, crop_4x5,
             text_space, emotion, format_fit, subject_box)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26) RETURNING id`,
          [
            a.mediaId,
            a.tripId,
            a.analysisVersion,
            a.provider,
            a.model,
            a.isMock,
            a.description,
            a.category,
            a.tags,
            a.locationName,
            a.locationConfidence,
            a.locationBasis,
            a.visualQuality,
            a.aestheticScore,
            a.openingShotScore,
            a.contentPotential,
            a.transcript,
            a.data,
            a.searchDocument,
            a.hookStrength,
            a.crop9x16,
            a.crop4x5,
            a.textSpace,
            a.emotion,
            a.formatFit ?? [],
            a.subjectBox ? JSON.stringify(a.subjectBox) : null,
          ]
        )
      ).rows[0];
      // Older versions' segments are superseded
      await client.query('DELETE FROM video_segments WHERE media_id = $1', [a.mediaId]);
      const segmentIds: string[] = [];
      for (const s of segments) {
        const seg = await client.query<{ id: string }>(
          `INSERT INTO video_segments (media_id, trip_id, analysis_id, start_sec, end_sec, description, potential,
             shot_type, camera_movement, quality_score, tags, search_document, hook_strength, crop_9x16, energy,
             loopable, subject_box)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id`,
          [
            a.mediaId,
            a.tripId,
            row.id,
            s.startSec,
            s.endSec,
            s.description,
            s.potential,
            s.shotType,
            s.cameraMovement,
            s.qualityScore,
            s.tags,
            s.searchDocument,
            s.hookStrength,
            s.crop9x16,
            s.energy,
            s.loopable,
            s.subjectBox ? JSON.stringify(s.subjectBox) : null,
          ]
        );
        segmentIds.push(seg.rows[0].id);
      }
      await client.query(
        `UPDATE media_items SET analysis_status = 'analyzed', analysis_version = $2, error = NULL, updated_at = now()
         WHERE id = $1`,
        [a.mediaId, a.analysisVersion]
      );
      return { analysisId: row.id, segmentIds };
    });
  },

  async listMissingEmbeddings(tripId: string, limit = 100) {
    const analyses = await query<{ id: string; search_document: string }>(
      `SELECT id, search_document FROM media_analyses WHERE trip_id = $1 AND embedding IS NULL AND search_document <> ''
       LIMIT $2`,
      [tripId, limit]
    );
    const segments = await query<{ id: string; search_document: string }>(
      `SELECT id, search_document FROM video_segments WHERE trip_id = $1 AND embedding IS NULL AND search_document <> ''
       LIMIT $2`,
      [tripId, limit]
    );
    return { analyses, segments };
  },

  async setEmbedding(table: 'media_analyses' | 'video_segments', id: string, values: number[]) {
    await query(`UPDATE ${table} SET embedding = $2::vector WHERE id = $1`, [id, toVector(values)]);
  },
};

export const segmentsRepo = {
  async listForMedia(mediaId: string): Promise<VideoSegment[]> {
    return mapRows<VideoSegment>(
      await query('SELECT * FROM video_segments WHERE media_id = $1 ORDER BY start_sec', [mediaId])
    );
  },
  async listForTrip(tripId: string): Promise<VideoSegment[]> {
    return mapRows<VideoSegment>(
      await query('SELECT * FROM video_segments WHERE trip_id = $1 ORDER BY media_id, start_sec', [tripId])
    );
  },
  async getMany(ids: string[]): Promise<VideoSegment[]> {
    if (!ids.length) return [];
    return mapRows<VideoSegment>(await query('SELECT * FROM video_segments WHERE id = ANY($1)', [ids]));
  },
};

export const eventsRepo = {
  async log(tripId: string, stage: string, message: string, opts: { mediaId?: string; level?: string } = {}) {
    await query('INSERT INTO processing_events (trip_id, media_id, stage, level, message) VALUES ($1,$2,$3,$4,$5)', [
      tripId,
      opts.mediaId ?? null,
      stage,
      opts.level ?? 'info',
      message.slice(0, 1000),
    ]);
  },
  async recent(tripId: string, limit = 30) {
    return mapRows<{ id: number; stage: string; level: string; message: string; mediaId: string | null; createdAt: string }>(
      await query(
        'SELECT id, stage, level, message, media_id, created_at FROM processing_events WHERE trip_id = $1 ORDER BY id DESC LIMIT $2',
        [tripId, limit]
      )
    );
  },
  async recentForUser(userId: string, limit = 15) {
    return mapRows<{ id: number; tripId: string; tripName: string; stage: string; level: string; message: string; createdAt: string }>(
      await query(
        `SELECT e.id, e.trip_id, t.name AS trip_name, e.stage, e.level, e.message, e.created_at
         FROM processing_events e JOIN trips t ON t.id = e.trip_id WHERE t.user_id = $1 ORDER BY e.id DESC LIMIT $2`,
        [userId, limit]
      )
    );
  },
};

export type { AnalysisStatus };
