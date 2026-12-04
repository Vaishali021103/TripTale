/**
 * Groups a trip's media into days and stops from capture times. Deterministic, no AI:
 * a gap of >= DAY_GAP starts a new day, a gap of >= STOP_GAP starts a new stop.
 * (Google Photos Picker strips GPS, so places come from analysis, not coordinates.)
 */
export const STOP_GAP_MIN = 90;
export const DAY_GAP_HOURS = 6;

export interface TimelineInput {
  id: string;
  mediaType: 'photo' | 'video';
  capturedAt: string | null;
  category: string | null;
  quality: number | null;
}

export interface TimelineStop {
  dayIndex: number;
  stopIndex: number;
  startAt: string;
  endAt: string;
  mediaIds: string[];
  photos: number;
  videos: number;
  topCategories: string[];
  coverMediaId: string;
  label: string;
}

export interface TimelineDay {
  dayIndex: number;
  date: string;
  stops: TimelineStop[];
}

export interface Timeline {
  days: TimelineDay[];
  undated: string[];
}

function partOfDay(iso: string): string {
  const h = new Date(iso).getUTCHours();
  // Captures are UTC; without a reliable timezone the label stays deliberately coarse
  return h < 11 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}

export function buildTimeline(items: TimelineInput[]): Timeline {
  const dated = items
    .filter((i) => i.capturedAt && Number.isFinite(Date.parse(i.capturedAt)))
    .sort((a, b) => Date.parse(a.capturedAt!) - Date.parse(b.capturedAt!));
  const undated = items.filter((i) => !i.capturedAt || !Number.isFinite(Date.parse(i.capturedAt))).map((i) => i.id);

  const days: TimelineDay[] = [];
  let currentStop: TimelineInput[] = [];
  let stopIndex = 0;

  const flush = () => {
    if (!currentStop.length) return;
    const day = days[days.length - 1];
    const counts = new Map<string, number>();
    for (const m of currentStop) if (m.category) counts.set(m.category, (counts.get(m.category) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c]) => c);
    const cover = [...currentStop].sort((a, b) => (b.quality ?? 0) - (a.quality ?? 0))[0];
    const startAt = currentStop[0].capturedAt!;
    day.stops.push({
      dayIndex: day.dayIndex,
      stopIndex: stopIndex++,
      startAt,
      endAt: currentStop[currentStop.length - 1].capturedAt!,
      mediaIds: currentStop.map((m) => m.id),
      photos: currentStop.filter((m) => m.mediaType === 'photo').length,
      videos: currentStop.filter((m) => m.mediaType === 'video').length,
      topCategories: top,
      coverMediaId: cover.id,
      label: `Day ${day.dayIndex + 1} · ${partOfDay(startAt)}${top.length ? ` · ${top.join(' & ')}` : ''}`,
    });
    currentStop = [];
  };

  let prev: number | null = null;
  for (const m of dated) {
    const t = Date.parse(m.capturedAt!);
    const gap = prev === null ? Infinity : t - prev;
    if (gap >= DAY_GAP_HOURS * 3_600_000) {
      flush();
      days.push({ dayIndex: days.length, date: m.capturedAt!.slice(0, 10), stops: [] });
    } else if (gap >= STOP_GAP_MIN * 60_000) {
      flush();
    }
    currentStop.push(m);
    prev = t;
  }
  flush();
  return { days, undated };
}
