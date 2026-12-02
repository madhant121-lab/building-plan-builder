export const MEASUREMENT_UNITS = ["m", "cm", "mm", "ft", "in"] as const;
export type MeasurementUnit = (typeof MEASUREMENT_UNITS)[number];

/**
 * Geometry is stored in millimetres; fractional values preserve conversions
 * such as feet. These factors convert a display unit into millimetres.
 */
export const MM_PER_UNIT: Record<MeasurementUnit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  ft: 304.8,
  in: 25.4,
};
