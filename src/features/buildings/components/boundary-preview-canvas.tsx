"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, Layer, Line, Rect, Stage, Text } from "react-konva";
import type { BuildingShape, MeasurementUnit } from "@/constants";
import { formatMeasurement, polygonAreaMm2 } from "@/features/buildings/geometry/building-geometry";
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

export default function BoundaryPreview({
  shape,
  lengthMm,
  widthMm,
  unit,
  boundary,
  onBoundaryChange,
  addingPoint,
}: BoundaryPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(680);
  const canvasHeight = 440;

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setCanvasWidth(Math.max(320, entry.contentRect.width));
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const drawing = useMemo(() => {
    const scale = Math.min(
      (canvasWidth - 180) / Math.max(lengthMm, 1),
      (canvasHeight - 170) / Math.max(widthMm, 1),
    );
    const shapeWidth = lengthMm * scale;
    const shapeHeight = widthMm * scale;
    const left = (canvasWidth - shapeWidth) / 2;
    const top = 88 + (canvasHeight - 150 - shapeHeight) / 2;
    return { scale, left, top, shapeWidth, shapeHeight };
  }, [canvasHeight, canvasWidth, lengthMm, widthMm]);

  const areaM2 = polygonAreaMm2(boundary) / 1_000_000;
  const flatPoints = boundary.flatMap((point) => [
    drawing.left + point.x * drawing.scale,
    drawing.top + point.y * drawing.scale,
  ]);
  const gridLines = [];
  for (let x = 20; x < canvasWidth; x += 24) {
    gridLines.push(
      <Line
        key={`v-${x}`}
        points={[x, 0, x, canvasHeight]}
        stroke="#edf1f5"
        strokeWidth={1}
        listening={false}
      />,
    );
  }
  for (let y = 20; y < canvasHeight; y += 24) {
    gridLines.push(
      <Line
        key={`h-${y}`}
        points={[0, y, canvasWidth, y]}
        stroke="#edf1f5"
        strokeWidth={1}
        listening={false}
      />,
    );
  }

  function addPoint(event: { target: { getStage: () => unknown; name: () => string } }) {
    if (!addingPoint || shape !== "custom") return;
    const target = event.target;
    if (target.name() !== "preview-background") return;
    const stage = event.target.getStage() as { getPointerPosition: () => { x: number; y: number } | null } | null;
    const pointer = stage?.getPointerPosition();
    if (!pointer) return;

    const x = Math.min(
      lengthMm,
      Math.max(0, (pointer.x - drawing.left) / drawing.scale),
    );
    const y = Math.min(
      widthMm,
      Math.max(0, (pointer.y - drawing.top) / drawing.scale),
    );
    onBoundaryChange([...boundary, { x, y }]);
  }

  const meterScale = Math.max(
    1000,
    Math.round(120 / drawing.scale / 1000) * 1000,
  );
  const meterScalePixels = meterScale * drawing.scale;

  return (
    <section className="overflow-hidden rounded-xl border border-[#e4e9ef] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf0f4] px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-[#253143]">Live footprint preview</h2>
          <p className="mt-1 text-xs text-[#8792a0]">
            Top-down plan · measurements stored in real-world units
          </p>
        </div>
        <div className="rounded-lg bg-[#f2f6fb] px-3 py-2 text-right">
          <p className="text-[10px] uppercase tracking-wide text-[#8491a2]">Footprint area</p>
          <p className="mt-0.5 text-sm font-semibold text-[#284e7d]">
            {areaM2.toLocaleString("en", { maximumFractionDigits: 2 })} m²
          </p>
        </div>
      </div>
      <div
        ref={containerRef}
        className={`w-full ${addingPoint ? "cursor-crosshair" : ""}`}
        aria-label="Building boundary preview"
      >
        <Stage
          width={canvasWidth}
          height={canvasHeight}
          onClick={addPoint}
          aria-label="Top-down building boundary"
        >
          <Layer>
            <Rect
              name="preview-background"
              width={canvasWidth}
              height={canvasHeight}
              fill="#fbfcfe"
            />
            {gridLines}
            <Line
              points={[
                drawing.left,
                drawing.top - 18,
                drawing.left + drawing.shapeWidth,
                drawing.top - 18,
              ]}
              stroke="#526982"
              strokeWidth={1}
              listening={false}
            />
            <Line
              points={[
                drawing.left,
                drawing.top - 23,
                drawing.left,
                drawing.top - 13,
                drawing.left + drawing.shapeWidth,
                drawing.top - 13,
                drawing.left + drawing.shapeWidth,
                drawing.top - 23,
              ]}
              stroke="#526982"
              strokeWidth={1}
              listening={false}
            />
            <Text
              x={drawing.left}
              y={drawing.top - 43}
              width={drawing.shapeWidth}
              align="center"
              text={formatMeasurement(lengthMm, unit)}
              fontSize={12}
              fontFamily="Arial"
              fill="#3e536b"
              listening={false}
            />
            <Line
              points={[
                drawing.left - 18,
                drawing.top,
                drawing.left - 18,
                drawing.top + drawing.shapeHeight,
              ]}
              stroke="#526982"
              strokeWidth={1}
              listening={false}
            />
            <Line
              points={[
                drawing.left - 23,
                drawing.top,
                drawing.left - 13,
                drawing.top,
                drawing.left - 13,
                drawing.top + drawing.shapeHeight,
                drawing.left - 23,
                drawing.top + drawing.shapeHeight,
              ]}
              stroke="#526982"
              strokeWidth={1}
              listening={false}
            />
            <Text
              x={Math.max(3, drawing.left - 67)}
              y={drawing.top + drawing.shapeHeight / 2 - 7}
              width={52}
              align="center"
              text={formatMeasurement(widthMm, unit)}
              fontSize={11}
              fontFamily="Arial"
              fill="#3e536b"
              rotation={-90}
              listening={false}
            />
            {boundary.length > 0 && (
              <Line
                points={flatPoints}
                closed={boundary.length >= 3}
                fill="#dceafe"
                stroke="#1f5fbf"
                strokeWidth={2.5}
                lineJoin="round"
                listening={false}
              />
            )}
            {shape === "custom" &&
              boundary.map((point, index) => (
                <Circle
                  key={`point-${index}`}
                  x={drawing.left + point.x * drawing.scale}
                  y={drawing.top + point.y * drawing.scale}
                  radius={6}
                  fill="#fff"
                  stroke="#1f5fbf"
                  strokeWidth={2}
                  draggable
                  onDragMove={(event) => {
                    const next = [...boundary];
                    next[index] = {
                      x: Math.min(
                        lengthMm,
                        Math.max(0, (event.target.x() - drawing.left) / drawing.scale),
                      ),
                      y: Math.min(
                        widthMm,
                        Math.max(0, (event.target.y() - drawing.top) / drawing.scale),
                      ),
                    };
                    onBoundaryChange(next);
                  }}
                  onDragEnd={(event) => {
                    const next = [...boundary];
                    next[index] = {
                      x: Math.min(
                        lengthMm,
                        Math.max(0, (event.target.x() - drawing.left) / drawing.scale),
                      ),
                      y: Math.min(
                        widthMm,
                        Math.max(0, (event.target.y() - drawing.top) / drawing.scale),
                      ),
                    };
                    onBoundaryChange(next);
                  }}
                />
              ))}
            <Line
              points={[
                24,
                canvasHeight - 32,
                24 + Math.min(meterScalePixels, 180),
                canvasHeight - 32,
              ]}
              stroke="#526982"
              strokeWidth={3}
              listening={false}
            />
            <Text
              x={24}
              y={canvasHeight - 25}
              text={`${formatMeasurement(meterScale, unit)} scale`}
              fontSize={10}
              fontFamily="Arial"
              fill="#718096"
              listening={false}
            />
            <Text
              x={canvasWidth - 120}
              y={canvasHeight - 25}
              width={104}
              align="right"
              text={shape.replace("-", " ")}
              fontSize={10}
              fontFamily="Arial"
              fill="#718096"
              listening={false}
            />
          </Layer>
        </Stage>
      </div>
    </section>
  );
}
