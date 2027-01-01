import { z } from 'zod';

/**
 * Helpers for reading third-party actor output. Actors rename fields between builds and differ from
 * each other (`plays` / `videoPlayCount` / `view_count`), so every field is read from a list of
 * candidate paths and coerced leniently. Anything still invalid is rejected by the strict Zod shape.
 */

type Obj = Record<string, unknown>;

export function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Value at a dotted path ("musicInfo.song_name"), or undefined. */
export function at(item: unknown, path: string): unknown {
  let cur: unknown = item;
  for (const key of path.split('.')) {
    if (Array.isArray(cur) && /^\d+$/.test(key)) cur = cur[Number(key)];
    else if (isObj(cur)) cur = cur[key];
    else return undefined;
  }
  return cur;
}

/** First candidate path whose value is not null/undefined/''. */
export function pick(item: unknown, paths: string[]): unknown {
  for (const p of paths) {
    const v = at(item, p);
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
}

/** Numbers, numeric strings, "12,345", "12.3K", "1.2M", "3B". Negative or unparseable → null. */
export function num(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== 'string') return null;
  const m = v.trim().replace(/,/g, '').match(/^(\d+(?:\.\d+)?)\s*([kmb])?$/i);
  if (!m) return null;
  const mult = { k: 1e3, m: 1e6, b: 1e9 }[(m[2] ?? '').toLowerCase() as 'k' | 'm' | 'b'] ?? 1;
  return Math.round(Number(m[1]) * mult);
}

export function str(v: unknown, max = 2000): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

export function bool(v: unknown): boolean | null {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') {
    const t = v.trim().toLowerCase();
    if (['true', 'yes', '1'].includes(t)) return true;
    if (['false', 'no', '0'].includes(t)) return false;
  }
  return null;
}

/** ISO string from an ISO date, or unix seconds / milliseconds. */
export function isoDate(v: unknown): string | null {
  let d: Date | null = null;
  if (typeof v === 'number' && Number.isFinite(v)) d = new Date(v < 1e12 ? v * 1000 : v);
  else if (typeof v === 'string' && v.trim()) d = /^\d+$/.test(v.trim()) ? new Date(Number(v) < 1e12 ? Number(v) * 1000 : Number(v)) : new Date(v);
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
}

const SHORTCODE = /^[A-Za-z0-9_-]{5,64}$/;

/** Shortcode from a bare code or an instagram.com/(reel|p|tv)/CODE URL. */
export function shortcodeOf(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  const m = s.match(/instagram\.com\/(?:[^/]+\/)?(?:reels?|p|tv)\/([A-Za-z0-9_-]+)/i);
  const code = m ? m[1] : s;
  return SHORTCODE.test(code) ? code : null;
}

/** Two-letter uppercase country code, or null. */
export function countryOf(v: unknown): string | null {
  const s = str(v);
  return s && /^[A-Za-z]{2}$/.test(s) ? s.toUpperCase() : null;
}

/** #tags from a caption. */
export function hashtagsIn(caption: string | null): string[] {
  if (!caption) return [];
  return [...new Set([...caption.matchAll(/#([\p{L}\p{N}_]{1,100})/gu)].map((m) => m[1].toLowerCase()))].slice(0, 30);
}

export const CountrySchema = z.string().regex(/^[A-Z]{2}$/);
