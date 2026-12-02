import type { ElementType, MeasurementUnit } from "@/constants";
import type { Dimensions, Point } from "@/types/geometry";
import type { FloorSummary } from "@/types/floor";

export interface EditorElement {
  id: string;
  type: ElementType;
  name: string;
  geometry: Point[];
  dimensions: Dimensions;
  position: Point;
  rotation: number;
  properties: Record<string, unknown>;
}

export interface FloorEditorData {
  revision: number;
  building: {
    id: string;
    name: string;
    unit: MeasurementUnit;
  };
  floor: FloorSummary;
  elements: EditorElement[];
}
