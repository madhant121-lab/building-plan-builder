import { InferSchemaType, Model, Schema, model, models } from "mongoose";
import { DESIGN_STATUSES } from "@/constants";
import { pointSchema } from "./shared";

const floorSchema = new Schema(
  {
    buildingId: {
      type: Schema.Types.ObjectId,
      ref: "Building",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    number: { type: Number, required: true },
    heightMm: { type: Number, required: true, min: 1 },
    lengthMm: { type: Number, required: true, min: 1 },
    widthMm: { type: Number, required: true, min: 1 },
    boundary: { type: [pointSchema], default: [] },
    status: { type: String, enum: DESIGN_STATUSES, default: "draft" },
    revision: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true },
);

floorSchema.index({ buildingId: 1, number: 1 }, { unique: true });

export type FloorDoc = InferSchemaType<typeof floorSchema>;

export const FloorModel =
  (models.Floor as Model<FloorDoc>) || model<FloorDoc>("Floor", floorSchema);
