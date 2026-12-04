import { CROP_ASPECT, type CropTarget } from './formats.js';

/** Main subject bounding box, normalized 0..1 in the displayed (rotation-corrected) frame. */
export interface SubjectBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface CropFit {
  target: CropTarget;
  /** 0-100: how much of the subject survives the best crop window */
  score: number;
  safe: boolean;
  /** Fraction of the frame width (or height) the crop keeps */
  keptFraction: number;
  /** Best crop window center along the cropped axis, normalized 0..1 */
  center: number;
  axis: 'x' | 'y' | 'none';
  reason: string;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function normalizeBox(b: SubjectBox | null | undefined): SubjectBox | null {
  if (!b) return null;
  const vals = [b.x0, b.y0, b.x1, b.y1];
  if (vals.some((v) => typeof v !== 'number' || !Number.isFinite(v))) return null;
  const box = {
    x0: clamp01(Math.min(b.x0, b.x1)),
    x1: clamp01(Math.max(b.x0, b.x1)),
    y0: clamp01(Math.min(b.y0, b.y1)),
    y1: clamp01(Math.max(b.y0, b.y1)),
  };
  return box.x1 - box.x0 < 0.01 || box.y1 - box.y0 < 0.01 ? null : box;
}

/**
 * Finds the best crop window for an Instagram aspect ratio and scores how much of the main subject
 * it keeps. Pure geometry: the AI only reports where the subject is.
 */
export function cropFit(width: number, height: number, subject: SubjectBox | null | undefined, target: CropTarget): CropFit {
  const want = CROP_ASPECT[target];
  if (!(width > 0) || !(height > 0)) {
    return { target, score: 50, safe: false, keptFraction: 1, center: 0.5, axis: 'none', reason: 'Unknown dimensions' };
  }
  const have = width / height;
  if (Math.abs(have - want) / want < 0.03) {
    return { target, score: 100, safe: true, keptFraction: 1, center: 0.5, axis: 'none', reason: `Already ${target}` };
  }
  // Wider than the target → crop the sides (x); taller → crop top/bottom (y)
  const axis: 'x' | 'y' = have > want ? 'x' : 'y';
  const kept = axis === 'x' ? want / have : have / want;
  const box = normalizeBox(subject);

  if (!box) {
    // Scenery without one subject: a centered crop usually works if most of the frame survives
    const score = Math.round(Math.min(85, 40 + kept * 60));
    return { target, score, safe: kept >= 0.5, keptFraction: round3(kept), center: 0.5, axis, reason: 'No single subject; centered crop' };
  }

  const lo = axis === 'x' ? box.x0 : box.y0;
  const hi = axis === 'x' ? box.x1 : box.y1;
  const subjectSize = hi - lo;
  const half = kept / 2;
  // Center the window on the subject, then keep it inside the frame
  const center = Math.min(1 - half, Math.max(half, (lo + hi) / 2));
  const overlap = Math.max(0, Math.min(hi, center + half) - Math.max(lo, center - half));
  const coverage = overlap / subjectSize;
  const score = Math.round(coverage * 100);
  const safe = coverage >= 0.9;
  const reason = safe
    ? subjectSize > kept * 0.9
      ? 'Subject fits, but tightly'
      : 'Subject fits comfortably'
    : `Crop cuts off ${Math.round((1 - coverage) * 100)}% of the subject`;
  return { target, score, safe, keptFraction: round3(kept), center: round3(center), axis, reason };
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}
