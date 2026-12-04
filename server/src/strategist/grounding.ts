import type { StrategistClipOutput, StrategistIdeaOutput } from '../ai/schemas.js';
import type { Catalog, CatalogEntry } from './catalog.js';

export interface GroundedClip {
  entry: CatalogEntry;
  mediaId: string;
  segmentId: string | null;
  position: number;
  startSec: number | null;
  endSec: number | null;
  role: string | null;
  note: string | null;
  /** The model's instructions for this clip (text, duration, transition, sticker) */
  raw: Partial<StrategistClipOutput>;
}

export interface GroundingResult {
  clips: GroundedClip[];
  dropped: Array<{ ref: string; reason: string }>;
}

const TOLERANCE = 0.25;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Resolves a ref; whole-video refs ("V3") are allowed even when segments exist. */
function resolve(ref: string, catalog: Catalog): CatalogEntry | null {
  const r = ref.trim().toUpperCase();
  return catalog.byRef.get(r) ?? catalog.videos.get(r) ?? null;
}

/**
 * Guarantees every recommended clip maps to an existing media item and that every timestamp lies
 * within the real segment (or the real video duration). Anything that can't be grounded is dropped.
 */
export function groundClips(idea: { clips: Array<Pick<StrategistIdeaOutput['clips'][number], 'ref' | 'start_sec' | 'end_sec' | 'role' | 'note'> & Partial<StrategistClipOutput>> }, catalog: Catalog): GroundingResult {
  const clips: GroundedClip[] = [];
  const dropped: GroundingResult['dropped'] = [];
  const seen = new Set<string>();

  for (const c of idea.clips) {
    const entry = resolve(c.ref, catalog);
    if (!entry) {
      dropped.push({ ref: c.ref, reason: 'reference not in media library' });
      continue;
    }
    let start: number | null = null;
    let end: number | null = null;

    if (entry.mediaType === 'video') {
      const lo = entry.startSec ?? 0;
      const hi = entry.endSec ?? entry.durationSec ?? 0;
      if (hi <= lo) {
        dropped.push({ ref: c.ref, reason: 'video has no valid duration' });
        continue;
      }
      start = lo;
      end = hi;
      const s = c.start_sec;
      const e = c.end_sec;
      if (s !== null && e !== null && Number.isFinite(s) && Number.isFinite(e) && e > s) {
        // Accept a tighter in/out point only when it lies inside the real bounds
        if (s >= lo - TOLERANCE && e <= hi + TOLERANCE) {
          start = Math.max(lo, s);
          end = Math.min(hi, e);
        }
      }
      start = round1(start);
      end = round1(end);
      if (end - start < 0.5) {
        start = round1(lo);
        end = round1(hi);
      }
    }

    const key = `${entry.mediaId}:${start}:${end}`;
    if (seen.has(key)) {
      dropped.push({ ref: c.ref, reason: 'duplicate clip' });
      continue;
    }
    seen.add(key);
    clips.push({
      entry,
      mediaId: entry.mediaId,
      segmentId: entry.segmentId,
      position: clips.length,
      startSec: start,
      endSec: end,
      role: c.role || null,
      note: c.note || null,
      raw: c,
    });
  }
  return { clips, dropped };
}

export function resolveRef(ref: string, catalog: Catalog): CatalogEntry | null {
  return resolve(ref, catalog);
}

const fmt = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/**
 * Replaces internal catalog refs (P3, V1S2, V4) that leak into user-facing text with what they point to,
 * e.g. "IMG_9773.HEIC" or "IMG_5620.MOV (00:03-00:08)". Unknown refs are left untouched.
 */
export function humanizeRefs(text: string, catalog: Catalog): string {
  return text.replace(/\b(?:photo |video |segment |clip )?(P\d+|V\d+S\d+|V\d+)\b/gi, (match, ref: string) => {
    const e = catalog.byRef.get(ref.toUpperCase()) ?? catalog.videos.get(ref.toUpperCase());
    if (!e) return match;
    return e.startSec !== null && e.endSec !== null ? `${e.filename} (${fmt(e.startSec)}-${fmt(e.endSec)})` : e.filename;
  });
}
