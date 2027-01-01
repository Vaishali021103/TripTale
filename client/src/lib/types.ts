export type MediaType = 'photo' | 'video';
export type IdeaStatus = 'new' | 'saved' | 'planned' | 'completed' | 'dismissed';
export type TrendKind = 'verified' | 'evergreen' | 'ai_concept';
export type Freshness = 'fresh' | 'aging' | 'stale' | 'evergreen' | 'concept';

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: 'user' | 'admin';
}

export interface GoogleConnection {
  connected: boolean;
  status: 'active' | 'needs_reauth' | 'revoked' | 'not_connected';
  email: string | null;
  photosGranted: boolean;
  lastError?: string | null;
}

export interface UserPreferences {
  platforms: Array<'instagram' | 'tiktok' | 'youtube'>;
  postsPerWeek: number | null;
  goal: 'recap' | 'grow' | null;
  answeredAt: string | null;
  formats?: Array<'reel' | 'carousel' | 'story' | 'post' | 'series'>;
  tone?: 'warm' | 'funny' | 'calm' | 'bold' | null;
  avoidTopics?: string[];
  learned?: { notMyStyle: Record<string, number> };
}

export type DismissReason = 'not_my_style' | 'footage_weak' | 'already_posted' | 'not_now';

export interface JobsSummary {
  trips: Array<{ tripId: string; tripName: string; importing: boolean; total: number; processing: number; analyzing: number; analyzed: number }>;
  runs: Array<{ id: string; tripId: string; tripName: string; status: 'queued' | 'running' | 'completed' | 'failed'; completedAt: string | null; ideas: number }>;
}

export interface MeResponse {
  user: User | null;
  preferences?: UserPreferences;
  google?: GoogleConnection;
  auth: { devLogin: boolean; google: boolean };
}

export interface TripStats {
  photos: number;
  videos: number;
  ready: number;
  failed: number;
  duplicates: number;
  processing: number;
  analyzed: number;
  analysisPending: number;
  analysisFailed: number;
  segments: number;
  ideas: number;
  savedIdeas: number;
}

export interface Trip {
  id: string;
  name: string;
  destination: string;
  description: string;
  startDate: string | null;
  endDate: string | null;
  albumUrl: string | null;
  coverMediaId: string | null;
  coverThumbnailMediaId: string | null;
  aiSummary: string | null;
  createdAt: string;
  stats: TripStats;
}

export interface AlbumLinkAssessment {
  valid: boolean;
  kind: string;
  canImportDirectly: boolean;
  message: string;
}

export interface MediaSource {
  id: string;
  provider: 'google_photos' | 'upload';
  status: 'awaiting_selection' | 'importing' | 'imported' | 'expired' | 'failed';
  itemsDiscovered: number;
  error: string | null;
  pollIntervalMs: number | null;
  createdAt: string;
}

export interface ProcessingEvent {
  id: number;
  stage: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  createdAt: string;
  tripId?: string;
  tripName?: string;
}

export interface MediaAnalysis {
  description: string;
  category: string;
  tags: string[];
  locationName: string | null;
  locationConfidence: number | null;
  locationBasis: 'visible_evidence' | 'trip_context_assumption' | 'none';
  visualQuality: 'low' | 'medium' | 'high';
  aestheticScore: number;
  openingShotScore: number;
  contentPotential: string[];
  transcript: string | null;
  isMock: boolean;
  provider: string;
  model: string;
  /** Instagram signals (null for media analyzed before analysis v2) */
  hookStrength: number | null;
  crop9x16: number | null;
  crop4x5: number | null;
  textSpace: string | null;
  emotion: string | null;
  formatFit: string[];
  data: Record<string, unknown> & {
    lighting?: string;
    composition?: string;
    interesting_details?: string[];
    caption_ideas?: string[];
    pov_ideas?: string[];
    storytelling_opportunities?: string[];
    location?: { evidence?: string | null };
    audio?: { has_speech: boolean; ambient_sounds: string[]; music_present: boolean; music_description: string | null };
  };
}

export interface VideoSegment {
  id: string;
  startSec: number;
  endSec: number;
  description: string;
  potential: string[];
  shotType: string | null;
  cameraMovement: string | null;
  qualityScore: number;
  tags: string[];
  hookStrength: number | null;
  crop9x16: number | null;
  energy: 'static' | 'gentle' | 'dynamic' | null;
  loopable: boolean | null;
}

export interface MediaItem {
  id: string;
  tripId: string;
  /** Ideas (not dismissed) that use this item */
  ideaCount?: number;
  filename: string;
  mediaType: MediaType;
  mimeType: string;
  provider: 'google_photos' | 'upload';
  fileSize: number | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  hasAudio: boolean | null;
  capturedAt: string | null;
  status: 'pending' | 'processing' | 'ready' | 'failed' | 'duplicate';
  analysisStatus: 'pending' | 'queued' | 'analyzing' | 'analyzed' | 'failed' | 'skipped';
  error: string | null;
  thumbnailKey: string | null;
  previewKey: string | null;
  /** Set when Google Photos previews were removed by the 30-day retention policy */
  previewsExpiredAt: string | null;
  createdAt: string;
  analysis: MediaAnalysis | null;
  segments?: VideoSegment[];
}

export interface SearchHit {
  kind: 'media' | 'segment';
  mediaId: string;
  segmentId: string | null;
  tripId: string;
  tripName: string;
  filename: string;
  mediaType: MediaType;
  durationSec: number | null;
  startSec: number | null;
  endSec: number | null;
  description: string;
  category: string;
  tags: string[];
  potential: string[];
  quality: number;
  hookStrength: number | null;
  crop9x16: number | null;
  isMock: boolean;
  score: number;
  matchedBy: string[];
}

export interface ScoreBreakdown {
  footageQuality: number;
  conceptRelevance: number;
  storytelling: number;
  visualVariety: number;
  trendRelevance: number;
  uniqueness: number;
  clipAvailability: number;
  explanation: string[];
}

export interface IdeaClip {
  id: string;
  mediaId: string;
  segmentId: string | null;
  position: number;
  startSec: number | null;
  endSec: number | null;
  role: string | null;
  note: string | null;
  filename: string;
  mediaType: MediaType;
  /** Length of the whole source video */
  mediaDurationSec: number | null;
  previewsExpiredAt: string | null;
  segmentDescription: string | null;
  /** Recipe: planned on-screen time, overlay text, transition, Story sticker, crop guidance */
  durationSec: number | null;
  onScreenText: string | null;
  textPosition: 'top' | 'center' | 'bottom' | null;
  transition: string | null;
  sticker: { type: string; prompt: string; options: string[] } | null;
  crop: { target: '9x16' | '4x5'; score: number; safe: boolean; center: number; axis: 'x' | 'y' | 'none' } | null;
  /** The AI's original range, set once the user trims the clip */
  aiStartSec?: number | null;
  aiEndSec?: number | null;
  warning: string | null;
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

export interface ContentIdea {
  id: string;
  tripId: string;
  tripName?: string;
  title: string;
  category: string;
  format: 'reel' | 'carousel' | 'post' | 'story' | 'series';
  concept: string;
  hook: string;
  pov: string | null;
  caption: string;
  hashtags: string[];
  audioSuggestion: string | null;
  trendId: string | null;
  trendKind: TrendKind;
  trendTitle?: string | null;
  reasoning: string;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  seriesParts: Array<{ part: number; title: string; summary: string }> | null;
  sections: string[];
  status: IdeaStatus;
  isFavorite: boolean;
  isMock: boolean;
  history: Array<{ field: string; value: string; replacedAt: string }>;
  /** Day the person plans to post (YYYY-MM-DD) */
  plannedFor?: string | null;
  dismissReason?: DismissReason | null;
  /** Fields that hold the user's own text rather than AI output (older servers omit it) */
  editedFields?: Array<'hook' | 'caption' | 'pov'>;
  /** Empty object for ideas created before recipes existed */
  recipe: Recipe | Record<string, never>;
  warnings: string[];
  clips: IdeaClip[];
  createdAt: string;
}

export interface StrategistRun {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  isMock: boolean;
  summary: string | null;
  contentGaps: Array<{ title: string; detail: string }>;
  liveTrendsAvailable: boolean;
  droppedReferences: number;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface StrategistView {
  /** What a run costs against the rolling daily budget; failed runs are refunded */
  cost?: { isMock: boolean; estimatedTokens: number | null; usedToday: number; budget: number };
  trip: Trip;
  latestRun: StrategistRun | null;
  lastCompletedRun: StrategistRun | null;
  totalIdeas: number;
  sections: {
    bestOpportunities: ContentIdea[];
    trending: ContentIdea[];
    evergreenMatches: ContentIdea[];
    hiddenGems: {
      ideas: ContentIdea[];
      moments: Array<{
        mediaId: string;
        segmentId: string | null;
        reason: string;
        media: { id: string; filename: string; mediaType: MediaType } | null;
        segment: { id: string; startSec: number; endSec: number; description: string } | null;
      }>;
    };
    nextReels: ContentIdea[];
    series: ContentIdea[];
    contentGaps: Array<{ title: string; detail: string }>;
    recentMoments: Array<{
      mediaId: string;
      segmentId: string | null;
      filename: string;
      mediaType: MediaType;
      startSec: number | null;
      endSec: number | null;
      description: string;
      quality: number;
      potential: string[];
    }>;
  };
}

export interface Trend {
  id: string;
  userId: string | null;
  kind: TrendKind;
  title: string;
  description: string;
  category: string;
  format: string;
  hookExamples: string[];
  structure: string | null;
  destinations: string[];
  tags: string[];
  sourceProvider: string;
  sourceUrl: string | null;
  evidence: Record<string, unknown>;
  discoveredAt: string;
  lastVerifiedAt: string | null;
  freshness: Freshness;
  slug: string | null;
  status: 'suggested' | 'draft' | 'active' | 'archived';
  requirements: TrendRequirements | Record<string, never>;
  requirementsSummary: string | null;
  audio: TrendAudio | null;
  exampleUrls: string[];
  pacing: string | null;
  textPattern: string | null;
  expiresAt: string | null;
  reviewNote: string | null;
}

export interface TrendAudio {
  kind: 'trending_sound' | 'vibe';
  title: string | null;
  artist: string | null;
  url: string | null;
  note: string | null;
}

export const NEED_KEYS = ['opener', 'reveal', 'walking', 'people', 'candid', 'food', 'landscape', 'city', 'transport', 'sunset', 'night', 'detail', 'dynamic', 'calm', 'loop'] as const;
export type NeedKey = (typeof NEED_KEYS)[number];

export interface TrendRequirements {
  formats: Array<'reel' | 'carousel' | 'story' | 'post'>;
  clips: { min: number; ideal: number };
  durationSec: { min: number; max: number } | null;
  needs: Array<{ need: NeedKey; min: number }>;
  vertical: boolean;
  media: 'any' | 'photo' | 'video';
}

/** How well one trip's footage covers a trend's requirements */
export interface TrendFit {
  makeable: boolean;
  coverage: number;
  missing: string[];
  needs: Array<{ need: NeedKey; label: string; min: number; have: number; ok: boolean }>;
  suggestedClips: Array<{ mediaId: string; segmentId: string | null; filename: string; mediaType: MediaType; startSec: number | null; endSec: number | null }>;
}

export interface RadarCreator {
  id: string;
  username: string;
  niche: string;
  active: boolean;
  followersCount: number | null;
  baselineMetric: 'views' | 'likes' | null;
  baselineMedian: number | null;
  lastCheckedAt: string | null;
  lastError: string | null;
}

export interface RadarPost {
  id: string;
  username: string;
  permalink: string | null;
  caption: string | null;
  mediaProductType: string | null;
  postedAt: string | null;
  likeCount: number | null;
  commentsCount: number | null;
  viewCount: number | null;
  outlierRatio: number | null;
  status: 'new' | 'reviewed' | 'converted' | 'ignored';
  trendId: string | null;
}

export type ScoutKind = 'trending_audio' | 'trending_reels' | 'reels_search';

export interface ScoutRun {
  id: string;
  kind: ScoutKind;
  actorId: string;
  input: Record<string, unknown>;
  status: 'running' | 'succeeded' | 'failed' | 'skipped_budget';
  itemsTotal: number;
  itemsValid: number;
  costUsd: number;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
}

export interface ScoutStatus {
  enabled: boolean;
  configured: boolean;
  missing: string[];
  budget: { monthlyUsd: number; maxPerRunUsd: number; usedThisMonthUsd: number; remainingUsd: number };
  countries: string[];
  keywords: string[];
  viralRatio: number;
  retentionDays: number;
  actors: Record<ScoutKind, string>;
  scanKinds: ScoutKind[];
  health: Array<{
    kind: ScoutKind;
    actorId: string;
    state: 'ok' | 'degraded' | 'failing' | 'unknown';
    validRate: number | null;
    message: string | null;
    inputOverride: string | null;
    lastRunAt: string | null;
  }>;
  lastRuns: ScoutRun[];
}

export interface ScoutReel {
  id: string;
  shortcode: string;
  permalink: string;
  caption: string | null;
  hashtags: string[];
  creatorUsername: string | null;
  creatorFollowers: number | null;
  plays: number | null;
  likes: number | null;
  durationSec: number | null;
  postedAt: string | null;
  audioTitle: string | null;
  audioArtist: string | null;
  audioTrending: boolean | null;
  source: 'trending' | 'search' | 'audio_example';
  country: string | null;
  keyword: string | null;
  viralRatio: number | null;
  velocityRel: number | null;
  isTravel: boolean;
  isViral: boolean;
  status: 'new' | 'reviewed' | 'converted' | 'ignored';
  trendId: string | null;
}

export interface RisingAudio {
  audioId: string;
  title: string;
  artist: string | null;
  country: string;
  reelCount: number | null;
  previousReelCount: number | null;
  growth: number | null;
  growthPct: number | null;
  isNew: boolean;
  trendingFlag: boolean | null;
  exampleUrls: string[];
  observedAt: string;
}

export interface Health {
  status: string;
  database: boolean;
  ai: { provider: string; model: string; isMock: boolean };
  google: { configured: boolean };
  media: { ffmpeg: boolean; ffprobe: boolean };
  storage: string;
}

export interface TimelineStop {
  dayIndex: number;
  stopIndex: number;
  startAt: string;
  endAt: string;
  mediaIds: string[];
  photos: number;
  videos: number;
  topCategories: string[];
  coverMediaId: string;
  label: string;
}

export interface Timeline {
  days: Array<{ dayIndex: number; date: string; stops: TimelineStop[] }>;
  undated: string[];
}
