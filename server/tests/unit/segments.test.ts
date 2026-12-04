import { describe, expect, it } from 'vitest';
import type { RawSegment } from '../../src/ai/schemas.js';
import { formatTimestamp, motionWindows, validateSegments } from '../../src/media/segments.js';
import { parseSceneScores, planSampleTimes } from '../../src/media/ffmpeg.js';

const seg = (start: number, end: number, quality = 70, description = 'scene'): RawSegment => ({
  start_sec: start,
  end_sec: end,
  description,
  potential: [],
  shot_type: null,
  camera_movement: null,
  quality_score: quality,
  tags: ['Mountain'],
  hook_strength: 50,
  subject_box: null,
  loopable: false,
});

describe('validateSegments', () => {
  it('keeps valid segments sorted and normalizes tags', () => {
    const r = validateSegments([seg(10, 14), seg(2, 5)], 30);
    expect(r.segments.map((s) => [s.startSec, s.endSec])).toEqual([
      [2, 5],
      [10, 14],
    ]);
    expect(r.segments[0].tags).toEqual(['mountain']);
    expect(r.dropped).toHaveLength(0);
  });

  it('drops segments that start after the real video end', () => {
    const r = validateSegments([seg(31, 35)], 30);
    expect(r.segments).toHaveLength(0);
    expect(r.dropped[0].reason).toMatch(/after video end/);
  });

  it('clamps ends past the duration and negative starts', () => {
    const r = validateSegments([seg(-2, 3), seg(27, 40)], 30);
    expect(r.segments.map((s) => [s.startSec, s.endSec])).toEqual([
      [0, 3],
      [27, 30],
    ]);
    expect(r.clamped).toBe(2);
  });

  it('swaps reversed timestamps, drops non-numeric and too-short ones', () => {
    const r = validateSegments([seg(9, 6), seg(Number.NaN, 4), seg(5, 5.2)], 30);
    expect(r.segments.map((s) => [s.startSec, s.endSec])).toEqual([[6, 9]]);
    expect(r.dropped.map((d) => d.reason).sort()).toEqual(['non-numeric timestamp', 'too short']);
  });

  it('removes near-duplicate overlapping segments, keeping the higher quality one', () => {
    const r = validateSegments([seg(3, 8, 60, 'weaker'), seg(3.2, 8.1, 90, 'better'), seg(20, 24, 50)], 30);
    expect(r.segments.map((s) => s.description)).toEqual(['better', 'scene']);
    expect(r.dropped).toEqual([expect.objectContaining({ reason: 'duplicate of overlapping segment', segment: expect.objectContaining({ description: 'weaker' }) })]);
  });

  it('never returns a timestamp outside [0, duration]', () => {
    const raw = Array.from({ length: 50 }, (_, i) => seg(i * 3 - 10, i * 3 - 5 + (i % 7)));
    for (const s of validateSegments(raw, 42.5).segments) {
      expect(s.startSec).toBeGreaterThanOrEqual(0);
      expect(s.endSec).toBeLessThanOrEqual(42.5);
      expect(s.endSec - s.startSec).toBeGreaterThanOrEqual(0.5);
    }
  });
});

describe('planSampleTimes (adaptive sampling)', () => {
  it('samples each scene and fills long gaps', () => {
    const times = planSampleTimes(30, [10], { maxGapSec: 6 });
    // scene 0-10 → 2 samples, scene 10-30 → 4 samples
    expect(times.filter((t) => t < 10)).toHaveLength(2);
    expect(times.filter((t) => t >= 10)).toHaveLength(4);
    expect(times.every((t) => t > 0 && t < 30)).toBe(true);
  });

  it('respects the frame budget', () => {
    expect(planSampleTimes(600, [], { maxGapSec: 2, maxFrames: 16 })).toHaveLength(16);
  });

  it('returns nothing for zero-length video', () => {
    expect(planSampleTimes(0, [])).toEqual([]);
  });
});

describe('FFmpeg output parsing', () => {
  it('pairs pts_time with lavfi.scene_score', () => {
    const stderr = [
      '[Parsed_metadata_3 @ 0x1] frame:0    pts:0       pts_time:0',
      '[Parsed_metadata_3 @ 0x1] lavfi.scene_score=0.000000',
      '[Parsed_metadata_3 @ 0x1] frame:1    pts:512     pts_time:0.25',
      '[Parsed_metadata_3 @ 0x1] lavfi.scene_score=0.512300',
    ].join('\n');
    expect(parseSceneScores(stderr)).toEqual([
      { t: 0, score: 0 },
      { t: 0.25, score: 0.5123 },
    ]);
  });

  it('labels and merges motion windows', () => {
    const samples = [0, 1, 2, 3, 4, 5].map((t) => ({ t, score: t < 3 ? 0.01 : 0.2 }));
    expect(motionWindows(samples, 6, 3)).toEqual([
      { startSec: 0, endSec: 3, level: 'static' },
      { startSec: 3, endSec: 6, level: 'dynamic' },
    ]);
  });
});

it('formats MM:SS', () => {
  expect(formatTimestamp(0)).toBe('00:00');
  expect(formatTimestamp(75.9)).toBe('01:15');
});
