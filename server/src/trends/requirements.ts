import { z } from 'zod';

/**
 * What footage a format needs, and whether a trip has it. Deterministic: the strategist is only
 * offered formats the trip's real footage can support, with the best candidate clips per need.
 */

export const NEED_KEYS = [
  'opener', // a scroll-stopping first shot (hook >= 70)
  'reveal', // reveal / wide establishing / drone shot
  'walking', // walking, POV movement
  'people', // people visible
  'candid', // candid joyful or funny people moments
  'food', // food or café
  'landscape', // mountains, beaches, water, nature
  'city', // streets, architecture
  'transport', // train, car, plane, ferry, window views
  'sunset', // golden hour, sunset, sunrise
  'night', // night scenes
  'detail', // close-ups, textures
  'dynamic', // high measured motion
  'calm', // static or gentle measured motion
  'loop', // seamlessly loopable clips
] as const;
export type NeedKey = (typeof NEED_KEYS)[number];

export const NEED_LABELS: Record<NeedKey, string> = {
  opener: 'a scroll-stopping opener',
  reveal: 'a reveal or wide establishing shot',
  walking: 'walking / POV movement shots',
  people: 'shots with people',
  candid: 'candid, joyful or funny moments with people',
  food: 'food or café shots',
  landscape: 'landscape or nature shots',
  city: 'city, street or architecture shots',
  transport: 'transport or journey shots (train, car, plane, ferry)',
  sunset: 'golden-hour or sunset shots',
  night: 'night shots',
  detail: 'close-up detail shots',
  dynamic: 'high-energy, moving shots',
  calm: 'calm, steady shots',
  loop: 'clips that loop seamlessly',
};

export const IG_FORMATS = ['reel', 'carousel', 'story', 'post'] as const;

export const TrendRequirementsSchema = z.object({
  formats: z.array(z.enum(IG_FORMATS)).min(1).default(['reel']),
  clips: z
    .object({ min: z.number().int().min(1).max(20), ideal: z.number().int().min(1).max(20) })
    .default({ min: 3, ideal: 5 }),
  durationSec: z.object({ min: z.number().min(1), max: z.number().max(180) }).nullable().default(null),
  needs: z
    .array(z.object({ need: z.enum(NEED_KEYS), min: z.number().int().min(1).max(10) }))
    .max(8)
    .default([]),
  /** Clips must survive a 9:16 crop (Reels/Stories) */
  vertical: z.boolean().default(false),
  /** Photos only, videos only, or either */
  media: z.enum(['any', 'photo', 'video']).default('any'),
});
export type TrendRequirements = z.infer<typeof TrendRequirementsSchema>;

/** One usable shot as the matcher sees it (built from the strategist catalog). */
export interface Footage {
  ref: string;
  mediaType: 'photo' | 'video';
  category: string;
  description: string;
  potential: string[];
  tags: string[];
  quality: number;
  hook: number | null;
  crop9x16: number | null;
  energy: string | null;
  loopable: boolean | null;
  emotion: string | null;
  peoplePresent: boolean | null;
}

const has = (f: Footage, re: RegExp) => re.test(`${f.description} ${f.potential.join(' ')} ${f.tags.join(' ')}`.toLowerCase());

export const NEED_MATCHERS: Record<NeedKey, (f: Footage) => boolean> = {
  opener: (f) => (f.hook ?? 0) >= 70,
  reveal: (f) => has(f, /\b(reveal|revealing|establishing|drone|aerial|panoram|wide (view|shot)|opening shot)\b/),
  walking: (f) => has(f, /\b(walk|walking|stroll|hike|hiking|pov|footsteps)\b/),
  people: (f) => f.peoplePresent === true || f.category === 'people',
  candid: (f) => (f.peoplePresent === true || f.category === 'people') && ['joy', 'funny', 'romantic'].includes(f.emotion ?? ''),
  food: (f) => f.category === 'food' || f.category === 'cafe' || has(f, /\b(food|dish|meal|coffee|café|cafe|dessert|street food)\b/),
  landscape: (f) => ['landscape', 'mountain', 'beach', 'water', 'nature'].includes(f.category),
  city: (f) => ['city', 'street', 'architecture'].includes(f.category),
  transport: (f) => f.category === 'transport' || has(f, /\b(train|railway|car|road trip|plane|flight|airport|ferry|boat|window seat|bus|station)\b/),
  sunset: (f) => has(f, /\b(sunset|sunrise|golden hour|dusk)\b/),
  night: (f) => f.category === 'nightlife' || has(f, /\b(night|nighttime|neon|city lights)\b/),
  detail: (f) => has(f, /\b(detail|close-up|closeup|macro|texture)\b/),
  dynamic: (f) => f.energy === 'dynamic',
  calm: (f) => f.energy === 'static' || f.energy === 'gentle',
  loop: (f) => f.loopable === true,
};

export interface NeedResult {
  need: NeedKey;
  label: string;
  min: number;
  have: number;
  ok: boolean;
  candidates: string[];
}

export interface Fulfillment {
  makeable: boolean;
  /** 0-100: how completely the footage covers the requirements */
  coverage: number;
  usableClips: number;
  needs: NeedResult[];
  missing: string[];
  /** Strongest refs to start from (deduplicated across needs) */
  suggestedRefs: string[];
}

const rank = (f: Footage) => (f.hook ?? 0) * 0.6 + f.quality * 0.4;

export function fulfill(req: TrendRequirements, footage: Footage[]): Fulfillment {
  let pool = footage.filter((f) => req.media === 'any' || f.mediaType === req.media);
  if (req.vertical) pool = pool.filter((f) => f.crop9x16 === null || f.crop9x16 >= 90);
  const missing: string[] = [];
  const ratios: number[] = [];

  const needs: NeedResult[] = req.needs.map(({ need, min }) => {
    const matches = pool.filter(NEED_MATCHERS[need]).sort((a, b) => rank(b) - rank(a));
    const ok = matches.length >= min;
    ratios.push(Math.min(1, matches.length / min));
    if (!ok) missing.push(min > 1 ? `${min}× ${NEED_LABELS[need]} (have ${matches.length})` : NEED_LABELS[need]);
    return { need, label: NEED_LABELS[need], min, have: matches.length, ok, candidates: matches.slice(0, 4).map((m) => m.ref) };
  });

  const clipsOk = pool.length >= req.clips.min;
  ratios.push(Math.min(1, pool.length / req.clips.min));
  if (!clipsOk) {
    missing.push(`at least ${req.clips.min} usable ${req.vertical ? '9:16-safe ' : ''}${req.media === 'any' ? 'clips' : `${req.media}s`} (have ${pool.length})`);
  }

  const suggested = new Set<string>();
  for (const n of needs) for (const r of n.candidates.slice(0, 2)) suggested.add(r);
  for (const f of [...pool].sort((a, b) => rank(b) - rank(a))) {
    if (suggested.size >= Math.max(req.clips.ideal, 4)) break;
    suggested.add(f.ref);
  }

  const coverage = Math.round((ratios.reduce((a, r) => a + r, 0) / ratios.length) * 100);
  return {
    makeable: clipsOk && needs.every((n) => n.ok),
    coverage,
    usableClips: pool.length,
    needs,
    missing,
    suggestedRefs: [...suggested].slice(0, 8),
  };
}

/** Short human summary for prompts and UI, e.g. "reel · 5-8 clips · needs reveal shot, walking ×2 · 9:16". */
export function describeRequirements(req: TrendRequirements): string {
  const parts = [
    req.formats.join('/'),
    `${req.clips.min}${req.clips.ideal > req.clips.min ? `-${req.clips.ideal}` : ''} clips`,
    req.durationSec ? `${req.durationSec.min}-${req.durationSec.max}s` : '',
    req.needs.length ? `needs ${req.needs.map((n) => `${n.need}${n.min > 1 ? `×${n.min}` : ''}`).join(', ')}` : '',
    req.vertical ? '9:16-safe' : '',
    req.media !== 'any' ? `${req.media}s only` : '',
  ];
  return parts.filter(Boolean).join(' · ');
}
