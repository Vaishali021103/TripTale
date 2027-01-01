import crypto from 'crypto';
import { MEDIA_CATEGORIES, type MediaCategory } from '../../types/domain.js';
import {
  EMBEDDING_DIMENSIONS,
  normalize,
  type AIProvider,
  type AIResult,
  type PhotoInput,
  type RegenerateInput,
  type ScoutClusterInput,
  type StrategistInput,
  type VideoInput,
} from '../AIProvider.js';
import type {
  PhotoAnalysisOutput,
  RegenerateOutput,
  ScoutClusterOutput,
  StrategistIdeaOutput,
  StrategistOutput,
  VideoAnalysisOutput,
} from '../schemas.js';

/**
 * Deterministic offline provider for development and tests. It does NOT look at pixels: descriptions
 * say so explicitly and every stored result is flagged is_mock=true. Timestamps come from real
 * FFmpeg scene detection, so the pipeline (validation, storage, previews) is exercised end to end.
 */

const ZERO = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
const KEYWORDS: Array<[RegExp, MediaCategory]> = [
  [/mountain|alp|peak|hike|summit/i, 'mountain'],
  [/beach|sea|ocean|coast/i, 'beach'],
  [/lake|river|water|waterfall/i, 'water'],
  [/food|dinner|lunch|breakfast|meal|pizza|pasta/i, 'food'],
  [/cafe|coffee/i, 'cafe'],
  [/train|bus|flight|plane|car|boat|ferry/i, 'transport'],
  [/street|walk|alley/i, 'street'],
  [/city|town|downtown/i, 'city'],
  [/church|castle|cathedral|building/i, 'architecture'],
  [/night|bar|club/i, 'nightlife'],
  [/sunset|sunrise|landscape|view/i, 'landscape'],
  [/forest|park|garden/i, 'nature'],
];

function hashInt(s: string, mod: number): number {
  return parseInt(crypto.createHash('md5').update(s).digest('hex').slice(0, 8), 16) % mod;
}

function guessCategory(filename: string): MediaCategory {
  return KEYWORDS.find(([re]) => re.test(filename))?.[1] ?? MEDIA_CATEGORIES[hashInt(filename, 6)];
}

function baseVisual(filename: string, kind: 'photo' | 'video', destination: string) {
  const category = guessCategory(filename);
  const q = 45 + hashInt(filename, 50);
  return {
    description: `[Mock analysis — no AI vision used] ${kind === 'photo' ? 'Photo' : 'Video'} "${filename}". Category inferred from the filename only.`,
    category,
    tags: [category, kind, 'mock'],
    environment: 'unknown (mock)',
    activities: [],
    objects: [],
    people: { present: false, count: 'none' as const },
    location: destination
      ? { name: destination, confidence: 0.2, basis: 'trip_context_assumption' as const, evidence: null }
      : { name: null, confidence: 0, basis: 'none' as const, evidence: null },
    lighting: 'unknown (mock)',
    composition: 'unknown (mock)',
    visual_quality: (q > 80 ? 'high' : q > 60 ? 'medium' : 'low') as 'high' | 'medium' | 'low',
    aesthetic_score: q,
    opening_shot_score: Math.max(0, q - 10 + hashInt(`${filename}o`, 20)),
    interesting_details: [],
    content_potential: [category === 'food' ? 'food diary' : 'travel montage'],
    storytelling_opportunities: [],
    caption_ideas: [],
    pov_ideas: [],
    themes: [category],
    // Mock: no subject detection, so crop scores fall back to the "scenery" rule
    instagram: {
      hook_strength: Math.max(0, q - 20),
      subject_box: null,
      text_space: 'top' as const,
      emotion: 'neutral' as const,
      format_fit: (kind === 'photo' ? ['carousel_slide'] : ['reel_broll']) as Array<'carousel_slide' | 'reel_broll'>,
    },
  };
}

export class MockProvider implements AIProvider {
  readonly name = 'mock';
  readonly isMock = true;
  readonly model = 'mock-v1';
  readonly embeddingModel = 'mock-hash-embedding';

  async analyzePhoto(input: PhotoInput): Promise<AIResult<PhotoAnalysisOutput>> {
    return { result: baseVisual(input.filename, 'photo', input.trip.destination), usage: ZERO, model: this.model };
  }

  async analyzeVideo(input: VideoInput): Promise<AIResult<VideoAnalysisOutput>> {
    const duration = input.analyzedDurationSec;
    const bounds = [0, ...input.sceneChanges.filter((t) => t > 0.5 && t < duration - 0.5), duration];
    const segments: VideoAnalysisOutput['segments'] = [];
    for (let i = 0; i < bounds.length - 1 && segments.length < 6; i++) {
      const start = bounds[i];
      const end = Math.min(bounds[i + 1], start + 8);
      if (end - start < 1) continue;
      const motion = input.motion.find((m) => m.startSec <= start + 0.1 && m.endSec > start)?.level ?? 'gentle';
      segments.push({
        start_sec: start,
        end_sec: end,
        description: `[Mock] Scene ${segments.length + 1} of "${input.filename}" (${motion} motion, detected by FFmpeg).`,
        potential: [i === 0 ? 'opening shot' : motion === 'dynamic' ? 'transition' : 'b-roll'],
        shot_type: null,
        camera_movement: motion === 'static' ? 'static' : 'moving',
        quality_score: 50 + hashInt(`${input.filename}${i}`, 40),
        tags: ['mock', motion],
        hook_strength: i === 0 ? 60 : 40,
        subject_box: null,
        loopable: false,
      });
    }
    return {
      result: {
        ...baseVisual(input.filename, 'video', input.trip.destination),
        camera_movement_overall: 'unknown (mock)',
        segments,
        audio: {
          has_speech: false,
          transcript: null,
          notable_dialogue: [],
          ambient_sounds: [],
          music_present: false,
          music_description: null,
        },
      },
      usage: ZERO,
      model: this.model,
    };
  }

  /** Hashed bag-of-words: gives lexical similarity so search works offline. */
  async embed(texts: string[]): Promise<AIResult<number[][]>> {
    const vectors = texts.map((t) => {
      const v = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
      for (const token of t.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
        const stem = token.replace(/(ing|s|es|ed)$/, '');
        v[hashInt(stem, EMBEDDING_DIMENSIONS)] += 1;
      }
      return normalize(v);
    });
    return { result: vectors, usage: ZERO, model: this.embeddingModel };
  }

  async generateStrategy(input: StrategistInput): Promise<AIResult<StrategistOutput>> {
    const refs = [...(input.mockHints?.refs ?? [])].sort((a, b) => b.quality - a.quality);
    const trends = input.mockHints?.trendRefs ?? [];
    const byCategory = new Map<string, typeof refs>();
    for (const r of refs) byCategory.set(r.category, [...(byCategory.get(r.category) ?? []), r]);

    const ideas: StrategistIdeaOutput[] = [];
    const groups = [...byCategory.entries()].sort((a, b) => b[1].length - a[1].length);
    groups.slice(0, Math.max(1, input.ideaCount - 1)).forEach(([category, items], i) => {
      const clips = items.slice(0, 5);
      const trend = trends[i % Math.max(1, trends.length)];
      ideas.push({
        title: `[Mock] ${category[0].toUpperCase()}${category.slice(1)} moments from ${input.trip.destination || input.trip.name}`,
        category: i === 0 ? 'cinematic' : 'travel_diary',
        format: clips.some((c) => c.isVideo) ? 'reel' : 'carousel',
        concept: `Mock concept built from your ${items.length} "${category}" item(s). Add a GEMINI_API_KEY for real creative strategy.`,
        hook: `${items.length} ${category} moments I almost forgot about`,
        hook_variants: [`[Mock] Hook variant for ${category}`],
        caption_alt: null,
        target_duration_sec: clips.some((c) => c.isVideo) ? 12 : null,
        pov: null,
        caption: `A few ${category} moments from ${input.trip.name}.`,
        hashtags: ['#travel', `#${category}`],
        audio_suggestion: 'Calm acoustic instrumental',
        trend_ref: trend?.ref ?? null,
        reasoning: 'Mock reasoning: clips grouped by category and ordered by quality score.',
        concept_relevance: 60,
        storytelling: 50,
        clips: clips.map((c, idx) => ({
          ref: c.ref,
          start_sec: null,
          end_sec: null,
          role: idx === 0 ? 'hook' : 'build',
          note: '',
          duration_sec: c.isVideo ? 2.5 : null,
          on_screen_text: idx === 0 ? `[Mock] ${category} moments` : null,
          transition: 'cut' as const,
          sticker: null,
        })),
        series_parts: null,
        is_hidden_gem: false,
      });
    });
    if (refs.length >= 3) {
      ideas.push({
        title: `[Mock] ${input.trip.name}: the complete series`,
        category: 'series',
        format: 'series',
        concept: 'Mock multi-part series covering the trip chronologically.',
        hook: 'Part 1 of a trip I can’t stop thinking about',
        hook_variants: [],
        caption_alt: null,
        target_duration_sec: 20,
        pov: null,
        caption: `Starting a series from ${input.trip.name}.`,
        hashtags: ['#travelseries'],
        audio_suggestion: 'Upbeat indie',
        trend_ref: null,
        reasoning: 'Mock: highest-quality item from each category.',
        concept_relevance: 55,
        storytelling: 65,
        clips: groups.slice(0, 4).map(([, items], idx) => ({
          ref: items[0].ref,
          start_sec: null,
          end_sec: null,
          role: `part ${idx + 1}`,
          note: '',
          duration_sec: null,
          on_screen_text: `[Mock] Part ${idx + 1}`,
          transition: 'cut' as const,
          sticker: null,
        })),
        series_parts: groups.slice(0, 3).map(([category], idx) => ({ part: idx + 1, title: `Part ${idx + 1}: ${category}`, summary: `Your ${category} footage.` })),
        is_hidden_gem: false,
      });
    }
    const gem = refs[Math.floor(refs.length / 2)];
    return {
      result: {
        summary: `[Mock strategist] I grouped ${refs.length} analyzed items into ${byCategory.size} categories. Connect Gemini for real recommendations.`,
        ideas: ideas.slice(0, input.ideaCount),
        content_gaps: [{ title: 'Mock gap', detail: 'Real content-gap detection needs a configured AI provider.' }],
        hidden_gems: gem ? [{ ref: gem.ref, reason: 'Mock: mid-ranked item selected as an example.' }] : [],
      },
      usage: ZERO,
      model: this.model,
    };
  }

  async regenerate(input: RegenerateInput): Promise<AIResult<RegenerateOutput>> {
    const base = input.field === 'pov' ? 'POV: ' : '';
    return {
      result: {
        options: Array.from({ length: input.count }, (_, i) => `${base}[Mock ${input.field} ${i + 1}] ${input.idea.title}`),
      },
      usage: ZERO,
      model: this.model,
    };
  }

  /**
   * Deterministic stand-in: groups Reels by shared audio, then by their most common hashtag. Says
   * plainly that no AI read them, so a mock draft is never mistaken for analysis.
   */
  async clusterScoutReels(input: ScoutClusterInput): Promise<AIResult<ScoutClusterOutput>> {
    const groups = new Map<string, { label: string; audioId: string | null; codes: string[] }>();
    const tagCount = new Map<string, number>();
    for (const r of input.reels) for (const t of r.hashtags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
    for (const r of input.reels) {
      const tag = [...r.hashtags].sort((a, b) => (tagCount.get(b) ?? 0) - (tagCount.get(a) ?? 0) || a.localeCompare(b))[0];
      const key = r.audioId ? `audio:${r.audioId}` : tag ? `tag:${tag}` : null;
      if (!key) continue;
      const g = groups.get(key) ?? { label: r.audioId ? (r.audioTitle ?? r.audioId) : `#${tag}`, audioId: r.audioId, codes: [] };
      g.codes.push(r.shortcode);
      groups.set(key, g);
    }
    const formats = [...groups.values()]
      .filter((g) => g.codes.length >= input.minSupport)
      .sort((a, b) => b.codes.length - a.codes.length || a.label.localeCompare(b.label))
      .slice(0, input.maxFormats)
      .map((g) => ({
        title: `[Mock] Reels using ${g.label}`.slice(0, 120),
        description: `[Mock grouping, no AI used] ${g.codes.length} viral Reels share ${g.audioId ? 'this sound' : 'this hashtag'}. Watch them and describe the real format before publishing.`,
        category: 'cinematic' as const,
        format: 'reel' as const,
        hook_examples: [],
        structure: null,
        pacing: null,
        text_pattern: null,
        requirements: { formats: ['reel' as const], clips: { min: 3, ideal: 5 }, durationSec: null, needs: [], vertical: true, media: 'any' as const },
        supporting_shortcodes: g.codes.slice(0, 20),
        audio_id: g.audioId,
        confidence: 0.2,
      }));
    return { result: { formats }, usage: ZERO, model: this.model };
  }
}
