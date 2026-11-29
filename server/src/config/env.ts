import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load from server/.env or workspace root .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/triptale',
  dbFallback: process.env.DB_FALLBACK !== 'false',
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  ffmpegPath: process.env.FFMPEG_PATH?.trim() || '',
  ffprobePath: process.env.FFPROBE_PATH?.trim() || '',
  maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB || 50),
  maxFilesPerUpload: Number(process.env.MAX_FILES_PER_UPLOAD || 20),
  uploadsRoot: path.resolve(__dirname, '../../uploads'),
  dataRoot: path.resolve(__dirname, '../../data'),
};
