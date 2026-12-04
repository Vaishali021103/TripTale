import { describe, expect, it } from 'vitest';
import { InstagramSignalsSchema, PhotoAnalysisSchema, VideoAnalysisSchema, fitToSchema, toModelSchema } from '../../src/ai/schemas.js';
import { cropFit, normalizeBox } from '../../src/instagram/crop.js';
import { INSTAGRAM } from '../../src/instagram/formats.js';
import { buildTimeline } from '../../src/instagram/timeline.js';
import { startupHint } from '../../src/lib/startupHint.js';
import { energyLevel } from '../../src/media/segments.js';

describe('cropFit (9:16 / 4:5 crop safety)', () => {
  it('treats media that is already the target ratio as perfectly safe', () => {
    expect(cropFit(1080, 1920, null, '9x16')).toMatchObject({ score: 100, safe: true, axis: 'none' });
    expect(cropFit(1080, 1350, null, '4x5')).toMatchObject({ score: 100, safe: true });
  });

  it('keeps a centered subject when cropping a 16:9 frame to 9:16', () => {
    // 16:9 → 9:16 keeps 31.6% of the width
    const fit = cropFit(1920, 1080, { x0: 0.42, y0: 0.2, x1: 0.58, y1: 0.9 }, '9x16');
    expect(fit.axis).toBe('x');
    expect(fit.keptFraction).toBeCloseTo(0.316, 2);
    expect(fit.safe).toBe(true);
    expect(fit.score).toBe(100);
  });

  it('slides the window to an off-center subject instead of always cropping the middle', () => {
    const fit = cropFit(1920, 1080, { x0: 0.05, y0: 0.3, x1: 0.2, y1: 0.8 }, '9x16');
    expect(fit.safe).toBe(true);
    expect(fit.center).toBeCloseTo(0.158, 2); // clamped to the left edge of the frame
  });

  it('flags a wide subject that cannot fit a vertical crop', () => {
    const fit = cropFit(1920, 1080, { x0: 0.1, y0: 0.3, x1: 0.9, y1: 0.7 }, '9x16');
    expect(fit.safe).toBe(false);
    expect(fit.score).toBe(40); // 0.316 of 0.8 width kept
    expect(fit.reason).toMatch(/cuts off 60%/);
  });

  it('crops top/bottom for frames taller than the target', () => {
    // 9:16 portrait → 4:5 keeps 70.3% of the height
    const fit = cropFit(1080, 1920, { x0: 0.3, y0: 0.05, x1: 0.7, y1: 0.25 }, '4x5');
    expect(fit.axis).toBe('y');
    expect(fit.safe).toBe(true);
  });

  it('scores scenery without a single subject by how much frame survives', () => {
    const portraitish = cropFit(1440, 1920, null, '9x16'); // 3:4 → 9:16 keeps 75%
    const landscape = cropFit(1920, 1080, null, '9x16'); // keeps 31.6%
    expect(portraitish.safe).toBe(true);
    expect(landscape.safe).toBe(false);
    expect(portraitish.score).toBeGreaterThan(landscape.score);
  });

  it('ignores malformed subject boxes from the model', () => {
    expect(normalizeBox({ x0: Number.NaN, y0: 0, x1: 1, y1: 1 })).toBeNull();
    expect(normalizeBox({ x0: 0.9, y0: 0.9, x1: 0.1, y1: 0.1 })).toEqual({ x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.9 }); // swapped corners
    expect(normalizeBox({ x0: -0.5, y0: 0, x1: 1.4, y1: 0.5 })).toEqual({ x0: 0, y0: 0, x1: 1, y1: 0.5 }); // clamped
    expect(normalizeBox({ x0: 0.5, y0: 0.5, x1: 0.5, y1: 0.9 })).toBeNull(); // zero width
  });

  it('handles unknown dimensions without claiming safety', () => {
    expect(cropFit(0, 0, null, '9x16').safe).toBe(false);
  });
});

describe('buildTimeline (days and stops)', () => {
  const at = (iso: string, id: string, category = 'city', quality = 50) => ({ id, mediaType: 'photo' as const, capturedAt: iso, category, quality });

  it('splits days on long gaps and stops on medium gaps', () => {
    const t = buildTimeline([
      at('2026-05-01T08:00:00Z', 'a', 'mountain'),
      at('2026-05-01T08:30:00Z', 'b', 'mountain', 90),
      at('2026-05-01T12:00:00Z', 'c', 'food'), // 3.5h gap → new stop
      at('2026-05-02T09:00:00Z', 'd', 'water'), // overnight → new day
    ]);
    expect(t.days).toHaveLength(2);
    expect(t.days[0].stops.map((s) => s.mediaIds)).toEqual([['a', 'b'], ['c']]);
    expect(t.days[0].stops[0]).toMatchObject({ coverMediaId: 'b', topCategories: ['mountain'] });
    expect(t.days[0].stops[0].label).toBe('Day 1 · morning · mountain');
    expect(t.days[1].stops[0].label).toMatch(/^Day 2/);
  });

  it('orders input chronologically and keeps undated media separate', () => {
    const t = buildTimeline([
      at('2026-05-01T10:00:00Z', 'late'),
      { id: 'nodate', mediaType: 'video', capturedAt: null, category: null, quality: null },
      at('2026-05-01T09:00:00Z', 'early'),
    ]);
    expect(t.days[0].stops[0].mediaIds).toEqual(['early', 'late']);
    expect(t.undated).toEqual(['nodate']);
  });

  it('returns no days for an empty trip', () => {
    expect(buildTimeline([])).toEqual({ days: [], undated: [] });
  });
});

describe('Instagram schema and limits', () => {
  it('keeps the model schema free of size constraints (Gemini rejects schemas with too many states)', () => {
    const json = JSON.stringify([PhotoAnalysisSchema, VideoAnalysisSchema].map(toModelSchema));
    for (const k of ['maxItems', 'maxLength', 'minimum', 'maximum']) expect(json).not.toContain(`"${k}"`);
    expect(json).toContain('"hook_strength"');
    expect(json).toContain('"subject_box"');
    expect(json).toContain('"loopable"');
  });

  it('clamps model signals to valid ranges', () => {
    const raw = { hook_strength: 140, subject_box: null, text_space: 'top', emotion: 'awe', format_fit: ['reel_hook', 'pov_shot', 'story_frame', 'grid_post', 'carousel_cover'] };
    const parsed = InstagramSignalsSchema.parse(fitToSchema(InstagramSignalsSchema, raw));
    expect(parsed.hook_strength).toBe(100);
    expect(parsed.format_fit).toHaveLength(4);
  });

  it('encodes the Phase 0 Instagram limits', () => {
    expect(INSTAGRAM.maxHashtags).toBe(5);
    expect(INSTAGRAM.maxCarouselItems).toBe(20);
  });
});

describe('energyLevel', () => {
  it('maps measured motion to levels', () => {
    expect(energyLevel(null)).toBeNull();
    expect(energyLevel(0.005)).toBe('static');
    expect(energyLevel(0.05)).toBe('gentle');
    expect(energyLevel(0.2)).toBe('dynamic');
  });
});

describe('startupHint', () => {
  const db = 'postgres://u:p@localhost:5433/db';
  const redis = 'redis://localhost:6380';
  it('explains an unreachable database (pg AggregateError shape)', () => {
    const err = { code: 'ECONNREFUSED', errors: [{ code: 'ECONNREFUSED', port: 5433 }] };
    expect(startupHint(err, db, redis)).toMatch(/PostgreSQL \(port 5433\).*docker compose up -d/);
  });
  it('explains an unreachable Redis', () => {
    expect(startupHint({ code: 'ECONNREFUSED', port: 6380 }, db, redis)).toMatch(/Redis \(port 6380\)/);
  });
  it('ignores unrelated errors', () => {
    expect(startupHint(new Error('boom'), db, redis)).toBeNull();
  });
});

describe('Gemini transient-error retry', () => {
  it('recognizes overload and rate-limit errors from status codes and Gemini error bodies', async () => {
    const { transientStatus } = await import('../../src/ai/providers/GeminiProvider.js');
    expect(transientStatus({ status: 503 })).toBe(503);
    expect(transientStatus(new Error('{"error":{"code":503,"message":"high demand","status":"UNAVAILABLE"}}'))).toBe(503);
    expect(transientStatus(new Error('RESOURCE_EXHAUSTED: quota'))).toBe(429);
    expect(transientStatus({ status: 400 })).toBeNull();
    expect(transientStatus(new Error('API key not valid'))).toBeNull();
  });

  it('retries transient failures, then succeeds', async () => {
    const { withRetry } = await import('../../src/ai/providers/GeminiProvider.js');
    let calls = 0;
    const result = await withRetry(async () => {
      calls++;
      if (calls < 3) throw Object.assign(new Error('overloaded'), { status: 503 });
      return 'ok';
    }, [0, 0, 0]);
    expect([result, calls]).toEqual(['ok', 3]);
  });

  it('gives a user-safe message when the provider stays overloaded, and never retries permanent errors', async () => {
    const { withRetry, AIUnavailableError } = await import('../../src/ai/providers/GeminiProvider.js');
    await expect(withRetry(async () => Promise.reject(Object.assign(new Error('x'), { status: 503 })), [0, 0])).rejects.toBeInstanceOf(AIUnavailableError);
    let calls = 0;
    await expect(
      withRetry(async () => {
        calls++;
        throw Object.assign(new Error('bad request'), { status: 400 });
      }, [0, 0])
    ).rejects.toThrow('bad request');
    expect(calls).toBe(1);
  });
});
