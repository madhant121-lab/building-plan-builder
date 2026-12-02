export const BUILDING_TYPES = ["office", "commercial", "industrial"] as const;
export type BuildingType = (typeof BUILDING_TYPES)[number];

export const BUILDING_SHAPES = [
  "rectangle",
  "square",
  "l-shaped",
  "u-shaped",
  "custom",
] as const;
export type BuildingShape = (typeof BUILDING_SHAPES)[number];

export const DESIGN_STATUSES = ["draft", "in_progress", "completed"] as const;
export type DesignStatus = (typeof DESIGN_STATUSES)[number];
