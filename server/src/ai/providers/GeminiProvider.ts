import { FileState, GoogleGenAI, MediaResolution, type Part } from '@google/genai';
import type { z } from 'zod';
import { childLogger } from '../../lib/logger.js';
import {
  EMBEDDING_DIMENSIONS,
  normalize,
  type AIProvider,
  type AIResult,
  type AIUsage,
  type PhotoInput,
  type RegenerateInput,
  type ScoutClusterInput,
  type StrategistInput,
  type VideoInput,
} from '../AIProvider.js';
import { framesPreamble, photoPrompt, regeneratePrompt, scoutClusterPrompt, strategistPrompt, videoPrompt } from '../prompts.js';
import {
  PhotoAnalysisSchema,
  RegenerateSchema,
  ScoutClusterSchema,
  StrategistOutputSchema,
  VideoAnalysisSchema,
  fitToSchema,
  toModelSchema,
  type PhotoAnalysisOutput,
  type RegenerateOutput,
  type ScoutClusterOutput,
  type StrategistOutput,
  type VideoAnalysisOutput,
} from '../schemas.js';

const log = childLogger('gemini');

export class AIOutputError extends Error {}

/** The provider stayed overloaded/rate-limited after retries. The message is safe to show users. */
export class AIUnavailableError extends Error {
  constructor(readonly status: number | null) {
    super(
      status === 429
        ? 'The AI quota is temporarily exhausted. Please try again in a minute.'
        : 'Gemini is overloaded right now. Please try again in a minute.'
    );
  }
}

/** HTTP status of a transient provider error (overload, rate limit, internal), or null if not transient. */
export function transientStatus(err: unknown): number | null {
  const e = err as { status?: number; code?: number; message?: string };
  const status = typeof e?.status === 'number' ? e.status : typeof e?.code === 'number' ? e.code : null;
  if (status !== null && [429, 500, 502, 503, 504].includes(status)) return status;
  const m = /"code"\s*:\s*(429|500|502|503|504)\b/.exec(e?.message ?? '') ?? /\b(UNAVAILABLE|RESOURCE_EXHAUSTED)\b/.exec(e?.message ?? '');
  if (!m) return null;
  return m[1] === 'RESOURCE_EXHAUSTED' ? 429 : m[1] === 'UNAVAILABLE' ? 503 : Number(m[1]);
}

/**
 * Retries transient provider errors with exponential backoff + jitter (default ~2s, 5s, 12s).
 * Non-transient errors (bad request, invalid key) fail immediately.
 */
export async function withRetry<T>(fn: () => Promise<T>, delaysMs: number[] = [2000, 5000, 12000]): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const status = transientStatus(err);
      if (status === null) throw err;
      if (attempt >= delaysMs.length) throw new AIUnavailableError(status);
      const wait = delaysMs[attempt] * (0.8 + Math.random() * 0.4);
      log.warn({ status, attempt: attempt + 1, waitMs: Math.round(wait) }, 'Transient AI error; retrying');
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

function extractJson(text: string): unknown {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  return JSON.parse(cleaned);
}

export class GeminiProvider implements AIProvider {
  readonly name = 'gemini';
  readonly isMock = false;
  private readonly client: GoogleGenAI;

  constructor(
    apiKey: string,
    readonly model: string,
    readonly embeddingModel: string,
    private readonly strategistModel: string = model
  ) {
    this.client = new GoogleGenAI({ apiKey });
  }

  /** Structured call with server-side validation and one corrective retry on malformed output. */
  private async structured<T>(
    schema: z.ZodType<T>,
    parts: Part[],
    opts: { model?: string; mediaResolution?: MediaResolution; temperature?: number } = {}
  ): Promise<AIResult<T>> {
    const model = opts.model ?? this.model;
    const usage: AIUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
    let lastError = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      const contentParts = attempt === 0 ? parts : [...parts, { text: `Your previous answer was invalid (${lastError}). Return valid JSON matching the schema exactly.` }];
      const res = await withRetry(() => this.client.models.generateContent({
        model,
        contents: [{ role: 'user', parts: contentParts }],
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: toModelSchema(schema),
          temperature: opts.temperature ?? 0.4,
          ...(opts.mediaResolution ? { mediaResolution: opts.mediaResolution } : {}),
        },
      }));
      usage.inputTokens += res.usageMetadata?.promptTokenCount ?? 0;
      usage.outputTokens += res.usageMetadata?.candidatesTokenCount ?? 0;
      usage.totalTokens += res.usageMetadata?.totalTokenCount ?? 0;
      try {
        const parsed = schema.safeParse(fitToSchema(schema, extractJson(res.text ?? '')));
        if (parsed.success) return { result: parsed.data, usage, model };
        lastError = parsed.error.issues
          .slice(0, 3)
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; ');
      } catch (e) {
        lastError = `not JSON: ${(e as Error).message}`;
      }
      log.warn({ attempt, lastError }, 'Model output failed validation');
    }
    throw new AIOutputError(`Model returned invalid output: ${lastError}`);
  }

  async analyzePhoto(input: PhotoInput): Promise<AIResult<PhotoAnalysisOutput>> {
    return this.structured(PhotoAnalysisSchema, [
      { inlineData: { mimeType: input.mimeType, data: input.image.toString('base64') } },
      { text: photoPrompt(input.filename, input.capturedAt, input.trip) },
    ]);
  }

  async analyzeVideo(input: VideoInput): Promise<AIResult<VideoAnalysisOutput>> {
    try {
      return await this.analyzeVideoFile(input);
    } catch (err) {
      if (err instanceof AIOutputError || !input.frames.length) throw err;
      // Files API unavailable/failed: fall back to adaptive keyframes (no audio understanding)
      log.warn({ err: (err as Error).message, file: input.filename }, 'Video upload analysis failed; using keyframes');
      return this.analyzeVideoFrames(input);
    }
  }

  private async analyzeVideoFile(input: VideoInput): Promise<AIResult<VideoAnalysisOutput>> {
    const uploaded = await this.client.files.upload({ file: input.videoPath, config: { mimeType: input.mimeType } });
    const name = uploaded.name!;
    try {
      let file = uploaded;
      const deadline = Date.now() + 5 * 60_000;
      while (file.state !== FileState.ACTIVE) {
        if (file.state === FileState.FAILED) throw new Error('Gemini file processing failed');
        if (Date.now() > deadline) throw new Error('Gemini file processing timed out');
        await new Promise((r) => setTimeout(r, 3000));
        file = await this.client.files.get({ name });
      }
      // Lower sampling for long clips keeps token cost bounded (~100 tokens/s at 1 fps, low resolution)
      const fps = input.analyzedDurationSec > 300 ? 0.5 : 1;
      return await this.structured(
        VideoAnalysisSchema,
        [
          {
            fileData: { fileUri: file.uri!, mimeType: file.mimeType ?? input.mimeType },
            videoMetadata: { fps, endOffset: `${Math.floor(input.analyzedDurationSec)}s` },
          },
          { text: videoPrompt(input) },
        ],
        { mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW }
      );
    } finally {
      await this.client.files.delete({ name }).catch(() => undefined);
    }
  }

  private async analyzeVideoFrames(input: VideoInput): Promise<AIResult<VideoAnalysisOutput>> {
    const parts: Part[] = [{ text: framesPreamble(input) }];
    for (const f of input.frames) {
      parts.push({ text: `Frame at ${f.t.toFixed(1)}s:` });
      parts.push({ inlineData: { mimeType: 'image/jpeg', data: f.image.toString('base64') } });
    }
    parts.push({ text: videoPrompt(input) });
    return this.structured(VideoAnalysisSchema, parts, { mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW });
  }

  async embed(texts: string[], kind: 'document' | 'query'): Promise<AIResult<number[][]>> {
    // gemini-embedding-2 takes the task as a text prefix (taskType is not supported on that model)
    const prefixed = texts.map((t) => (kind === 'query' ? `task: search result | query: ${t}` : `title: none | text: ${t}`));
    const vectors: number[][] = [];
    for (let i = 0; i < prefixed.length; i += 50) {
      const batch = prefixed.slice(i, i + 50);
      // One Content per text: a plain string[] is treated as parts of ONE content by gemini-embedding-2
      // and returns a single aggregated vector (verified against the live API).
      const res = await withRetry(() => this.client.models.embedContent({
        model: this.embeddingModel,
        contents: batch.map((text) => ({ role: 'user', parts: [{ text }] })),
        config: { outputDimensionality: EMBEDDING_DIMENSIONS },
      }));
      let embeddings = res.embeddings ?? [];
      if (embeddings.length !== batch.length) {
        // Defensive: if a model still aggregates, embed individually instead
        embeddings = [];
        for (const text of batch) {
          const single = await withRetry(() => this.client.models.embedContent({
            model: this.embeddingModel,
            contents: text,
            config: { outputDimensionality: EMBEDDING_DIMENSIONS },
          }));
          embeddings.push(single.embeddings![0]);
        }
      }
      vectors.push(...embeddings.map((e) => normalize(e.values ?? [])));
    }
    const approx = Math.ceil(prefixed.join(' ').length / 4);
    return { result: vectors, usage: { inputTokens: approx, outputTokens: 0, totalTokens: approx }, model: this.embeddingModel };
  }

  async generateStrategy(input: StrategistInput): Promise<AIResult<StrategistOutput>> {
    return this.structured(StrategistOutputSchema, [{ text: strategistPrompt(input) }], {
      model: this.strategistModel,
      temperature: 0.8,
    });
  }

  async regenerate(input: RegenerateInput): Promise<AIResult<RegenerateOutput>> {
    return this.structured(RegenerateSchema, [{ text: regeneratePrompt(input) }], { temperature: 0.95 });
  }

  async clusterScoutReels(input: ScoutClusterInput): Promise<AIResult<ScoutClusterOutput>> {
    return this.structured(ScoutClusterSchema, [{ text: scoutClusterPrompt(input) }], { model: this.strategistModel, temperature: 0.3 });
  }
}
