import { getAIProvider, metered } from '../ai/registry.js';
import { query, toVector } from '../db/pool.js';
import { mapRows } from '../db/mappers.js';
import { childLogger } from '../lib/logger.js';

const log = childLogger('search');

export interface SearchFilters {
  tripId?: string;
  destination?: string;
  mediaType?: 'photo' | 'video';
  category?: string;
  visualQuality?: 'low' | 'medium' | 'high';
  contentPotential?: string;
  from?: string;
  to?: string;
  /** Only moments with hook strength >= this (0-100) */
  minHook?: number;
  /** Only media/segments whose main subject survives a 9:16 crop */
  verticalSafe?: boolean;
  /** true: only media used in a (non-dismissed) idea; false: only unused */
  used?: boolean;
  /** keyword skips the query embedding so results come back instantly; full adds semantic matches */
  mode?: 'keyword' | 'full';
  limit?: number;
}

export interface SearchHit {
  kind: 'media' | 'segment';
  mediaId: string;
  segmentId: string | null;
  tripId: string;
  tripName: string;
  filename: string;
  mediaType: 'photo' | 'video';
  durationSec: number | null;
  startSec: number | null;
  endSec: number | null;
  description: string;
  category: string;
  tags: string[];
  potential: string[];
  quality: number;
  hookStrength: number | null;
  crop9x16: number | null;
  isMock: boolean;
  score: number;
  matchedBy: string[];
}

const OPENING = /\b(open(ing|er)?|first shot|intro|hook shot|start(ing)? shot)\b/i;

/**
 * Hybrid retrieval over photo/video analyses and individual video segments:
 * score = 0.6·cosine(embedding) + 0.25·normalized full-text rank + 0.15·quality (+ opening-shot boost).
 * Reads stored analyses only; nothing is re-analyzed.
 */
export async function searchMedia(userId: string, q: string, f: SearchFilters = {}): Promise<{ hits: SearchHit[]; semantic: boolean }> {
  const provider = getAIProvider();
  let vec: string | null = null;
  if (f.mode !== 'keyword') {
    try {
      const res = await metered({ userId, tripId: f.tripId ?? null, operation: 'search_embed' }, (p) => p.embed([q], 'query'));
      vec = toVector(res.result[0]);
    } catch (err) {
      log.warn({ err: (err as Error).message }, 'Query embedding failed; falling back to full-text search');
    }
  }
  const minSim = provider.isMock ? 0.15 : 0.45;
  const openingBoost = OPENING.test(q);

  const params: unknown[] = [userId, vec, q, minSim];
  const cond: string[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    cond.push(sql.replaceAll('?', `$${params.length}`));
  };
  if (f.tripId) add('m.trip_id = ?', f.tripId);
  if (f.destination) add('(t.destination ILIKE ? OR a.location_name ILIKE ?)', `%${f.destination}%`);
  if (f.mediaType) add('m.media_type = ?', f.mediaType);
  if (f.category) add('a.category = ?', f.category);
  if (f.visualQuality) add('a.visual_quality = ?', f.visualQuality);
  if (f.from) add('COALESCE(m.captured_at, m.created_at) >= ?::timestamptz', f.from);
  if (f.to) add("COALESCE(m.captured_at, m.created_at) < (?::date + interval '1 day')", f.to);
  if (f.used !== undefined) cond.push(f.used ? "EXISTS (SELECT 1 FROM idea_clips c JOIN content_ideas i ON i.id = c.idea_id WHERE c.media_id = m.id AND i.status <> 'dismissed')" : "NOT EXISTS (SELECT 1 FROM idea_clips c JOIN content_ideas i ON i.id = c.idea_id WHERE c.media_id = m.id AND i.status <> 'dismissed')");
  const potentialIdx = f.contentPotential ? (params.push(`%${f.contentPotential}%`), params.length) : null;
  const extra = cond.length ? `AND ${cond.join(' AND ')}` : '';

  const potentialMedia = potentialIdx ? `AND EXISTS (SELECT 1 FROM unnest(a.content_potential) p WHERE p ILIKE $${potentialIdx})` : '';
  const potentialSeg = potentialIdx ? `AND EXISTS (SELECT 1 FROM unnest(s.potential) p WHERE p ILIKE $${potentialIdx})` : '';
  // Instagram filters apply per branch: whole-media rows use the analysis, segments their own signals
  const hookIdx = typeof f.minHook === 'number' ? (params.push(f.minHook), params.length) : null;
  const igMedia = [hookIdx ? `AND a.hook_strength >= $${hookIdx}` : '', f.verticalSafe ? 'AND a.crop_9x16 >= 90' : ''].join(' ');
  const igSeg = [hookIdx ? `AND s.hook_strength >= $${hookIdx}` : '', f.verticalSafe ? 'AND s.crop_9x16 >= 90' : ''].join(' ');
  params.push(Math.min(f.limit ?? 40, 100));
  const limitIdx = params.length;

  const sql = `
    WITH q AS (SELECT $2::vector AS v, websearch_to_tsquery('english', $3) AS tq),
    base AS (
      SELECT 'media' AS kind, m.id AS media_id, NULL::uuid AS segment_id, m.trip_id, t.name AS trip_name, m.filename,
             m.media_type, m.duration_sec, NULL::float8 AS start_sec, NULL::float8 AS end_sec, a.description, a.category,
             a.tags, a.content_potential AS potential, a.aesthetic_score AS quality, a.opening_shot_score AS opener, a.is_mock,
             a.hook_strength, a.crop_9x16,
             CASE WHEN a.embedding IS NULL OR q.v IS NULL THEN 0 ELSE 1 - (a.embedding <=> q.v) END AS vsim,
             ts_rank(a.search_tsv, q.tq) AS trank, a.search_tsv @@ q.tq AS text_match
      FROM media_analyses a
      JOIN media_items m ON m.id = a.media_id AND m.analysis_version = a.analysis_version
      JOIN trips t ON t.id = m.trip_id, q
      WHERE m.user_id = $1 AND m.status = 'ready' ${extra} ${potentialMedia} ${igMedia}
      UNION ALL
      SELECT 'segment', m.id, s.id, m.trip_id, t.name, m.filename, m.media_type, m.duration_sec, s.start_sec, s.end_sec,
             s.description, a.category, s.tags, s.potential, s.quality_score, a.opening_shot_score, a.is_mock,
             s.hook_strength, s.crop_9x16,
             CASE WHEN s.embedding IS NULL OR q.v IS NULL THEN 0 ELSE 1 - (s.embedding <=> q.v) END,
             ts_rank(s.search_tsv, q.tq), s.search_tsv @@ q.tq
      FROM video_segments s
      JOIN media_items m ON m.id = s.media_id
      JOIN media_analyses a ON a.id = s.analysis_id
      JOIN trips t ON t.id = m.trip_id, q
      WHERE m.user_id = $1 AND m.status = 'ready' ${extra} ${potentialSeg} ${igSeg}
    )
    SELECT *, (0.6 * vsim + 0.25 * LEAST(trank * 10, 1) + 0.15 * quality / 100.0
               ${openingBoost ? "+ CASE WHEN EXISTS (SELECT 1 FROM unnest(potential) p WHERE p ILIKE '%open%') THEN 0.15 ELSE 0 END + 0.1 * opener / 100.0" : ''}) AS score
    FROM base
    WHERE vsim >= $4 OR text_match
    ORDER BY score DESC
    LIMIT $${limitIdx}`;

  const rows = await query(sql, params);
  const hits = mapRows<SearchHit & { vsim: number; trank: number; textMatch: boolean; opener: number }>(rows).map((r) => {
    const { vsim, trank, textMatch, opener, ...hit } = r;
    void trank;
    void opener;
    return {
      ...hit,
      score: Math.round(Number(hit.score) * 1000) / 1000,
      matchedBy: [vsim >= minSim ? 'meaning' : '', textMatch ? 'keywords' : ''].filter(Boolean),
    };
  });
  return { hits, semantic: Boolean(vec) };
}
