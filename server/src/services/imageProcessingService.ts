import path from 'path';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';
import type { AspectRatio, ImageAdjustments, VisualStyle } from '../types/domain.js';
import { UPLOAD_SUBDIRS, toPublicUploadUrl } from '../utils/fileHelpers.js';

export interface CollageOptions {
  imagePaths: string[];
  layout: '2-split' | '3-editorial' | '4-grid' | 'polaroid-strip';
  aspectRatio: AspectRatio;
  adjustments: ImageAdjustments;
  visualStyle: VisualStyle;
  title?: string;
}

export interface CarouselOptions {
  slides: Array<{
    imagePath: string;
    caption?: string;
  }>;
  aspectRatio: AspectRatio;
  adjustments: ImageAdjustments;
  visualStyle: VisualStyle;
}

function getDimensionsForAspect(aspectRatio: AspectRatio): { width: number; height: number } {
  switch (aspectRatio) {
    case '9:16':
      return { width: 1080, height: 1920 };
    case '4:5':
      return { width: 1080, height: 1350 };
    case '1:1':
      return { width: 1080, height: 1080 };
    case '16:9':
      return { width: 1920, height: 1080 };
  }
}

function applyAdjustmentsAndStyle(
  pipeline: sharp.Sharp,
  adjustments: ImageAdjustments,
  style: VisualStyle
): sharp.Sharp {
  const brightness = Math.max(0.5, Math.min(1.5, 1 + (adjustments.brightness || 0) / 100));
  const saturationBase = 1 + (adjustments.saturation || 0) / 100;

  let saturation = saturationBase;
  if (style === 'minimal-mono') {
    saturation = 0.08;
  } else if (style === 'warm-film') {
    saturation = saturationBase * 0.92;
  } else if (style === 'golden-hour') {
    saturation = saturationBase * 1.15;
  } else if (style === 'crisp-editorial') {
    saturation = saturationBase * 1.05;
  }

  let next = pipeline.modulate({
    brightness,
    saturation: Math.max(0, Math.min(2, saturation)),
  });

  const contrastFactor = 1 + (adjustments.contrast || 0) / 120;
  if (Math.abs(contrastFactor - 1) > 0.02 || style === 'crisp-editorial') {
    const slope = style === 'crisp-editorial' ? contrastFactor * 1.08 : contrastFactor;
    const intercept = 128 * (1 - slope);
    next = next.linear(slope, intercept);
  }

  const warmth = adjustments.warmth || 0;
  if (warmth > 5 || style === 'warm-film' || style === 'golden-hour') {
    const tintStrength = style === 'golden-hour' ? 18 : style === 'warm-film' ? 10 : Math.min(25, warmth / 2);
    next = next.recomb([
      [1 + tintStrength * 0.004, 0, 0],
      [0, 1 + tintStrength * 0.001, 0],
      [0, 0, Math.max(0.82, 1 - tintStrength * 0.004)],
    ]);
  }

  return next;
}

function buildCaptionSvg(width: number, height: number, text: string): Buffer {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .slice(0, 72);
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="rgba(28,25,23,0)" />
          <stop offset="100%" stop-color="rgba(28,25,23,0.68)" />
        </linearGradient>
      </defs>
      <rect x="0" y="${Math.round(height * 0.72)}" width="${width}" height="${Math.round(height * 0.28)}" fill="url(#fade)" />
      <text x="${Math.round(width / 2)}" y="${height - 54}" text-anchor="middle"
            font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="600" fill="#FAF8F5">
        ${escaped}
      </text>
    </svg>
  `;
  return Buffer.from(svg);
}

export class ImageProcessingService {
  async extractMetadataAndThumbnail(sourcePath: string): Promise<{
    width: number;
    height: number;
    thumbnailUrl: string;
  }> {
    const image = sharp(sourcePath).rotate();
    const meta = await image.metadata();
    const thumbFilename = `${uuidv4()}-thumb.jpg`;
    const thumbPath = path.join(UPLOAD_SUBDIRS.thumbnails, thumbFilename);

    await sharp(sourcePath)
      .rotate()
      .resize(720, 720, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 84 })
      .toFile(thumbPath);

    return {
      width: meta.width || 1080,
      height: meta.height || 1080,
      thumbnailUrl: toPublicUploadUrl(thumbPath),
    };
  }

  async renderCollage(options: CollageOptions): Promise<{ outputUrl: string; thumbnailUrl: string }> {
    const { width, height } = getDimensionsForAspect(options.aspectRatio);
    const pad = 28;
    const gap = 18;
    const innerW = width - pad * 2;
    const innerH = height - pad * 2;
    const images = options.imagePaths;

    const composites: sharp.OverlayOptions[] = [];

    if (options.layout === '2-split' || images.length <= 2) {
      const slotH = Math.floor((innerH - gap) / 2);
      const count = Math.min(2, images.length);
      for (let i = 0; i < count; i++) {
        const buf = await applyAdjustmentsAndStyle(
          sharp(images[i]).rotate().resize(innerW, count === 1 ? innerH : slotH, { fit: 'cover' }),
          options.adjustments,
          options.visualStyle
        )
          .jpeg({ quality: 92 })
          .toBuffer();
        composites.push({ input: buf, left: pad, top: pad + i * (slotH + gap) });
      }
    } else if (options.layout === '3-editorial' && images.length >= 3) {
      const topH = Math.floor(innerH * 0.56);
      const bottomH = innerH - topH - gap;
      const halfW = Math.floor((innerW - gap) / 2);

      const topBuf = await applyAdjustmentsAndStyle(
        sharp(images[0]).rotate().resize(innerW, topH, { fit: 'cover' }),
        options.adjustments,
        options.visualStyle
      )
        .jpeg({ quality: 92 })
        .toBuffer();
      composites.push({ input: topBuf, left: pad, top: pad });

      for (let i = 0; i < 2; i++) {
        const buf = await applyAdjustmentsAndStyle(
          sharp(images[i + 1]).rotate().resize(halfW, bottomH, { fit: 'cover' }),
          options.adjustments,
          options.visualStyle
        )
          .jpeg({ quality: 92 })
          .toBuffer();
        composites.push({ input: buf, left: pad + i * (halfW + gap), top: pad + topH + gap });
      }
    } else if (options.layout === 'polaroid-strip') {
      const count = Math.min(3, images.length);
      const slotH = Math.floor((innerH - gap * (count - 1) - 60) / count);
      for (let i = 0; i < count; i++) {
        const buf = await applyAdjustmentsAndStyle(
          sharp(images[i]).rotate().resize(innerW - 40, slotH, { fit: 'cover' }),
          options.adjustments,
          options.visualStyle
        )
          .jpeg({ quality: 92 })
          .toBuffer();
        composites.push({ input: buf, left: pad + 20, top: pad + 16 + i * (slotH + gap) });
      }
    } else {
      // 4-grid
      const halfW = Math.floor((innerW - gap) / 2);
      const halfH = Math.floor((innerH - gap) / 2);
      const count = Math.min(4, images.length);
      for (let i = 0; i < count; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const buf = await applyAdjustmentsAndStyle(
          sharp(images[i]).rotate().resize(halfW, halfH, { fit: 'cover' }),
          options.adjustments,
          options.visualStyle
        )
          .jpeg({ quality: 92 })
          .toBuffer();
        composites.push({
          input: buf,
          left: pad + col * (halfW + gap),
          top: pad + row * (halfH + gap),
        });
      }
    }

    const filename = `collage-${uuidv4()}.jpg`;
    const outputPath = path.join(UPLOAD_SUBDIRS.exports, filename);

    await sharp({
      create: {
        width,
        height,
        channels: 3,
        background: { r: 250, g: 248, b: 245 },
      },
    })
      .composite(composites)
      .jpeg({ quality: 93 })
      .toFile(outputPath);

    const thumbPath = path.join(UPLOAD_SUBDIRS.thumbnails, `thumb-${filename}`);
    await sharp(outputPath).resize(640, 640, { fit: 'inside' }).jpeg({ quality: 84 }).toFile(thumbPath);

    return {
      outputUrl: toPublicUploadUrl(outputPath),
      thumbnailUrl: toPublicUploadUrl(thumbPath),
    };
  }

  async renderCarouselSlides(options: CarouselOptions): Promise<{
    outputUrls: string[];
    thumbnailUrl: string;
  }> {
    const { width, height } = getDimensionsForAspect(options.aspectRatio);
    const outputUrls: string[] = [];

    for (const slide of options.slides) {
      const filename = `carousel-${uuidv4()}.jpg`;
      const outputPath = path.join(UPLOAD_SUBDIRS.exports, filename);

      let pipeline = applyAdjustmentsAndStyle(
        sharp(slide.imagePath).rotate().resize(width, height, { fit: 'cover' }),
        options.adjustments,
        options.visualStyle
      );

      if (slide.caption?.trim()) {
        const svgOverlay = buildCaptionSvg(width, height, slide.caption.trim());
        const baseBuf = await pipeline.jpeg({ quality: 92 }).toBuffer();
        pipeline = sharp(baseBuf).composite([{ input: svgOverlay, left: 0, top: 0 }]);
      }

      await pipeline.jpeg({ quality: 93 }).toFile(outputPath);
      outputUrls.push(toPublicUploadUrl(outputPath));
    }

    return {
      outputUrls,
      thumbnailUrl: outputUrls[0] || '',
    };
  }

  async convertToExportFormat(
    sourcePath: string,
    format: 'jpg' | 'png' | 'webp'
  ): Promise<{ buffer: Buffer; mimeType: string; ext: string }> {
    const pipeline = sharp(sourcePath);
    if (format === 'png') {
      return { buffer: await pipeline.png().toBuffer(), mimeType: 'image/png', ext: 'png' };
    }
    if (format === 'webp') {
      return { buffer: await pipeline.webp({ quality: 92 }).toBuffer(), mimeType: 'image/webp', ext: 'webp' };
    }
    return { buffer: await pipeline.jpeg({ quality: 94 }).toBuffer(), mimeType: 'image/jpeg', ext: 'jpg' };
  }
}

export const imageProcessingService = new ImageProcessingService();
