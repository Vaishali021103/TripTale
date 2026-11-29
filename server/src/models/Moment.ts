import mongoose, { Schema, type Document } from 'mongoose';
import type { MediaCategory } from '../types/domain.js';

export interface IMomentDocument extends Document {
  tripId: mongoose.Types.ObjectId;
  title: string;
  category: MediaCategory;
  description: string;
  mediaIds: string[];
  suggestedCaption: string;
  confidence: number;
  provider: string;
  isMock: boolean;
  createdAt: Date;
}

const MomentSchema = new Schema<IMomentDocument>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    title: { type: String, required: true },
    category: { type: String, required: true },
    description: { type: String, required: true },
    mediaIds: [{ type: String }],
    suggestedCaption: { type: String, required: true },
    confidence: { type: Number, default: 0.8 },
    provider: { type: String, required: true },
    isMock: { type: Boolean, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const MomentModel = mongoose.model<IMomentDocument>('Moment', MomentSchema);
