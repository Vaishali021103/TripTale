import type { SearchHit } from './types';

const STOP = new Set([
  'a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'with', 'from', 'my', 'me', 'all', 'some', 'any', 'show', 'find', 'best', 'that', 'this', 'by', 'into', 'over', 'through', 'clips', 'clip', 'photos', 'photo', 'videos', 'video', 'shots', 'shot',
]);

/** The words in a query that carry meaning, as the user typed them ("sunset · drone · Bali"). */
export function queryTerms(q: string): string[] {
  return [...new Set(q.split(/[\s,]+/).map((w) => w.replace(/[^\p{L}\p{N}'-]/gu, '')).filter((w) => w.length >= 2 && !STOP.has(w.toLowerCase())))];
}

const stem = (w: string) => w.toLowerCase().replace(/(ies|es|s|ing|ed)$/, '');
const has = (text: string | null | undefined, term: string) => Boolean(text && text.toLowerCase().includes(stem(term)));

/** A short excerpt of `text` around the first occurrence of `term`. */
function snippet(text: string, term: string, span = 28): string {
  const i = text.toLowerCase().indexOf(stem(term));
  if (i < 0) return text.slice(0, span * 2);
  const start = Math.max(0, i - span);
  const end = Math.min(text.length, i + term.length + span);
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}

export interface MatchReason {
  key: string;
  label: string;
}

/**
 * One to three plain reasons a result matched, built from the structured analysis rather than the
 * embedding score: scene, tags, what the description says, what it's good for, and the Instagram
 * signals the person filtered on.
 */
export function matchReasons(h: SearchHit, q: string, opts: { strongHooks?: boolean; verticalSafe?: boolean } = {}): MatchReason[] {
  const out: MatchReason[] = [];
  const terms = queryTerms(q);
  const scene = terms.find((t) => has(h.category, t));
  if (scene) out.push({ key: 'scene', label: `Scene: ${h.category}` });
  const tag = h.tags.find((t) => terms.some((w) => has(t, w)) && t.toLowerCase() !== h.category.toLowerCase());
  if (tag) out.push({ key: 'tag', label: `Tagged “${tag}”` });
  const descTerm = terms.find((t) => has(h.description, t));
  if (descTerm && out.length < 2) out.push({ key: 'desc', label: `Shows “${snippet(h.description, descTerm)}”` });
  const good = h.potential.find((p) => terms.some((w) => has(p, w)));
  if (good) out.push({ key: 'good', label: `Good for: ${good}` });
  if (opts.strongHooks && (h.hookStrength ?? 0) >= 75) out.push({ key: 'hook', label: `Hook: strong (${h.hookStrength})` });
  if (opts.verticalSafe && (h.crop9x16 ?? 0) >= 90) out.push({ key: 'crop', label: '9:16-safe' });
  if (!out.length) out.push({ key: 'meaning', label: h.matchedBy.includes('meaning') ? 'Similar in meaning' : 'Keyword match' });
  return out.slice(0, 3);
}
