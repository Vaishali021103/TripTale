# TripTale — AI-Powered Travel Content Creator

TripTale is a personal AI travel editor that helps travelers turn raw trip photos and videos into social-media-ready reels, editorial photo collages, carousels, and grounded captions.

## Features Implemented (MVP)

- **Landing Page (`/`)**: Editorial hero, raw-to-curated transformation visual, 3-step workflow, feature highlights, and showcase examples.
- **Dashboard (`/dashboard`)**: Summary counts (photos, videos, trips, creations), recent trips, recent creations, and quick actions.
- **Create Trip (`/trips/new`)**: Trip metadata form + drag-and-drop multi-file uploader (`JPG, PNG, WEBP, MP4, MOV, WEBM` up to `50MB`), live file previews, individual file removal, and real upload progress.
- **Trip Workspace (`/trips/:tripId`)**: Filterable media gallery, full lightbox preview modal, inline media upload/removal, AI scene analysis & moment detection, and quick caption generator.
- **AI Content Studio (`/trips/:tripId/studio` & `/studio`)**:
  - **Reel Creator**: Select & reorder clips, adjust durations, add timed text overlays, pick aspect ratios (`9:16`, `4:5`, `1:1`, `16:9`), apply visual styles, run AI Reel Planning, preview live sequence playback, and render `.mp4` reels with **FFmpeg**.
  - **Photo Studio**: Build multi-photo collages (`2-split`, `3-editorial`, `4-grid`, `polaroid-strip`) or multi-slide carousels with live brightness, contrast, saturation, and warmth adjustments rendered on the backend via **Sharp**.
  - **Caption Studio**: Grounded captions in 5 tones (`aesthetic`, `funny`, `emotional`, `minimal`, `storytelling`) with hashtags, editing, clipboard copy, and export saving.
- **Export Center (`/trips/:tripId/export` & `/export`)**: Preview creations, select image export format (`JPG`, `PNG`, `WEBP`), download `.mp4` reels / images / `.txt` captions, and copy captions (manual posting only in MVP).

## Tech Stack

- **Frontend**: React, TypeScript, Vite, Tailwind CSS, Lucide React
- **Backend**: Node.js, Express.js, TypeScript, Multer, Zod
- **Database**: MongoDB with Mongoose (includes an automatic `LocalFileDataRepository` JSON fallback at `server/data/db.json` when local MongoDB is unavailable and `DB_FALLBACK=true`)
- **AI**: Modular `IAIProvider` abstraction with `GeminiAIProvider` (`@google/genai`) and isolated `MockAIProvider`
- **Media Processing**: Sharp (images, thumbnails, collages, carousels, format conversion) & FFmpeg (`fluent-ffmpeg` + `ffmpeg-static` / `ffprobe-static`)

## Environment Variables

Copy `.env.example` to `.env` in the repository root:

```bash
cp .env.example .env
```

| Variable | Description | Default |
| --- | --- | --- |
| `PORT` | Backend API port | `5000` |
| `CLIENT_URL` | Allowed CORS origin for Vite frontend | `http://localhost:5173` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/triptale` |
| `DB_FALLBACK` | Fall back to `server/data/db.json` if MongoDB is unreachable | `true` |
| `GEMINI_API_KEY` | Google Gemini API key (backend-only; empty uses `MockAIProvider`) | `""` |
| `GEMINI_MODEL` | Gemini model ID | `gemini-2.5-flash` |
| `FFMPEG_PATH` | Optional custom FFmpeg binary path | uses `ffmpeg-static` |
| `FFPROBE_PATH` | Optional custom FFprobe binary path | uses `ffprobe-static` |
| `MAX_FILE_SIZE_MB` | Maximum upload size per file | `50` |
| `MAX_FILES_PER_UPLOAD` | Maximum files per upload batch | `20` |

## Commands

Install dependencies from the repository root:

```bash
npm install
```

Run both backend and frontend together in development:

```bash
npm run dev
```

Or run them separately:

```bash
# Backend (http://localhost:5000)
npm run dev:server

# Frontend (http://localhost:5173)
npm run dev:client
```

Typecheck and production build:

```bash
npm run typecheck
npm run build
```

## Notes on Mocked vs. Live Capabilities

- **AI Services**: When `GEMINI_API_KEY` is omitted, `MockAIProvider` runs using uploaded file metadata and trip context (without fabricating unseen people or events) and labels outputs with a `Mock AI (Local)` badge. Adding `GEMINI_API_KEY` switches automatically to `GeminiAIProvider` with real image/keyframe inspection.
- **Database**: Connects to MongoDB via Mongoose first; if no local MongoDB server is running and `DB_FALLBACK=true`, persists safely to `server/data/db.json` and reports `Local Store` in the UI health indicator.
- **Video Rendering**: Uses bundled `ffmpeg-static` to render `.mp4` reels with text overlays and color filters; if FFmpeg is unavailable in a restricted environment, falls back cleanly and marks the creation as mock output.
