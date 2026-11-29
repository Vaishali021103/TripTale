export function ts(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return '';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function range(start: number | null, end: number | null): string {
  return start === null || end === null ? '' : `${ts(start)}–${ts(end)}`;
}

export function dateRange(start: string | null, end: string | null): string {
  const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  if (!start) return '';
  return end && end !== start ? `${fmt(start)} – ${fmt(end)}` : fmt(start);
}

export function timeAgo(iso: string): string {
  const diff = (Date.now() - Date.parse(iso)) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function plural(n: number, word: string, pluralWord = `${word}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? word : pluralWord}`;
}

export const label = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const IDEA_CATEGORY_LABELS: Record<string, string> = {
  travel_pov: 'Travel POV',
  cinematic: 'Cinematic',
  destination_story: 'Destination story',
  travel_diary: 'Travel diary',
  funny: 'Funny moments',
  relatable: 'Relatable',
  food: 'Food',
  budget: 'Budget travel',
  hidden_gem: 'Hidden gem',
  couple_friends: 'Couple & friends',
  carousel: 'Photo carousel',
  series: 'Series',
  destination_guide: 'Destination guide',
  emotional: 'Emotional story',
};
