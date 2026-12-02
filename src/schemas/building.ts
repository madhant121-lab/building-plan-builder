import { z } from "zod";
import {
  BUILDING_SHAPES,
  BUILDING_TYPES,
  MEASUREMENT_UNITS,
} from "@/constants";
import { hasSelfIntersection, polygonAreaMm2 } from "@/features/buildings/geometry/building-geometry";

const pointSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

const floorConfigurationSchema = z.object({
  name: z.string().trim().min(1).max(80),
  number: z.number().int().positive().max(10_000),
  heightMm: z.number().finite().min(1).max(200_000),
  lengthMm: z.number().finite().min(1).max(500_000),
  widthMm: z.number().finite().min(1).max(500_000),
});

const buildingFieldsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(BUILDING_TYPES),
  shape: z.enum(BUILDING_SHAPES).default("rectangle"),
  lengthMm: z.number().finite().min(1).max(500_000).default(24_000),
  widthMm: z.number().finite().min(1).max(500_000).default(18_000),
  totalHeightMm: z.number().finite().min(1).max(200_000).default(12_000),
  floorCount: z.number().int().min(1).max(200).default(3),
  unit: z.enum(MEASUREMENT_UNITS).default("m"),
  boundary: z.array(pointSchema).default([]),
  floorConfigurations: z.array(floorConfigurationSchema).optional(),
});

function validateConfiguration(
  value: Partial<z.infer<typeof buildingFieldsSchema>>,
  context: z.RefinementCtx,
) {
  if (
    value.shape === "square" &&
    value.lengthMm !== undefined &&
    value.widthMm !== undefined &&
    value.lengthMm !== value.widthMm
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["widthMm"],
      message: "Square footprints must have equal length and width.",
    });
  }

  if (
    value.shape === "custom" &&
    value.boundary !== undefined &&
    (value.boundary.length < 3 ||
      polygonAreaMm2(value.boundary) <= 0 ||
      hasSelfIntersection(value.boundary))
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["boundary"],
      message: "Custom boundary must be a non-intersecting polygon with at least three points.",
    });
  }

  if (
    value.boundary &&
    value.lengthMm !== undefined &&
    value.widthMm !== undefined &&
    value.boundary.some(
      (point) =>
        point.x < 0 ||
        point.y < 0 ||
        point.x > value.lengthMm! ||
        point.y > value.widthMm!,
    )
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["boundary"],
      message: "Boundary coordinates must fit within the building dimensions.",
    });
  }

  if (value.floorConfigurations && value.floorCount !== undefined) {
    if (value.floorConfigurations.length !== value.floorCount) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["floorConfigurations"],
        message: "Floor configuration count must match the floor count.",
      });
    }
    const floorNumbers = value.floorConfigurations.map((floor) => floor.number);
    if (new Set(floorNumbers).size !== floorNumbers.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["floorConfigurations"],
        message: "Floor numbers must be unique.",
      });
    }
  }
}

export const createBuildingSchema = z
  .preprocess((input: unknown) => {
    if (
      typeof input === "object" &&
      input !== null &&
      "shape" in input &&
      input.shape === "square" &&
      !("widthMm" in input)
    ) {
      const lengthMm = "lengthMm" in input ? input.lengthMm : undefined;
      return {
        ...input,
        widthMm: typeof lengthMm === "number" ? lengthMm : 24_000,
      };
    }
    return input;
  }, buildingFieldsSchema)
  .superRefine(validateConfiguration);

export const updateBuildingSchema = buildingFieldsSchema
  .partial()
  .superRefine((value, context) => {
    if (Object.keys(value).length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one field must be provided",
      });
    }
    validateConfiguration(value, context);
  });

export type CreateBuildingInput = z.infer<typeof createBuildingSchema>;
export type UpdateBuildingInput = z.infer<typeof updateBuildingSchema>;
