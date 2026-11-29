import mongoose, { Schema, type Document } from 'mongoose';
import type { AspectRatio, CaptionTone, CreationType, VisualStyle } from '../types/domain.js';

export interface ICreationDocument extends Document {
  tripId: mongoose.Types.ObjectId;
  type: CreationType;
  title: string;
  mediaIds: string[];
  aspectRatio?: AspectRatio;
  visualStyle?: VisualStyle;
  outputUrl?: string;
  outputUrls?: string[];
  thumbnailUrl?: string;
  format: string;
  caption?: string;
  hashtags?: string[];
  tone?: CaptionTone;
  config: Record<string, unknown>;
  renderedWith: 'ffmpeg' | 'sharp' | 'ai-text' | 'mock';
  isMock: boolean;
  status: 'ready' | 'processing' | 'failed';
  createdAt: Date;
  updatedAt: Date;
}

const CreationSchema = new Schema<ICreationDocument>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    type: { type: String, enum: ['reel', 'collage', 'carousel', 'caption'], required: true },
    title: { type: String, required: true },
    mediaIds: [{ type: String }],
    aspectRatio: { type: String },
    visualStyle: { type: String },
    outputUrl: { type: String },
    outputUrls: [{ type: String }],
    thumbnailUrl: { type: String },
    format: { type: String, required: true },
    caption: { type: String },
    hashtags: [{ type: String }],
    tone: { type: String },
    config: { type: Schema.Types.Mixed, default: {} },
    renderedWith: { type: String, enum: ['ffmpeg', 'sharp', 'ai-text', 'mock'], required: true },
    isMock: { type: Boolean, required: true },
    status: { type: String, enum: ['ready', 'processing', 'failed'], default: 'ready' },
  },
  { timestamps: true }
);

export const CreationModel = mongoose.model<ICreationDocument>('Creation', CreationSchema);
