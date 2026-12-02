"use client";

import dynamic from "next/dynamic";
import type { BuildingShape, MeasurementUnit } from "@/constants";
import type { Point } from "@/types";

interface BoundaryPreviewProps {
  shape: BuildingShape;
  lengthMm: number;
  widthMm: number;
  unit: MeasurementUnit;
  boundary: Point[];
  onBoundaryChange: (points: Point[]) => void;
  addingPoint: boolean;
}

const BoundaryPreviewCanvas = dynamic<BoundaryPreviewProps>(
  () => import("./boundary-preview-canvas"),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-[440px] animate-pulse bg-[#f7f9fc]"
        aria-label="Loading building preview"
      />
    ),
  },
);

export default function BoundaryPreview(props: BoundaryPreviewProps) {
  return <BoundaryPreviewCanvas {...props} />;
}
