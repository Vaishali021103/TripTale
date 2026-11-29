import { createWriteStream } from 'fs';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { AppError } from '../../utils/AppError.js';

/** Google Photos Picker API client — https://developers.google.com/photos/picker */
const BASE = 'https://photospicker.googleapis.com/v1';

export interface PickingSession {
  id: string;
  pickerUri: string;
  pollingConfig?: { pollInterval?: string; timeoutIn?: string };
  expireTime?: string;
  mediaItemsSet?: boolean;
}

export interface PickedMediaItem {
  id: string;
  createTime?: string;
  type?: 'TYPE_UNSPECIFIED' | 'PHOTO' | 'VIDEO';
  mediaFile: {
    baseUrl: string;
    mimeType: string;
    filename?: string;
    mediaFileMetadata?: {
      width?: number;
      height?: number;
      cameraMake?: string;
      cameraModel?: string;
      photoMetadata?: Record<string, unknown>;
      videoMetadata?: { fps?: number; processingStatus?: 'UNSPECIFIED' | 'PROCESSING' | 'READY' | 'FAILED' };
    };
  };
}

export class PickerApiError extends AppError {
  constructor(
    message: string,
    readonly httpStatus: number,
    readonly googleStatus?: string
  ) {
    super(message, httpStatus === 401 || httpStatus === 403 ? 401 : 502, googleStatus ?? 'PICKER_API_ERROR');
  }
}

async function call<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const text = await res.text();
  const body = text ? (JSON.parse(text) as { error?: { message?: string; status?: string } }) : {};
  if (!res.ok) {
    throw new PickerApiError(body.error?.message ?? `Picker API error ${res.status}`, res.status, body.error?.status);
  }
  return body as T;
}

/** "3.5s" → 3500 */
export function parseDurationMs(value?: string): number | null {
  if (!value) return null;
  const n = Number(value.replace(/s$/, ''));
  return Number.isFinite(n) ? Math.round(n * 1000) : null;
}

export const photosPicker = {
  createSession(token: string, maxItemCount: number, requestId: string) {
    return call<PickingSession>(token, `/sessions?requestId=${encodeURIComponent(requestId)}`, {
      method: 'POST',
      body: JSON.stringify({ pickingConfig: { maxItemCount: String(maxItemCount) } }),
    });
  },

  getSession(token: string, sessionId: string) {
    return call<PickingSession>(token, `/sessions/${encodeURIComponent(sessionId)}`);
  },

  async deleteSession(token: string, sessionId: string) {
    await call(token, `/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
  },

  /** All picked items across pages (max 2000 per session). */
  async listAllMediaItems(token: string, sessionId: string): Promise<PickedMediaItem[]> {
    const items: PickedMediaItem[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({ sessionId, pageSize: '100' });
      if (pageToken) params.set('pageToken', pageToken);
      const page = await call<{ mediaItems?: PickedMediaItem[]; nextPageToken?: string }>(token, `/mediaItems?${params}`);
      items.push(...(page.mediaItems ?? []));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return items;
  },

  /**
   * Downloads bytes from a baseUrl (valid ~60 minutes). Photos use `=w{W}-h{H}` (we cap at 2048px —
   * originals aren't needed for analysis or previews). Videos use `=dv` (transcoded original quality).
   */
  async download(token: string, item: { baseUrl: string; isVideo: boolean }, destPath: string): Promise<void> {
    const url = `${item.baseUrl}=${item.isVideo ? 'dv' : 'w2048-h2048'}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, redirect: 'follow' });
    if (!res.ok || !res.body) {
      throw new PickerApiError(`Media download failed (${res.status})`, res.status);
    }
    await pipeline(Readable.fromWeb(res.body as never), createWriteStream(destPath));
  },
};

/** Recognizes Google Photos share/album URLs. Used for guidance only — never fetched or scraped. */
export function classifyGooglePhotosUrl(raw: string): {
  valid: boolean;
  kind: 'short_share_link' | 'shared_album' | 'album' | 'photo' | 'unknown';
  normalized: string | null;
} {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { valid: false, kind: 'unknown', normalized: null };
  }
  if (url.protocol !== 'https:') return { valid: false, kind: 'unknown', normalized: null };
  const host = url.hostname.toLowerCase();
  const p = url.pathname;
  const normalized = `${url.origin}${url.pathname}`;
  if (host === 'photos.app.goo.gl' && p.length > 1) return { valid: true, kind: 'short_share_link', normalized };
  if (host === 'photos.google.com') {
    if (/^\/(u\/\d+\/)?share\//.test(p)) return { valid: true, kind: 'shared_album', normalized };
    if (/^\/(u\/\d+\/)?album\//.test(p)) return { valid: true, kind: 'album', normalized };
    if (/^\/(u\/\d+\/)?photo\//.test(p)) return { valid: true, kind: 'photo', normalized };
  }
  return { valid: false, kind: 'unknown', normalized: null };
}
