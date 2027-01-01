export type MediaType = 'photo' | 'video';
export type MediaProviderId = 'google_photos' | 'upload';
export type MediaStatus = 'pending' | 'processing' | 'ready' | 'failed' | 'duplicate';
export type AnalysisStatus = 'pending' | 'queued' | 'analyzing' | 'analyzed' | 'failed' | 'skipped';
export type TrendKind = 'verified' | 'evergreen' | 'ai_concept';
export type IdeaStatus = 'new' | 'saved' | 'planned' | 'completed' | 'dismissed';
export type IdeaFormat = 'reel' | 'carousel' | 'post' | 'story' | 'series';

export const MEDIA_CATEGORIES = [
  'landscape',
  'mountain',
  'beach',
  'water',
  'city',
  'street',
  'architecture',
  'food',
  'cafe',
  'people',
  'transport',
  'nature',
  'nightlife',
  'culture',
  'adventure',
  'accommodation',
  'other',
] as const;
export type MediaCategory = (typeof MEDIA_CATEGORIES)[number];

export const IDEA_CATEGORIES = [
  'travel_pov',
  'cinematic',
  'destination_story',
  'travel_diary',
  'funny',
  'relatable',
  'food',
  'budget',
  'hidden_gem',
  'couple_friends',
  'carousel',
  'series',
  'destination_guide',
  'emotional',
] as const;
export type IdeaCategory = (typeof IDEA_CATEGORIES)[number];

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: 'user' | 'admin';
}

/** First-run answers; each one sets a visible default (dashboard cadence target, format hints). */
export interface UserPreferences {
  platforms: Array<'instagram' | 'tiktok' | 'youtube'>;
  /** Posting goal per week; drives the "planned vs goal" figure on the dashboard */
  postsPerWeek: number | null;
  goal: 'recap' | 'grow' | null;
  answeredAt: string | null;
  /** Formats the strategist should stick to (empty = any) */
  formats: Array<'reel' | 'carousel' | 'story' | 'post' | 'series'>;
  tone: 'warm' | 'funny' | 'calm' | 'bold' | null;
  /** Topics never to suggest, matched against idea titles, concepts and captions */
  avoidTopics: string[];
  /** Learned from dismissals: idea category -> times dismissed as "not my style" */
  learned: { notMyStyle: Record<string, number> };
}

export const DISMISS_REASONS = ['not_my_style', 'footage_weak', 'already_posted', 'not_now'] as const;
export type DismissReason = (typeof DISMISS_REASONS)[number];

export interface Trip {
  id: string;
  userId: string;
  name: string;
  destination: string;
  description: string;
  startDate: string | null;
  endDate: string | null;
  albumUrl: string | null;
  coverMediaId: string | null;
  aiSummary: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MediaItem {
  id: string;
  tripId: string;
  userId: string;
  /** Ideas (not dismissed) that use this item; set by list queries */
  ideaCount?: number;
  sourceId: string | null;
  provider: MediaProviderId;
  sourceMediaId: string;
  filename: string;
  mediaType: MediaType;
  mimeType: string;
  fileSize: number | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  fps: number | null;
  hasAudio: boolean | null;
  capturedAt: string | null;
  contentHash: string | null;
  duplicateOf: string | null;
  thumbnailKey: string | null;
  previewKey: string | null;
  stagingKey: string | null;
  status: MediaStatus;
  analysisStatus: AnalysisStatus;
  analysisVersion: number | null;
  attempts: number;
  error: string | null;
  sourceMetadata: Record<string, unknown>;
  /** Set when Google Photos derivatives were deleted by the retention policy */
  previewsExpiredAt: string | null;
  previewsCreatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MediaAnalysis {
  id: string;
  mediaId: string;
  tripId: string;
  analysisVersion: number;
  provider: string;
  model: string;
  isMock: boolean;
  description: string;
  category: MediaCategory;
  tags: string[];
  locationName: string | null;
  locationConfidence: number | null;
  locationBasis: 'visible_evidence' | 'trip_context_assumption' | 'none';
  visualQuality: 'low' | 'medium' | 'high';
  aestheticScore: number;
  openingShotScore: number;
  contentPotential: string[];
  transcript: string | null;
  data: Record<string, unknown>;
  hookStrength: number | null;
  crop9x16: number | null;
  crop4x5: number | null;
  textSpace: string | null;
  emotion: string | null;
  formatFit: string[];
  subjectBox: { x0: number; y0: number; x1: number; y1: number } | null;
  createdAt: string;
}

export interface VideoSegment {
  id: string;
  mediaId: string;
  tripId: string;
  analysisId: string;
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

export interface MediaSource {
  id: string;
  tripId: string;
  userId: string;
  provider: MediaProviderId;
  status: 'awaiting_selection' | 'importing' | 'imported' | 'expired' | 'failed';
  externalSessionId: string | null;
  pickerUri: string | null;
  pickerExpiresAt: string | null;
  pollIntervalMs: number | null;
  itemsDiscovered: number;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Trend {
  id: string;
  userId: string | null;
  kind: TrendKind;
  slug: string | null;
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
  status: TrendStatus;
  /** Footage requirements (see src/trends/requirements.ts); {} for trends without any */
  requirements: Record<string, unknown>;
  audio: TrendAudio | null;
  exampleUrls: string[];
  pacing: string | null;
  textPattern: string | null;
  expiresAt: string | null;
  createdBy: string | null;
  reviewedBy: string | null;
  reviewNote: string | null;
}

export type TrendStatus = 'suggested' | 'draft' | 'active' | 'archived';

export interface TrendAudio {
  /** trending_sound = a specific sound observed trending; vibe = a style direction only */
  kind: 'trending_sound' | 'vibe';
  title: string | null;
  artist: string | null;
  url: string | null;
  note: string | null;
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
  ideaId: string;
  mediaId: string;
  segmentId: string | null;
  position: number;
  startSec: number | null;
  endSec: number | null;
  role: string | null;
  note: string | null;
  /** Recipe fields (Phase 3) */
  durationSec: number | null;
  onScreenText: string | null;
  textPosition: 'top' | 'center' | 'bottom' | null;
  transition: string | null;
  sticker: { type: string; prompt: string; options: string[] } | null;
  crop: { target: '9x16' | '4x5'; score: number; safe: boolean; center: number; axis: 'x' | 'y' | 'none' } | null;
  warning: string | null;
  /** The AI's original pick, set once the user trims the clip (null while untouched) */
  aiStartSec?: number | null;
  aiEndSec?: number | null;
  aiDurationSec?: number | null;
}

export interface ContentIdea {
  id: string;
  tripId: string;
  userId: string;
  runId: string | null;
  title: string;
  category: IdeaCategory;
  format: IdeaFormat;
  concept: string;
  hook: string;
  pov: string | null;
  caption: string;
  hashtags: string[];
  audioSuggestion: string | null;
  trendId: string | null;
  trendKind: TrendKind;
  reasoning: string;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  seriesParts: Array<{ part: number; title: string; summary: string }> | null;
  sections: string[];
  status: IdeaStatus;
  isFavorite: boolean;
  isMock: boolean;
  history: Array<{ field: string; value: string; replacedAt: string }>;
  /** Day the person plans to post (YYYY-MM-DD); set from the calendar */
  plannedFor: string | null;
  dismissReason: DismissReason | null;
  /** Creative fields that currently hold the user's own text rather than AI output */
  editedFields: Array<'hook' | 'caption' | 'pov'>;
  /** Compiled Instagram recipe (see src/strategist/recipe.ts); {} for ideas from before Phase 3 */
  recipe: Record<string, unknown>;
  warnings: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StrategistRun {
  id: string;
  tripId: string;
  userId: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  provider: string | null;
  model: string | null;
  isMock: boolean;
  summary: string | null;
  contentGaps: Array<{ title: string; detail: string }>;
  hiddenGems: Array<{ mediaId: string; segmentId?: string | null; reason: string }>;
  liveTrendsAvailable: boolean;
  trendIds: string[];
  droppedReferences: number;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
}
