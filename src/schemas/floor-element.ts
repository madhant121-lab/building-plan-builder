import { z } from "zod";
import { ELEMENT_TYPES } from "@/constants";

const pointSchema = z.object({
  x: z.number().finite().min(-500_000).max(500_000),
  y: z.number().finite().min(-500_000).max(500_000),
});

const dimensionsSchema = z.object({
  lengthMm: z.number().finite().min(1).max(500_000),
  widthMm: z.number().finite().min(1).max(500_000),
  heightMm: z.number().finite().min(0).max(200_000).optional(),
});

const floorElementSchema = z.object({
  id: z.string().regex(/^[\da-f]{24}$/i, "Invalid element ID"),
  type: z.enum(ELEMENT_TYPES),
  name: z.string().trim().max(120).default(""),
  geometry: z.array(pointSchema).max(1000).default([]),
  dimensions: dimensionsSchema,
  position: pointSchema,
  rotation: z.number().finite().min(-3600).max(3600).default(0),
  properties: z.record(z.unknown()).default({}),
});

export const replaceFloorElementsSchema = z
  .object({
    revision: z.number().int().min(0),
    elements: z.array(floorElementSchema).max(20_000),
  })
  .superRefine(({ elements }, context) => {
    const ids = new Set<string>();
    elements.forEach((element, index) => {
      if (ids.has(element.id)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["elements", index, "id"],
          message: "Element IDs must be unique.",
        });
      }
      ids.add(element.id);
    });
  });

export const restoreFloorVersionSchema = z.object({
  revision: z.number().int().min(0),
});

export type FloorElementInput = z.infer<typeof floorElementSchema>;
export type ReplaceFloorElementsInput = z.infer<
  typeof replaceFloorElementsSchema
>;
