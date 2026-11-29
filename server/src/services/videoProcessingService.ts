import { execFile } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import { promisify } from 'util';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import type { AspectRatio, MediaKind, ReelTextOverlay, VisualStyle } from '../types/domain.js';
import { UPLOAD_SUBDIRS, safeRemoveFile, toPublicUploadUrl } from '../utils/fileHelpers.js';

const execFileAsync = promisify(execFile);

function resolveFfmpegBin(): string | null {
  if (env.ffmpegPath) return env.ffmpegPath;
  const bin = ffmpegStatic as unknown as string | null;
  if (typeof bin === 'string' && bin.length > 0) return bin;
  return null;
}

function resolveFfprobeBin(): string | null {
  if (env.ffprobePath) return env.ffprobePath;
  if (ffprobeStatic && typeof ffprobeStatic.path === 'string') return ffprobeStatic.path;
  return null;
}

const resolvedFfmpeg = resolveFfmpegBin();
const resolvedFfprobe = resolveFfprobeBin();

if (resolvedFfmpeg) {
  ffmpeg.setFfmpegPath(resolvedFfmpeg);
}
if (resolvedFfprobe) {
  ffmpeg.setFfprobePath(resolvedFfprobe);
}

export interface ReelClipInput {
  filePath: string;
  kind: MediaKind;
  durationSec: number;
}

export interface RenderReelOptions {
  clips: ReelClipInput[];
  aspectRatio: AspectRatio;
  visualStyle: VisualStyle;
  textOverlays: ReelTextOverlay[];
  transitionStyle: 'fade' | 'cut';
}

function getTargetSize(aspectRatio: AspectRatio): { width: number; height: number } {
  switch (aspectRatio) {
    case '9:16':
      return { width: 720, height: 1280 };
    case '4:5':
      return { width: 720, height: 900 };
    case '1:1':
      return { width: 720, height: 720 };
    case '16:9':
      return { width: 1280, height: 720 };
  }
}

function getStyleFilter(style: VisualStyle): string {
  switch (style) {
    case 'warm-film':
      return 'eq=contrast=1.05:saturation=0.92,colorbalance=rs=0.06:gs=0.02:bs=-0.05';
    case 'crisp-editorial':
      return 'eq=contrast=1.10:saturation=1.06:brightness=0.02';
    case 'golden-hour':
      return 'eq=saturation=1.16:brightness=0.03,colorbalance=rs=0.10:gs=0.03:bs=-0.08';
    case 'minimal-mono':
      return 'hue=s=0.1,eq=contrast=1.08';
    case 'original':
    default:
      return 'null';
  }
}

async function createTextOverlayPng(
  width: number,
  height: number,
  overlay: ReelTextOverlay
): Promise<string> {
  const escaped = overlay.text
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .slice(0, 64);

  const yPos =
    overlay.position === 'top'
      ? Math.round(height * 0.16)
      : overlay.position === 'center'
        ? Math.round(height * 0.5)
        : Math.round(height * 0.82);

  const boxWidth = Math.min(width - 64, Math.max(240, escaped.length * 22 + 56));
  const boxX = Math.round((width - boxWidth) / 2);
  const boxY = yPos - 36;

  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect x="${boxX}" y="${boxY}" width="${boxWidth}" height="62" rx="18" fill="rgba(28,25,23,0.58)" />
      <text x="${Math.round(width / 2)}" y="${yPos + 4}" text-anchor="middle"
            font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="600" fill="#FAF8F5">
        ${escaped}
      </text>
    </svg>
  `;

  const overlayPath = path.join(UPLOAD_SUBDIRS.temp, `overlay-${uuidv4()}.png`);
  await sharp(Buffer.from(svg)).png().toFile(overlayPath);
  return overlayPath;
}

export class VideoProcessingService {
  async checkAvailability(): Promise<{ ffmpegAvailable: boolean; ffprobeAvailable: boolean }> {
    let ffmpegOk = false;
    let ffprobeOk = false;

    try {
      await execFileAsync(resolvedFfmpeg || 'ffmpeg', ['-version'], { timeout: 3000 });
      ffmpegOk = true;
    } catch {
      ffmpegOk = false;
    }

    try {
      await execFileAsync(resolvedFfprobe || 'ffprobe', ['-version'], { timeout: 3000 });
      ffprobeOk = true;
    } catch {
      ffprobeOk = false;
    }

    return { ffmpegAvailable: ffmpegOk, ffprobeAvailable: ffprobeOk };
  }

  async extractMetadataAndThumbnail(
    videoPath: string,
    originalName: string
  ): Promise<{ width?: number; height?: number; durationSec?: number; thumbnailUrl: string }> {
    const thumbFilename = `${uuidv4()}-vthumb.jpg`;
    const thumbPath = path.join(UPLOAD_SUBDIRS.thumbnails, thumbFilename);

    let width: number | undefined;
    let height: number | undefined;
    let durationSec: number | undefined;

    try {
      const probeData = await new Promise<ffmpeg.FfprobeData>((resolve, reject) => {
        ffmpeg.ffprobe(videoPath, (err, data) => {
          if (err) reject(err);
          else resolve(data);
        });
      });
      const vStream = probeData.streams.find((s) => s.codec_type === 'video');
      width = vStream?.width;
      height = vStream?.height;
      durationSec = probeData.format?.duration ? Math.round(probeData.format.duration * 10) / 10 : undefined;
    } catch {
      // Fallback if ffprobe unavailable
    }

    try {
      await new Promise<void>((resolve, reject) => {
        ffmpeg(videoPath)
          .screenshots({
            count: 1,
            timemarks: ['0.5'],
            folder: UPLOAD_SUBDIRS.thumbnails,
            filename: thumbFilename,
            size: '720x?',
          })
          .on('end', () => resolve())
          .on('error', (err) => reject(err));
      });
      return { width, height, durationSec, thumbnailUrl: toPublicUploadUrl(thumbPath) };
    } catch {
      // Generate clean placeholder poster thumbnail using Sharp when ffmpeg screenshot fails
      const safeLabel = originalName.slice(0, 28).replace(/[<>'&]/g, '');
      const svg = `
        <svg width="720" height="480" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#EDE9FE" />
              <stop offset="100%" stop-color="#FFEDD5" />
            </linearGradient>
          </defs>
          <rect width="720" height="480" fill="url(#bg)" />
          <circle cx="360" cy="215" r="42" fill="#1C1917" fill-opacity="0.85" />
          <polygon points="348,195 348,235 382,215" fill="#FAF8F5" />
          <text x="360" y="295" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" fill="#1C1917">${safeLabel}</text>
        </svg>
      `;
      await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toFile(thumbPath);
      return { width, height, durationSec, thumbnailUrl: toPublicUploadUrl(thumbPath) };
    }
  }

  async renderReel(options: RenderReelOptions): Promise<{
    outputUrl?: string;
    renderedWith: 'ffmpeg' | 'mock';
    isMock: boolean;
  }> {
    const { ffmpegAvailable } = await this.checkAvailability();
    if (!ffmpegAvailable || options.clips.length === 0) {
      return { renderedWith: 'mock', isMock: true };
    }

    const { width, height } = getTargetSize(options.aspectRatio);
    const styleFilter = getStyleFilter(options.visualStyle);
    const tempClipPaths: string[] = [];
    const tempOverlayPaths: string[] = [];
    const concatListPath = path.join(UPLOAD_SUBDIRS.temp, `concat-${uuidv4()}.txt`);
    const outFilename = `reel-${uuidv4()}.mp4`;
    const outputPath = path.join(UPLOAD_SUBDIRS.exports, outFilename);

    try {
      // Normalize every clip (video or image) into uniform H.264 segment
      for (let i = 0; i < options.clips.length; i++) {
        const clip = options.clips[i];
        const segPath = path.join(UPLOAD_SUBDIRS.temp, `seg-${uuidv4()}.mp4`);
        tempClipPaths.push(segPath);
        const dur = Math.max(1.5, Math.min(12, clip.durationSec || 3));

        const scaleCrop = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=30`;
        const fadeOutStart = Math.max(0.2, dur - 0.35);
        const fadeFilter =
          options.transitionStyle === 'fade'
            ? `,fade=t=in:st=0:d=0.3,fade=t=out:st=${fadeOutStart.toFixed(2)}:d=0.3`
            : '';
        const vf =
          styleFilter === 'null' ? `${scaleCrop}${fadeFilter}` : `${scaleCrop},${styleFilter}${fadeFilter}`;

        await new Promise<void>((resolve, reject) => {
          const cmd = ffmpeg(clip.filePath);
          if (clip.kind === 'image') {
            cmd.inputOptions(['-loop 1', `-t ${dur}`]);
          } else {
            cmd.inputOptions([`-t ${dur}`]);
          }
          cmd
            .videoFilters(vf)
            .outputOptions(['-an', '-c:v libx264', '-pix_fmt yuv420p', '-preset veryfast', '-movflags +faststart'])
            .output(segPath)
            .on('end', () => resolve())
            .on('error', (err) => reject(err))
            .run();
        });
      }

      const listBody = tempClipPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n');
      await fs.writeFile(concatListPath, listBody, 'utf-8');

      const activeOverlays = options.textOverlays.filter((o) => o.text.trim().length > 0);
      for (const overlay of activeOverlays) {
        const pngPath = await createTextOverlayPng(width, height, overlay);
        tempOverlayPaths.push(pngPath);
      }

      await new Promise<void>((resolve, reject) => {
        const cmd = ffmpeg()
          .input(concatListPath)
          .inputOptions(['-f concat', '-safe 0']);

        if (activeOverlays.length > 0) {
          for (const overlayPath of tempOverlayPaths) {
            cmd.input(overlayPath);
          }

          const filterSteps: string[] = [];
          let currentLabel = '[0:v]';
          activeOverlays.forEach((ov, idx) => {
            const outLabel = idx === activeOverlays.length - 1 ? '[vout]' : `[v${idx}]`;
            filterSteps.push(
              `${currentLabel}[${idx + 1}:v]overlay=0:0:enable='between(t,${ov.startSec},${ov.endSec})'${outLabel}`
            );
            currentLabel = outLabel;
          });

          cmd
            .complexFilter(filterSteps.join(';'))
            .outputOptions(['-map [vout]', '-c:v libx264', '-pix_fmt yuv420p', '-preset veryfast', '-movflags +faststart']);
        } else {
          cmd.outputOptions(['-c copy', '-movflags +faststart']);
        }

        cmd
          .output(outputPath)
          .on('end', () => resolve())
          .on('error', (err) => reject(err))
          .run();
      });

      return {
        outputUrl: toPublicUploadUrl(outputPath),
        renderedWith: 'ffmpeg',
        isMock: false,
      };
    } catch (err) {
      console.warn('[FFmpeg] Reel render failed, falling back to mock preview:', err);
      await safeRemoveFile(outputPath);
      return { renderedWith: 'mock', isMock: true };
    } finally {
      await safeRemoveFile(concatListPath);
      await Promise.all([...tempClipPaths, ...tempOverlayPaths].map((p) => safeRemoveFile(p)));
    }
  }
}

export const videoProcessingService = new VideoProcessingService();
