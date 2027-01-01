import { UnrecoverableError } from 'bullmq';
import { getAIProvider, metered } from '../ai/registry.js';
import type { StrategistIdeaOutput } from '../ai/schemas.js';
import { eventsRepo } from '../db/repos/media.js';
import { ideasRepo, runsRepo, type NewIdea } from '../db/repos/ideas.js';
import { tripsRepo } from '../db/repos/trips.js';
import { childLogger } from '../lib/logger.js';
import { formatTimestamp } from '../media/segments.js';
import { describeRequirements } from '../trends/requirements.js';
import { freshnessOf, trendsForTrip, type TrendMatch } from '../trends/trendService.js';
import type { Trend, Trip, UserPreferences } from '../types/domain.js';
import { usersRepo } from '../db/repos/users.js';
import { usageRepo } from '../db/repos/usage.js';
import { AppError } from '../utils/AppError.js';
import { buildCatalog, toFootage, type Catalog } from './catalog.js';
import { groundClips, humanizeRefs, resolveRef, type GroundedClip } from './grounding.js';
import { clipKey, scoreIdea } from './scoring.js';
import { compileRecipe, measuredConceptFit, structureScore, type Compiled } from './recipe.js';

const log = childLogger('strategist');

function tripContext(trip: Trip) {
  return { name: trip.name, destination: trip.destination, description: trip.description, startDate: trip.startDate, endDate: trip.endDate };
}

/**
 * Trend lines for the prompt. Each carries its requirements and whether THIS trip can make it, with the
 * strongest candidate clips, so the model builds formats the footage actually supports.
 */
export function formatTrendLines(matches: TrendMatch[]): { text: string; byRef: Map<string, TrendMatch> } {
  const byRef = new Map<string, TrendMatch>();
  const lines = matches.map((m, i) => {
    const ref = `T${i + 1}`;
    byRef.set(ref, m);
    const t = m.trend;
    const f = m.fulfillment;
    const audio = t.audio?.title ? `audio: ${t.audio.kind === 'trending_sound' ? 'trending sound' : 'vibe'} "${t.audio.title}"${t.audio.artist ? ` by ${t.audio.artist}` : ''}` : '';
    return [
      ref,
      t.kind === 'verified' ? `verified (${m.freshness}, source: ${t.sourceProvider})` : t.kind,
      t.title,
      t.description.slice(0, 200),
      t.structure ? `structure: ${t.structure}` : '',
      t.pacing ? `pacing: ${t.pacing}` : '',
      t.textPattern ? `on-screen text: ${t.textPattern}` : '',
      audio,
      t.hookExamples.length ? `hooks: ${t.hookExamples.slice(0, 2).join(' / ')}` : '',
      m.requirements ? `requires: ${describeRequirements(m.requirements)}` : '',
      f ? (f.makeable ? `fit: makeable (coverage ${f.coverage}%)` : `fit: partial ${f.coverage}%, missing ${f.missing.join('; ')}`) : '',
      f?.suggestedRefs.length ? `best clips: ${f.suggestedRefs.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
  });
  return { text: lines.join('\n'), byRef };
}

/** A category dismissed as "not my style" this many times stops being suggested. */
export const NOT_MY_STYLE_LIMIT = 2;

/**
 * Applies the creator's preferences to generated ideas deterministically (the prompt asks too, but the
 * model can ignore it). Avoided topics and learned categories are hard rules; the format list is relaxed
 * only if it would leave nothing.
 */
export function applyPreferences<T extends { raw: Pick<StrategistIdeaOutput, 'format' | 'category' | 'title' | 'concept' | 'caption'> }>(
  ideas: T[],
  prefs: Pick<UserPreferences, 'formats' | 'avoidTopics'>,
  avoidCategories: string[]
): { kept: T[]; removed: number } {
  const topics = prefs.avoidTopics.map((t) => t.trim().toLowerCase()).filter(Boolean);
  const allowed = ideas.filter((p) => {
    if (avoidCategories.includes(p.raw.category)) return false;
    const text = `${p.raw.title} ${p.raw.concept} ${p.raw.caption}`.toLowerCase();
    return !topics.some((t) => text.includes(t));
  });
  const byFormat = prefs.formats.length ? allowed.filter((p) => (prefs.formats as string[]).includes(p.raw.format)) : allowed;
  const kept = byFormat.length ? byFormat : allowed;
  return { kept, removed: ideas.length - kept.length };
}

interface PreparedIdea {
  raw: StrategistIdeaOutput;
  clips: GroundedClip[];
  trend: TrendMatch | null;
  compiled: Compiled;
}

export async function runStrategist(runId: string): Promise<void> {
  const run = await runsRepo.get(runId);
  if (!run || run.status === 'completed') return;
  const trip = await tripsRepo.getById(run.tripId);
  if (!trip) throw new UnrecoverableError('Trip not found');
  await runsRepo.update(runId, { status: 'running', error: null });
  const provider = getAIProvider();
  // Set once the model has been paid for in this attempt; refunded if the run then fails
  let charged: { model: string; usage: { inputTokens: number; outputTokens: number; totalTokens: number } } | null = null;

  try {
    const catalog = await buildCatalog(trip.id);
    if (!catalog.entries.length) {
      throw new UnrecoverableError('No analyzed media yet. Import media and wait for analysis to finish.');
    }
    const { matches, liveAvailable } = await trendsForTrip(toFootage(catalog.entries));
    const trendLines = formatTrendLines(matches);
    const ideaCount = Math.min(12, Math.max(4, Math.floor(catalog.entries.length / 3)));
    const prefs = await usersRepo.getPreferences(trip.userId);
    const avoidCategories = Object.entries(prefs.learned?.notMyStyle ?? {})
      .filter(([, n]) => n >= NOT_MY_STYLE_LIMIT)
      .map(([c]) => c);
    const existingIdeaTitles = [...(await ideasRepo.listTitlesForTrip(trip.id)), ...(await ideasRepo.listAlreadyPostedTitles(trip.id))];

    const res = await metered({ userId: trip.userId, tripId: trip.id, operation: 'strategist' }, (p) =>
      p.generateStrategy({
        trip: tripContext(trip),
        catalog: catalog.text,
        trends: trendLines.text,
        liveTrendsAvailable: liveAvailable,
        existingIdeaTitles,
        ideaCount,
        preferences: { formats: prefs.formats, tone: prefs.tone, avoidTopics: prefs.avoidTopics, avoidCategories },
        mockHints: {
          refs: catalog.entries.map((e) => ({ ref: e.ref, category: e.category, quality: e.quality, description: e.description, isVideo: e.mediaType === 'video' })),
          trendRefs: [...trendLines.byRef.entries()].map(([ref, m]) => ({ ref, title: m.trend.title, category: m.trend.category })),
        },
      })
    );
    charged = { model: res.model, usage: res.usage };
    const out = res.result;

    // Grounding: drop every clip that doesn't map to real media / valid timestamps
    let droppedRefs = 0;
    const prepared: PreparedIdea[] = [];
    for (const raw of out.ideas) {
      const g = groundClips(raw, catalog);
      droppedRefs += g.dropped.filter((d) => d.reason !== 'duplicate clip').length;
      if (!g.clips.length) continue;
      const trend = raw.trend_ref ? trendLines.byRef.get(raw.trend_ref.trim().toUpperCase()) ?? null : null;
      // Compile the creative plan into an Instagram-valid recipe (durations, crops, text, hashtags, audio)
      const compiled = compileRecipe({
        format: raw.format,
        clips: g.clips,
        idea: raw,
        trend: trend
          ? {
              requirements: trend.requirements,
              audio: trend.trend.audio,
              pacing: trend.trend.pacing,
              textPattern: trend.trend.textPattern,
              verified: trend.trend.kind === 'verified',
            }
          : null,
        destination: trip.destination,
      });
      if (!compiled.clips.length) continue;
      prepared.push({ raw, clips: g.clips, trend, compiled });
    }

    const filtered = applyPreferences(prepared, prefs, avoidCategories);
    prepared.splice(0, prepared.length, ...filtered.kept);

    const hiddenGems = out.hidden_gems
      .map((h) => ({ entry: resolveRef(h.ref, catalog), reason: h.reason }))
      .filter((h): h is { entry: NonNullable<typeof h.entry>; reason: string } => Boolean(h.entry))
      .map((h) => ({ mediaId: h.entry.mediaId, segmentId: h.entry.segmentId, reason: humanizeRefs(h.reason, catalog) }));
    const gemKeys = new Set(hiddenGems.map((h) => h.segmentId ?? h.mediaId));

    const clipSets = prepared.map((p) => new Set(p.compiled.clips.map(clipKey)));
    const ideas: NewIdea[] = prepared.map((p, i) => {
      const t = p.trend?.trend ?? null;
      const trendKind = t?.kind === 'verified' ? 'verified' : t?.kind === 'evergreen' ? 'evergreen' : 'ai_concept';
      const { score, breakdown } = scoreIdea({
        format: p.raw.format,
        clips: p.compiled.clips,
        modelConceptRelevance: p.raw.concept_relevance,
        modelStorytelling: p.raw.storytelling,
        measuredConceptFit: measuredConceptFit(p.compiled, p.trend?.requirements ?? null, toFootage),
        measuredStructure: structureScore(p.compiled),
        trendKind,
        trendFreshness: t ? freshnessOf(t) : null,
        trendCoverage: p.trend?.fulfillment?.coverage ?? null,
        otherClipSets: clipSets.filter((_, j) => j !== i),
      });
      const sections: string[] = [];
      if (p.raw.is_hidden_gem || p.compiled.clips.some((c) => gemKeys.has(clipKey(c)))) sections.push('hidden_gem');
      if (trendKind === 'verified') sections.push('trending');
      if (p.raw.format === 'series' || p.raw.series_parts?.length) sections.push('series');
      return {
        tripId: trip.id,
        userId: trip.userId,
        runId,
        title: p.raw.title,
        category: p.raw.category,
        format: p.raw.format,
        concept: humanizeRefs(p.raw.concept, catalog),
        hook: p.raw.hook,
        pov: p.raw.pov,
        caption: p.compiled.caption,
        hashtags: p.compiled.recipe.hashtags,
        audioSuggestion: p.compiled.recipe.audio.title ?? p.raw.audio_suggestion,
        trendId: t?.id ?? null,
        trendKind,
        reasoning: humanizeRefs(p.raw.reasoning, catalog),
        score,
        scoreBreakdown: breakdown,
        seriesParts: p.raw.series_parts,
        sections,
        isMock: provider.isMock,
        recipe: { ...p.compiled.recipe, notes: p.compiled.recipe.notes.map((n) => humanizeRefs(n, catalog)) },
        warnings: p.compiled.warnings,
        clips: p.compiled.clips.map((c) => ({
          mediaId: c.mediaId,
          segmentId: c.segmentId,
          position: c.position,
          startSec: c.startSec,
          endSec: c.endSec,
          role: c.role,
          note: c.note ? humanizeRefs(c.note, catalog) : null,
          durationSec: c.durationSec,
          onScreenText: c.onScreenText,
          textPosition: c.textPosition,
          transition: c.transition,
          sticker: c.sticker,
          crop: c.crop,
          warning: c.warning,
        })),
      };
    });

    await ideasRepo.replaceUnkeptForTrip(trip.id, ideas);
    await runsRepo.update(runId, {
      status: 'completed',
      provider: provider.name,
      model: res.model,
      isMock: provider.isMock,
      summary: humanizeRefs(out.summary, catalog),
      contentGaps: out.content_gaps.map((g) => ({ title: g.title, detail: humanizeRefs(g.detail, catalog) })),
      hiddenGems,
      liveTrendsAvailable: liveAvailable,
      trendIds: matches.map((m) => m.trend.id),
      droppedReferences: droppedRefs,
    });
    await tripsRepo.update(trip.id, trip.userId, { aiSummary: out.summary });
    await eventsRepo.log(
      trip.id,
      'strategist',
      `Your strategist found ${ideas.length} content idea${ideas.length === 1 ? '' : 's'}` +
        (droppedRefs ? ` (${droppedRefs} unverifiable clip reference${droppedRefs === 1 ? '' : 's'} removed)` : '')
    );
    log.info({ runId, ideas: ideas.length, droppedRefs, filteredByPreferences: filtered.removed }, 'Strategist run completed');
  } catch (err) {
    // Never charge for a run that didn't deliver: give back what this attempt used
    if (charged && charged.usage.totalTokens > 0) {
      await usageRepo
        .record({
          userId: trip.userId,
          tripId: trip.id,
          operation: 'strategist_refund',
          provider: provider.name,
          model: charged.model,
          inputTokens: -charged.usage.inputTokens,
          outputTokens: -charged.usage.outputTokens,
          totalTokens: -charged.usage.totalTokens,
        })
        .catch((e: Error) => log.warn({ err: e.message }, 'Could not record refund'));
    }
    await runsRepo.update(runId, { status: 'failed', error: (err as Error).message.slice(0, 500) });
    await eventsRepo.log(trip.id, 'strategist', `Strategist run failed: ${(err as Error).message}`, { level: 'error' });
    throw err;
  }
}

/** Fresh alternatives for one creative field of an idea, grounded in the idea's real clips. */
export async function regenerateIdeaField(
  userId: string,
  ideaId: string,
  field: 'hook' | 'caption' | 'pov',
  instruction?: string
): Promise<{ options: string[]; isMock: boolean }> {
  const idea = await ideasRepo.getForUser(ideaId, userId);
  if (!idea) throw new AppError('Idea not found', 404, 'IDEA_NOT_FOUND');
  const trip = await tripsRepo.getById(idea.tripId);
  if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
  const clipDescriptions = idea.clips.map(
    (c) =>
      `${c.filename}${c.startSec !== null ? ` ${formatTimestamp(c.startSec)}-${formatTimestamp(c.endSec!)}` : ''}: ${c.segmentDescription ?? c.note ?? c.mediaType}`
  );
  const res = await metered({ userId, tripId: idea.tripId, operation: `regenerate_${field}` }, (p) =>
    p.regenerate({
      field,
      trip: tripContext(trip),
      idea: { title: idea.title, concept: idea.concept, hook: idea.hook, caption: idea.caption, pov: idea.pov, category: idea.category },
      clipDescriptions,
      instruction,
      count: 3,
    })
  );
  return { options: res.result.options, isMock: getAIProvider().isMock };
}

export async function applyIdeaField(
  userId: string,
  ideaId: string,
  field: 'hook' | 'caption' | 'pov',
  value: string,
  source: 'ai' | 'user' = 'ai'
) {
  const idea = await ideasRepo.getForUser(ideaId, userId);
  if (!idea) throw new AppError('Idea not found', 404, 'IDEA_NOT_FOUND');
  await ideasRepo.replaceField(ideaId, userId, field, value, idea[field] ?? '', source);
  return ideasRepo.getForUser(ideaId, userId);
}

export type { Catalog };
