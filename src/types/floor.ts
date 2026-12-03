import type { DesignStatus } from "@/constants";
import type { Point } from "@/types/geometry";
import type { BuildingSummary, FloorConfiguration } from "@/types/building";

export interface FloorSummary extends FloorConfiguration {
  id: string;
  buildingId: string;
  boundary: Point[];
  status: DesignStatus;
  areaMm2: number;
  elementCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface FloorManagementData {
  building: BuildingSummary;
  floors: FloorSummary[];
  missingConfigurations: FloorConfiguration[];
}
