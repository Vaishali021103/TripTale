/** Calendar dates as local YYYY-MM-DD strings (never through UTC, so a date never shifts by a day). */
export const toISODate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function fromISODate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Monday of the week containing d. */
export function startOfWeek(d: Date): Date {
  const day = (d.getDay() + 6) % 7;
  return addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -day);
}

export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

export const today = () => toISODate(new Date());

export const shortDay = (s: string) => fromISODate(s).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** "≈ 4 weeks" of posts from the ideas ready, at the person's weekly goal. */
export function runway(ready: number, perWeek: number | null | undefined): { weeks: number; label: string } | null {
  if (!perWeek || ready <= 0) return null;
  const weeks = ready / perWeek;
  const label = weeks < 1 ? `${Math.max(1, Math.round(weeks * 7))} days` : `${Math.round(weeks)} week${Math.round(weeks) === 1 ? '' : 's'}`;
  return { weeks, label };
}
