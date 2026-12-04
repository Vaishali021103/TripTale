import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import { UnrecoverableError } from 'bullmq';
import type { TripContext } from '../../ai/AIProvider.js';
import { BudgetExceededError, getAIProvider, metered } from '../../ai/registry.js';
import type { PhotoAnalysisOutput, VideoAnalysisOutput } from '../../ai/schemas.js';
import { env } from '../../config/env.js';
import { query } from '../../db/pool.js';
import { analysesRepo, eventsRepo, mediaRepo, type NewSegment } from '../../db/repos/media.js';
import { tripsRepo } from '../../db/repos/trips.js';
import { childLogger } from '../../lib/logger.js';
import { analyzeMotion, extractFrame, motionBetween, planSampleTimes } from '../../media/ffmpeg.js';
import { energyLevel, motionWindows, validateSegments } from '../../media/segments.js';
import { cropFit } from '../../instagram/crop.js';
import { reconcileFormatFit } from '../../instagram/formats.js';
import { getStorage } from '../../storage/ObjectStorage.js';
import type { MediaItem, Trip } from '../../types/domain.js';

const log = childLogger('analyze-media');

function tripContext(trip: Trip): TripContext {
  return {
    name: trip.name,
    destination: trip.destination,
    description: trip.description,
    startDate: trip.startDate,
    endDate: trip.endDate,
  };
}

export function buildSearchDocument(item: Pick<MediaItem, 'filename' | 'mediaType'>, a: PhotoAnalysisOutput, transcript?: string | null) {
  return [
    a.description,
    `${item.mediaType} ${a.category}`,
    a.tags.join(' '),
    a.location.name && a.location.basis !== 'none' ? a.location.name : '',
    a.environment,
    a.activities.join(' '),
    a.objects.join(' '),
    a.lighting,
    a.content_potential.join(' '),
    a.instagram.format_fit.map((f) => f.replace('_', ' ')).join(' '),
    a.instagram.emotion !== 'neutral' ? a.instagram.emotion : '',
    a.instagram.hook_strength >= 70 ? 'strong hook opener scroll-stopping' : '',
    a.themes.join(' '),
    a.interesting_details.join(' '),
    transcript ? `speech: ${transcript.slice(0, 500)}` : '',
    item.filename.replace(/[_\-.]+/g, ' '),
  ]
    .filter(Boolean)
    .join('. ');
}

async function analyzePhoto(item: MediaItem, trip: Trip, tmp: string) {
  const src = path.join(tmp, 'preview.jpg');
  await getStorage().downloadTo(item.previewKey!, src);
  // 1024px is plenty for scene understanding and keeps image tokens low
  const image = await sharp(src).resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
  const res = await metered({ userId: item.userId, tripId: item.tripId, operation: 'analyze_photo' }, (p) =>
    p.analyzePhoto({ image, mimeType: 'image/jpeg', filename: item.filename, capturedAt: item.capturedAt, trip: tripContext(trip) })
  );
  return { output: res.result, model: res.model, segments: [] as NewSegment[], transcript: null, extra: {} };
}

async function analyzeVideo(item: MediaItem, trip: Trip, tmp: string) {
  const src = path.join(tmp, 'preview.mp4');
  await getStorage().downloadTo(item.previewKey!, src);
  const duration = item.durationSec ?? 0;
  if (duration <= 0) throw new UnrecoverableError('Video has no duration');
  const analyzedDuration = Math.min(duration, env.VIDEO_MAX_ANALYSIS_SEC);

  // Cheap local signals first: scene cuts + motion curve guide the model and drive adaptive sampling
  const motion = await analyzeMotion(src);
  const sceneChanges = motion.sceneChanges.filter((t) => t < analyzedDuration);
  const sampleTimes = planSampleTimes(analyzedDuration, sceneChanges, { maxGapSec: 6, maxFrames: 16 });
  const frames: Array<{ t: number; image: Buffer }> = [];
  for (const t of sampleTimes) {
    const out = path.join(tmp, `f-${t}.jpg`);
    try {
      await extractFrame(src, t, out, 512);
      frames.push({ t, image: await fs.readFile(out) });
    } catch {
      // a frame near EOF can fail to decode; skip it
    }
  }
  const windows = motionWindows(motion.samples, analyzedDuration);

  const res = await metered({ userId: item.userId, tripId: item.tripId, operation: 'analyze_video' }, (p) =>
    p.analyzeVideo({
      videoPath: src,
      mimeType: 'video/mp4',
      filename: item.filename,
      durationSec: duration,
      analyzedDurationSec: analyzedDuration,
      hasAudio: Boolean(item.hasAudio),
      capturedAt: item.capturedAt,
      sceneChanges,
      motion: windows,
      frames,
      trip: tripContext(trip),
    })
  );
  const output: VideoAnalysisOutput = res.result;

  // Never trust model timestamps: validate against the probed duration of the analyzed span
  const report = validateSegments(output.segments, analyzedDuration);
  if (report.dropped.length || report.clamped) {
    log.info({ mediaId: item.id, dropped: report.dropped.length, clamped: report.clamped }, 'Adjusted model segments');
  }
  const segments: NewSegment[] = report.segments.map((s) => ({
    ...s,
    crop9x16: item.width && item.height ? cropFit(item.width, item.height, s.subjectBox, '9x16').score : null,
    // Measured, not guessed: mean FFmpeg frame-difference score inside the segment
    energy: energyLevel(motionBetween(motion, s.startSec, s.endSec)),
    searchDocument: [
      s.description,
      s.potential.join(' '),
      s.tags.join(' '),
      s.cameraMovement ?? '',
      s.shotType ?? '',
      (s.hookStrength ?? 0) >= 70 ? 'strong hook opener scroll-stopping' : '',
      s.loopable ? 'seamless loop' : '',
      `video ${output.category}`,
      output.location.basis !== 'none' && output.location.name ? output.location.name : '',
      item.filename.replace(/[_\-.]+/g, ' '),
    ]
      .filter(Boolean)
      .join('. '),
  }));
  return {
    output,
    model: res.model,
    segments,
    transcript: output.audio.transcript,
    extra: {
      sceneChanges,
      motion: windows,
      sampledFrames: sampleTimes,
      analyzedDurationSec: analyzedDuration,
      segmentValidation: { dropped: report.dropped.map((d) => d.reason), clamped: report.clamped },
    },
  };
}

export async function analyzeMedia(mediaId: string, attempt: number, maxAttempts: number): Promise<void> {
  const item = await mediaRepo.get(mediaId);
  if (!item || item.status !== 'ready') return;
  // Cache: each item is analyzed once per ANALYSIS_VERSION
  if (item.analysisStatus === 'analyzed' && item.analysisVersion === env.ANALYSIS_VERSION) return;

  if ((await mediaRepo.countAnalyzedForTrip(item.tripId)) >= env.AI_MAX_ANALYZED_ITEMS_PER_TRIP) {
    await mediaRepo.update(mediaId, { analysisStatus: 'skipped', error: 'Per-trip analysis limit reached' });
    return;
  }
  if (!(await mediaRepo.claimForAnalysis(mediaId, env.ANALYSIS_VERSION))) return;

  const trip = await tripsRepo.getById(item.tripId);
  if (!trip) return;
  const provider = getAIProvider();
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'triptale-a-'));
  try {
    const r = item.mediaType === 'photo' ? await analyzePhoto(item, trip, tmp) : await analyzeVideo(item, trip, tmp);
    const o = r.output;
    const crop9x16 = item.width && item.height ? cropFit(item.width, item.height, o.instagram.subject_box, '9x16').score : null;
    const crop4x5 = item.width && item.height ? cropFit(item.width, item.height, o.instagram.subject_box, '4x5').score : null;
    await analysesRepo.save(
      {
        mediaId,
        tripId: item.tripId,
        analysisVersion: env.ANALYSIS_VERSION,
        provider: provider.name,
        model: r.model,
        isMock: provider.isMock,
        description: o.description,
        category: o.category,
        tags: o.tags.map((t) => t.toLowerCase()),
        locationName: o.location.basis === 'none' ? null : o.location.name,
        locationConfidence: o.location.confidence,
        locationBasis: o.location.basis,
        visualQuality: o.visual_quality,
        aestheticScore: Math.round(o.aesthetic_score),
        openingShotScore: Math.round(o.opening_shot_score),
        contentPotential: o.content_potential,
        hookStrength: Math.round(o.instagram.hook_strength),
        crop9x16,
        crop4x5,
        textSpace: o.instagram.text_space,
        emotion: o.instagram.emotion,
        // The model's format guess is overridden where the crop math says the subject would be cut
        formatFit: reconcileFormatFit(o.instagram.format_fit, crop9x16, crop4x5),
        subjectBox: o.instagram.subject_box,
        transcript: r.transcript,
        data: { ...o, pipeline: r.extra },
        searchDocument: buildSearchDocument(item, o, r.transcript),
      },
      r.segments
    );
    await embedForMedia(item).catch((err) =>
      log.warn({ mediaId, err: (err as Error).message }, 'Embedding failed; full-text search still works')
    );
    if (item.mediaType === 'video') {
      await eventsRepo.log(item.tripId, 'analyze', `Watched ${item.filename}: found ${r.segments.length} usable moment${r.segments.length === 1 ? '' : 's'}`, { mediaId });
    }
  } catch (err) {
    const message = (err as Error).message;
    const budget = err instanceof BudgetExceededError;
    const final = budget || err instanceof UnrecoverableError || attempt >= maxAttempts;
    await mediaRepo.update(mediaId, {
      analysisStatus: budget ? 'pending' : final ? 'failed' : 'pending',
      error: message.slice(0, 500),
    });
    if (final) {
      await eventsRepo.log(item.tripId, 'analyze', budget ? message : `Analysis failed for ${item.filename}: ${message}`, {
        mediaId,
        level: budget ? 'warn' : 'error',
      });
    }
    if (budget) throw new UnrecoverableError(message);
    throw err;
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

/** Embeds the latest analysis and its segments (one batched call). */
export async function embedForMedia(item: Pick<MediaItem, 'id' | 'tripId' | 'userId'>) {
  const analysis = await query<{ id: string; search_document: string }>(
    'SELECT id, search_document FROM media_analyses WHERE media_id = $1 AND embedding IS NULL',
    [item.id]
  );
  const segs = await query<{ id: string; search_document: string }>(
    'SELECT id, search_document FROM video_segments WHERE media_id = $1 AND embedding IS NULL',
    [item.id]
  );
  const rows = [
    ...analysis.map((a) => ({ table: 'media_analyses' as const, ...a })),
    ...segs.map((s) => ({ table: 'video_segments' as const, ...s })),
  ];
  if (!rows.length) return;
  const res = await metered({ userId: item.userId, tripId: item.tripId, operation: 'embed' }, (p) =>
    p.embed(rows.map((r) => r.search_document), 'document')
  );
  for (let i = 0; i < rows.length; i++) await analysesRepo.setEmbedding(rows[i].table, rows[i].id, res.result[i]);
}
