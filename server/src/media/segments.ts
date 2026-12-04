import type { RawSegment } from '../ai/schemas.js';

export interface ValidSegment {
  startSec: number;
  endSec: number;
  description: string;
  potential: string[];
  shotType: string | null;
  cameraMovement: string | null;
  qualityScore: number;
  tags: string[];
  hookStrength: number | null;
  subjectBox: { x0: number; y0: number; x1: number; y1: number } | null;
  loopable: boolean | null;
}

export interface SegmentValidationReport {
  segments: ValidSegment[];
  dropped: Array<{ segment: RawSegment; reason: string }>;
  clamped: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Validates model-proposed segments against the real (ffprobe) duration:
 * non-finite or out-of-range values are dropped, ends are clamped to the duration,
 * too-short segments are dropped, and heavily overlapping duplicates keep the better one.
 */
export function validateSegments(
  raw: RawSegment[],
  durationSec: number,
  opts: { minLengthSec?: number; maxLengthSec?: number; overlapRatio?: number } = {}
): SegmentValidationReport {
  const minLen = opts.minLengthSec ?? 0.5;
  const maxLen = opts.maxLengthSec ?? 60;
  const overlapRatio = opts.overlapRatio ?? 0.8;
  const dropped: SegmentValidationReport['dropped'] = [];
  let clamped = 0;
  const candidates: ValidSegment[] = [];
  const origin = new Map<ValidSegment, RawSegment>();

  for (const s of raw) {
    let start = Number(s.start_sec);
    let end = Number(s.end_sec);
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      dropped.push({ segment: s, reason: 'non-numeric timestamp' });
      continue;
    }
    if (end < start) [start, end] = [end, start];
    if (start < 0) {
      start = 0;
      clamped++;
    }
    if (start >= durationSec) {
      dropped.push({ segment: s, reason: `starts after video end (${durationSec}s)` });
      continue;
    }
    if (end > durationSec) {
      end = durationSec;
      clamped++;
    }
    if (end - start > maxLen) {
      end = start + maxLen;
      clamped++;
    }
    start = round1(start);
    end = Math.min(round1(end), durationSec);
    if (end - start < minLen) {
      dropped.push({ segment: s, reason: 'too short' });
      continue;
    }
    const seg: ValidSegment = {
      startSec: start,
      endSec: end,
      description: s.description.trim(),
      potential: s.potential,
      shotType: s.shot_type,
      cameraMovement: s.camera_movement,
      qualityScore: Math.round(Math.min(100, Math.max(0, s.quality_score))),
      tags: s.tags.map((t) => t.toLowerCase()),
      hookStrength: typeof s.hook_strength === 'number' ? Math.round(Math.min(100, Math.max(0, s.hook_strength))) : null,
      subjectBox: s.subject_box ?? null,
      loopable: typeof s.loopable === 'boolean' ? s.loopable : null,
    };
    candidates.push(seg);
    origin.set(seg, s);
  }

  // Resolve near-duplicates: best quality first, reject ones mostly covered by an accepted segment
  const accepted: ValidSegment[] = [];
  for (const c of [...candidates].sort((a, b) => b.qualityScore - a.qualityScore)) {
    const dup = accepted.find((a) => {
      const overlap = Math.min(a.endSec, c.endSec) - Math.max(a.startSec, c.startSec);
      return overlap > 0 && overlap / Math.min(a.endSec - a.startSec, c.endSec - c.startSec) >= overlapRatio;
    });
    if (dup) dropped.push({ segment: origin.get(c)!, reason: 'duplicate of overlapping segment' });
    else accepted.push(c);
  }
  accepted.sort((a, b) => a.startSec - b.startSec);
  return { segments: accepted, dropped, clamped };
}

export function formatTimestamp(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Motion level for a mean frame-difference score (same thresholds as motionWindows). */
export function energyLevel(meanScore: number | null): 'static' | 'gentle' | 'dynamic' | null {
  if (meanScore === null) return null;
  return meanScore < 0.02 ? 'static' : meanScore < 0.08 ? 'gentle' : 'dynamic';
}

/** Converts a measured motion profile into labeled windows for the prompt. */
export function motionWindows(
  samples: Array<{ t: number; score: number }>,
  durationSec: number,
  windowSec = 3
): Array<{ startSec: number; endSec: number; level: 'static' | 'gentle' | 'dynamic' }> {
  const out: Array<{ startSec: number; endSec: number; level: 'static' | 'gentle' | 'dynamic' }> = [];
  for (let start = 0; start < durationSec; start += windowSec) {
    const end = Math.min(durationSec, start + windowSec);
    const w = samples.filter((s) => s.t >= start && s.t < end);
    if (!w.length) continue;
    const mean = w.reduce((a, s) => a + s.score, 0) / w.length;
    const level = mean < 0.02 ? 'static' : mean < 0.08 ? 'gentle' : 'dynamic';
    const prev = out[out.length - 1];
    if (prev && prev.level === level && prev.endSec === start) prev.endSec = end;
    else out.push({ startSec: start, endSec: end, level });
  }
  return out;
}
