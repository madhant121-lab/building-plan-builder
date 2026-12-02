import { MM_PER_UNIT, type BuildingShape, type MeasurementUnit } from "@/constants";
import type { Point } from "@/types";

export { hasSelfIntersection, polygonAreaMm2 } from "@/features/geometry/polygon";

export function toMillimetres(value: number, unit: MeasurementUnit): number {
  return value * MM_PER_UNIT[unit];
}

export function fromMillimetres(valueMm: number, unit: MeasurementUnit): number {
  return valueMm / MM_PER_UNIT[unit];
}

export function formatMeasurement(valueMm: number, unit: MeasurementUnit): string {
  const value = fromMillimetres(valueMm, unit);
  return `${Number(value.toFixed(2))} ${unit}`;
}

export function createPresetBoundary(
  shape: Exclude<BuildingShape, "custom">,
  lengthMm: number,
  widthMm: number,
): Point[] {
  const length = lengthMm;
  const width = shape === "square" ? lengthMm : widthMm;

  switch (shape) {
    case "rectangle":
    case "square":
      return [
        { x: 0, y: 0 },
        { x: length, y: 0 },
        { x: length, y: width },
        { x: 0, y: width },
      ];
    case "l-shaped":
      return [
        { x: 0, y: 0 },
        { x: length, y: 0 },
        { x: length, y: width * 0.42 },
        { x: length * 0.42, y: width * 0.42 },
        { x: length * 0.42, y: width },
        { x: 0, y: width },
      ];
    case "u-shaped":
      return [
        { x: 0, y: 0 },
        { x: length, y: 0 },
        { x: length, y: width },
        { x: length * 0.68, y: width },
        { x: length * 0.68, y: width * 0.35 },
        { x: length * 0.32, y: width * 0.35 },
        { x: length * 0.32, y: width },
        { x: 0, y: width },
      ];
  }
}

export function scaleBoundary(
  points: Point[],
  lengthMm: number,
  widthMm: number,
): Point[] {
  if (points.length === 0) return [];
  const maxX = Math.max(...points.map((point) => point.x));
  const maxY = Math.max(...points.map((point) => point.y));
  if (maxX <= 0 || maxY <= 0) return points;
  return points.map((point) => ({
    x: (point.x / maxX) * lengthMm,
    y: (point.y / maxY) * widthMm,
  }));
}

export function defaultFloorConfigurations(
  floorCount: number,
  totalHeightMm: number,
  lengthMm: number,
  widthMm: number,
) {
  const heightPerFloor = Math.max(
    1,
    totalHeightMm / Math.max(1, floorCount),
  );
  return Array.from({ length: floorCount }, (_, index) => ({
    name: `Floor ${index + 1}`,
    number: index + 1,
    heightMm: heightPerFloor,
    lengthMm,
    widthMm,
  }));
}
