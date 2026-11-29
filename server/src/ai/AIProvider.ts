import type {
  AspectRatio,
  CaptionTone,
  MediaAnalysis,
  MediaCategory,
  MediaItemRecord,
  TripRecord,
  VisualStyle,
} from '../types/domain.js';

export interface MediaFrameContext {
  media: MediaItemRecord;
  trip: TripRecord;
  imageBuffer?: Buffer;
  imageMimeType?: string;
}

export interface MomentSuggestionInput {
  trip: TripRecord;
  mediaItems: MediaItemRecord[];
}

export interface DetectedMomentOutput {
  title: string;
  category: MediaCategory;
  description: string;
  mediaIds: string[];
  suggestedCaption: string;
  confidence: number;
  provider: string;
  isMock: boolean;
}

export interface CaptionGenerationInput {
  trip: TripRecord;
  mediaItems: MediaItemRecord[];
  tone: CaptionTone;
  customContext?: string;
}

export interface CaptionGenerationOutput {
  caption: string;
  alternatives: string[];
  hashtags: string[];
  tone: CaptionTone;
  provider: string;
  isMock: boolean;
}

export interface SequenceClipSuggestion {
  mediaId: string;
  order: number;
  suggestedDurationSec: number;
  role: 'hook' | 'highlight' | 'detail' | 'finale';
  reason: string;
}

export interface ContentSequenceOutput {
  clips: SequenceClipSuggestion[];
  narrativeArc: string;
  provider: string;
  isMock: boolean;
}

export interface ReelPlanInput {
  trip: TripRecord;
  mediaItems: MediaItemRecord[];
  aspectRatio: AspectRatio;
  visualStyle: VisualStyle;
}

export interface ReelPlanOutput {
  title: string;
  aspectRatio: AspectRatio;
  visualStyle: VisualStyle;
  musicMood: string;
  clips: SequenceClipSuggestion[];
  textOverlays: Array<{
    id: string;
    text: string;
    position: 'top' | 'center' | 'bottom';
    startSec: number;
    endSec: number;
  }>;
  transitionStyle: 'fade' | 'cut';
  provider: string;
  isMock: boolean;
}

export interface IAIProvider {
  readonly name: string;
  readonly isMock: boolean;

  analyzeMediaFrame(context: MediaFrameContext): Promise<MediaAnalysis>;
  detectMoments(input: MomentSuggestionInput): Promise<DetectedMomentOutput[]>;
  generateCaptions(input: CaptionGenerationInput): Promise<CaptionGenerationOutput>;
  sequenceContent(input: MomentSuggestionInput): Promise<ContentSequenceOutput>;
  planReel(input: ReelPlanInput): Promise<ReelPlanOutput>;
}
