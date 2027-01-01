import { z } from 'zod';
import { EMOTIONS, FORMAT_FITS, INSTAGRAM, STICKERS, TEXT_SPACES, TRANSITIONS } from '../instagram/formats.js';
import { IG_FORMATS, TrendRequirementsSchema } from '../trends/requirements.js';
import { IDEA_CATEGORIES, MEDIA_CATEGORIES } from '../types/domain.js';

/**
 * Model output contracts. Each schema is (1) converted to JSON Schema and sent to the model as the
 * structured-output contract and (2) used to validate the response server-side. Never trust raw output.
 */

const score = z.number().min(0).max(100);
const shortList = (max: number) => z.array(z.string().max(160)).max(max);

export const LocationSchema = z.object({
  name: z.string().nullable().describe('Place name, or null if it cannot be determined'),
  confidence: z.number().min(0).max(1),
  basis: z
    .enum(['visible_evidence', 'trip_context_assumption', 'none'])
    .describe(
      'visible_evidence = identifiable landmark/sign/text in the media; trip_context_assumption = guessed only from the trip destination; none = unknown'
    ),
  evidence: z.string().nullable().describe('What in the media supports the location (null if none)'),
});

/** Main subject's bounding box, normalized 0..1 (x0,y0 = top-left). Drives 9:16 and 4:5 crop math. */
export const SubjectBoxSchema = z
  .object({ x0: z.number(), y0: z.number(), x1: z.number(), y1: z.number() })
  .nullable()
  .describe('Bounding box of the main subject as fractions of width/height (0..1), or null for scenery with no single subject');

/** Instagram-specific signals for a photo, a whole video, or one video segment. */
export const InstagramSignalsSchema = z.object({
  hook_strength: score.describe('Would this stop someone scrolling in the first second? 0-100. Be strict: ordinary shots score low.'),
  subject_box: SubjectBoxSchema,
  text_space: z.enum(TEXT_SPACES).describe('Where on-screen text could sit without covering the subject'),
  emotion: z.enum(EMOTIONS).describe('Dominant feeling the shot conveys (never identify people)'),
  format_fit: z.array(z.enum(FORMAT_FITS)).max(4).describe('Instagram uses this shot suits best'),
});
export type InstagramSignals = z.infer<typeof InstagramSignalsSchema>;

const visualFields = {
  description: z.string().max(600).describe('Grounded description of what is visible'),
  category: z.enum(MEDIA_CATEGORIES),
  tags: shortList(12).describe('Lowercase keywords for visible elements'),
  environment: z.string().max(120),
  activities: shortList(8),
  objects: shortList(12),
  people: z.object({
    present: z.boolean(),
    count: z.enum(['none', 'one', 'two', 'small_group', 'crowd']),
  }),
  location: LocationSchema,
  lighting: z.string().max(120),
  composition: z.string().max(200),
  visual_quality: z.enum(['low', 'medium', 'high']),
  aesthetic_score: score.describe('Visual appeal for Instagram, 0-100'),
  opening_shot_score: score.describe('Suitability as the first shot of a Reel, 0-100'),
  interesting_details: shortList(6),
  content_potential: shortList(6).describe('Instagram content formats this fits, e.g. "cinematic travel"'),
  storytelling_opportunities: shortList(5),
  caption_ideas: shortList(3),
  pov_ideas: shortList(3),
  themes: shortList(6),
  instagram: InstagramSignalsSchema,
};

export const PhotoAnalysisSchema = z.object(visualFields);
export type PhotoAnalysisOutput = z.infer<typeof PhotoAnalysisSchema>;

export const RawSegmentSchema = z.object({
  start_sec: z.number().describe('Segment start in seconds from the beginning of the video'),
  end_sec: z.number().describe('Segment end in seconds'),
  description: z.string().max(300),
  potential: shortList(5).describe('How the clip could be used, e.g. "opening shot", "transition", "POV"'),
  shot_type: z.string().max(60).nullable(),
  camera_movement: z.string().max(60).nullable(),
  quality_score: score,
  tags: shortList(8),
  hook_strength: score.describe('Scroll-stopping power of this moment as a Reel opener, 0-100'),
  subject_box: SubjectBoxSchema,
  loopable: z.boolean().describe('Could this clip loop seamlessly (end flows back into start)?'),
});
export type RawSegment = z.infer<typeof RawSegmentSchema>;

export const VideoAnalysisSchema = z.object({
  ...visualFields,
  camera_movement_overall: z.string().max(120),
  segments: z.array(RawSegmentSchema).max(30),
  audio: z.object({
    has_speech: z.boolean(),
    transcript: z.string().max(4000).nullable().describe('Verbatim speech, null if none'),
    notable_dialogue: shortList(5),
    ambient_sounds: shortList(8),
    music_present: z.boolean(),
    music_description: z
      .string()
      .max(200)
      .nullable()
      .describe('Describe style/mood only. Do not identify songs or claim anything is trending.'),
  }),
});
export type VideoAnalysisOutput = z.infer<typeof VideoAnalysisSchema>;

export const StrategistClipSchema = z.object({
  ref: z.string().describe('Catalog reference exactly as given, e.g. "P3" (photo) or "V2S1" (video segment)'),
  start_sec: z.number().nullable().describe('Optional tighter in-point within the segment'),
  end_sec: z.number().nullable(),
  role: z.string().max(60).describe('e.g. hook, build, payoff, ending, cover'),
  note: z.string().max(200),
  duration_sec: z.number().nullable().describe('How long this clip/frame stays on screen (Reels/Stories); null for carousel slides'),
  on_screen_text: z.string().max(120).nullable().describe('Text overlay for this clip/slide/frame, or null'),
  transition: z.enum(TRANSITIONS).describe('How this clip cuts into the next one'),
  sticker: z
    .object({ type: z.enum(STICKERS), prompt: z.string().max(120), options: z.array(z.string().max(40)).max(4) })
    .nullable()
    .describe('Stories only: an interactive sticker for this frame (poll options go in options), else null'),
});
export type StrategistClipOutput = z.infer<typeof StrategistClipSchema>;

export const StrategistIdeaSchema = z.object({
  title: z.string().max(140),
  category: z.enum(IDEA_CATEGORIES),
  format: z.enum(['reel', 'carousel', 'post', 'story', 'series']),
  concept: z.string().max(600),
  hook: z.string().max(200),
  hook_variants: z.array(z.string().max(200)).max(3).describe('Up to 3 alternative opening hooks, each different in angle'),
  pov: z.string().max(200).nullable(),
  caption: z.string().max(1200),
  caption_alt: z.string().max(1200).nullable().describe('The same caption in a contrasting tone (e.g. funny vs. heartfelt), or null'),
  target_duration_sec: z.number().nullable().describe('Total Reel length in seconds (null for carousels/posts)'),
  hashtags: z.array(z.string().max(60)).max(INSTAGRAM.maxHashtags).describe(`At most ${INSTAGRAM.maxHashtags} (Instagram's per-post limit)`),
  audio_suggestion: z
    .string()
    .max(200)
    .describe('Music style/mood suggestion. Never claim a specific song is trending unless it is in a verified trend.'),
  trend_ref: z.string().nullable().describe('Trend reference exactly as given (e.g. "T4"), or null'),
  reasoning: z.string().max(800).describe('Why these clips work together for this concept'),
  concept_relevance: score.describe('How well the chosen footage fits the concept'),
  storytelling: score.describe('Narrative strength of the sequence'),
  clips: z.array(StrategistClipSchema).min(1).max(20),
  series_parts: z
    .array(z.object({ part: z.number(), title: z.string().max(140), summary: z.string().max(300) }))
    .max(8)
    .nullable(),
  is_hidden_gem: z.boolean().describe('True if it surfaces overlooked footage'),
});
export type StrategistIdeaOutput = z.infer<typeof StrategistIdeaSchema>;

export const StrategistOutputSchema = z.object({
  summary: z.string().max(800).describe('Warm, personal 2-3 sentence summary of the trip footage, addressed to the creator'),
  ideas: z.array(StrategistIdeaSchema).max(16),
  content_gaps: z
    .array(z.object({ title: z.string().max(120), detail: z.string().max(400) }))
    .max(6)
    .describe('Shots or story beats that are missing and would strengthen future posts'),
  hidden_gems: z.array(z.object({ ref: z.string(), reason: z.string().max(300) })).max(8),
});
export type StrategistOutput = z.infer<typeof StrategistOutputSchema>;

export const RegenerateSchema = z.object({
  options: z.array(z.string().max(1200)).min(1).max(5),
});
export type RegenerateOutput = z.infer<typeof RegenerateSchema>;

/** Trend-library categories a scouted format can be filed under (same values as the evergreen dataset). */
export const SCOUT_TREND_CATEGORIES = [
  'cinematic', 'travel_pov', 'travel_diary', 'destination_guide', 'hidden_gem', 'food', 'emotional', 'funny',
  'relatable', 'couple_friends', 'budget', 'carousel', 'series',
] as const;

export const ScoutFormatSchema = z.object({
  title: z.string().min(3).max(120).describe('Short name of the repeatable format, not of one Reel'),
  description: z.string().min(10).max(600).describe('What the format is and why it works, in your own words'),
  category: z.enum(SCOUT_TREND_CATEGORIES),
  format: z.enum(IG_FORMATS),
  hook_examples: z.array(z.string().max(160)).max(3).describe('Paraphrased hook lines in the style of the format; never copy a caption'),
  structure: z.string().max(400).nullable().describe('Shot-by-shot structure, e.g. "hook shot → 3 quick cuts → reveal"'),
  pacing: z.string().max(200).nullable(),
  text_pattern: z.string().max(200).nullable().describe('On-screen text pattern, if any'),
  requirements: TrendRequirementsSchema.describe('Footage a traveler needs to make this format'),
  supporting_shortcodes: z.array(z.string().max(64)).max(20).describe('Shortcodes from the list that use this format'),
  audio_id: z.string().max(200).nullable().describe('Audio ID shared by most supporting Reels, or null'),
  confidence: z.number().min(0).max(1),
});
export type ScoutFormatOutput = z.infer<typeof ScoutFormatSchema>;

export const ScoutClusterSchema = z.object({
  formats: z.array(ScoutFormatSchema).max(6),
});
export type ScoutClusterOutput = z.infer<typeof ScoutClusterSchema>;

type JsonSchema = Record<string, unknown>;

/** Size/range constraints are enforced server-side; sending them makes Gemini's constrained decoder too large. */
const SERVER_ONLY_KEYWORDS = new Set(['maxItems', 'minItems', 'maxLength', 'minLength', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'pattern', 'format']);

function stripConstraints(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripConstraints);
  if (!node || typeof node !== 'object') return node;
  const out: JsonSchema = {};
  for (const [k, v] of Object.entries(node as JsonSchema)) {
    if (SERVER_ONLY_KEYWORDS.has(k) || k === '$schema' || k === 'additionalProperties') continue;
    out[k] = k === 'properties' ? Object.fromEntries(Object.entries(v as JsonSchema).map(([p, s]) => [p, stripConstraints(s)])) : stripConstraints(v);
  }
  return out;
}

const fullSchemas = new WeakMap<z.ZodType, JsonSchema>();
function fullSchema(schema: z.ZodType): JsonSchema {
  let s = fullSchemas.get(schema);
  if (!s) {
    s = z.toJSONSchema(schema, { target: 'draft-2020-12' }) as JsonSchema;
    fullSchemas.set(schema, s);
  }
  return s;
}

/** JSON Schema sent to the model: structure, types, enums and descriptions only. */
export function toModelSchema(schema: z.ZodType): JsonSchema {
  return stripConstraints(fullSchema(schema)) as JsonSchema;
}

/** Truncates strings/arrays and clamps numbers to the schema's limits so near-misses aren't rejected. */
function fit(value: unknown, s: JsonSchema | undefined): unknown {
  if (!s || value === null || value === undefined) return value;
  const variants = (s.anyOf ?? s.oneOf) as JsonSchema[] | undefined;
  if (variants) {
    const match = variants.find((v) => (v.type === 'array' ? Array.isArray(value) : v.type === 'null' ? false : typeof value === (v.type === 'integer' ? 'number' : v.type)));
    return match ? fit(value, match) : value;
  }
  if (typeof value === 'string' && typeof s.maxLength === 'number') return value.slice(0, s.maxLength);
  if (typeof value === 'number') {
    let n = value;
    if (typeof s.minimum === 'number') n = Math.max(s.minimum, n);
    if (typeof s.maximum === 'number') n = Math.min(s.maximum, n);
    return n;
  }
  if (Array.isArray(value)) {
    const items = typeof s.maxItems === 'number' ? value.slice(0, s.maxItems) : value;
    return items.map((v) => fit(v, s.items as JsonSchema | undefined));
  }
  if (typeof value === 'object' && s.properties) {
    const props = s.properties as Record<string, JsonSchema>;
    return Object.fromEntries(Object.entries(value as JsonSchema).map(([k, v]) => [k, fit(v, props[k])]));
  }
  return value;
}

/** Normalizes raw model JSON to the schema's limits before strict Zod validation. */
export function fitToSchema(schema: z.ZodType, value: unknown): unknown {
  return fit(value, fullSchema(schema));
}
