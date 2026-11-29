import fs from 'fs/promises';
import type { Request, Response } from 'express';
import { getRepository } from '../config/database.js';
import { imageProcessingService } from '../services/imageProcessingService.js';
import { AppError } from '../utils/AppError.js';
import { fromPublicUploadUrl, sanitizeFilename } from '../utils/fileHelpers.js';

export const exportController = {
  async download(req: Request, res: Response): Promise<void> {
    const repo = getRepository();
    const creation = await repo.getCreationById(String(req.params.creationId));
    if (!creation) {
      throw new AppError('Creation not found', 404, 'CREATION_NOT_FOUND');
    }

    const safeTitle = sanitizeFilename(creation.title || 'triptale-export').toLowerCase();

    if (creation.type === 'caption') {
      const content = [
        creation.caption || '',
        '',
        (creation.hashtags || []).join(' '),
      ].join('\n');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.txt"`);
      res.send(content);
      return;
    }

    const slideIndex = req.query.slide ? Number(req.query.slide) : 0;
    const targetUrl =
      creation.type === 'carousel' && creation.outputUrls && creation.outputUrls[slideIndex]
        ? creation.outputUrls[slideIndex]
        : creation.outputUrl;

    if (!targetUrl) {
      throw new AppError('No rendered asset available for this creation.', 404, 'ASSET_MISSING');
    }

    const filePath = fromPublicUploadUrl(targetUrl);

    if (creation.type === 'reel') {
      const buffer = await fs.readFile(filePath);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.mp4"`);
      res.send(buffer);
      return;
    }

    const requestedFormat = req.query.format;
    const format =
      requestedFormat === 'png' || requestedFormat === 'webp' || requestedFormat === 'jpg'
        ? requestedFormat
        : 'jpg';

    const converted = await imageProcessingService.convertToExportFormat(filePath, format);
    res.setHeader('Content-Type', converted.mimeType);
    const suffix = creation.type === 'carousel' ? `-slide-${slideIndex + 1}` : '';
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}${suffix}.${converted.ext}"`);
    res.send(converted.buffer);
  },
};
