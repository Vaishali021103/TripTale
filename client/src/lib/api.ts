import type {
  AlbumLinkAssessment,
  ContentIdea,
  DismissReason,
  JobsSummary,
  UserPreferences,
  Health,
  MediaItem,
  MediaSource,
  MeResponse,
  ProcessingEvent,
  SearchHit,
  StrategistRun,
  StrategistView,
  Timeline,
  RadarCreator,
  RadarPost,
  RisingAudio,
  ScoutKind,
  ScoutReel,
  ScoutStatus,
  Trend,
  TrendFit,
  Trip,
  TripStats,
} from './types';

/**
 * Tells the app-wide jobs indicator that background work just started, so it checks right away
 * (and knows which strategist run to announce) instead of waiting for its next slow poll.
 */
export const JOBS_EVENT = 'triptale:jobs-changed';
function jobsChanged<T>(r: T, runId?: string): T {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(JOBS_EVENT, { detail: { runId } }));
  return r;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string
  ) {
    super(message);
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

function qs(q?: Query): string {
  if (!q) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}

/**
 * Turns transport failures and generic server errors into plain language a person can act on.
 * Messages the server wrote for people (AppError) pass through unchanged.
 */
/** Zod's field errors, said plainly: "Description needs at least 10 characters." */
export function validationMessage(details: unknown): string | null {
  const fields = (details as { fieldErrors?: Record<string, string[]> } | undefined)?.fieldErrors;
  if (!fields) return null;
  const plain = (m: string) => {
    const min = m.match(/>=\s?(\d+) characters/);
    if (min) return `needs at least ${min[1]} characters`;
    const max = m.match(/<=\s?(\d+) characters/);
    if (max) return `can be at most ${max[1]} characters`;
    if (/url/i.test(m)) return 'needs to be a valid https link';
    if (/Required|received undefined/i.test(m)) return 'is required';
    return m.charAt(0).toLowerCase() + m.slice(1);
  };
  const name = (f: string) => {
    const words = f.replace(/([A-Z])/g, ' $1').toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
  };
  const parts = Object.entries(fields)
    .filter(([, msgs]) => msgs?.length)
    .map(([f, msgs]) => `${name(f)} ${plain(msgs[0])}.`);
  return parts.length ? parts.join(' ') : null;
}

export function friendlyMessage(status: number, code: string, message: string | undefined, details?: unknown): string {
  if (status === 0) return 'Can’t reach TripTale. Check your internet connection, then try again.';
  if (status === 429) return 'That was a lot of requests in a short time. Wait a minute, then try again.';
  if (status === 401 && !message) return 'Your session has ended. Sign in again to continue.';
  if (code === 'VALIDATION_ERROR') return validationMessage(details) ?? 'Some of that input wasn’t accepted. Check the fields and try again.';
  if (status >= 502 && status <= 504) return 'TripTale is restarting or briefly unavailable. Try again in a moment.';
  if (status >= 500) return 'Something went wrong on our side. Your work is saved; try again in a moment.';
  return message ?? `That didn’t work (error ${status}). Try again.`;
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${url}`, {
    method,
    credentials: 'include',
    headers: {
      // CSRF defense: the server rejects state-changing requests without this header
      'X-Requested-With': 'triptale',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new ApiError(friendlyMessage(0, 'NETWORK', undefined), 0, 'NETWORK');
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // A 5xx without our JSON error body came from a proxy or gateway, not the API: the API isn't reachable
    const gateway = res.status >= 500 && !data?.error;
    const status = gateway ? 503 : res.status;
    const code = gateway ? 'UNAVAILABLE' : data?.error?.code ?? 'ERROR';
    throw new ApiError(friendlyMessage(status, code, data?.error?.message, data?.error?.details), status, code);
  }
  return data as T;
}

const get = <T>(url: string, q?: Query) => request<T>('GET', `${url}${qs(q)}`);
const post = <T>(url: string, body?: unknown) => request<T>('POST', url, body ?? {});
const patch = <T>(url: string, body: unknown) => request<T>('PATCH', url, body);
const del = <T>(url: string, body?: unknown) => request<T>('DELETE', url, body);

export const mediaUrl = {
  thumbnail: (id: string) => `/api/media/${id}/thumbnail`,
  preview: (id: string) => `/api/media/${id}/preview`,
};

export const googleAuthUrl = (purpose: 'login' | 'photos', returnTo: string) =>
  `/api/auth/google/start?purpose=${purpose}&returnTo=${encodeURIComponent(returnTo)}`;

export const api = {
  health: () => get<Health>('/health'),
  me: () => get<MeResponse>('/auth/me'),
  devLogin: (name?: string) => post<{ user: MeResponse['user'] }>('/auth/dev-login', name ? { name } : {}),
  logout: () => post<void>('/auth/logout'),
  disconnectGoogle: () => post<unknown>('/auth/google/disconnect'),

  dashboard: () =>
    get<{
      totals: { trips: number; photos: number; videos: number; analyzed: number; processing: number; segments: number; photosAnalyzed: number; videosAnalyzed: number };
      ideas: { total: number; saved: number; planned: number; completed: number; favorites: number };
      trips: Trip[];
      recentIdeas: ContentIdea[];
      activity: ProcessingEvent[];
      jobs: JobsSummary;
      preferences: UserPreferences;
      toReview: number;
      activation: { trip: boolean; media: boolean; analyzed: boolean; idea: boolean };
      leftovers: Array<{ tripId: string; tripName: string; ideas: number }>;
    }>('/dashboard'),
  jobs: () => get<JobsSummary>('/jobs'),
  resetLearned: () => del<{ preferences: UserPreferences }>('/account/preferences/learned').then((r) => r.preferences),
  savePreferences: (body: Partial<Pick<UserPreferences, 'platforms' | 'postsPerWeek' | 'goal' | 'formats' | 'tone' | 'avoidTopics'>>) =>
    patch<{ preferences: UserPreferences }>('/account/preferences', body).then((r) => r.preferences),

  listTrips: () => get<{ trips: Trip[] }>('/trips').then((r) => r.trips),
  createTrip: (body: { name: string; destination: string; description: string; startDate: string | null; endDate: string | null; albumUrl: string | null }) =>
    post<{ trip: Trip; albumLink: AlbumLinkAssessment | null }>('/trips', body),
  getTrip: (id: string) =>
    get<{ trip: Trip; sources: MediaSource[]; latestRun: StrategistRun | null; events: ProcessingEvent[]; albumLink: AlbumLinkAssessment | null }>(`/trips/${id}`),
  updateTrip: (id: string, body: Partial<Pick<Trip, 'name' | 'destination' | 'description' | 'startDate' | 'endDate' | 'albumUrl'>>) =>
    patch<{ trip: Trip; albumLink: AlbumLinkAssessment | null }>(`/trips/${id}`, body),
  deleteTrip: (id: string) => del<void>(`/trips/${id}`),
  progress: (id: string) =>
    get<{
      stats: TripStats;
      sources: MediaSource[];
      latestRun: StrategistRun | null;
      events: ProcessingEvent[];
      discoveries: Array<{ category: string; count: number }>;
      recentlyAnalyzed: Array<{ mediaId: string; mediaType: 'photo' | 'video'; filename: string }>;
    }>(`/trips/${id}/progress`),
  timeline: (id: string) => get<Timeline>(`/trips/${id}/timeline`),
  resume: (id: string) => post<{ queuedProcessing: number; queuedAnalysis: number }>(`/trips/${id}/resume`).then((r) => jobsChanged(r)),

  startPicker: (tripId: string) => post<{ source: MediaSource; pickerUri: string }>(`/trips/${tripId}/google-photos/sessions`),
  pollPicker: (tripId: string, sourceId: string) =>
    get<{ source: MediaSource; done: boolean; pollIntervalMs?: number }>(`/trips/${tripId}/google-photos/sessions/${sourceId}`),
  cancelPicker: (tripId: string, sourceId: string) => del<void>(`/trips/${tripId}/google-photos/sessions/${sourceId}`),

  upload(tripId: string, files: File[], onProgress: (pct: number) => void): Promise<{ mediaIds: string[] }> {
    return new Promise((resolve, reject) => {
      const form = new FormData();
      files.forEach((f) => form.append('files', f));
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/trips/${tripId}/uploads`);
      xhr.withCredentials = true;
      xhr.setRequestHeader('X-Requested-With', 'triptale');
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) resolve(jobsChanged(data));
        else reject(new ApiError(data?.error?.message ?? 'Upload failed', xhr.status, data?.error?.code ?? 'UPLOAD_FAILED'));
      };
      xhr.onerror = () => reject(new ApiError('The upload stopped because the connection dropped. Check your internet, then upload the remaining files again.', 0, 'NETWORK'));
      xhr.send(form);
    });
  },

  listMedia: (q: { tripId?: string; mediaType?: string; category?: string; status?: string; used?: 'true' | 'false'; limit?: number; offset?: number }) =>
    get<{ items: MediaItem[]; total: number }>('/media', q),
  getMedia: (id: string) => get<{ media: MediaItem }>(`/media/${id}`).then((r) => r.media),
  retryMedia: (id: string) => post<{ media: MediaItem }>(`/media/${id}/retry`).then((r) => jobsChanged(r)),
  deleteMedia: (id: string) => del<void>(`/media/${id}`),
  search: (q: Query) => get<{ hits: SearchHit[]; semantic: boolean }>('/media/search', q),

  strategist: (tripId: string) => get<StrategistView>(`/strategist/trips/${tripId}`),
  runStrategist: (tripId: string) =>
    post<{ run: StrategistRun; alreadyRunning?: boolean }>(`/strategist/trips/${tripId}/runs`).then((r) => jobsChanged(r, r.run?.id)),

  listIdeas: (q: Query) =>
    get<{ ideas: ContentIdea[]; counts: { total: number; saved: number; planned: number; completed: number; favorites: number } }>('/ideas', q),
  getIdea: (id: string) => get<{ idea: ContentIdea; shotList: string }>(`/ideas/${id}`),
  updateIdea: (id: string, body: { status?: string; isFavorite?: boolean; plannedFor?: string | null; dismissReason?: DismissReason }) =>
    patch<{ idea: ContentIdea }>(`/ideas/${id}`, body).then((r) => r.idea),
  regenerate: (id: string, field: 'hook' | 'caption' | 'pov', instruction?: string) =>
    post<{ options: string[]; isMock: boolean }>(`/ideas/${id}/regenerate`, { field, instruction }),
  /** source 'user' when the person typed the text; 'ai' when they picked an AI option */
  applyField: (id: string, field: 'hook' | 'caption' | 'pov', value: string, source: 'ai' | 'user' = 'ai') =>
    post<{ idea: ContentIdea }>(`/ideas/${id}/apply`, { field, value, source }).then((r) => r.idea),
  trimClip: (id: string, clipId: string, range: { startSec: number; endSec: number } | { restore: true }) =>
    patch<{ idea: ContentIdea }>(`/ideas/${id}/clips/${clipId}`, range).then((r) => r.idea),

  listTrends: (q?: Query) =>
    get<{ trends: Trend[]; fits: Record<string, TrendFit> | null; liveDataAvailable: boolean }>('/trends', q),
  suggestTrend: (body: { title: string; sourceUrl: string; description?: string; destinations?: string[]; observedPopularity?: string }) =>
    post<{ trend: Trend }>('/trends/suggestions', body),
  deleteSuggestion: (id: string) => del<void>(`/trends/suggestions/${id}`),

  admin: {
    overview: () =>
      get<{
        trends: { active: number; draft: number; suggested: number; archived: number; live_verified: number };
        radar: { configured: boolean; outlierRatio: number; creators: number; active: number; newOutliers: number };
        scout: { configured: boolean; newViral: number; drafts: number; alerts: number };
        liveSources: Array<{ id: string; label: string; available: boolean }>;
        verifiedDays: number;
      }>('/admin/overview'),
    trends: (q?: Query) => get<{ trends: Trend[] }>('/admin/trends', q).then((r) => r.trends),
    createTrend: (body: Record<string, unknown>) => post<{ trend: Trend }>('/admin/trends', body).then((r) => r.trend),
    updateTrend: (id: string, body: Record<string, unknown>) => patch<{ trend: Trend }>(`/admin/trends/${id}`, body).then((r) => r.trend),
    verifyTrend: (id: string, days?: number) => post<{ trend: Trend }>(`/admin/trends/${id}/verify`, days ? { days } : {}).then((r) => r.trend),
    adoptTrend: (id: string) => post<{ trend: Trend }>(`/admin/trends/${id}/adopt`).then((r) => r.trend),
    creators: () => get<{ creators: RadarCreator[]; configured: boolean }>('/admin/radar/creators'),
    addCreator: (username: string, niche?: string) => post<{ creator: RadarCreator }>('/admin/radar/creators', { username, niche }),
    setCreatorActive: (id: string, active: boolean) => patch<unknown>(`/admin/radar/creators/${id}`, { active }),
    removeCreator: (id: string) => del<void>(`/admin/radar/creators/${id}`),
    scan: () => post<{ scanned: number; failed: number; outliers: number }>('/admin/radar/scan'),
    queue: (status = 'new') => get<{ posts: RadarPost[] }>('/admin/radar/queue', { status }).then((r) => r.posts),
    setPostStatus: (id: string, status: 'new' | 'reviewed' | 'ignored') => patch<unknown>(`/admin/radar/posts/${id}`, { status }),
    trendFromPost: (id: string) => post<{ trend: Trend }>(`/admin/radar/posts/${id}/trend`).then((r) => r.trend),
    scout: {
      status: () => get<ScoutStatus>('/admin/scout'),
      run: (kind: ScoutKind) => post<{ queued: boolean; jobId: string }>('/admin/scout/run', { kind }),
      reels: (q?: Query) => get<{ reels: ScoutReel[]; viralRatio: number }>('/admin/scout/reels', q).then((r) => r.reels),
      setReelStatus: (id: string, status: 'new' | 'reviewed' | 'ignored') => patch<unknown>(`/admin/scout/reels/${id}`, { status }),
      trendFromReel: (id: string) => post<{ trend: Trend }>(`/admin/scout/reels/${id}/trend`).then((r) => r.trend),
      audio: (country?: string) => get<{ audio: RisingAudio[] }>('/admin/scout/audio', { country, limit: 30 }).then((r) => r.audio),
      suggestions: () => get<{ suggestions: Array<{ trend: Trend; reels: ScoutReel[] }> }>('/admin/scout/suggestions').then((r) => r.suggestions),
      suggest: () => post<{ drafts: Trend[]; considered: number; dropped: number; isMock: boolean }>('/admin/scout/suggest'),
    },
  },

  settings: () =>
    get<{
      google: { connected: boolean; status: string; email: string | null; scopes: string[] };
      ai: { provider: string; model: string; embeddingModel: string; isMock: boolean };
      usage: { last24hTokens: number; dailyBudgetTokens: number; last30Days: Array<{ operation: string; calls: number; tokens: number }> };
      limits: { maxAnalyzedItemsPerTrip: number; videoMaxAnalysisSec: number };
      storage: { driver: string };
      trendSources: Array<{ id: string; label: string; available: boolean }>;
    }>('/settings'),
  setBudget: (dailyBudgetTokens: number | null) => patch<unknown>('/settings/budget', { dailyBudgetTokens }),
  deleteAccount: () => del<void>('/account', { confirm: 'DELETE' }),
};
