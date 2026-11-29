import type {
  AspectRatio,
  CaptionTone,
  Creation,
  ImageAdjustments,
  MediaItem,
  Moment,
  ReelPlan,
  ReelTextOverlay,
  SystemHealth,
  Trip,
  VisualStyle,
} from '../types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getHealth(): Promise<SystemHealth> {
    return requestJson('/api/health');
  },

  async listTrips(): Promise<Trip[]> {
    const res = await requestJson<{ trips: Trip[] }>('/api/trips');
    return res.trips;
  },

  async createTrip(payload: {
    name: string;
    destination: string;
    startDate: string;
    endDate: string;
  }): Promise<Trip> {
    const res = await requestJson<{ trip: Trip }>('/api/trips', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.trip;
  },

  async getTripDetails(tripId: string): Promise<{
    trip: Trip;
    media: MediaItem[];
    moments: Moment[];
    creations: Creation[];
  }> {
    return requestJson(`/api/trips/${tripId}`);
  },

  async deleteTrip(tripId: string): Promise<void> {
    await requestJson(`/api/trips/${tripId}`, { method: 'DELETE' });
  },

  uploadMediaWithProgress(
    tripId: string,
    files: File[],
    onProgress: (percent: number) => void
  ): Promise<MediaItem[]> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      files.forEach((f) => formData.append('files', f));

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/trips/${tripId}/media`);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed.media || []);
          } else {
            reject(new Error(parsed?.error?.message || 'Upload failed'));
          }
        } catch {
          reject(new Error('Invalid server response during upload'));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading files'));
      xhr.send(formData);
    });
  },

  async deleteMedia(tripId: string, mediaId: string): Promise<void> {
    await requestJson(`/api/trips/${tripId}/media/${mediaId}`, { method: 'DELETE' });
  },

  async analyzeTrip(tripId: string): Promise<{ media: MediaItem[]; moments: Moment[] }> {
    return requestJson(`/api/trips/${tripId}/analyze`, { method: 'POST' });
  },

  async analyzeMediaItem(mediaId: string): Promise<MediaItem> {
    const res = await requestJson<{ media: MediaItem }>(`/api/media/${mediaId}/analyze`, {
      method: 'POST',
    });
    return res.media;
  },

  async generateCaptions(payload: {
    tripId: string;
    mediaIds: string[];
    tone: CaptionTone;
    customContext?: string;
  }): Promise<{
    caption: string;
    alternatives: string[];
    hashtags: string[];
    tone: CaptionTone;
    provider: string;
    isMock: boolean;
  }> {
    return requestJson('/api/ai/captions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async generateReelPlan(payload: {
    tripId: string;
    mediaIds: string[];
    aspectRatio: AspectRatio;
    visualStyle: VisualStyle;
  }): Promise<ReelPlan> {
    const res = await requestJson<{ plan: ReelPlan }>('/api/ai/reel-plan', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.plan;
  },

  async listCreations(tripId?: string): Promise<Creation[]> {
    const query = tripId ? `?tripId=${encodeURIComponent(tripId)}` : '';
    const res = await requestJson<{ creations: Creation[] }>(`/api/creations${query}`);
    return res.creations;
  },

  async createReel(payload: {
    tripId: string;
    title: string;
    clips: Array<{ mediaId: string; durationSec: number }>;
    aspectRatio: AspectRatio;
    visualStyle: VisualStyle;
    textOverlays: ReelTextOverlay[];
    transitionStyle: 'fade' | 'cut';
    musicTrack?: string;
  }): Promise<Creation> {
    const res = await requestJson<{ creation: Creation }>('/api/creations/reel', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.creation;
  },

  async createPhotoCreation(payload: {
    tripId: string;
    mode: 'collage' | 'carousel';
    title: string;
    mediaIds: string[];
    layout?: '2-split' | '3-editorial' | '4-grid' | 'polaroid-strip';
    aspectRatio: AspectRatio;
    visualStyle: VisualStyle;
    adjustments: ImageAdjustments;
    slideCaptions?: Record<string, string>;
  }): Promise<Creation> {
    const res = await requestJson<{ creation: Creation }>('/api/creations/photo', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.creation;
  },

  async saveCaptionCreation(payload: {
    tripId: string;
    title: string;
    mediaIds: string[];
    caption: string;
    hashtags: string[];
    tone: CaptionTone;
    isMock: boolean;
  }): Promise<Creation> {
    const res = await requestJson<{ creation: Creation }>('/api/creations/caption', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.creation;
  },

  async deleteCreation(creationId: string): Promise<void> {
    await requestJson(`/api/creations/${creationId}`, { method: 'DELETE' });
  },

  getExportDownloadUrl(creationId: string, format?: string, slideIndex?: number): string {
    const params = new URLSearchParams();
    if (format) params.set('format', format);
    if (typeof slideIndex === 'number') params.set('slide', String(slideIndex));
    const qs = params.toString();
    return `/api/exports/${creationId}/download${qs ? `?${qs}` : ''}`;
  },
};
