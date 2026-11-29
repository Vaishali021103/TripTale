import { Router, type NextFunction, type Request, type Response } from 'express';
import { getAIProvider } from '../ai/aiRegistry.js';
import { getRepository } from '../config/database.js';
import { env } from '../config/env.js';
import { aiController } from '../controllers/aiController.js';
import { creationController } from '../controllers/creationController.js';
import { exportController } from '../controllers/exportController.js';
import { mediaController } from '../controllers/mediaController.js';
import { tripController } from '../controllers/tripController.js';
import { mediaUploadMiddleware } from '../middleware/upload.js';
import { videoProcessingService } from '../services/videoProcessingService.js';

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export const apiRouter = Router();

apiRouter.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const repo = getRepository();
    const aiProvider = getAIProvider();
    const mediaStatus = await videoProcessingService.checkAvailability();

    res.json({
      status: 'ok',
      database: repo.mode,
      ai: {
        provider: aiProvider.name,
        isMock: aiProvider.isMock,
      },
      mediaProcessing: {
        sharp: true,
        ffmpeg: mediaStatus.ffmpegAvailable,
        ffprobe: mediaStatus.ffprobeAvailable,
      },
      uploadLimits: {
        maxFileSizeMb: env.maxFileSizeMb,
        maxFilesPerUpload: env.maxFilesPerUpload,
      },
    });
  })
);

// Trips
apiRouter.get('/trips', asyncHandler(tripController.list));
apiRouter.post('/trips', asyncHandler(tripController.create));
apiRouter.get('/trips/:tripId', asyncHandler(tripController.getOne));
apiRouter.patch('/trips/:tripId', asyncHandler(tripController.update));
apiRouter.delete('/trips/:tripId', asyncHandler(tripController.remove));

// Media
apiRouter.get('/trips/:tripId/media', asyncHandler(mediaController.listByTrip));
apiRouter.post(
  '/trips/:tripId/media',
  mediaUploadMiddleware.array('files', env.maxFilesPerUpload),
  asyncHandler(mediaController.upload)
);
apiRouter.delete('/trips/:tripId/media/:mediaId', asyncHandler(mediaController.remove));

// AI Analysis & Planning
apiRouter.post('/trips/:tripId/analyze', asyncHandler(mediaController.analyzeTrip));
apiRouter.post('/media/:mediaId/analyze', asyncHandler(mediaController.analyzeItem));
apiRouter.post('/ai/captions', asyncHandler(aiController.generateCaptions));
apiRouter.post('/ai/reel-plan', asyncHandler(aiController.generateReelPlan));

// Studio Creations
apiRouter.get('/creations', asyncHandler(creationController.list));
apiRouter.post('/creations/reel', asyncHandler(creationController.createReel));
apiRouter.post('/creations/photo', asyncHandler(creationController.createPhoto));
apiRouter.post('/creations/caption', asyncHandler(creationController.saveCaption));
apiRouter.delete('/creations/:creationId', asyncHandler(creationController.remove));

// Exports
apiRouter.get('/exports/:creationId/download', asyncHandler(exportController.download));
