import mongoose, { Schema, type Document } from 'mongoose';
import type { MediaAnalysis, MediaCategory, MediaKind } from '../types/domain.js';

export interface IMediaItemDocument extends Document {
  tripId: mongoose.Types.ObjectId;
  kind: MediaKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  thumbnailUrl: string;
  width?: number;
  height?: number;
  durationSec?: number;
  category: MediaCategory;
  analysis?: MediaAnalysis;
  createdAt: Date;
  updatedAt: Date;
}

const MediaAnalysisSchema = new Schema<MediaAnalysis>(
  {
    sceneSummary: { type: String, required: true },
    detectedMoment: { type: String, required: true },
    category: { type: String, required: true },
    tags: [{ type: String }],
    mood: { type: String, required: true },
    highlightScore: { type: Number, required: true },
    suggestedCaption: { type: String, required: true },
    provider: { type: String, required: true },
    isMock: { type: Boolean, required: true },
    analyzedAt: { type: String, required: true },
  },
  { _id: false }
);

const MediaItemSchema = new Schema<IMediaItemDocument>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    kind: { type: String, enum: ['image', 'video'], required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    url: { type: String, required: true },
    thumbnailUrl: { type: String, required: true },
    width: { type: Number },
    height: { type: Number },
    durationSec: { type: Number },
    category: { type: String, default: 'general' },
    analysis: { type: MediaAnalysisSchema },
  },
  { timestamps: true }
);

export const MediaItemModel = mongoose.model<IMediaItemDocument>('MediaItem', MediaItemSchema);
