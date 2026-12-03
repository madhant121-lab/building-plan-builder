"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Arrow,
  Group,
  Layer,
  Line,
  Rect,
  Stage,
  Text,
  Transformer,
} from "react-konva";
import type Konva from "konva";
import type { FloorSummary } from "@/types/floor";
import type { EditorElement } from "@/types/editor";
import type { Point } from "@/types/geometry";
import type { MeasurementUnit } from "@/constants";
import {
  clampCanvasPosition,
  createEditorElement,
  createPolygonRoom,
  getCanvasRect,
  getGridStep,
  snapPoint,
  type EditorTool,
} from "@/features/editor/geometry/canvas";
import {
  analyzeFloorGeometry,
  formatMeasurement,
  getElementPolygon,
  measureElement,
  snapPointToWalls,
  type GeometryIssue,
} from "@/features/editor/geometry/measurements";

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 5;

const ELEMENT_COLORS: Record<
  EditorElement["type"],
  { fill: string; stroke: string }
> = {
  room: { fill: "#eff6ff", stroke: "#5b8fd1" },
  rectangle: { fill: "#f8fafc", stroke: "#64748b" },
  wall: { fill: "#475569", stroke: "#334155" },
  door: { fill: "#fff7ed", stroke: "#c27a2c" },
  window: { fill: "#e0f2fe", stroke: "#2786b8" },
  column: { fill: "#e5e7eb", stroke: "#4b5563" },
  staircase: { fill: "#f1f5f9", stroke: "#64748b" },
  elevator: { fill: "#f3e8ff", stroke: "#8b5ab5" },
  text: { fill: "#f8fafc", stroke: "#64748b" },
  dimension: { fill: "#f8fafc", stroke: "#64748b" },
};

function gridLines(lengthMm: number, widthMm: number, stepMm: number) {
  const lines: number[][] = [];
  for (let x = stepMm; x < lengthMm; x += stepMm) {
    lines.push([x, 0, x, widthMm]);
  }
  for (let y = stepMm; y < widthMm; y += stepMm) {
    lines.push([0, y, lengthMm, y]);
  }
  return lines;
}

function ElementShape({
  element,
  selected,
  unit,
  invalid,
}: {
  element: EditorElement;
  selected: boolean;
  unit: MeasurementUnit;
  invalid: boolean;
}) {
  const width = element.dimensions.lengthMm;
  const height = element.dimensions.widthMm;
  const colors = ELEMENT_COLORS[element.type];
  const measurement = measureElement(element);
  const annotationUnit =
    element.properties.unit === "m" ||
    element.properties.unit === "cm" ||
    element.properties.unit === "mm" ||
    element.properties.unit === "ft" ||
    element.properties.unit === "in"
      ? element.properties.unit
      : unit;
  if (
    element.type === "dimension" &&
    element.properties.annotationType === "measurement"
  ) {
    return (
      <>
        <Arrow
          points={[-width / 2, 0, width / 2, 0]}
          stroke="#c2413b"
          fill="#c2413b"
          strokeWidth={35}
          pointerAtBeginning
          pointerAtEnding
          pointerLength={120}
          pointerWidth={100}
        />
        <Text
          x={-width / 2}
          y={-190 - Number(element.properties.offsetMm ?? 0)}
          width={width}
          height={150}
          text={formatMeasurement(width, annotationUnit)}
          fontSize={135}
          align="center"
          verticalAlign="middle"
          fill="#9f302a"
          listening={false}
        />
        {selected && (
          <Rect
            x={-width / 2}
            y={-height / 2}
            width={width}
            height={height}
            stroke="#1f5fbf"
            strokeWidth={55}
            dash={[180, 120]}
            listening={false}
          />
        )}
      </>
    );
  }
  const shape =
    element.type === "room" && element.geometry.length >= 3 ? (
      <Line
        points={element.geometry.flatMap((point) => [
          point.x - width / 2,
          point.y - height / 2,
        ])}
        closed
        fill={colors.fill}
        stroke={colors.stroke}
        strokeWidth={55}
      />
    ) : element.type === "column" ? (
      <Rect
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        cornerRadius={Math.min(width, height) * 0.15}
        fill={colors.fill}
        stroke={colors.stroke}
        strokeWidth={60}
      />
    ) : (
      <Rect
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        fill={colors.fill}
        stroke={colors.stroke}
        strokeWidth={element.type === "wall" ? 20 : 55}
      />
    );

  return (
    <>
      {shape}
      {element.type === "window" && (
        <Line
          points={[-width / 2, 0, width / 2, 0]}
          stroke={colors.stroke}
          strokeWidth={45}
        />
      )}
      {element.type === "door" && (
        <Line
          points={[-width / 2, -height / 2, width / 2, height / 2]}
          stroke={colors.stroke}
          strokeWidth={35}
        />
      )}
      {element.type === "staircase" &&
        Array.from({ length: 5 }, (_, index) => {
          const x = -width / 2 + ((index + 1) * width) / 6;
          return (
            <Line
              key={index}
              points={[x, -height / 2, x, height / 2]}
              stroke={colors.stroke}
              strokeWidth={35}
            />
          );
        })}
      {element.type === "elevator" && (
        <Rect
          x={-width / 2 + width * 0.18}
          y={-height / 2 + height * 0.18}
          width={width * 0.64}
          height={height * 0.64}
          stroke={colors.stroke}
          strokeWidth={35}
        />
      )}
      {element.type !== "wall" && (
        <Text
          x={-width / 2}
          y={-Math.min(height / 2, 220)}
          width={width}
          height={Math.min(height, 440)}
          text={element.name || element.type}
          fontSize={Math.min(240, Math.max(90, Math.min(width, height) * 0.08))}
          align="center"
          verticalAlign="middle"
          fill="#344154"
          listening={false}
        />
      )}
      {element.type === "wall" && (
        <Text
          x={-width / 2}
          y={-height / 2 - 210}
          width={width}
          height={180}
          text={formatMeasurement(measurement.lengthMm, unit)}
          fontSize={150}
          align="center"
          verticalAlign="middle"
          fill="#334155"
          listening={false}
        />
      )}
      {(element.type === "door" || element.type === "window") && (
        <Text
          x={-width / 2}
          y={height / 2 + 25}
          width={width}
          height={150}
          text={`${formatMeasurement(measurement.lengthMm, unit)} × ${formatMeasurement(measurement.widthMm, unit)}`}
          fontSize={125}
          align="center"
          verticalAlign="middle"
          fill="#344154"
          listening={false}
        />
      )}
      {element.type === "room" && (
        <Text
          x={-width / 2}
          y={Math.min(height / 2 - 300, 180)}
          width={width}
          height={300}
          text={`${formatMeasurement(measurement.lengthMm, unit)} × ${formatMeasurement(measurement.widthMm, unit)}\n${(measurement.areaMm2 / 1_000_000).toFixed(2)} m² · P ${formatMeasurement(measurement.perimeterMm, unit)}`}
          fontSize={145}
          align="center"
          verticalAlign="middle"
          fill="#3c526e"
          listening={false}
        />
      )}
      {invalid && (
        <Rect
          x={-width / 2}
          y={-height / 2}
          width={width}
          height={height}
          stroke="#dc4f45"
          strokeWidth={70}
          dash={[180, 120]}
          listening={false}
        />
      )}
      {selected && (
        <Rect
          x={-width / 2}
          y={-height / 2}
          width={width}
          height={height}
          stroke="#1f5fbf"
          strokeWidth={55}
          dash={[180, 120]}
          listening={false}
        />
      )}
    </>
  );
}

export default function FloorCanvas({
  floor,
  elements,
  selectedId,
  tool,
  snapping,
  unit,
  onSelect,
  onCreate,
  onUpdate,
}: {
  floor: FloorSummary;
  elements: EditorElement[];
  selectedId: string | null;
  tool: EditorTool;
  snapping: boolean;
  unit: MeasurementUnit;
  onSelect: (id: string | null) => void;
  onCreate: (element: EditorElement) => void;
  onUpdate: (id: string, changes: Partial<EditorElement>) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const elementRefs = useRef(new Map<string, Konva.Group>());
  const drawStartRef = useRef<{ x: number; y: number } | null>(null);
  const polygonPointsRef = useRef<Point[]>([]);
  const [dimensions, setDimensions] = useState({ width: 1000, height: 650 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [drawing, setDrawing] = useState<{ x: number; y: number; endX: number; endY: number } | null>(null);
  const [polygonPoints, setPolygonPoints] = useState<Point[]>([]);
  const [polygonPointer, setPolygonPointer] = useState<Point | null>(null);
  const [polygonError, setPolygonError] = useState("");
  const [alignmentGuides, setAlignmentGuides] = useState<{ x?: number; y?: number }>({});

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setDimensions({
        width: Math.max(320, entry.contentRect.width),
        height: Math.max(320, entry.contentRect.height),
      });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const baseScale = Math.min(
    (dimensions.width - 80) / floor.lengthMm,
    (dimensions.height - 80) / floor.widthMm,
  );
  const scale = baseScale * zoom;
  const baseX = (dimensions.width - floor.lengthMm * scale) / 2;
  const baseY = (dimensions.height - floor.widthMm * scale) / 2;
  const canvasPosition = clampCanvasPosition(
    { x: baseX + pan.x, y: baseY + pan.y },
    dimensions,
    floor,
    scale,
  );
  const originX = canvasPosition.x;
  const originY = canvasPosition.y;
  const stepMm = useMemo(() => getGridStep(scale), [scale]);
  const grid = useMemo(
    () => gridLines(floor.lengthMm, floor.widthMm, stepMm),
    [floor.lengthMm, floor.widthMm, stepMm],
  );
  const geometryIssues = useMemo(
    () =>
      analyzeFloorGeometry(
        elements,
        floor.boundary,
        floor.lengthMm,
        floor.widthMm,
      ),
    [elements, floor.boundary, floor.lengthMm, floor.widthMm],
  );
  const invalidElementIds = useMemo(
    () => new Set(geometryIssues.flatMap((issue) => issue.elementIds)),
    [geometryIssues],
  );

  useEffect(() => {
    const transformer = transformerRef.current;
    const selected = selectedId ? elementRefs.current.get(selectedId) : undefined;
    if (!transformer) return;
    transformer.nodes(selected ? [selected] : []);
    transformer.getLayer()?.batchDraw();
  }, [selectedId, elements]);

  const pointFromPointer = useCallback(() => {
    const pointer = stageRef.current?.getPointerPosition();
    if (!pointer) return null;
    const point = {
      x: (pointer.x - originX) / scale,
      y: (pointer.y - originY) / scale,
    };
    if (!snapping) return point;
    return snapPointToWalls(
      snapPoint(point, stepMm),
      elements,
      Math.max(stepMm / 2, 120),
    );
  }, [elements, originX, originY, scale, snapping, stepMm]);

  const clearPolygon = useCallback(() => {
    polygonPointsRef.current = [];
    setPolygonPoints([]);
    setPolygonPointer(null);
    setPolygonError("");
  }, []);

  const finishPolygonRoom = useCallback(() => {
    const room = createPolygonRoom(polygonPointsRef.current);
    if (!room) {
      setPolygonError("Add at least three corners that form a valid room outline.");
      return;
    }
    onCreate(room);
    clearPolygon();
  }, [clearPolygon, onCreate]);

  useEffect(() => {
    if (tool !== "polygonRoom" && polygonPointsRef.current.length > 0) {
      clearPolygon();
    }
  }, [clearPolygon, tool]);

  useEffect(() => {
    if (tool !== "polygonRoom") return;
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
      ) {
        return;
      }
      if (event.key === "Escape") {
        clearPolygon();
      } else if (event.key === "Enter" && polygonPointsRef.current.length >= 3) {
        event.preventDefault();
        finishPolygonRoom();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearPolygon, finishPolygonRoom, tool]);

  function startDrawing() {
    if (tool === "select" || tool === "pan") return;
    const point = pointFromPointer();
    if (!point) return;
    drawStartRef.current = point;
    setDrawing({ x: point.x, y: point.y, endX: point.x, endY: point.y });
  }

  function moveDrawing() {
    if (tool === "polygonRoom") {
      setPolygonPointer(pointFromPointer());
      return;
    }
    if (!drawStartRef.current) return;
    const point = pointFromPointer();
    if (!point) return;
    setDrawing({
      x: drawStartRef.current.x,
      y: drawStartRef.current.y,
      endX: point.x,
      endY: point.y,
    });
  }

  function finishDrawing() {
    const start = drawStartRef.current;
    const point = pointFromPointer();
    if (
      !start ||
      !point ||
      tool === "select" ||
      tool === "pan" ||
      tool === "polygonRoom"
    ) {
      drawStartRef.current = null;
      setDrawing(null);
      return;
    }
    onCreate(
      createEditorElement(
        tool,
        start,
        point,
      ),
    );
    drawStartRef.current = null;
    setDrawing(null);
  }

  function handleWheel(event: Konva.KonvaEventObject<WheelEvent>) {
    event.evt.preventDefault();
    const stage = stageRef.current;
    const pointer = stage?.getPointerPosition();
    if (!stage || !pointer) return;
    const nextZoom = Math.min(
      MAX_ZOOM,
      Math.max(MIN_ZOOM, zoom * (event.evt.deltaY > 0 ? 0.9 : 1.1)),
    );
    const nextScale = baseScale * nextZoom;
    const worldX = (pointer.x - stage.x()) / scale;
    const worldY = (pointer.y - stage.y()) / scale;
    const nextBaseX = (dimensions.width - floor.lengthMm * nextScale) / 2;
    const nextBaseY = (dimensions.height - floor.widthMm * nextScale) / 2;
    const nextPosition = clampCanvasPosition(
      {
        x: pointer.x - worldX * nextScale,
        y: pointer.y - worldY * nextScale,
      },
      dimensions,
      floor,
      nextScale,
    );
    setPan({
      x: nextPosition.x - nextBaseX,
      y: nextPosition.y - nextBaseY,
    });
    setZoom(nextZoom);
  }

  function onDragEnd(element: EditorElement, node: Konva.Group) {
    setAlignmentGuides({});
    onUpdate(element.id, {
      position: {
        x: node.x() - element.dimensions.lengthMm / 2,
        y: node.y() - element.dimensions.widthMm / 2,
      },
    });
  }

  function onDragMove(element: EditorElement, node: Konva.Group) {
    const moving = {
      ...element,
      position: {
        x: node.x() - element.dimensions.lengthMm / 2,
        y: node.y() - element.dimensions.widthMm / 2,
      },
    };
    const polygon = getElementPolygon(moving);
    const movingX = [
      Math.min(...polygon.map((point) => point.x)),
      (Math.min(...polygon.map((point) => point.x)) +
        Math.max(...polygon.map((point) => point.x))) /
        2,
      Math.max(...polygon.map((point) => point.x)),
    ];
    const movingY = [
      Math.min(...polygon.map((point) => point.y)),
      (Math.min(...polygon.map((point) => point.y)) +
        Math.max(...polygon.map((point) => point.y))) /
        2,
      Math.max(...polygon.map((point) => point.y)),
    ];
    let bestX: { delta: number; target: number } | undefined;
    let bestY: { delta: number; target: number } | undefined;
    for (const other of elements) {
      if (other.id === element.id || other.type === "dimension") continue;
      const otherPolygon = getElementPolygon(other);
      const otherX = [
        Math.min(...otherPolygon.map((point) => point.x)),
        (Math.min(...otherPolygon.map((point) => point.x)) +
          Math.max(...otherPolygon.map((point) => point.x))) /
          2,
        Math.max(...otherPolygon.map((point) => point.x)),
      ];
      const otherY = [
        Math.min(...otherPolygon.map((point) => point.y)),
        (Math.min(...otherPolygon.map((point) => point.y)) +
          Math.max(...otherPolygon.map((point) => point.y))) /
          2,
        Math.max(...otherPolygon.map((point) => point.y)),
      ];
      for (const current of movingX) {
        for (const target of otherX) {
          const delta = target - current;
          if (Math.abs(delta) <= 120 && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) {
            bestX = { delta, target };
          }
        }
      }
      for (const current of movingY) {
        for (const target of otherY) {
          const delta = target - current;
          if (Math.abs(delta) <= 120 && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) {
            bestY = { delta, target };
          }
        }
      }
    }
    if (bestX) node.x(node.x() + bestX.delta);
    if (bestY) node.y(node.y() + bestY.delta);
    setAlignmentGuides({
      ...(bestX ? { x: bestX.target } : {}),
      ...(bestY ? { y: bestY.target } : {}),
    });
  }

  function onTransformEnd(element: EditorElement, node: Konva.Group) {
    const widthMm = Math.max(100, element.dimensions.lengthMm * node.scaleX());
    const heightMm = Math.max(100, element.dimensions.widthMm * node.scaleY());
    const x = node.x();
    const y = node.y();
    const rotation = node.rotation();
    node.scaleX(1);
    node.scaleY(1);
    onUpdate(element.id, {
      dimensions: {
        ...element.dimensions,
        lengthMm: widthMm,
        widthMm: heightMm,
      },
      position: { x: x - widthMm / 2, y: y - heightMm / 2 },
      rotation,
    });
  }

  const previewRect =
    drawing && tool !== "wall"
      ? getCanvasRect(
          { x: drawing.x, y: drawing.y },
          { x: drawing.endX, y: drawing.endY },
        )
      : null;
  const polygonPreviewPoints = polygonPointer
    ? [...polygonPoints, polygonPointer]
    : polygonPoints;

  return (
    <div
      ref={containerRef}
      className={`relative h-full min-h-[420px] w-full overflow-hidden bg-[#f7f9fc] ${
        tool === "pan" ? "cursor-grab active:cursor-grabbing" : tool === "select" ? "cursor-default" : "cursor-crosshair"
      }`}
    >
      <Stage
        ref={stageRef}
        width={dimensions.width}
        height={dimensions.height}
        x={originX}
        y={originY}
        scaleX={scale}
        scaleY={scale}
        draggable={tool === "pan"}
        dragBoundFunc={(position) =>
          clampCanvasPosition(position, dimensions, floor, scale)
        }
        onDragEnd={(event) => {
          if (event.target !== stageRef.current) return;
          const position = clampCanvasPosition(
            { x: event.target.x(), y: event.target.y() },
            dimensions,
            floor,
            scale,
          );
          setPan({ x: position.x - baseX, y: position.y - baseY });
        }}
        onMouseDown={(event) => {
          if (tool === "select" && event.target === event.target.getStage()) {
            onSelect(null);
          } else if (tool === "polygonRoom") {
            const point = pointFromPointer();
            if (point) {
              const nextPoints = [...polygonPointsRef.current, point];
              polygonPointsRef.current = nextPoints;
              setPolygonPoints(nextPoints);
              setPolygonError("");
            }
          } else if (tool !== "select" && tool !== "pan") {
            startDrawing();
          }
        }}
        onDblClick={() => {
          if (tool === "polygonRoom") finishPolygonRoom();
        }}
        onMouseMove={moveDrawing}
        onMouseUp={finishDrawing}
        onWheel={handleWheel}
      >
        <Layer>
          {floor.boundary.length >= 3 ? (
            <Line
              points={floor.boundary.flatMap((point) => [point.x, point.y])}
              closed
              fill="#ffffff"
              stroke="#54647a"
              strokeWidth={80}
              listening={false}
            />
          ) : (
            <Rect
              x={0}
              y={0}
              width={floor.lengthMm}
              height={floor.widthMm}
              fill="#ffffff"
              stroke="#54647a"
              strokeWidth={80}
              listening={false}
            />
          )}
          {grid.map((points, index) => (
            <Line
              key={index}
              points={points}
              stroke="#e8edf3"
              strokeWidth={15}
              listening={false}
            />
          ))}
          {alignmentGuides.x !== undefined && (
            <Line
              points={[alignmentGuides.x, 0, alignmentGuides.x, floor.widthMm]}
              stroke="#1f78d1"
              strokeWidth={35}
              dash={[180, 100]}
              listening={false}
            />
          )}
          {alignmentGuides.y !== undefined && (
            <Line
              points={[0, alignmentGuides.y, floor.lengthMm, alignmentGuides.y]}
              stroke="#1f78d1"
              strokeWidth={35}
              dash={[180, 100]}
              listening={false}
            />
          )}
          {elements.map((element) => (
            <Group
              key={element.id}
              ref={(node) => {
                if (node) elementRefs.current.set(element.id, node);
                else elementRefs.current.delete(element.id);
              }}
              x={element.position.x + element.dimensions.lengthMm / 2}
              y={element.position.y + element.dimensions.widthMm / 2}
              rotation={element.rotation}
              draggable={tool === "select"}
              onClick={(event) => {
                event.cancelBubble = true;
                if (tool === "select") onSelect(element.id);
              }}
              onTap={(event) => {
                event.cancelBubble = true;
                if (tool === "select") onSelect(element.id);
              }}
              onDragEnd={() => {
                const node = elementRefs.current.get(element.id);
                if (node) onDragEnd(element, node);
              }}
              onDragMove={() => {
                const node = elementRefs.current.get(element.id);
                if (node) onDragMove(element, node);
              }}
              onTransformEnd={() => {
                const node = elementRefs.current.get(element.id);
                if (node) onTransformEnd(element, node);
              }}
            >
              <ElementShape
                element={element}
                selected={selectedId === element.id}
                unit={unit}
                invalid={invalidElementIds.has(element.id)}
              />
            </Group>
          ))}
          {tool === "polygonRoom" && polygonPreviewPoints.length > 1 && (
            <Line
              points={polygonPreviewPoints.flatMap((point) => [point.x, point.y])}
              closed={polygonPoints.length >= 3}
              fill="#1f5fbf22"
              stroke="#1f5fbf"
              strokeWidth={55}
              dash={[240, 150]}
              listening={false}
            />
          )}
          {drawing && tool === "wall" && (
            <Line
              points={[drawing.x, drawing.y, drawing.endX, drawing.endY]}
              stroke="#1f5fbf"
              strokeWidth={150}
              dash={[300, 180]}
              listening={false}
            />
          )}
          {drawing && previewRect && (
            <Rect
              x={previewRect.x}
              y={previewRect.y}
              width={previewRect.width}
              height={previewRect.height}
              fill="#1f5fbf22"
              stroke="#1f5fbf"
              strokeWidth={55}
              dash={[240, 150]}
              listening={false}
            />
          )}
          {drawing && tool === "wall" && (
            <Text
              x={(drawing.x + drawing.endX) / 2 - 1000}
              y={(drawing.y + drawing.endY) / 2 - 220}
              width={2000}
              height={180}
              text={formatMeasurement(
                Math.hypot(drawing.endX - drawing.x, drawing.endY - drawing.y),
                unit,
              )}
              fontSize={145}
              align="center"
              fill="#334155"
              listening={false}
            />
          )}
          {drawing && previewRect && tool !== "dimension" && (
            <Text
              x={previewRect.x}
              y={previewRect.y + previewRect.height / 2 - 170}
              width={previewRect.width}
              height={340}
              text={
                tool === "room"
                  ? `${(
                      (previewRect.width * previewRect.height) /
                      1_000_000
                    ).toFixed(2)} m² · ${formatMeasurement(
                      2 * (previewRect.width + previewRect.height),
                      unit,
                    )}`
                  : `${formatMeasurement(previewRect.width, unit)} × ${formatMeasurement(previewRect.height, unit)}`
              }
              fontSize={135}
              align="center"
              verticalAlign="middle"
              fill="#334155"
              listening={false}
            />
          )}
          {drawing && tool === "dimension" && (
            <>
              <Arrow
                points={[drawing.x, drawing.y, drawing.endX, drawing.endY]}
                stroke="#c2413b"
                fill="#c2413b"
                strokeWidth={35}
                pointerAtBeginning
                pointerAtEnding
                pointerLength={120}
                pointerWidth={100}
                listening={false}
              />
              <Text
                x={(drawing.x + drawing.endX) / 2 - 1000}
                y={(drawing.y + drawing.endY) / 2 - 240}
                width={2000}
                height={180}
                text={formatMeasurement(
                  Math.hypot(drawing.endX - drawing.x, drawing.endY - drawing.y),
                  unit,
                )}
                fontSize={145}
                align="center"
                fill="#9f302a"
                listening={false}
              />
            </>
          )}
          <Transformer
            ref={transformerRef}
            rotateEnabled
            resizeEnabled
            keepRatio={false}
            flipEnabled={false}
            boundBoxFunc={(oldBox, newBox) =>
              newBox.width < 10 || newBox.height < 10 ? oldBox : newBox
            }
            anchorSize={8}
            borderStroke="#1f5fbf"
            anchorStroke="#1f5fbf"
            anchorFill="#ffffff"
          />
        </Layer>
      </Stage>
      <div className="pointer-events-none absolute bottom-4 left-4 rounded-md border border-[#dfe5ec] bg-white/90 px-2.5 py-1.5 text-[10px] text-[#647286] shadow-sm">
        Grid {stepMm.toLocaleString()} mm · {Math.round(zoom * 100)}%
      </div>
      {tool === "polygonRoom" && (
        <div className="absolute right-4 top-4 z-10 max-w-[min(360px,80%)] rounded-md border border-[#cbdcf5] bg-white/95 px-3 py-2 shadow-sm">
          <p className="text-[10px] font-semibold text-[#345b91]">
            Freeform room · {polygonPoints.length} corners
          </p>
          <p className="mt-1 text-[9px] leading-4 text-[#647286]">
            Click to add corners; press Enter or double-click to finish. Escape cancels.
          </p>
          {polygonError && (
            <p role="alert" className="mt-1 text-[9px] text-[#a63b34]">
              {polygonError}
            </p>
          )}
        </div>
      )}
      {geometryIssues.length > 0 && (
        <div className="absolute left-4 top-4 z-10 max-h-36 max-w-[min(420px,80%)] overflow-y-auto rounded-md border border-[#f0c7c3] bg-white/95 px-3 py-2 shadow-sm">
          <p className="text-[10px] font-semibold text-[#a63b34]">
            Geometry warnings · {geometryIssues.length}
          </p>
          <ul className="mt-1 space-y-0.5 text-[9px] leading-4 text-[#96514c]">
            {geometryIssues.slice(0, 5).map((issue: GeometryIssue, index) => (
              <li key={`${issue.code}-${issue.elementIds.join("-")}-${index}`}>
                {issue.message}
              </li>
            ))}
            {geometryIssues.length > 5 && (
              <li>And {geometryIssues.length - 5} more…</li>
            )}
          </ul>
        </div>
      )}
      <div className="absolute bottom-3 right-3 flex items-center overflow-hidden rounded-md border border-[#dfe5ec] bg-white shadow-sm">
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoom((current) => Math.max(MIN_ZOOM, current / 1.2))}
          className="h-8 w-8 text-sm font-semibold text-[#536176] hover:bg-[#f5f7fa]"
        >
          −
        </button>
        <button
          type="button"
          aria-label="Fit floor to canvas"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="h-8 min-w-12 border-x border-[#edf0f4] px-2 text-[10px] font-medium text-[#68778a] hover:bg-[#f5f7fa]"
        >
          Fit
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoom((current) => Math.min(MAX_ZOOM, current * 1.2))}
          className="h-8 w-8 text-sm font-semibold text-[#536176] hover:bg-[#f5f7fa]"
        >
          +
        </button>
      </div>
    </div>
  );
}
