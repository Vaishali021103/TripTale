import type { StrategistIdeaOutput } from '../ai/schemas.js';
import { cropFit, type CropFit } from '../instagram/crop.js';
import { DEFAULT_REEL_SEC, INSTAGRAM, STORY_FRAME_DEFAULT_SEC, type StickerType, type Transition } from '../instagram/formats.js';
import { fulfill, type Footage, type TrendRequirements } from '../trends/requirements.js';
import type { TrendAudio } from '../types/domain.js';
import type { CatalogEntry } from './catalog.js';
import type { GroundedClip } from './grounding.js';

/**
 * The recipe compiler: turns the model's creative plan into an Instagram-valid recipe. Deterministic rules,
 * so every number is explainable: durations fit real segment lengths and the target length, vertical formats
 * drop or flag clips a 9:16 crop would ruin, text avoids Instagram's UI zones, hashtags obey the 5-tag limit,
 * and audio is only called "trending" when it comes from a verified trend.
 */

export type RecipeFormat = 'reel' | 'carousel' | 'story' | 'post' | 'series';
export type TextPosition = 'top' | 'center' | 'bottom';

export interface CompiledClip {
  mediaId: string;
  segmentId: string | null;
  position: number;
  startSec: number | null;
  endSec: number | null;
  role: string | null;
  note: string | null;
  durationSec: number | null;
  onScreenText: string | null;
  textPosition: TextPosition | null;
  transition: Transition | null;
  sticker: { type: StickerType; prompt: string; options: string[] } | null;
  crop: { target: '9x16' | '4x5'; score: number; safe: boolean; center: number; axis: 'x' | 'y' | 'none' } | null;
  warning: string | null;
  entry: CatalogEntry;
}

export interface Recipe {
  kind: 'reel' | 'carousel' | 'story' | 'post';
  targetDurationSec: number | null;
  totalDurationSec: number | null;
  durationWindow: { min: number; max: number } | null;
  pacing: string | null;
  textPattern: string | null;
  audio: { kind: 'trending_sound' | 'vibe'; title: string | null; artist: string | null; url: string | null; fromVerifiedTrend: boolean };
  hookVariants: string[];
  captionAlt: string | null;
  hashtags: string[];
  hashtagTiers: { destination: string[]; niche: string[]; broad: string[] };
  loop: boolean;
  notes: string[];
}

export interface CompileInput {
  format: RecipeFormat;
  clips: GroundedClip[];
  idea: Pick<StrategistIdeaOutput, 'hook' | 'caption' | 'hashtags' | 'audio_suggestion'> & Partial<Pick<StrategistIdeaOutput, 'hook_variants' | 'caption_alt' | 'target_duration_sec'>>;
  trend: { requirements: TrendRequirements | null; audio: TrendAudio | null; pacing: string | null; textPattern: string | null; verified: boolean } | null;
  destination: string;
}

export interface Compiled {
  clips: CompiledClip[];
  recipe: Recipe;
  caption: string;
  warnings: string[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const MIN_CLIP_SEC = 0.8;
/** Below this 9:16 crop score a clip is dropped from vertical formats (when enough others remain). */
const VERTICAL_DROP_BELOW = 50;
const VERTICAL_WARN_BELOW = 90;

const BROAD_TAGS = new Set(['travel', 'travelgram', 'wanderlust', 'instatravel', 'travelreels', 'explore', 'travelphotography', 'traveltheworld', 'reels', 'explorepage']);

export function slugTag(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9_]/g, '').slice(0, 30);
}

/** ≤5 unique hashtags, a destination tag guaranteed when known, grouped into tiers. */
export function compileHashtags(raw: string[], destination: string): { hashtags: string[]; tiers: Recipe['hashtagTiers'] } {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const t of raw) {
    const s = slugTag(t.replace(/^#/, ''));
    if (s.length >= 2 && !seen.has(s)) {
      seen.add(s);
      tags.push(s);
    }
  }
  const dest = slugTag(destination.split(/[,/]/)[0] ?? '');
  if (dest.length >= 3 && !tags.some((t) => t.includes(dest))) tags.unshift(dest);
  const final = tags.slice(0, INSTAGRAM.maxHashtags);
  const tiers = { destination: [] as string[], niche: [] as string[], broad: [] as string[] };
  for (const t of final) {
    if (dest && t.includes(dest)) tiers.destination.push(`#${t}`);
    else if (BROAD_TAGS.has(t)) tiers.broad.push(`#${t}`);
    else tiers.niche.push(`#${t}`);
  }
  // Order: destination → niche → broad (most specific first)
  return { hashtags: [...tiers.destination, ...tiers.niche, ...tiers.broad], tiers };
}

function textPositionFor(space: string | null, vertical: boolean): TextPosition {
  // Reels/Stories: Instagram's caption, buttons and progress bar cover the bottom; keep text off it
  if (space === 'top') return 'top';
  if (space === 'bottom') return vertical ? 'center' : 'bottom';
  return vertical ? 'center' : 'bottom';
}

function cropFor(e: CatalogEntry, target: '9x16' | '4x5'): CropFit | null {
  return e.width && e.height ? cropFit(e.width, e.height, e.subjectBox, target) : null;
}

const strength = (c: GroundedClip) => c.entry.hook ?? c.entry.quality;

/** Actionable crop advice: re-framing helps a tight crop; a badly cut subject needs a different layout. */
export function cropAdvice(fit: Pick<CropFit, 'score' | 'center' | 'axis'>, target: '9x16' | '4x5'): string {
  const ratio = target === '9x16' ? '9:16' : '4:5';
  if (fit.score < 70) {
    return target === '9x16'
      ? `A ${ratio} crop would cut ${100 - fit.score}% of the subject. Post it full-width over a blurred background instead of cropping.`
      : `A ${ratio} crop would cut ${100 - fit.score}% of the subject. Use a landscape (1.91:1) carousel instead: every slide must share the first slide's ratio.`;
  }
  const where =
    fit.axis === 'x'
      ? fit.center < 0.4 ? 'toward the left' : fit.center > 0.6 ? 'toward the right' : 'on the center'
      : fit.center < 0.4 ? 'toward the top' : fit.center > 0.6 ? 'toward the bottom' : 'on the middle';
  return `Tight ${ratio} crop (keeps ${fit.score}% of the subject): frame it ${where}.`;
}

export function compileRecipe(input: CompileInput): Compiled {
  const kind: Recipe['kind'] = input.format === 'series' ? 'reel' : input.format;
  const vertical = kind === 'reel' || kind === 'story';
  const notes: string[] = [];
  const warnings: string[] = [];
  const req = input.trend?.requirements ?? null;
  let clips = [...input.clips];

  // --- Crop rules: vertical formats can't use clips whose subject a 9:16 crop would cut ---
  if (vertical) {
    const minKeep = Math.max(1, req?.clips.min ?? 1);
    const bad = clips.filter((c) => (cropFor(c.entry, '9x16')?.score ?? 100) < VERTICAL_DROP_BELOW);
    if (bad.length && clips.length - bad.length >= minKeep) {
      clips = clips.filter((c) => !bad.includes(c));
      notes.push(`Left out ${bad.length} clip${bad.length === 1 ? '' : 's'} that a vertical 9:16 crop would cut too much.`);
    }
  }

  // --- Opener: the first second decides the scroll; lead with the strongest hook when the opener is weak ---
  if (kind !== 'post' && clips.length > 1) {
    const best = clips.reduce((a, c) => (strength(c) > strength(a) ? c : a), clips[0]);
    if (best !== clips[0] && strength(clips[0]) < 50 && strength(best) >= 70) {
      clips = [best, ...clips.filter((c) => c !== best)];
      notes.push(`Moved ${best.entry.filename} to the opening: it has the strongest hook.`);
    }
  }

  // --- Format size limits ---
  if (kind === 'post' && clips.length > 1) {
    clips = clips.slice(0, 1);
    notes.push('A single post uses one image; extra clips were left out.');
  }
  if (kind === 'carousel' && clips.length > INSTAGRAM.maxCarouselItems) {
    clips = clips.slice(0, INSTAGRAM.maxCarouselItems);
    notes.push(`Trimmed to Instagram's ${INSTAGRAM.maxCarouselItems}-slide carousel limit.`);
  }

  // --- Timing ---
  let window: { min: number; max: number } | null = null;
  let target: number | null = null;
  const avail = (c: GroundedClip) => (c.entry.mediaType === 'video' && c.startSec !== null && c.endSec !== null ? c.endSec - c.startSec : Infinity);
  const durations = clips.map((c) => {
    const a = avail(c);
    const wanted = c.raw.duration_sec ?? null;
    if (kind === 'reel') return Math.min(a, Math.max(MIN_CLIP_SEC, wanted ?? (c.entry.mediaType === 'video' ? Math.min(a, 2.5) : 2)));
    if (kind === 'story') return Math.min(a, INSTAGRAM.storyFrameMaxSec, Math.max(1, wanted ?? (c.entry.mediaType === 'video' ? Math.min(a, 15) : STORY_FRAME_DEFAULT_SEC)));
    if (kind === 'carousel' && c.entry.mediaType === 'video') return Math.min(a, 60); // carousel videos ≤ 60s per slide
    return null;
  });

  if (kind === 'reel') {
    window = req?.durationSec ?? (input.idea.target_duration_sec ? { min: input.idea.target_duration_sec * 0.8, max: input.idea.target_duration_sec * 1.2 } : DEFAULT_REEL_SEC);
    window = { min: round1(Math.max(3, window.min)), max: round1(Math.min(INSTAGRAM.reelRecommendMaxSec, window.max)) };
    target = round1(Math.min(window.max, Math.max(window.min, input.idea.target_duration_sec ?? (window.min + window.max) / 2)));
    let total = (durations as number[]).reduce((a, d) => a + d, 0);
    if (total > window.max) {
      // Too long: shorten every clip proportionally (never below the minimum readable length)
      const f = target / total;
      for (let i = 0; i < durations.length; i++) durations[i] = Math.max(MIN_CLIP_SEC, (durations[i] as number) * f);
    } else if (total < window.min) {
      // Too short: stretch clips into their remaining footage (stills up to 4s)
      for (let pass = 0; pass < 3 && total < target; pass++) {
        const room = clips.map((c, i) => Math.min(avail(c), c.entry.mediaType === 'photo' ? 4 : Infinity) - (durations[i] as number));
        const totalRoom = room.reduce((a, r) => a + Math.max(0, r), 0);
        if (totalRoom <= 0) break;
        const need = target - total;
        for (let i = 0; i < durations.length; i++) durations[i] = (durations[i] as number) + (Math.max(0, room[i]) / totalRoom) * Math.min(need, totalRoom);
        total = (durations as number[]).reduce((a, d) => a + d, 0);
      }
    }
    // Round to 0.1s, then take any rounding overshoot off the longest clip so the total stays in the window
    for (let i = 0; i < durations.length; i++) durations[i] = round1(durations[i] as number);
    total = round1((durations as number[]).reduce((a, d) => a + d, 0));
    if (total > window.max) {
      const longest = (durations as number[]).indexOf(Math.max(...(durations as number[])));
      durations[longest] = round1(Math.max(MIN_CLIP_SEC, (durations[longest] as number) - (total - window.max)));
      total = round1((durations as number[]).reduce((a, d) => a + d, 0));
    }
    if (total < window.min - 0.05) {
      warnings.push(`Only ${round1(total)}s of usable footage for a ${window.min}-${window.max}s Reel; it will run short.`);
    }
  }

  // --- Compile clips ---
  const compiled: CompiledClip[] = clips.map((c, i) => {
    const d = durations[i]; // durations were computed on the final (filtered, reordered) clip list
    const dur = d === null || d === undefined ? null : round1(d);
    // Trim the out-point to the planned duration (in-point stays where the model/segment put it)
    const start = c.startSec;
    const end = c.startSec !== null && c.endSec !== null && dur !== null ? round1(Math.min(c.endSec, c.startSec + dur)) : c.endSec;
    const fit = kind === 'reel' || kind === 'story' ? cropFor(c.entry, '9x16') : cropFor(c.entry, '4x5');
    const target = kind === 'reel' || kind === 'story' ? '9x16' : '4x5';
    const warning = fit && fit.score < VERTICAL_WARN_BELOW ? cropAdvice(fit, target) : null;
    if (warning) warnings.push(`${c.entry.filename}: ${warning}`);
    return {
      mediaId: c.mediaId,
      segmentId: c.segmentId,
      position: i,
      startSec: start,
      endSec: end,
      role: c.role,
      note: c.note,
      durationSec: kind === 'reel' || kind === 'story' || (kind === 'carousel' && c.entry.mediaType === 'video') ? dur : null,
      onScreenText: c.raw.on_screen_text?.trim() || null,
      textPosition: c.raw.on_screen_text ? textPositionFor(c.entry.textSpace, vertical) : null,
      transition: kind === 'reel' ? (i === clips.length - 1 ? 'none' : (c.raw.transition ?? 'cut')) : null,
      sticker: kind === 'story' ? c.raw.sticker ?? null : null,
      crop: fit ? { target, score: fit.score, safe: fit.safe, center: fit.center, axis: fit.axis } : null,
      warning,
      entry: c.entry,
    };
  });

  // Reels: the first clip carries the hook as on-screen text if the model left it blank
  if (kind === 'reel' && compiled[0] && !compiled[0].onScreenText && input.idea.hook) {
    compiled[0].onScreenText = input.idea.hook.slice(0, 120);
    compiled[0].textPosition = textPositionFor(compiled[0].entry.textSpace, true);
  }
  const loop = kind === 'reel' && compiled.length > 0 && compiled[compiled.length - 1].entry.loopable === true;
  if (loop) notes.push('The last clip loops seamlessly back to the start, which encourages rewatches.');

  // --- Audio: "trending" only when a verified trend says so ---
  const ta = input.trend?.audio;
  const audio: Recipe['audio'] =
    ta && ta.kind === 'trending_sound' && input.trend?.verified
      ? { kind: 'trending_sound', title: ta.title, artist: ta.artist, url: ta.url, fromVerifiedTrend: true }
      : { kind: 'vibe', title: input.idea.audio_suggestion || ta?.title || null, artist: null, url: null, fromVerifiedTrend: false };

  const { hashtags, tiers } = compileHashtags(input.idea.hashtags, input.destination);
  const hookVariants = [...new Set((input.idea.hook_variants ?? []).map((h) => h.trim()).filter((h) => h && h !== input.idea.hook))].slice(0, 3);
  const totalDurationSec =
    kind === 'reel' || kind === 'story' ? round1(compiled.reduce((a, c) => a + (c.durationSec ?? 0), 0)) : null;

  return {
    clips: compiled,
    caption: input.idea.caption.slice(0, INSTAGRAM.maxCaptionChars),
    warnings,
    recipe: {
      kind,
      targetDurationSec: target,
      totalDurationSec,
      durationWindow: window,
      pacing: input.trend?.pacing ?? null,
      textPattern: input.trend?.textPattern ?? null,
      audio,
      hookVariants,
      captionAlt: input.idea.caption_alt?.slice(0, INSTAGRAM.maxCaptionChars) ?? null,
      hashtags,
      hashtagTiers: tiers,
      loop,
      notes,
    },
  };
}

/**
 * Measured sequence quality (0-100), used to steady the model's own "storytelling" rating:
 * opener strength, a real ending, variety of roles, and length on target.
 */
export function structureScore(c: Compiled): number {
  const clips = c.clips;
  if (!clips.length) return 0;
  const opener = (clips[0].entry.hook ?? clips[0].entry.quality) / 100;
  const roles = new Set(clips.map((x) => (x.role ?? '').toLowerCase()).filter(Boolean));
  const hasEnding = c.recipe.loop || [...roles].some((r) => /end|payoff|finale|outro|last/.test(r)) || clips.length === 1;
  let length = 1;
  if (c.recipe.durationWindow && c.recipe.totalDurationSec !== null) {
    const { min, max } = c.recipe.durationWindow;
    const t = c.recipe.totalDurationSec;
    length = t >= min && t <= max ? 1 : t < min ? t / min : max / t;
  } else if (c.recipe.kind === 'carousel') {
    length = clips.length >= 5 && clips.length <= 10 ? 1 : clips.length < 5 ? clips.length / 5 : 10 / clips.length;
  }
  const variety = clips.length <= 2 ? 1 : Math.min(1, roles.size / 3);
  return Math.round(opener * 40 + (hasEnding ? 15 : 0) + variety * 15 + length * 30);
}

/** Measured concept fit: how well the chosen clips (not the whole trip) meet the trend's requirements. */
export function measuredConceptFit(c: Compiled, req: TrendRequirements | null, toFootage: (e: CatalogEntry[]) => Footage[]): number | null {
  if (!req) return null;
  return fulfill(req, toFootage(c.clips.map((x) => x.entry))).coverage;
}

/** A plain-text shot list to follow in Instagram Edits, CapCut, or any editor. */
export function shotList(
  title: string,
  recipe: Pick<Recipe, 'kind' | 'totalDurationSec' | 'audio' | 'pacing' | 'hashtags'>,
  clips: Array<
    Pick<CompiledClip, 'position' | 'startSec' | 'endSec' | 'durationSec' | 'onScreenText' | 'role'> & {
      filename: string;
      textPosition: string | null;
      transition: string | null;
      sticker: { type: string; prompt: string; options: string[] } | null;
    }
  >,
  hook: string,
  caption: string
): string {
  const ts = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const label = recipe.kind === 'carousel' ? 'Slide' : recipe.kind === 'story' ? 'Frame' : recipe.kind === 'post' ? 'Image' : 'Clip';
  const lines = [
    `${title} (${recipe.kind}${recipe.totalDurationSec ? `, ~${recipe.totalDurationSec}s` : ''})`,
    `Hook: ${hook}`,
    recipe.audio.title ? `Audio: ${recipe.audio.kind === 'trending_sound' ? 'trending sound' : 'vibe'} ${recipe.audio.title}${recipe.audio.artist ? ` by ${recipe.audio.artist}` : ''}` : '',
    recipe.pacing ? `Pacing: ${recipe.pacing}` : '',
    '',
    ...clips.map((c) =>
      [
        `${label} ${c.position + 1}: ${c.filename}`,
        c.startSec !== null && c.endSec !== null ? ` ${ts(c.startSec)}-${ts(c.endSec)}` : '',
        c.durationSec !== null ? ` (${c.durationSec}s)` : '',
        c.role ? ` [${c.role}]` : '',
        c.onScreenText ? ` text${c.textPosition ? ` (${c.textPosition})` : ''}: "${c.onScreenText}"` : '',
        c.sticker ? ` sticker: ${c.sticker.type} "${c.sticker.prompt}"${c.sticker.options.length ? ` (${c.sticker.options.join(' / ')})` : ''}` : '',
        c.transition && c.transition !== 'none' && c.transition !== 'cut' ? ` → ${c.transition.replace('_', ' ')}` : '',
      ].join('')
    ),
    '',
    caption.trim() ? 'Caption:' : '',
    caption.trim(),
    recipe.hashtags.join(' '),
  ];
  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n').trim();
}
