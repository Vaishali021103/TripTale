import type {
  PhotoAnalysisOutput,
  RegenerateOutput,
  ScoutClusterOutput,
  StrategistOutput,
  VideoAnalysisOutput,
} from './schemas.js';

export interface AIUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface AIResult<T> {
  result: T;
  usage: AIUsage;
  model: string;
}

export interface TripContext {
  name: string;
  destination: string;
  description: string;
  startDate: string | null;
  endDate: string | null;
}

export interface PhotoInput {
  image: Buffer;
  mimeType: string;
  filename: string;
  capturedAt: string | null;
  trip: TripContext;
}

export interface VideoInput {
  /** Path to a low-resolution proxy of the video */
  videoPath: string;
  mimeType: string;
  filename: string;
  durationSec: number;
  /** Portion actually sent for analysis (long videos are capped) */
  analyzedDurationSec: number;
  hasAudio: boolean;
  capturedAt: string | null;
  sceneChanges: number[];
  motion: Array<{ startSec: number; endSec: number; level: 'static' | 'gentle' | 'dynamic' }>;
  /** Keyframes at adaptive sample times, used by frame-based analysis and the mock provider */
  frames: Array<{ t: number; image: Buffer }>;
  trip: TripContext;
}

export interface StrategistInput {
  trip: TripContext;
  /** Compact catalog lines; see strategist/catalog.ts */
  catalog: string;
  trends: string;
  liveTrendsAvailable: boolean;
  existingIdeaTitles: string[];
  ideaCount: number;
  /** The creator's stated and learned preferences (Settings, dismissals) */
  preferences?: {
    formats: string[];
    tone: string | null;
    avoidTopics: string[];
    /** Idea categories dismissed repeatedly as "not my style" */
    avoidCategories: string[];
  };
  /** Deterministic fallback data for the mock provider */
  mockHints?: {
    refs: Array<{ ref: string; category: string; quality: number; description: string; isVideo: boolean }>;
    trendRefs: Array<{ ref: string; title: string; category: string }>;
  };
}

export interface RegenerateInput {
  field: 'hook' | 'caption' | 'pov';
  trip: TripContext;
  idea: { title: string; concept: string; hook: string; caption: string; pov: string | null; category: string };
  clipDescriptions: string[];
  instruction?: string;
  count: number;
}

/** A scouted Reel as the clusterer sees it (metrics, no media). */
export interface ScoutClusterReel {
  shortcode: string;
  caption: string | null;
  hashtags: string[];
  durationSec: number | null;
  plays: number | null;
  viralRatio: number | null;
  audioId: string | null;
  audioTitle: string | null;
  country: string | null;
  keyword: string | null;
}

export interface ScoutClusterInput {
  reels: ScoutClusterReel[];
  maxFormats: number;
  minSupport: number;
}

export interface AIProvider {
  readonly name: string;
  readonly isMock: boolean;
  readonly model: string;
  readonly embeddingModel: string;

  analyzePhoto(input: PhotoInput): Promise<AIResult<PhotoAnalysisOutput>>;
  analyzeVideo(input: VideoInput): Promise<AIResult<VideoAnalysisOutput>>;
  /** Unit-normalized embeddings; `kind` lets providers apply query vs. document task prompts. */
  embed(texts: string[], kind: 'document' | 'query'): Promise<AIResult<number[][]>>;
  generateStrategy(input: StrategistInput): Promise<AIResult<StrategistOutput>>;
  regenerate(input: RegenerateInput): Promise<AIResult<RegenerateOutput>>;
  /** Groups viral Reels into repeatable formats (admin trend scout). Text only: no video is sent. */
  clusterScoutReels(input: ScoutClusterInput): Promise<AIResult<ScoutClusterOutput>>;
}

export const EMBEDDING_DIMENSIONS = 768;

export function normalize(vec: number[]): number[] {
  const norm = Math.sqrt(vec.reduce((a, v) => a + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}
