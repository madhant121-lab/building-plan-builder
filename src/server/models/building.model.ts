import { InferSchemaType, Model, Schema, model, models } from "mongoose";
import { BUILDING_SHAPES, BUILDING_TYPES, MEASUREMENT_UNITS } from "@/constants";
import { pointSchema } from "./shared";

const floorConfigurationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    number: { type: Number, required: true, min: 1 },
    heightMm: { type: Number, required: true, min: 1 },
    lengthMm: { type: Number, required: true, min: 1 },
    widthMm: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const buildingSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, enum: BUILDING_TYPES, required: true },
    shape: { type: String, enum: BUILDING_SHAPES, required: true },
    lengthMm: { type: Number, required: true, min: 1 },
    widthMm: { type: Number, required: true, min: 1 },
    totalHeightMm: { type: Number, required: true, min: 1 },
    floorCount: { type: Number, required: true, min: 1, max: 200 },
    unit: { type: String, enum: MEASUREMENT_UNITS, default: "m" },
    /** Real-world boundary vertices in millimetres. */
    boundary: { type: [pointSchema], default: [] },
    floorConfigurations: { type: [floorConfigurationSchema], default: [] },
    createdBy: { type: String, default: "anonymous" },
  },
  { timestamps: true },
);

export type BuildingDoc = InferSchemaType<typeof buildingSchema>;

export const BuildingModel =
  (models.Building as Model<BuildingDoc>) ||
  model<BuildingDoc>("Building", buildingSchema);
