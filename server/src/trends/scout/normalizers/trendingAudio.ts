import { ScoutAudioSchema, type NormalizeResult, type ScanContext, type ScoutAudio } from '../types.js';
import { at, bool, countryOf, isObj, num, pick, shortcodeOf, str } from './common.js';

/**
 * Trending-audio actors (seemuapps/instagram-trending-reels-audio and its backups).
 * UNVERIFIED: the field names below are educated guesses covering common variants. Phase S0 must check
 * them against real dataset items and save those as fixtures (server/tests/fixtures/scout/).
 */
const F = {
  audioId: ['audioId', 'audio_id', 'audio_cluster_id', 'audio_asset_id', 'music_id', 'musicId', 'id', 'musicInfo.audio_id', 'audio.id'],
  title: ['title', 'audioTitle', 'audio_title', 'song_name', 'songName', 'name', 'musicInfo.song_name', 'audio.title'],
  artist: ['artist', 'artistName', 'artist_name', 'display_artist', 'author', 'musicInfo.artist_name', 'audio.artist'],
  country: ['country', 'countryCode', 'country_code', 'region', 'locale'],
  reelCount: ['reelCount', 'reelsCount', 'reels_count', 'reel_count', 'clips_count', 'usageCount', 'usage_count', 'uses', 'videoCount'],
  trending: ['isTrending', 'is_trending', 'trending', 'trendingFlag', 'is_trending_in_clips'],
  examples: ['exampleReels', 'example_reels', 'topReels', 'top_reels', 'reels', 'examples', 'sampleReels'],
};

function exampleCodes(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const codes = v
    .map((e) => (isObj(e) ? shortcodeOf(pick(e, ['shortcode', 'shortCode', 'code', 'url', 'permalink', 'link'])) : shortcodeOf(e)))
    .filter((c): c is string => Boolean(c));
  return [...new Set(codes)].slice(0, 20);
}

export function normalizeTrendingAudioItem(item: unknown, ctx: ScanContext): ScoutAudio | null {
  if (!isObj(item)) return null;
  // Some actors nest the sound under "audio"/"music"; read the top level first, then those
  const sources = [item, at(item, 'audio'), at(item, 'music')].filter(isObj);
  const get = (paths: string[]) => {
    for (const s of sources) {
      const v = pick(s, paths);
      if (v !== undefined) return v;
    }
    return undefined;
  };
  const reelCount = num(get(F.reelCount));
  const candidate = {
    // Not truncated: an over-long ID is rejected by the schema rather than cut into a possible collision
    audioId: str(get(F.audioId), 10_000),
    title: str(get(F.title), 300),
    artist: str(get(F.artist), 300),
    country: countryOf(get(F.country)) ?? countryOf(ctx.country),
    reelCount: reelCount === null ? null : Math.round(reelCount),
    trendingFlag: bool(get(F.trending)),
    exampleShortcodes: exampleCodes(get(F.examples)),
  };
  const parsed = ScoutAudioSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/** Bad items are counted and skipped, never fail the run. Duplicates (same sound, same country) keep the first. */
export function normalizeTrendingAudio(items: unknown[], ctx: ScanContext): NormalizeResult<ScoutAudio> {
  const seen = new Set<string>();
  const valid: ScoutAudio[] = [];
  let invalid = 0;
  for (const item of items) {
    const a = normalizeTrendingAudioItem(item, ctx);
    if (!a) {
      invalid++;
      continue;
    }
    const key = `${a.audioId}|${a.country}`;
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push(a);
  }
  return { valid, invalid };
}
