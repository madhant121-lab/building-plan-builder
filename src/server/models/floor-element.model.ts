import { InferSchemaType, Model, Schema, model, models } from "mongoose";
import { ELEMENT_TYPES } from "@/constants";
import { dimensionsSchema, pointSchema } from "./shared";

const floorElementSchema = new Schema(
  {
    buildingId: { type: Schema.Types.ObjectId, ref: "Building", required: true },
    floorId: {
      type: Schema.Types.ObjectId,
      ref: "Floor",
      required: true,
      index: true,
    },
    type: { type: String, enum: ELEMENT_TYPES, required: true },
    name: { type: String, trim: true, default: "" },
    /** Outline points (mm) – polygon rooms, wall start/end, etc. */
    geometry: { type: [pointSchema], default: [] },
    dimensions: { type: dimensionsSchema },
    position: { type: pointSchema, required: true },
    rotation: { type: Number, default: 0 },
    /** Type-specific data: roomType, wallThickness, door swing, etc. */
    properties: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

export type FloorElementDoc = InferSchemaType<typeof floorElementSchema>;

floorElementSchema.index({ buildingId: 1, floorId: 1 });

export const FloorElementModel =
  (models.FloorElement as Model<FloorElementDoc>) ||
  model<FloorElementDoc>("FloorElement", floorElementSchema);
