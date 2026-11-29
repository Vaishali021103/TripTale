import { query } from '../db/pool.js';

export interface CatalogEntry {
  ref: string;
  mediaId: string;
  segmentId: string | null;
  mediaType: 'photo' | 'video';
  filename: string;
  category: string;
  quality: number;
  openingShot: number;
  description: string;
  potential: string[];
  startSec: number | null;
  endSec: number | null;
  durationSec: number | null;
  capturedAt: string | null;
}

export interface Catalog {
  entries: CatalogEntry[];
  byRef: Map<string, CatalogEntry>;
  /** Whole-video refs (V<n>) for validating clips that reference a full video */
  videos: Map<string, CatalogEntry>;
  text: string;
  stats: { photos: number; videos: number; segments: number; categories: Record<string, number>; truncated: boolean };
}

interface Row {
  media_id: string;
  media_type: 'photo' | 'video';
  filename: string;
  duration_sec: number | null;
  captured_at: Date | null;
  category: string;
  description: string;
  aesthetic_score: number;
  opening_shot_score: number;
  content_potential: string[];
}

interface SegRow {
  id: string;
  media_id: string;
  start_sec: number;
  end_sec: number;
  description: string;
  potential: string[];
  quality_score: number;
  camera_movement: string | null;
}

const clean = (s: string, max: number) => s.replace(/\s+/g, ' ').replace(/\|/g, '/').slice(0, max);

/** Round-robin across categories by quality so the catalog stays diverse when capped. */
export function diversePick<T extends { category: string; quality: number }>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const buckets = new Map<string, T[]>();
  for (const it of [...items].sort((a, b) => b.quality - a.quality)) {
    buckets.set(it.category, [...(buckets.get(it.category) ?? []), it]);
  }
  const out: T[] = [];
  while (out.length < max) {
    let progressed = false;
    for (const list of buckets.values()) {
      const next = list.shift();
      if (next) {
        out.push(next);
        progressed = true;
        if (out.length >= max) break;
      }
    }
    if (!progressed) break;
  }
  return out;
}

/**
 * Builds the compact, token-efficient media catalog the strategist reasons over. Short refs
 * (P1, V2, V2S3) are mapped back to real IDs during grounding validation.
 */
export async function buildCatalog(tripId: string, maxEntries = 220): Promise<Catalog> {
  const media = await query<Row>(
    `SELECT m.id AS media_id, m.media_type, m.filename, m.duration_sec, m.captured_at, a.category, a.description,
            a.aesthetic_score, a.opening_shot_score, a.content_potential
     FROM media_items m JOIN LATERAL (
       SELECT * FROM media_analyses x WHERE x.media_id = m.id ORDER BY analysis_version DESC LIMIT 1) a ON true
     WHERE m.trip_id = $1 AND m.status = 'ready'
     ORDER BY COALESCE(m.captured_at, m.created_at), m.filename`,
    [tripId]
  );
  const segs = await query<SegRow>(
    `SELECT id, media_id, start_sec, end_sec, description, potential, quality_score, camera_movement
     FROM video_segments WHERE trip_id = $1 ORDER BY media_id, start_sec`,
    [tripId]
  );

  const all: CatalogEntry[] = [];
  const videos = new Map<string, CatalogEntry>();
  let p = 0;
  let v = 0;
  for (const m of media) {
    const base = {
      mediaId: m.media_id,
      mediaType: m.media_type,
      filename: m.filename,
      category: m.category,
      durationSec: m.duration_sec,
      capturedAt: m.captured_at ? m.captured_at.toISOString() : null,
      openingShot: m.opening_shot_score,
    };
    if (m.media_type === 'photo') {
      all.push({
        ...base,
        ref: `P${++p}`,
        segmentId: null,
        quality: m.aesthetic_score,
        description: m.description,
        potential: m.content_potential,
        startSec: null,
        endSec: null,
      });
      continue;
    }
    const vRef = `V${++v}`;
    const whole: CatalogEntry = {
      ...base,
      ref: vRef,
      segmentId: null,
      quality: m.aesthetic_score,
      description: m.description,
      potential: m.content_potential,
      startSec: null,
      endSec: null,
    };
    videos.set(vRef, whole);
    const mine = segs.filter((s) => s.media_id === m.media_id);
    if (!mine.length) {
      all.push(whole);
      continue;
    }
    mine.forEach((s, i) =>
      all.push({
        ...base,
        ref: `${vRef}S${i + 1}`,
        segmentId: s.id,
        quality: s.quality_score,
        description: `${s.description}${s.camera_movement ? ` (camera: ${s.camera_movement})` : ''}`,
        potential: s.potential,
        startSec: s.start_sec,
        endSec: s.end_sec,
      })
    );
  }

  const entries = diversePick(all, maxEntries);
  const kept = new Set(entries.map((e) => e.ref));
  const ordered = all.filter((e) => kept.has(e.ref)); // keep chronological order for the model
  const categories: Record<string, number> = {};
  for (const e of all) categories[e.category] = (categories[e.category] ?? 0) + 1;

  const lines = ordered.map((e) => {
    const timing =
      e.mediaType === 'photo'
        ? 'photo'
        : e.startSec !== null
          ? `${e.startSec.toFixed(1)}-${e.endSec!.toFixed(1)}s of ${e.durationSec?.toFixed(1)}s`
          : `whole video ${e.durationSec?.toFixed(1)}s`;
    return [
      e.ref,
      `${e.mediaType} "${clean(e.filename, 60)}"`,
      timing,
      `q${e.quality}${e.openingShot >= 70 ? ` opener${e.openingShot}` : ''}`,
      e.category,
      clean(e.description, 180),
      e.potential.length ? `potential: ${clean(e.potential.join(', '), 100)}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
  });

  const summary = `Library: ${p} photos, ${v} videos, ${segs.length} video segments. Categories: ${Object.entries(categories)
    .sort((a, b) => b[1] - a[1])
    .map(([c, n]) => `${c} ${n}`)
    .join(', ')}.${entries.length < all.length ? ` Showing the ${entries.length} strongest/most diverse of ${all.length} entries.` : ''}`;

  return {
    entries: ordered,
    byRef: new Map(ordered.map((e) => [e.ref, e])),
    videos,
    text: [summary, ...lines].join('\n'),
    stats: { photos: p, videos: v, segments: segs.length, categories, truncated: entries.length < all.length },
  };
}
