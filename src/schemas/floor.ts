import { z } from "zod";
import { DESIGN_STATUSES } from "@/constants";

const pointSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

const floorFieldsSchema = z.object({
  name: z.string().trim().min(1).max(80),
  number: z.number().int().positive().max(10_000),
  heightMm: z.number().finite().min(1).max(200_000),
  lengthMm: z.number().finite().min(1).max(500_000),
  widthMm: z.number().finite().min(1).max(500_000),
  boundary: z.array(pointSchema).max(1000).default([]),
  status: z.enum(DESIGN_STATUSES).default("draft"),
});

export const createFloorSchema = floorFieldsSchema;

export const updateFloorSchema = floorFieldsSchema
  .partial()
  .superRefine((value, context) => {
    if (Object.keys(value).length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one field must be provided",
      });
    }
  });

export type CreateFloorInput = z.infer<typeof createFloorSchema>;
export type UpdateFloorInput = z.infer<typeof updateFloorSchema>;
