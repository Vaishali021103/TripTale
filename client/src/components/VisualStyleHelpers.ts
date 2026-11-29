import type { AspectRatio, ImageAdjustments, VisualStyle } from '../types';

export const VISUAL_STYLES: Array<{
  id: VisualStyle;
  label: string;
  description: string;
}> = [
  { id: 'warm-film', label: 'Warm Film', description: 'Soft contrast & analog warmth' },
  { id: 'crisp-editorial', label: 'Crisp Editorial', description: 'Clean clarity & balanced tones' },
  { id: 'golden-hour', label: 'Golden Hour', description: 'Sun-kissed amber glow' },
  { id: 'minimal-mono', label: 'Minimal Mono', description: 'Timeless muted monochrome' },
  { id: 'original', label: 'Original', description: 'Natural unedited color' },
];

export const DEFAULT_ADJUSTMENTS: ImageAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
};

export function buildCssFilter(style: VisualStyle, adj: ImageAdjustments = DEFAULT_ADJUSTMENTS): string {
  const brightness = 1 + (adj.brightness || 0) / 100;
  const contrast = 1 + (adj.contrast || 0) / 100;
  const saturation = 1 + (adj.saturation || 0) / 100;
  const warmthSepia = Math.max(0, (adj.warmth || 0) / 150);

  const base = `brightness(${brightness.toFixed(2)}) contrast(${contrast.toFixed(2)}) saturate(${saturation.toFixed(2)})`;

  switch (style) {
    case 'warm-film':
      return `${base} sepia(${Math.max(0.14, warmthSepia).toFixed(2)}) contrast(1.04)`;
    case 'crisp-editorial':
      return `${base} contrast(1.08) saturate(1.06)`;
    case 'golden-hour':
      return `${base} sepia(${Math.max(0.22, warmthSepia).toFixed(2)}) saturate(1.16)`;
    case 'minimal-mono':
      return `${base} grayscale(0.92) contrast(1.08)`;
    case 'original':
    default:
      return warmthSepia > 0 ? `${base} sepia(${warmthSepia.toFixed(2)})` : base;
  }
}

export function getAspectClass(ratio: AspectRatio): string {
  switch (ratio) {
    case '9:16':
      return 'aspect-[9/16]';
    case '4:5':
      return 'aspect-[4/5]';
    case '1:1':
      return 'aspect-square';
    case '16:9':
      return 'aspect-video';
  }
}
