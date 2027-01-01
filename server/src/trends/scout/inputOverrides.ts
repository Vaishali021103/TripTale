import type { ScanContext, ScoutKind } from './types.js';

/**
 * Per-actor input overrides from env (SCOUT_INPUT_TRENDING_AUDIO, …): a JSON object merged over the
 * built-in input, so a renamed input field can be fixed without a deploy. String values "{country}",
 * "{keyword}" and "{maxItems}" are filled per run; a null value removes a built-in key.
 * Keys that look like logins, cookies or tokens are refused: the scout never logs in to Instagram.
 */

const FORBIDDEN_KEY = /cookie|session|password|passwd|login|credential|auth|token|secret/i;

export function forbiddenKeys(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => forbiddenKeys(v, `${path}[${i}]`));
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => [
    ...(FORBIDDEN_KEY.test(k) ? [`${path}${k}`] : []),
    ...forbiddenKeys(v, `${path}${k}.`),
  ]);
}

/** Parses one override env value; throws with a readable reason. Empty → null. */
export function parseOverride(name: string, raw: string): Record<string, unknown> | null {
  if (!raw.trim()) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(`${name} must be a JSON object, e.g. {"countryCode":"{country}"}`);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${name} must be a JSON object`);
  const bad = forbiddenKeys(value);
  if (bad.length) throw new Error(`${name} contains login/cookie-like keys (${bad.join(', ')}); the scout never logs in to Instagram`);
  return value as Record<string, unknown>;
}

function fill(v: unknown, ctx: ScanContext, maxItems: number): unknown {
  if (v === '{country}') return ctx.country ?? null;
  if (v === '{keyword}') return ctx.keyword ?? null;
  if (v === '{maxItems}') return maxItems;
  if (Array.isArray(v)) return v.map((x) => fill(x, ctx, maxItems));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x, ctx, maxItems)]));
  return v;
}

export function applyOverride(base: Record<string, unknown>, override: Record<string, unknown> | null, ctx: ScanContext, maxItems: number): Record<string, unknown> {
  if (!override) return base;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(override)) {
    if (v === null) delete out[k];
    else out[k] = fill(v, ctx, maxItems);
  }
  return out;
}

export const OVERRIDE_ENV: Record<ScoutKind, 'SCOUT_INPUT_TRENDING_AUDIO' | 'SCOUT_INPUT_TRENDING_REELS' | 'SCOUT_INPUT_REELS_SEARCH'> = {
  trending_audio: 'SCOUT_INPUT_TRENDING_AUDIO',
  trending_reels: 'SCOUT_INPUT_TRENDING_REELS',
  reels_search: 'SCOUT_INPUT_REELS_SEARCH',
};
