import { GoogleGenAI } from '@google/genai';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../../config/env.js';
import type { MediaAnalysis, MediaCategory } from '../../types/domain.js';
import type {
  CaptionGenerationInput,
  CaptionGenerationOutput,
  ContentSequenceOutput,
  DetectedMomentOutput,
  IAIProvider,
  MediaFrameContext,
  MomentSuggestionInput,
  ReelPlanInput,
  ReelPlanOutput,
} from '../AIProvider.js';

const VALID_CATEGORIES: MediaCategory[] = [
  'landscape',
  'city',
  'food',
  'snow',
  'sunset',
  'mountain',
  'beach',
  'culture',
  'portrait',
  'general',
];

function safeCategory(value: unknown): MediaCategory {
  if (typeof value === 'string' && VALID_CATEGORIES.includes(value as MediaCategory)) {
    return value as MediaCategory;
  }
  return 'general';
}

function parseJsonResponse<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

export class GeminiAIProvider implements IAIProvider {
  public readonly name = 'gemini';
  public readonly isMock = false;
  private readonly client: GoogleGenAI;
  private readonly model: string;

  constructor(apiKey = env.geminiApiKey, model = env.geminiModel) {
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is required for GeminiAIProvider');
    }
    this.client = new GoogleGenAI({ apiKey });
    this.model = model;
  }

  async analyzeMediaFrame(context: MediaFrameContext): Promise<MediaAnalysis> {
    const { media, trip, imageBuffer, imageMimeType } = context;
    const prompt = [
      'You are an editorial travel photo/video analyst for TripTale.',
      `Trip name: "${trip.name}", Destination provided by user: "${trip.destination}".`,
      `Media filename: "${media.originalName}", type: ${media.kind}.`,
      'CRITICAL GROUNDING RULE: Describe ONLY what is visibly present in the provided visual media.',
      'Do NOT invent people, landmarks, cities, food items, or activities that are not clearly visible.',
      'Return strict JSON with keys:',
      '- sceneSummary (1-2 concise grounded sentences)',
      '- detectedMoment (short title, e.g., "First snowfall" or "Golden hour shoreline")',
      `- category (one of: ${VALID_CATEGORIES.join(', ')})`,
      '- tags (3-6 lowercase keywords describing visible elements)',
      '- mood (1-2 words)',
      '- highlightScore (integer 1-100 for social storytelling potential)',
      '- suggestedCaption (1 concise editorial caption grounded in the visual)',
    ].join('\n');

    const contents: Array<Record<string, unknown> | string> = [prompt];
    if (imageBuffer && imageMimeType) {
      contents.push({
        inlineData: {
          mimeType: imageMimeType,
          data: imageBuffer.toString('base64'),
        },
      });
    }

    const response = await this.client.models.generateContent({
      model: this.model,
      contents: contents as never,
      config: { responseMimeType: 'application/json' },
    });

    const parsed = parseJsonResponse<{
      sceneSummary: string;
      detectedMoment: string;
      category: string;
      tags: string[];
      mood: string;
      highlightScore: number;
      suggestedCaption: string;
    }>(response.text || '{}');

    return {
      sceneSummary: parsed.sceneSummary || 'Travel scene captured during the trip.',
      detectedMoment: parsed.detectedMoment || 'Travel highlight',
      category: safeCategory(parsed.category),
      tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 6) : [],
      mood: parsed.mood || 'reflective',
      highlightScore: Math.min(100, Math.max(1, Number(parsed.highlightScore) || 75)),
      suggestedCaption: parsed.suggestedCaption || 'A moment worth remembering.',
      provider: this.name,
      isMock: false,
      analyzedAt: new Date().toISOString(),
    };
  }

  async detectMoments(input: MomentSuggestionInput): Promise<DetectedMomentOutput[]> {
    const mediaSummaries = input.mediaItems.map((m) => ({
      id: m.id,
      kind: m.kind,
      originalName: m.originalName,
      category: m.category,
      sceneSummary: m.analysis?.sceneSummary || 'Unanalyzed media item',
      detectedMoment: m.analysis?.detectedMoment || m.originalName,
      tags: m.analysis?.tags || [],
    }));

    const prompt = [
      'Group the following analyzed travel media items into 2 to 5 distinct memorable moments.',
      `Trip: "${input.trip.name}" (${input.trip.destination}).`,
      'GROUNDING RULE: Only reference media IDs and scenes present in the provided list. Never invent events.',
      `Media items JSON:\n${JSON.stringify(mediaSummaries, null, 2)}`,
      'Return strict JSON array of objects with keys: title, category, description, mediaIds (string[]), suggestedCaption, confidence (0-1).',
    ].join('\n\n');

    const response = await this.client.models.generateContent({
      model: this.model,
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    const parsed = parseJsonResponse<
      Array<{
        title: string;
        category: string;
        description: string;
        mediaIds: string[];
        suggestedCaption: string;
        confidence: number;
      }>
    >(response.text || '[]');

    return (Array.isArray(parsed) ? parsed : []).map((m) => ({
      title: m.title,
      category: safeCategory(m.category),
      description: m.description,
      mediaIds: Array.isArray(m.mediaIds) ? m.mediaIds : [],
      suggestedCaption: m.suggestedCaption,
      confidence: Math.min(1, Math.max(0.1, Number(m.confidence) || 0.8)),
      provider: this.name,
      isMock: false,
    }));
  }

  async generateCaptions(input: CaptionGenerationInput): Promise<CaptionGenerationOutput> {
    const contextItems = input.mediaItems.map((m) => ({
      filename: m.originalName,
      kind: m.kind,
      sceneSummary: m.analysis?.sceneSummary || 'Uploaded trip media',
      detectedMoment: m.analysis?.detectedMoment || '',
      tags: m.analysis?.tags || [],
    }));

    const prompt = [
      `Write social media captions in a "${input.tone}" tone for TripTale.`,
      `Trip: "${input.trip.name}" in ${input.trip.destination}.`,
      input.customContext ? `Additional user note: ${input.customContext}` : '',
      `Selected media context:\n${JSON.stringify(contextItems, null, 2)}`,
      'GROUNDING RULE: Stay strictly faithful to the provided media context and trip destination. Do not invent specific activities or people not mentioned.',
      'Return strict JSON with keys: caption (primary), alternatives (array of 2 strings), hashtags (array of 5-8 hashtags starting with #).',
    ]
      .filter(Boolean)
      .join('\n\n');

    const response = await this.client.models.generateContent({
      model: this.model,
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    const parsed = parseJsonResponse<{
      caption: string;
      alternatives: string[];
      hashtags: string[];
    }>(response.text || '{}');

    return {
      caption: parsed.caption || `${input.trip.destination} — captured in frames.`,
      alternatives: Array.isArray(parsed.alternatives) ? parsed.alternatives.slice(0, 3) : [],
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 10) : [],
      tone: input.tone,
      provider: this.name,
      isMock: false,
    };
  }

  async sequenceContent(input: MomentSuggestionInput): Promise<ContentSequenceOutput> {
    const mediaList = input.mediaItems.map((m) => ({
      id: m.id,
      kind: m.kind,
      durationSec: m.durationSec || 3,
      highlightScore: m.analysis?.highlightScore || 70,
      sceneSummary: m.analysis?.sceneSummary || m.originalName,
    }));

    const prompt = [
      'Sequence these travel clips/photos into a compelling short-form story arc (hook -> highlight -> detail -> finale).',
      `Media:\n${JSON.stringify(mediaList, null, 2)}`,
      'Return strict JSON with keys: narrativeArc (string) and clips (array of { mediaId, order, suggestedDurationSec, role, reason }).',
    ].join('\n\n');

    const response = await this.client.models.generateContent({
      model: this.model,
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    const parsed = parseJsonResponse<{
      narrativeArc: string;
      clips: ContentSequenceOutput['clips'];
    }>(response.text || '{}');

    return {
      narrativeArc: parsed.narrativeArc || 'Opening establishing frame leading into key trip moments.',
      clips: Array.isArray(parsed.clips) ? parsed.clips : [],
      provider: this.name,
      isMock: false,
    };
  }

  async planReel(input: ReelPlanInput): Promise<ReelPlanOutput> {
    const seq = await this.sequenceContent({
      trip: input.trip,
      mediaItems: input.mediaItems,
    });

    const mediaContext = input.mediaItems.map((m) => ({
      id: m.id,
      kind: m.kind,
      sceneSummary: m.analysis?.sceneSummary || m.originalName,
      detectedMoment: m.analysis?.detectedMoment || '',
    }));

    const prompt = [
      `Create a ${input.aspectRatio} travel reel plan in "${input.visualStyle}" visual style for "${input.trip.name}" (${input.trip.destination}).`,
      `Media:\n${JSON.stringify(mediaContext, null, 2)}`,
      'Return strict JSON with keys: title, musicMood, transitionStyle ("fade" or "cut"), textOverlays (array of { text, position: "top"|"center"|"bottom", startSec, endSec }).',
    ].join('\n\n');

    const response = await this.client.models.generateContent({
      model: this.model,
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    const parsed = parseJsonResponse<{
      title: string;
      musicMood: string;
      transitionStyle: 'fade' | 'cut';
      textOverlays: Array<{ text: string; position: 'top' | 'center' | 'bottom'; startSec: number; endSec: number }>;
    }>(response.text || '{}');

    return {
      title: parsed.title || `${input.trip.destination} Reel`,
      aspectRatio: input.aspectRatio,
      visualStyle: input.visualStyle,
      musicMood: parsed.musicMood || 'Warm acoustic ambient',
      clips: seq.clips,
      textOverlays: (Array.isArray(parsed.textOverlays) ? parsed.textOverlays : []).map((o) => ({
        id: uuidv4(),
        text: o.text,
        position: o.position || 'bottom',
        startSec: Number(o.startSec) || 0,
        endSec: Number(o.endSec) || 3,
      })),
      transitionStyle: parsed.transitionStyle === 'cut' ? 'cut' : 'fade',
      provider: this.name,
      isMock: false,
    };
  }
}
