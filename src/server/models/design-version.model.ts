import { InferSchemaType, Model, Schema, model, models } from "mongoose";

const designVersionSchema = new Schema(
  {
    buildingId: { type: Schema.Types.ObjectId, ref: "Building", required: true },
    floorId: {
      type: Schema.Types.ObjectId,
      ref: "Floor",
      required: true,
      index: true,
    },
    versionNumber: { type: Number, required: true },
    /** Structured copy of all floor elements at save time. */
    snapshot: { type: [Schema.Types.Mixed], default: [] },
    modifiedBy: { type: String, default: "anonymous" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

designVersionSchema.index(
  { buildingId: 1, floorId: 1, versionNumber: -1 },
  { unique: true },
);

export type DesignVersionDoc = InferSchemaType<typeof designVersionSchema>;

export const DesignVersionModel =
  (models.DesignVersion as Model<DesignVersionDoc>) ||
  model<DesignVersionDoc>("DesignVersion", designVersionSchema);
