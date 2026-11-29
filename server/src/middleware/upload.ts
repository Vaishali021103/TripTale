import path from 'path';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { UPLOAD_SUBDIRS, sanitizeFilename } from '../utils/fileHelpers.js';

export const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
export const ALLOWED_VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_SUBDIRS.media);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const base = sanitizeFilename(path.basename(file.originalname, ext)).slice(0, 40);
    cb(null, `${uuidv4()}-${base}${ext}`);
  },
});

export const mediaUploadMiddleware = multer({
  storage,
  limits: {
    fileSize: env.maxFileSizeMb * 1024 * 1024,
    files: env.maxFilesPerUpload,
  },
  fileFilter: (_req, file, cb) => {
    const mime = file.mimetype.toLowerCase();
    if (ALLOWED_IMAGE_MIME_TYPES.has(mime) || ALLOWED_VIDEO_MIME_TYPES.has(mime)) {
      cb(null, true);
    } else {
      cb(
        new AppError(
          `Unsupported file format "${file.mimetype}". Allowed: JPG, PNG, WEBP, MP4, MOV, WEBM.`,
          400,
          'UNSUPPORTED_MEDIA_TYPE'
        )
      );
    }
  },
});
