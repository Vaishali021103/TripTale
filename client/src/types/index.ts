export type MediaKind = 'image' | 'video';

export type MediaCategory =
  | 'landscape'
  | 'city'
  | 'food'
  | 'snow'
  | 'sunset'
  | 'mountain'
  | 'beach'
  | 'culture'
  | 'portrait'
  | 'general';

export type CaptionTone = 'aesthetic' | 'funny' | 'emotional' | 'minimal' | 'storytelling';

export type AspectRatio = '9:16' | '4:5' | '1:1' | '16:9';

export type VisualStyle = 'warm-film' | 'crisp-editorial' | 'golden-hour' | 'minimal-mono' | 'original';

export type CreationType = 'reel' | 'collage' | 'carousel' | 'caption';

export interface MediaAnalysis {
  sceneSummary: string;
  detectedMoment: string;
  category: MediaCategory;
  tags: string[];
  mood: string;
  highlightScore: number;
  suggestedCaption: string;
  provider: string;
  isMock: boolean;
  analyzedAt: string;
}

export interface Trip {
  id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  coverImageUrl?: string;
  aiSummary?: string;
  photoCount?: number;
  videoCount?: number;
  creationCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface MediaItem {
  id: string;
  tripId: string;
  kind: MediaKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  thumbnailUrl: string;
  width?: number;
  height?: number;
  durationSec?: number;
  category: MediaCategory;
  analysis?: MediaAnalysis;
  createdAt: string;
  updatedAt: string;
}

export interface Moment {
  id: string;
  tripId: string;
  title: string;
  category: MediaCategory;
  description: string;
  mediaIds: string[];
  suggestedCaption: string;
  confidence: number;
  provider: string;
  isMock: boolean;
  createdAt: string;
}

export interface ReelTextOverlay {
  id: string;
  text: string;
  position: 'top' | 'center' | 'bottom';
  startSec: number;
  endSec: number;
}

export interface ImageAdjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
}

export interface Creation {
  id: string;
  tripId: string;
  type: CreationType;
  title: string;
  mediaIds: string[];
  aspectRatio?: AspectRatio;
  visualStyle?: VisualStyle;
  outputUrl?: string;
  outputUrls?: string[];
  thumbnailUrl?: string;
  format: string;
  caption?: string;
  hashtags?: string[];
  tone?: CaptionTone;
  config: Record<string, unknown>;
  renderedWith: 'ffmpeg' | 'sharp' | 'ai-text' | 'mock';
  isMock: boolean;
  status: 'ready' | 'processing' | 'failed';
  createdAt: string;
  updatedAt: string;
}

export interface SystemHealth {
  status: string;
  database: 'mongodb' | 'local-json-fallback';
  ai: {
    provider: string;
    isMock: boolean;
  };
  mediaProcessing: {
    sharp: boolean;
    ffmpeg: boolean;
    ffprobe: boolean;
  };
  uploadLimits: {
    maxFileSizeMb: number;
    maxFilesPerUpload: number;
  };
}

export interface ReelPlan {
  title: string;
  aspectRatio: AspectRatio;
  visualStyle: VisualStyle;
  musicMood: string;
  clips: Array<{
    mediaId: string;
    order: number;
    suggestedDurationSec: number;
    role: 'hook' | 'highlight' | 'detail' | 'finale';
    reason: string;
  }>;
  textOverlays: ReelTextOverlay[];
  transitionStyle: 'fade' | 'cut';
  provider: string;
  isMock: boolean;
}
