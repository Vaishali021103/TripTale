import { v4 as uuidv4 } from 'uuid';
import type { MediaAnalysis, MediaCategory, MediaItemRecord } from '../../types/domain.js';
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

interface HeuristicMatch {
  keywords: string[];
  category: MediaCategory;
  moment: string;
  mood: string;
  tags: string[];
  caption: string;
}

const HEURISTIC_RULES: HeuristicMatch[] = [
  {
    keywords: ['snow', 'snowfall', 'winter', 'frost', 'blizzard', 'flake'],
    category: 'snow',
    moment: 'First snowfall',
    mood: 'serene',
    tags: ['snowfall', 'winter', 'cold', 'quiet'],
    caption: 'The first snowfall. A moment worth remembering.',
  },
  {
    keywords: ['sunset', 'sunrise', 'golden', 'dusk', 'twilight', 'horizon'],
    category: 'sunset',
    moment: 'Golden hour sunset',
    mood: 'warm',
    tags: ['sunset', 'golden-hour', 'sky', 'evening'],
    caption: 'Chasing the last warm light before night settles in.',
  },
  {
    keywords: ['mountain', 'peak', 'hike', 'trail', 'alpine', 'ridge', 'summit'],
    category: 'mountain',
    moment: 'Mountain adventure',
    mood: 'expansive',
    tags: ['mountain', 'trail', 'altitude', 'outdoors'],
    caption: 'Higher trails and quieter thoughts.',
  },
  {
    keywords: ['food', 'cafe', 'coffee', 'dinner', 'lunch', 'brunch', 'dish', 'ramen', 'pasta', 'streetfood'],
    category: 'food',
    moment: 'Local food experience',
    mood: 'cozy',
    tags: ['local-food', 'table', 'flavors', 'cafe'],
    caption: 'Tasting the trip one table at a time.',
  },
  {
    keywords: ['city', 'street', 'walk', 'tram', 'metro', 'alley', 'skyline', 'urban'],
    category: 'city',
    moment: 'City exploration',
    mood: 'curious',
    tags: ['city', 'streets', 'architecture', 'wandering'],
    caption: 'Unplanned turns through unfamiliar streets.',
  },
  {
    keywords: ['beach', 'ocean', 'sea', 'coast', 'wave', 'shore', 'island'],
    category: 'beach',
    moment: 'Coastal pause',
    mood: 'breezy',
    tags: ['coast', 'ocean', 'shoreline', 'salt-air'],
    caption: 'Salt air and unhurried afternoons.',
  },
  {
    keywords: ['museum', 'temple', 'shrine', 'market', 'lantern', 'oldtown', 'art'],
    category: 'culture',
    moment: 'Cultural discovery',
    mood: 'reflective',
    tags: ['culture', 'heritage', 'local', 'detail'],
    caption: 'Small details that tell the story of a place.',
  },
];

function inferFromFilename(media: MediaItemRecord, destination: string) {
  const lower = media.originalName.toLowerCase();
  const matched = HEURISTIC_RULES.find((r) => r.keywords.some((kw) => lower.includes(kw)));

  if (matched) {
    return {
      category: matched.category,
      moment: matched.moment,
      mood: matched.mood,
      tags: matched.tags,
      caption: matched.caption,
      sceneSummary: `[Mock AI based on file metadata] ${media.kind === 'video' ? 'Video clip' : 'Photo'} "${media.originalName}" categorized under ${matched.category} for ${destination}. Connect GEMINI_API_KEY for true visual scene inspection.`,
      score: 86,
    };
  }

  return {
    category: 'general' as MediaCategory,
    moment: media.kind === 'video' ? 'Captured motion clip' : 'Trip frame',
    mood: 'authentic',
    tags: [media.kind, 'travel-memory'],
    caption: `Frames saved from ${destination}.`,
    sceneSummary: `[Mock AI based on file metadata] Uploaded ${media.kind} "${media.originalName}" (${media.width || '?'}x${media.height || '?'}) for ${destination}. Connect GEMINI_API_KEY for real image/video understanding.`,
    score: 72,
  };
}

export class MockAIProvider implements IAIProvider {
  public readonly name = 'mock';
  public readonly isMock = true;

  async analyzeMediaFrame(context: MediaFrameContext): Promise<MediaAnalysis> {
    const inferred = inferFromFilename(context.media, context.trip.destination);
    return {
      sceneSummary: inferred.sceneSummary,
      detectedMoment: inferred.moment,
      category: inferred.category,
      tags: inferred.tags,
      mood: inferred.mood,
      highlightScore: inferred.score,
      suggestedCaption: inferred.caption,
      provider: this.name,
      isMock: true,
      analyzedAt: new Date().toISOString(),
    };
  }

  async detectMoments(input: MomentSuggestionInput): Promise<DetectedMomentOutput[]> {
    const groups = new Map<string, MediaItemRecord[]>();
    for (const item of input.mediaItems) {
      const key = item.analysis?.detectedMoment || inferFromFilename(item, input.trip.destination).moment;
      const list = groups.get(key) || [];
      list.push(item);
      groups.set(key, list);
    }

    return Array.from(groups.entries()).map(([title, items]) => {
      const lead = items[0];
      const category = lead.analysis?.category || inferFromFilename(lead, input.trip.destination).category;
      const suggestedCaption =
        lead.analysis?.suggestedCaption || inferFromFilename(lead, input.trip.destination).caption;
      return {
        title,
        category,
        description: `[Mock AI grouping] Grouped ${items.length} uploaded ${items.length === 1 ? 'file' : 'files'} (${items.map((i) => i.originalName).join(', ')}) from ${input.trip.destination}.`,
        mediaIds: items.map((i) => i.id),
        suggestedCaption,
        confidence: 0.72,
        provider: this.name,
        isMock: true,
      };
    });
  }

  async generateCaptions(input: CaptionGenerationInput): Promise<CaptionGenerationOutput> {
    const dest = input.trip.destination;
    const moments = input.mediaItems
      .map((m) => m.analysis?.detectedMoment)
      .filter((v): v is string => Boolean(v));
    const leadMoment = moments[0] || `${input.mediaItems.length} saved frames`;
    const note = input.customContext?.trim() ? ` ${input.customContext.trim()}` : '';

    const templates: Record<CaptionGenerationInput['tone'], [string, string, string]> = {
      aesthetic: [
        `${leadMoment} in ${dest} — quiet light and unhurried frames.${note}`,
        `Soft edges and slow mornings across ${dest}.`,
        `${dest}, kept in warm tones.`,
      ],
      funny: [
        `Took ${input.mediaItems.length} files in ${dest} and still pretended I was traveling light.${note}`,
        `Me: I will stay off my camera in ${dest}. Also me: *records ${leadMoment.toLowerCase()}*.`,
        `My camera roll after ${dest} is doing heavy lifting today.`,
      ],
      emotional: [
        `${leadMoment}. Some places stay with you long after you unpack.${note}`,
        `Grateful for every quiet second spent in ${dest}.`,
        `A memory from ${dest} worth holding onto.`,
      ],
      minimal: [
        `${dest}. ${leadMoment}.${note}`,
        `Notes from ${dest}.`,
        `${dest}, ${input.trip.startDate.slice(0, 7)}.`,
      ],
      storytelling: [
        `Looking back through ${input.mediaItems.length} moments from ${dest}, ${leadMoment.toLowerCase()} is the frame that brings the whole trip back.${note}`,
        `Before leaving ${dest}, we paused long enough to capture ${leadMoment.toLowerCase()} — simple, real, and unscripted.`,
        `Every trip has one turning point; in ${dest}, it started right here.`,
      ],
    };

    const [primary, alt1, alt2] = templates[input.tone];
    const destTag = `#${dest.replace(/[^a-zA-Z0-9]/g, '') || 'Travel'}`;
    const tags = Array.from(
      new Set([
        destTag,
        '#TripTale',
        '#TravelMemories',
        ...input.mediaItems.flatMap((m) => (m.analysis?.tags || []).map((t) => `#${t.replace(/[^a-zA-Z0-9]/g, '')}`)),
      ])
    ).slice(0, 7);

    return {
      caption: primary,
      alternatives: [alt1, alt2],
      hashtags: tags,
      tone: input.tone,
      provider: this.name,
      isMock: true,
    };
  }

  async sequenceContent(input: MomentSuggestionInput): Promise<ContentSequenceOutput> {
    const sorted = [...input.mediaItems].sort(
      (a, b) => (b.analysis?.highlightScore || 70) - (a.analysis?.highlightScore || 70)
    );
    const roles: Array<'hook' | 'highlight' | 'detail' | 'finale'> = ['hook', 'highlight', 'detail', 'finale'];

    return {
      narrativeArc: `[Mock AI] Ordered ${sorted.length} uploaded items by highlight score for ${input.trip.destination}.`,
      clips: sorted.map((item, idx) => ({
        mediaId: item.id,
        order: idx + 1,
        suggestedDurationSec: item.kind === 'video' ? Math.min(5, Math.max(2, Math.round(item.durationSec || 3))) : 2.5,
        role: roles[Math.min(idx, roles.length - 1)],
        reason: `Selected from uploaded file "${item.originalName}"`,
      })),
      provider: this.name,
      isMock: true,
    };
  }

  async planReel(input: ReelPlanInput): Promise<ReelPlanOutput> {
    const seq = await this.sequenceContent({
      trip: input.trip,
      mediaItems: input.mediaItems,
    });

    const leadMoment = input.mediaItems[0]?.analysis?.detectedMoment || input.trip.destination;

    return {
      title: `${input.trip.destination} — ${leadMoment}`,
      aspectRatio: input.aspectRatio,
      visualStyle: input.visualStyle,
      musicMood: 'Gentle acoustic & ambient travel pulse',
      clips: seq.clips,
      textOverlays: [
        {
          id: uuidv4(),
          text: input.trip.destination,
          position: 'center',
          startSec: 0,
          endSec: 2.5,
        },
        {
          id: uuidv4(),
          text: leadMoment,
          position: 'bottom',
          startSec: 2.5,
          endSec: 5.5,
        },
      ],
      transitionStyle: 'fade',
      provider: this.name,
      isMock: true,
    };
  }
}
