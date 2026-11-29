# TripTale — Architecture & Phase 0 Assessment

_Last updated: 2026-11-29_

## 1. What existed before (initial commit `52b4301`)

| Area | Existing implementation | Verdict |
|---|---|---|
| Monorepo | npm workspaces `server/` + `client/`, `concurrently` dev script | **Kept** |
| Frontend | React 19, Vite 6, Tailwind 3, React Router 7, lucide-react. Warm "editorial" design tokens (canvas/charcoal/lavender/peach) | **Kept**: same stack and visual language, pages rebuilt around the strategist product |
| Backend | Express 4 + TypeScript (NodeNext ESM), Zod, Multer uploads, central `AppError` + error handler | **Kept**: pattern reused, extended with auth, rate limiting, structured logging |
| Database | MongoDB/Mongoose with a JSON-file fallback (`server/data/db.json`) | **Replaced** by PostgreSQL + pgvector (see §4) |
| AI | `IAIProvider` abstraction with `GeminiAIProvider` and `MockAIProvider`; image analysis sent one resized image; videos analyzed from **one thumbnail frame** | Abstraction **kept and redesigned**; video now gets real segment-level analysis |
| Media processing | Sharp thumbnails; ffprobe metadata; FFmpeg reel rendering; Sharp collages | Probe/thumbnail code **reused**; rendering **retired** (see below) |
| Auth | None (single anonymous workspace) | **Added**: users, sessions, Google OAuth |
| Jobs | None (analysis ran synchronously inside the HTTP request) | **Added**: BullMQ + Redis workers |
| Tests | None | **Added**: Vitest unit + integration tests |

### Retired: Content Studio / Export (reel rendering, collages)
The original app positioned itself as an *AI video editor*: it rendered `.mp4` reels and collages. The product brief states TripTale is **not** an editor or auto-renderer and must not edit, render, or publish. These pages and endpoints were removed. They remain in git history (`52b4301`) if a future "export helper" is wanted.

## 2. Missing functionality (before this work)
Google Photos integration, user accounts, OAuth token storage, a background pipeline, idempotency and retries, video segment detection, scene detection, audio transcription, embeddings and semantic search, trend intelligence, content strategist and scoring, idea workspace, usage and cost tracking, tests, and data deletion and disconnect.

## 3. Google Photos: feasibility and chosen flow

**Facts verified against Google's docs (Nov 2026):**
- Since **31 Mar 2025** the Library API scopes `photoslibrary.readonly`, `photoslibrary.sharing` and `photoslibrary` are **removed**. Listing or searching albums and media now only works for *app-created* content. `sharedAlbums.*` returns `403`.
- ⇒ **A pasted Google Photos album link (`photos.app.goo.gl/…`, `photos.google.com/share/…`) cannot be imported through any supported API.** Scraping the share page would violate the brief and Google's terms, so we don't.
- The supported path is the **Google Photos Picker API**, scope `https://www.googleapis.com/auth/photospicker.mediaitems.readonly`:
  1. `POST https://photospicker.googleapis.com/v1/sessions` with `pickingConfig.maxItemCount` (≤ 2000) → `{id, pickerUri, pollingConfig, expireTime, mediaItemsSet}`
  2. The user opens `pickerUri + "/autoclose"` in a new tab (it can't be iframed) and selects photos/videos. The picker lets them pick from albums, including the trip album.
  3. Poll `GET /v1/sessions/{id}` at `pollingConfig.pollInterval` until `mediaItemsSet = true`.
  4. `GET /v1/mediaItems?sessionId=…&pageSize=100` (paginated) → `PickedMediaItem {id, createTime, type: PHOTO|VIDEO, mediaFile {baseUrl, mimeType, filename, mediaFileMetadata {width, height, cameraMake, cameraModel, photoMetadata|videoMetadata {fps, processingStatus}}}}`
  5. Download bytes with `Authorization: Bearer` header: images `baseUrl=w{W}-h{H}`, videos `baseUrl=dv` (only when `processingStatus = READY`). **baseUrls expire after 60 minutes**, so ingestion starts immediately after picking.
  6. `DELETE /v1/sessions/{id}` once ingestion has listed all items.

**TripTale UX:** "Connect your Google Photos album". The user may paste their album link; we validate it, keep it as a reference on the trip, and explain in plain language that Google doesn't allow apps to read albums from links. We then send them to the Picker ("open your album and select all") with their account connected through incremental OAuth. Direct file upload is the secondary provider and also makes local development possible without Google credentials.

**Media retention:** Picker downloads are transient. We keep only a **thumbnail** and a **low-resolution preview proxy** (≤ 1280 px image, ≤ 720p H.264 video). These are needed because baseUrls expire and users must preview suggested clips. Original full-resolution files are deleted once processing finishes. Users can delete any trip, disconnect Google (tokens revoked + deleted), or delete all their data.

## 4. Recommended architecture (based on the current stack)

```
React (Vite) ──/api──▶ Express API ──▶ PostgreSQL 17 + pgvector
                          │  enqueue          ▲
                          ▼                   │
                       Redis ◀── BullMQ workers (ingest → analyze → embed → strategist)
                                    │
                    ┌───────────────┼──────────────────────┐
              FFmpeg/ffprobe     Gemini API          Object storage
           (probe, scenes,     (vision, video,     (local disk or S3/R2:
            frames, proxies)    audio, embeddings)   thumbnails & proxies)
```

**Why migrate MongoDB → PostgreSQL:** the domain is relational (trip → media → segments → idea clips; foreign-key integrity guarantees that every recommended clip points at a real media item). Semantic search needs vector indexes (pgvector HNSW), combined with full-text search and filters in a single query. Schema migrations are explicit. The Mongo layer had no production data to migrate.

### Module map (`server/src`)
| Module | Responsibility |
|---|---|
| `config/env.ts` | Zod-validated environment |
| `db/` | `pg` pool, SQL migration runner (`server/migrations/*.sql`), typed repositories |
| `auth/` | Sessions (hashed tokens, http-only cookie), Google sign-in, dev login |
| `integrations/google/` | OAuth 2.0 (incremental scopes, refresh, revoke), Picker API client |
| `providers/media/` | `MediaProvider` abstraction: `GooglePhotosProvider`, `UploadProvider` (Drive or Dropbox can be added later) |
| `storage/` | `ObjectStorage` abstraction: `LocalDiskStorage`, `S3Storage` (R2 compatible) |
| `media/` | FFmpeg tooling: probe, thumbnail, scene detection, adaptive frame sampling, proxy transcode, audio extract |
| `ai/` | `AIProvider` interface, `GeminiProvider`, `MockProvider` (clearly labeled), Zod output schemas, usage metering + budgets |
| `jobs/` | BullMQ queues, processors, idempotency, retries, progress events |
| `search/` | Hybrid search: pgvector cosine + Postgres full-text + filters |
| `trends/` | `TrendProvider` abstraction: evergreen dataset, user-verified manual trends, Instagram Graph API hashtag provider (optional) |
| `strategist/` | Media catalog builder, AI orchestration, grounding validation, explainable scoring |

## 5. AI provider recommendation
**Gemini** (`@google/genai`), modular behind `AIProvider`:
- Generation: `GEMINI_MODEL` (default `gemini-3.5-flash-lite`, the cost-efficient multimodal model; `gemini-2.5-flash` is deprecated on 2026-12-01).
- Video: uploaded via the Files API as a low-res proxy, `mediaResolution: LOW`, which samples 1 fps. Audio is processed in the same call (transcript, ambient sound, music presence), so no separate Whisper credential is needed. A `Transcriber` hook exists if Whisper is preferred later.
- Embeddings: `gemini-embedding-2`, 768 dimensions.
- Structured output: `responseJsonSchema` generated from Zod schemas, **and** server-side Zod validation of every response.
- **Mock provider:** used when `GEMINI_API_KEY` is unset (and in tests). Every mock output is stored with `is_mock = true` and shown with a "Mock AI" badge. It never claims to have seen content.

## 6. Database schema
See `server/migrations/001_init.sql`. Core tables: `users`, `sessions`, `oauth_connections` (AES-256-GCM encrypted tokens), `trips`, `media_sources`, `media_items`, `media_analyses` (versioned, embedding `vector(768)`, tsvector), `video_segments` (validated timestamps, embedding), `processing_events`, `ai_usage`, `trends` (`kind ∈ verified|evergreen|ai_concept`, source, discovered/verified dates), `strategist_runs`, `content_ideas`, `idea_clips` (FK → `media_items`, optional FK → `video_segments`).

## 7. Media processing architecture
1. **ingest** (per source): list provider items → upsert `media_items` (unique on `trip, provider, source_media_id`, so re-imports are idempotent) → enqueue `process-media` per item.
2. **process-media** (per item, concurrency-limited, 3 retries with exponential backoff): download to temp → sha256 → duplicate check within the trip → probe metadata → thumbnail → preview proxy → upload to storage → delete original.
3. **analyze-media** (per item): skip if an analysis for the current `ANALYSIS_VERSION` exists. Budget check. Photo: 1024 px JPEG → vision. Video: scene detection (`select=gt(scene,0.3)`) and adaptive sampling produce hints; the model is called on the proxy with those hints, and returned segments are **validated against the probed duration** (clamped, ordered, min length, overlaps dropped). Results are persisted.
4. **embed**: analysis and segments → embeddings (batch).
5. **strategist** (on demand): build a compact catalog (top segments per category, capped) + trends → ideas → **grounding validation** (unknown IDs dropped; timestamps must fall inside a real segment or the video duration) → explainable score → persist.

Progress is computed from `media_items.status/analysis_status` counts plus `processing_events`, and polled by the UI. Users can leave; workers continue. A "Resume" action re-enqueues anything not finished.

## 8. Phases
| Phase | Scope | Status |
|---|---|---|
| 0 | Discovery, this document | ✅ |
| 1 | Auth, Postgres, trips, Google Photos Picker + upload providers, storage, job infra, media library | ✅ |
| 2 | Image + video + audio analysis, segments, embeddings, semantic search | ✅ |
| 3 | Strategist, grounding validation, scoring, idea workspace, regenerate hook/caption/POV | ✅ |
| 4 | Trends: evergreen dataset, user-verified trends, Instagram Graph hashtag provider, freshness | ✅ (live provider needs Meta credentials) |
| 5 | Dashboard, strategist home, onboarding, empty/error states, tests, docs | ✅ |

## 9. Smallest end-to-end MVP
Sign in → create trip → connect Google Photos → pick media in the Picker → watch ingestion and analysis progress → search "mountain videos" → run the strategist → open an idea, preview each suggested clip at its exact timestamps → save, favorite, or mark as planned.

## 10. External credentials required
| Credential | Needed for | Without it |
|---|---|---|
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (OAuth web client, Photos Picker API enabled, redirect `http://localhost:5000/api/auth/google/callback`) | Google sign-in + Photos Picker | Dev login + direct upload still work |
| `GEMINI_API_KEY` | Real analysis, embeddings, strategist | Mock AI (labeled) + full-text search only |
| `TOKEN_ENCRYPTION_KEY` (32-byte base64) | Encrypting OAuth tokens | Required in production; dev derives one from `SESSION_SECRET` with a warning |
| `INSTAGRAM_GRAPH_ACCESS_TOKEN` + `INSTAGRAM_BUSINESS_ACCOUNT_ID` | Live verified hashtag trends (Instagram Graph API, `ig_hashtag_search` → `top_media`) | Trends page shows evergreen formats + user-verified trends, clearly labeled "no live trend source" |
| `S3_*` (R2/S3) | Cloud object storage | Local disk storage |
