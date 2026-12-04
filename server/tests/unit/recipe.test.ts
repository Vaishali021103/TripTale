import { describe, expect, it } from 'vitest';
import { reconcileFormatFit } from '../../src/instagram/formats.js';
import { toFootage, type CatalogEntry } from '../../src/strategist/catalog.js';
import type { GroundedClip } from '../../src/strategist/grounding.js';
import { compileHashtags, compileRecipe, cropAdvice, measuredConceptFit, shotList, structureScore, type CompileInput } from '../../src/strategist/recipe.js';
import { TrendRequirementsSchema } from '../../src/trends/requirements.js';

const entry = (over: Partial<CatalogEntry>): CatalogEntry => ({
  ref: 'V1S1',
  mediaId: 'm1',
  segmentId: 's1',
  mediaType: 'video',
  filename: 'clip.mp4',
  category: 'mountain',
  quality: 70,
  openingShot: 50,
  description: 'mountain view',
  potential: [],
  startSec: 0,
  endSec: 6,
  durationSec: 30,
  capturedAt: null,
  hook: 50,
  crop9x16: 100,
  crop4x5: 100,
  energy: 'gentle',
  loopable: false,
  formatFit: [],
  dayIndex: 0,
  tags: [],
  emotion: 'awe',
  peoplePresent: false,
  width: 1080,
  height: 1920, // vertical: always 9:16-safe
  subjectBox: null,
  textSpace: 'top',
  ...over,
});

let n = 0;
function clip(over: Partial<CatalogEntry> = {}, raw: Partial<GroundedClip['raw']> = {}): GroundedClip {
  const e = entry({ mediaId: `m${++n}`, segmentId: `s${n}`, filename: `clip${n}.mp4`, ...over });
  return { entry: e, mediaId: e.mediaId, segmentId: e.segmentId, position: 0, startSec: e.startSec, endSec: e.endSec, role: raw.role ?? 'build', note: null, raw };
}

const idea = (over: Partial<CompileInput['idea']> = {}): CompileInput['idea'] => ({
  hook: 'POV: you never want to leave',
  caption: 'Some places stay with you.',
  hashtags: ['#SwissAlps', 'travel', '#swissalps', 'Mountain Life!', '#wanderlust', '#reels', '#extra'],
  audio_suggestion: 'Soft piano',
  hook_variants: ['Variant A', 'POV: you never want to leave', 'Variant B'],
  caption_alt: 'Funny version',
  target_duration_sec: 12,
  ...over,
});

const compile = (format: CompileInput['format'], clips: GroundedClip[], over: Partial<CompileInput> = {}) =>
  compileRecipe({ format, clips, idea: idea(), trend: null, destination: 'Switzerland', ...over });

describe('compileHashtags', () => {
  it('dedupes, normalizes, guarantees a destination tag and caps at 5 (Instagram limit)', () => {
    const { hashtags, tiers } = compileHashtags(['#SwissAlps', '#swissalps', 'Mountain Life!', 'travel', '#wanderlust', '#reels', '#extra'], 'Switzerland, Europe');
    expect(hashtags).toHaveLength(5);
    expect(hashtags[0]).toBe('#switzerland');
    expect(new Set(hashtags).size).toBe(5);
    expect(tiers.destination).toEqual(['#switzerland']);
    expect(tiers.broad).toContain('#travel');
    expect(hashtags.every((h) => /^#[a-z0-9_]+$/.test(h))).toBe(true);
  });

  it('keeps an existing destination tag instead of adding another', () => {
    expect(compileHashtags(['#switzerlandtravel'], 'Switzerland').hashtags).toEqual(['#switzerlandtravel']);
  });
});

describe('compileRecipe: Reels', () => {
  it('fits durations to the target length without exceeding real segment lengths', () => {
    const clips = [clip({ endSec: 6 }, { duration_sec: 5 }), clip({ endSec: 4 }, { duration_sec: 5 }), clip({ endSec: 10 }, { duration_sec: 8 })];
    const c = compile('reel', clips);
    expect(c.recipe.durationWindow).toEqual({ min: 9.6, max: 14.4 });
    expect(c.recipe.totalDurationSec).toBeGreaterThanOrEqual(9.6);
    expect(c.recipe.totalDurationSec).toBeLessThanOrEqual(14.4);
    for (const x of c.clips) {
      expect(x.durationSec).toBeGreaterThanOrEqual(0.8);
      expect(x.endSec! - x.startSec!).toBeCloseTo(x.durationSec!, 1);
      expect(x.endSec).toBeLessThanOrEqual(x.entry.endSec!);
    }
  });

  it('stretches short plans into the available footage and warns when there isn’t enough', () => {
    const short = compile('reel', [clip({ endSec: 3 }, { duration_sec: 1 }), clip({ endSec: 2 }, { duration_sec: 1 })], { idea: idea({ target_duration_sec: 20 }) });
    expect(short.recipe.totalDurationSec).toBe(5); // all 5s of footage used
    expect(short.warnings.join(' ')).toMatch(/Only 5s of usable footage for a 16-24s Reel/);
  });

  it('uses the trend’s length window and pacing when it has requirements', () => {
    const req = TrendRequirementsSchema.parse({ formats: ['reel'], clips: { min: 2, ideal: 3 }, durationSec: { min: 5, max: 8 } });
    const c = compile('reel', [clip({}, { duration_sec: 4 }), clip({}, { duration_sec: 4 }), clip({}, { duration_sec: 4 })], {
      trend: { requirements: req, audio: null, pacing: '1.5s per clip', textPattern: 'POV line', verified: false },
    });
    expect(c.recipe.durationWindow).toEqual({ min: 5, max: 8 });
    expect(c.recipe.totalDurationSec).toBeLessThanOrEqual(8);
    expect(c.recipe.pacing).toBe('1.5s per clip');
  });

  it('drops clips a 9:16 crop would ruin when enough remain, and flags tight crops', () => {
    const wide = { width: 1920, height: 1080 }; // 16:9 → 9:16 keeps 31.6% of the width
    const ruined = clip({ ...wide, subjectBox: { x0: 0.1, y0: 0.2, x1: 0.9, y1: 0.8 } });
    const tight = clip({ ...wide, subjectBox: { x0: 0.25, y0: 0.2, x1: 0.62, y1: 0.8 } }); // 37% wide vs a 31.6% window
    const c = compile('reel', [clip(), ruined, tight, clip()]);
    expect(c.clips.map((x) => x.mediaId)).not.toContain(ruined.mediaId);
    expect(c.recipe.notes.join(' ')).toMatch(/Left out 1 clip/);
    const t = c.clips.find((x) => x.mediaId === tight.mediaId)!;
    expect(t.crop).toMatchObject({ target: '9x16' });
    expect(t.warning).toMatch(/Tight 9:16 crop \(keeps \d+% of the subject\): frame it/);
  });

  it('keeps a bad-crop clip (with a warning) rather than leaving too few clips', () => {
    const req = TrendRequirementsSchema.parse({ formats: ['reel'], clips: { min: 2, ideal: 2 } });
    const ruined = clip({ width: 1920, height: 1080, subjectBox: { x0: 0.05, y0: 0.2, x1: 0.95, y1: 0.8 } });
    const c = compile('reel', [clip(), ruined], { trend: { requirements: req, audio: null, pacing: null, textPattern: null, verified: false } });
    expect(c.clips).toHaveLength(2);
    expect(c.warnings.length).toBeGreaterThan(0);
  });

  it('moves the strongest hook to the opening when the opener is weak', () => {
    const weak = clip({ hook: 30 });
    const strong = clip({ hook: 90 });
    const c = compile('reel', [weak, clip({ hook: 40 }), strong]);
    expect(c.clips[0].mediaId).toBe(strong.mediaId);
    expect(c.clips.map((x) => x.position)).toEqual([0, 1, 2]);
    expect(c.recipe.notes.join(' ')).toMatch(/strongest hook/);
  });

  it('puts the hook on screen when the model left the first clip without text, and keeps text out of the bottom UI zone', () => {
    const c = compile('reel', [clip({ textSpace: 'bottom' }), clip()]);
    expect(c.clips[0]).toMatchObject({ onScreenText: 'POV: you never want to leave', textPosition: 'center' });
    expect(c.clips[c.clips.length - 1].transition).toBe('none');
  });

  it('only calls audio "trending" when a verified trend provides it', () => {
    const sound = { kind: 'trending_sound' as const, title: 'Sunset Lover', artist: 'Petit Biscuit', url: null, note: null };
    const verified = compile('reel', [clip()], { trend: { requirements: null, audio: sound, pacing: null, textPattern: null, verified: true } });
    expect(verified.recipe.audio).toMatchObject({ kind: 'trending_sound', title: 'Sunset Lover', fromVerifiedTrend: true });
    const unverified = compile('reel', [clip()], { trend: { requirements: null, audio: sound, pacing: null, textPattern: null, verified: false } });
    expect(unverified.recipe.audio).toMatchObject({ kind: 'vibe', title: 'Soft piano', fromVerifiedTrend: false });
  });

  it('marks loopable endings and cleans hook variants', () => {
    const c = compile('reel', [clip(), clip({ loopable: true })]);
    expect(c.recipe.loop).toBe(true);
    expect(c.recipe.hookVariants).toEqual(['Variant A', 'Variant B']); // duplicate of the main hook removed
  });
});

describe('compileRecipe: other formats', () => {
  it('Stories: frames capped at 60s, stickers kept, 9:16 crops', () => {
    const long = clip({ endSec: 120 }, { duration_sec: 90, sticker: { type: 'poll', prompt: 'Lake or mountain?', options: ['Lake', 'Mountain'] } });
    const c = compile('story', [long, clip({ mediaType: 'photo', startSec: null, endSec: null })]);
    expect(c.clips[0].durationSec).toBe(60);
    expect(c.clips[0].sticker).toMatchObject({ type: 'poll', options: ['Lake', 'Mountain'] });
    expect(c.clips[1].durationSec).toBe(7);
    expect(c.clips[0].crop?.target).toBe('9x16');
  });

  it('Carousels: 4:5 crop guidance, at most 20 slides, no Reel timing', () => {
    const slides = Array.from({ length: 23 }, () => clip({ mediaType: 'photo', startSec: null, endSec: null, width: 1920, height: 1080, subjectBox: { x0: 0.4, y0: 0.2, x1: 0.6, y1: 0.8 } }));
    const c = compile('carousel', slides);
    expect(c.clips).toHaveLength(20);
    expect(c.clips[0].crop).toMatchObject({ target: '4x5', safe: true });
    expect(c.clips.every((x) => x.durationSec === null)).toBe(true);
    expect(c.recipe.totalDurationSec).toBeNull();
    expect(c.recipe.notes.join(' ')).toMatch(/20-slide/);
  });

  it('Posts: one image only', () => {
    const c = compile('post', [clip({ mediaType: 'photo' }), clip({ mediaType: 'photo' })]);
    expect(c.clips).toHaveLength(1);
  });

  it('truncates captions to Instagram’s 2,200 characters', () => {
    expect(compile('post', [clip()], { idea: idea({ caption: 'x'.repeat(3000) }) }).caption).toHaveLength(2200);
  });
});

describe('measured scores', () => {
  it('rewards a strong opener, an ending and length on target', () => {
    const good = compile('reel', [clip({ hook: 95 }, { role: 'hook' }), clip({}, { role: 'build' }), clip({}, { role: 'ending' })]);
    const weak = compile('reel', [clip({ hook: 10, quality: 10, endSec: 1 }, { role: 'b' }), clip({ hook: 10, quality: 10, endSec: 1 }, { role: 'b' })]);
    expect(structureScore(good)).toBeGreaterThan(80);
    expect(structureScore(weak)).toBeLessThan(structureScore(good) - 30);
  });

  it('measures concept fit on the chosen clips only', () => {
    const req = TrendRequirementsSchema.parse({ formats: ['reel'], clips: { min: 2, ideal: 2 }, needs: [{ need: 'food', min: 2 }] });
    const c = compile('reel', [clip({ category: 'food' }), clip()]);
    expect(measuredConceptFit(c, req, toFootage)).toBe(75); // mean of food need 1/2 and clip count 2/2
    expect(measuredConceptFit(c, null, toFootage)).toBeNull();
  });
});

describe('reconcileFormatFit', () => {
  it('removes vertical uses for shots a 9:16 crop would cut, and feed uses for bad 4:5 crops', () => {
    expect(reconcileFormatFit(['reel_hook', 'story_frame', 'carousel_slide'], 35, 95)).toEqual(['carousel_slide']);
    expect(reconcileFormatFit(['reel_hook', 'grid_post'], 100, 40)).toEqual(['reel_hook']);
    expect(reconcileFormatFit(['reel_hook'], null, null)).toEqual(['reel_hook']);
  });
});

describe('shotList', () => {
  it('produces a copyable plan for an editor', () => {
    const c = compile('reel', [clip({ startSec: 3, endSec: 9 }, { on_screen_text: 'Wait for it', transition: 'beat_cut', role: 'hook' }), clip()]);
    const text = shotList('Alps reveal', c.recipe, c.clips.map((x) => ({ ...x, filename: x.entry.filename })), 'Wait for it', c.caption);
    expect(text).toMatch(/^Alps reveal \(reel, ~\d/);
    expect(text).toMatch(/Clip 1: clip\d+\.mp4 00:03-00:\d\d \([\d.]+s\) \[hook\] text \((top|center)\): "Wait for it" → beat cut/);
    expect(text).toMatch(/#switzerland/);
  });
});

describe('cropAdvice', () => {
  it('suggests re-framing for tight crops and a different layout when the subject would be cut', () => {
    expect(cropAdvice({ score: 85, center: 0.2, axis: 'x' }, '9x16')).toBe('Tight 9:16 crop (keeps 85% of the subject): frame it toward the left.');
    expect(cropAdvice({ score: 38, center: 0.5, axis: 'x' }, '9x16')).toMatch(/cut 62% .* full-width over a blurred background/);
    expect(cropAdvice({ score: 45, center: 0.5, axis: 'x' }, '4x5')).toMatch(/landscape \(1\.91:1\) carousel/);
  });

  it('labels single posts as an image and omits an empty caption in the shot list', () => {
    const text = shotList('Post', { kind: 'post', totalDurationSec: null, audio: { kind: 'vibe', title: null, artist: null, url: null, fromVerifiedTrend: false }, pacing: null, hashtags: ['#x'] }, [{ position: 0, startSec: null, endSec: null, durationSec: null, onScreenText: null, textPosition: null, transition: null, sticker: null, role: null, filename: 'a.jpg' }], 'Hook', '  ');
    expect(text).toMatch(/Image 1: a\.jpg/);
    expect(text).not.toMatch(/Caption:/);
  });
});
