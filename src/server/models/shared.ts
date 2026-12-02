import { Schema } from "mongoose";

export const pointSchema = new Schema(
  { x: { type: Number, required: true }, y: { type: Number, required: true } },
  { _id: false },
);

export const dimensionsSchema = new Schema(
  {
    lengthMm: { type: Number, required: true, min: 0 },
    widthMm: { type: Number, required: true, min: 0 },
    heightMm: { type: Number, min: 0 },
  },
  { _id: false },
);
