import type {
  BuildingShape,
  BuildingType,
  MeasurementUnit,
} from "@/constants";
import type { Point } from "@/types/geometry";

export interface FloorConfiguration {
  name: string;
  number: number;
  heightMm: number;
  lengthMm: number;
  widthMm: number;
}

export interface BuildingSummary {
  id: string;
  name: string;
  type: BuildingType;
  shape: BuildingShape;
  lengthMm: number;
  widthMm: number;
  totalHeightMm: number;
  floorCount: number;
  unit: MeasurementUnit;
  boundary: Point[];
  floorConfigurations: FloorConfiguration[];
  createdAt: string;
  updatedAt: string;
}
