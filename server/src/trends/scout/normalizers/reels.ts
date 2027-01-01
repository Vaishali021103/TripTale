import { ScoutReelSchema, type NormalizeResult, type ScanContext, type ScoutReel } from '../types.js';
import { bool, hashtagsIn, isObj, isoDate, num, pick, shortcodeOf, str } from './common.js';

/**
 * Reel-shaped items from the trending-Reels and Reels-search actors (scans arrive in phase S2; the
 * normalizer is here so the registry is complete). UNVERIFIED field names: check in phase S0.
 */
const F = {
  shortcode: ['shortcode', 'shortCode', 'code', 'url', 'permalink', 'link', 'inputUrl'],
  caption: ['caption', 'text', 'description', 'caption.text', 'edge_media_to_caption.edges.0.node.text'],
  hashtags: ['hashtags', 'tags'],
  username: ['ownerUsername', 'owner_username', 'username', 'owner.username', 'user.username', 'author.username', 'creator.username'],
  followers: ['ownerFollowersCount', 'followersCount', 'followers', 'owner.followers_count', 'owner.followersCount', 'user.follower_count', 'author.followers'],
  plays: ['videoPlayCount', 'playCount', 'plays', 'play_count', 'videoViewCount', 'view_count', 'views', 'viewCount'],
  likes: ['likesCount', 'likes', 'like_count', 'likeCount'],
  comments: ['commentsCount', 'comments', 'comment_count', 'commentCount'],
  duration: ['videoDuration', 'duration', 'video_duration', 'durationSec', 'lengthSeconds'],
  postedAt: ['timestamp', 'takenAt', 'taken_at', 'taken_at_timestamp', 'postedAt', 'createdAt', 'date'],
  audioId: ['musicInfo.audio_id', 'audio.id', 'audio_id', 'audioId', 'music.id'],
  audioTitle: ['musicInfo.song_name', 'audio.title', 'audioTitle', 'audio_title', 'music.title'],
  audioArtist: ['musicInfo.artist_name', 'audio.artist', 'audioArtist', 'music.artist'],
  audioOriginal: ['musicInfo.uses_original_audio', 'audio.isOriginal', 'audio.is_original', 'isOriginalAudio'],
  audioTrending: ['musicInfo.is_trending_in_clips', 'audio.trending', 'audio.isTrending', 'audioTrending'],
};

function int(v: unknown): number | null {
  const n = num(v);
  return n === null ? null : Math.round(n);
}

function tagList(v: unknown, caption: string | null): string[] {
  if (Array.isArray(v)) {
    const tags = v.map((t) => str(isObj(t) ? t.name : t, 100)?.replace(/^#/, '').toLowerCase()).filter((t): t is string => Boolean(t));
    if (tags.length) return [...new Set(tags)].slice(0, 30);
  }
  return hashtagsIn(caption);
}

export function normalizeReelItem(item: unknown, source: ScoutReel['context']['source'], ctx: ScanContext): ScoutReel | null {
  if (!isObj(item)) return null;
  const shortcode = shortcodeOf(pick(item, F.shortcode));
  const caption = str(pick(item, F.caption), 2200);
  const audioId = str(pick(item, F.audioId), 200);
  const audioTitle = str(pick(item, F.audioTitle), 300);
  const candidate = {
    shortcode,
    permalink: shortcode ? `https://www.instagram.com/reel/${shortcode}/` : null,
    caption,
    hashtags: tagList(pick(item, F.hashtags), caption),
    creatorUsername: str(pick(item, F.username), 60)?.replace(/^@/, '').toLowerCase() ?? null,
    creatorFollowers: int(pick(item, F.followers)),
    plays: int(pick(item, F.plays)),
    likes: int(pick(item, F.likes)),
    comments: int(pick(item, F.comments)),
    durationSec: num(pick(item, F.duration)),
    postedAt: isoDate(pick(item, F.postedAt)),
    audio:
      audioId || audioTitle
        ? {
            id: audioId,
            title: audioTitle,
            artist: str(pick(item, F.audioArtist), 300),
            isOriginal: bool(pick(item, F.audioOriginal)),
            trendingFlag: bool(pick(item, F.audioTrending)),
          }
        : null,
    context: { source, ...(ctx.country ? { country: ctx.country } : {}), ...(ctx.keyword ? { keyword: ctx.keyword } : {}) },
  };
  const parsed = ScoutReelSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export function normalizeReels(items: unknown[], source: ScoutReel['context']['source'], ctx: ScanContext): NormalizeResult<ScoutReel> {
  const seen = new Set<string>();
  const valid: ScoutReel[] = [];
  let invalid = 0;
  for (const item of items) {
    const r = normalizeReelItem(item, source, ctx);
    if (!r) {
      invalid++;
      continue;
    }
    if (seen.has(r.shortcode)) continue;
    seen.add(r.shortcode);
    valid.push(r);
  }
  return { valid, invalid };
}
