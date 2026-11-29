import { execFile, spawn } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import { promisify } from 'util';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { env } from '../config/env.js';

const execFileAsync = promisify(execFile);

export const ffmpegBin = env.FFMPEG_PATH || (ffmpegStatic as unknown as string | null) || 'ffmpeg';
export const ffprobeBin = env.FFPROBE_PATH || ffprobeStatic?.path || 'ffprobe';

export interface ProbeResult {
  durationSec: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  hasAudio: boolean;
  videoCodec: string | null;
  formatName: string | null;
  rotation: number;
  creationTime: string | null;
}

function parseRate(rate?: string): number | null {
  if (!rate) return null;
  const [n, d] = rate.split('/').map(Number);
  if (!n || !d) return null;
  return Math.round((n / d) * 100) / 100;
}

export async function checkFfmpeg(): Promise<{ ffmpeg: boolean; ffprobe: boolean }> {
  const ok = async (bin: string) => {
    try {
      await execFileAsync(bin, ['-version'], { timeout: 5000 });
      return true;
    } catch {
      return false;
    }
  };
  const [a, b] = await Promise.all([ok(ffmpegBin), ok(ffprobeBin)]);
  return { ffmpeg: a, ffprobe: b };
}

export async function probe(filePath: string): Promise<ProbeResult> {
  const { stdout } = await execFileAsync(
    ffprobeBin,
    ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath],
    { timeout: 60_000, maxBuffer: 10 * 1024 * 1024 }
  );
  const data = JSON.parse(stdout) as {
    format?: { duration?: string; format_name?: string; tags?: Record<string, string> };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      avg_frame_rate?: string;
      r_frame_rate?: string;
      tags?: Record<string, string>;
      side_data_list?: Array<{ rotation?: number }>;
    }>;
  };
  const v = data.streams?.find((s) => s.codec_type === 'video');
  const rotation = Math.abs(Number(v?.tags?.rotate ?? v?.side_data_list?.find((s) => s.rotation !== undefined)?.rotation ?? 0));
  const swap = rotation === 90 || rotation === 270;
  const duration = Number(data.format?.duration);
  return {
    durationSec: Number.isFinite(duration) && duration > 0 ? Math.round(duration * 1000) / 1000 : null,
    width: (swap ? v?.height : v?.width) ?? null,
    height: (swap ? v?.width : v?.height) ?? null,
    fps: parseRate(v?.avg_frame_rate) ?? parseRate(v?.r_frame_rate),
    hasAudio: Boolean(data.streams?.some((s) => s.codec_type === 'audio')),
    videoCodec: v?.codec_name ?? null,
    formatName: data.format?.format_name ?? null,
    rotation,
    creationTime: data.format?.tags?.creation_time ?? null,
  };
}

function run(args: string[], timeoutMs = 10 * 60_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegBin, ['-hide_banner', '-nostdin', ...args], { windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', (d: Buffer) => {
      stderr += d.toString();
      if (stderr.length > 4_000_000) stderr = stderr.slice(-2_000_000);
    });
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error('ffmpeg timed out'));
    }, timeoutMs);
    proc.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stderr);
      else reject(new Error(`ffmpeg exited with ${code}: ${stderr.slice(-800)}`));
    });
  });
}

export async function extractFrame(videoPath: string, atSec: number, outPath: string, maxWidth = 720) {
  await run([
    '-ss',
    Math.max(0, atSec).toFixed(3),
    '-i',
    videoPath,
    '-frames:v',
    '1',
    '-vf',
    `scale='min(${maxWidth},iw)':-2`,
    '-q:v',
    '4',
    '-y',
    outPath,
  ]);
}

/** Low-res H.264 preview proxy: used for in-app clip preview and as the AI analysis input. */
export async function transcodePreview(videoPath: string, outPath: string, maxDurationSec: number) {
  await run([
    '-i',
    videoPath,
    '-t',
    String(maxDurationSec),
    '-vf',
    "scale='if(gt(iw,ih),min(1280,iw),-2)':'if(gt(iw,ih),-2,min(1280,ih))',fps='min(30,source_fps)'",
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '28',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '96k',
    '-ac',
    '1',
    '-movflags',
    '+faststart',
    '-y',
    outPath,
  ]);
}

/** Parses `showinfo` output for frame timestamps (pts_time). */
export function parseShowinfoTimes(stderr: string): number[] {
  const times: number[] = [];
  for (const m of stderr.matchAll(/pts_time:\s*([0-9.]+)/g)) {
    const t = Number(m[1]);
    if (Number.isFinite(t)) times.push(Math.round(t * 1000) / 1000);
  }
  return times;
}

export interface MotionProfile {
  /** Timestamps where the scene score exceeded the threshold (hard cuts / big visual changes). */
  sceneChanges: number[];
  /** Per-sample scene score (0..1): a cheap frame-difference motion curve. */
  samples: Array<{ t: number; score: number }>;
}

/** Parses `metadata=print` output: alternating `pts_time:` lines and `lavfi.scene_score=` lines. */
export function parseSceneScores(stderr: string): Array<{ t: number; score: number }> {
  const out: Array<{ t: number; score: number }> = [];
  let current: number | null = null;
  for (const line of stderr.split(/\r?\n/)) {
    const pts = line.match(/pts_time:\s*([0-9.]+)/);
    if (pts) current = Number(pts[1]);
    const score = line.match(/lavfi\.scene_score=([0-9.]+)/);
    if (score && current !== null) {
      out.push({ t: Math.round(current * 1000) / 1000, score: Number(score[1]) });
      current = null;
    }
  }
  return out;
}

/**
 * Single cheap pass over a downscaled, 4 fps stream: scene scores for every sample give both
 * scene-change detection and a motion curve (used to label static vs. moving shots).
 */
export async function analyzeMotion(videoPath: string, threshold = 0.3): Promise<MotionProfile> {
  const stderr = await run(
    [
      '-i',
      videoPath,
      '-an',
      '-vf',
      "fps=4,scale=256:-2,select='gte(scene,0)',metadata=print:key=lavfi.scene_score",
      '-f',
      'null',
      '-',
    ],
    5 * 60_000
  );
  const samples = parseSceneScores(stderr);
  const sceneChanges: number[] = [];
  for (const s of samples) {
    if (s.score > threshold && (!sceneChanges.length || s.t - sceneChanges[sceneChanges.length - 1] > 1)) {
      sceneChanges.push(s.t);
    }
  }
  return { sceneChanges, samples };
}

/** Mean motion score within [start, end). */
export function motionBetween(profile: MotionProfile, start: number, end: number): number | null {
  const window = profile.samples.filter((s) => s.t >= start && s.t < end);
  if (!window.length) return null;
  return window.reduce((a, s) => a + s.score, 0) / window.length;
}

/**
 * Adaptive sampling: one frame at each scene start (offset slightly in), plus gap-filling frames
 * so no stretch longer than `maxGapSec` is unsampled, capped to `maxFrames` (evenly thinned).
 */
export function planSampleTimes(
  durationSec: number,
  sceneChanges: number[],
  opts: { maxGapSec?: number; maxFrames?: number; minSpacingSec?: number } = {}
): number[] {
  const maxGap = opts.maxGapSec ?? 6;
  const maxFrames = opts.maxFrames ?? 24;
  const minSpacing = opts.minSpacingSec ?? 0.75;
  if (!(durationSec > 0)) return [];
  const boundaries = [0, ...sceneChanges.filter((t) => t > 0 && t < durationSec), durationSec].sort((a, b) => a - b);
  const candidates: number[] = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i];
    const end = boundaries[i + 1];
    const len = end - start;
    if (len <= 0) continue;
    const n = Math.max(1, Math.ceil(len / maxGap));
    for (let k = 0; k < n; k++) candidates.push(start + (len * (k + 0.5)) / n);
  }
  const spaced: number[] = [];
  for (const t of candidates.sort((a, b) => a - b)) {
    if (!spaced.length || t - spaced[spaced.length - 1] >= minSpacing) spaced.push(Math.round(t * 100) / 100);
  }
  if (spaced.length <= maxFrames) return spaced;
  const step = spaced.length / maxFrames;
  return Array.from({ length: maxFrames }, (_, i) => spaced[Math.floor(i * step)]);
}

export async function makeTempDir(base: string, name: string): Promise<string> {
  const dir = path.join(base, name);
  await fs.mkdir(dir, { recursive: true });
  return dir;
}
