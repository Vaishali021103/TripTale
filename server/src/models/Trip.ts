import mongoose, { Schema, type Document } from 'mongoose';

export interface ITripDocument extends Document {
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  coverImageUrl?: string;
  aiSummary?: string;
  createdAt: Date;
  updatedAt: Date;
}

const TripSchema = new Schema<ITripDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    destination: { type: String, required: true, trim: true, maxlength: 120 },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    coverImageUrl: { type: String },
    aiSummary: { type: String },
  },
  { timestamps: true }
);

export const TripModel = mongoose.model<ITripDocument>('Trip', TripSchema);
