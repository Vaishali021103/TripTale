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
  highlightScore: number; // 0-100
  suggestedCaption: string;
  provider: string;
  isMock: boolean;
  analyzedAt: string;
}

export interface TripRecord {
  id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  coverImageUrl?: string;
  aiSummary?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MediaItemRecord {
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

export interface MomentRecord {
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
  brightness: number; // -50 to 50
  contrast: number; // -50 to 50
  saturation: number; // -50 to 50
  warmth: number; // -50 to 50
}

export interface CreationRecord {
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
