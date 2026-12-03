import type { EditorElement } from "@/types/editor";
import type { Point } from "@/types/geometry";
import { hasSelfIntersection, polygonAreaMm2 } from "../../geometry/polygon.ts";

export type EditorTool =
  | "select"
  | "pan"
  | "dimension"
  | "wall"
  | "room"
  | "polygonRoom"
  | "rectangle"
  | "door"
  | "window"
  | "column"
  | "staircase"
  | "elevator";

export interface CanvasRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function clampCanvasPosition(
  position: Point,
  viewport: { width: number; height: number },
  floor: { lengthMm: number; widthMm: number },
  scale: number,
): Point {
  const clampAxis = (
    offset: number,
    viewportSize: number,
    floorSize: number,
  ) => {
    const difference = viewportSize - floorSize * scale;
    if (difference >= 0) return difference / 2;
    const minimum = Math.min(0, difference);
    const maximum = Math.max(0, difference);
    return Math.max(minimum, Math.min(maximum, offset));
  };

  return {
    x: clampAxis(position.x, viewport.width, floor.lengthMm),
    y: clampAxis(position.y, viewport.height, floor.widthMm),
  };
}

export function getGridStep(pixelsPerMm: number): number {
  const targetMm = 18 / Math.max(pixelsPerMm, 0.00001);
  const magnitude = 10 ** Math.floor(Math.log10(targetMm));
  const normalized = targetMm / magnitude;
  const multiplier = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return multiplier * magnitude;
}

export function snapPoint(point: Point, stepMm: number): Point {
  return {
    x: Math.round(point.x / stepMm) * stepMm,
    y: Math.round(point.y / stepMm) * stepMm,
  };
}

export function getCanvasRect(
  first: Point,
  second: Point,
  minimumMm = 100,
): CanvasRect {
  return {
    x: Math.min(first.x, second.x),
    y: Math.min(first.y, second.y),
    width: Math.max(minimumMm, Math.abs(second.x - first.x)),
    height: Math.max(minimumMm, Math.abs(second.y - first.y)),
  };
}

export function createElementId(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createPolygonRoom(points: Point[]): EditorElement | null {
  const outline = points.filter(
    (point, index) =>
      index === 0 ||
      point.x !== points[index - 1]?.x ||
      point.y !== points[index - 1]?.y,
  );
  if (
    outline.length > 1 &&
    outline[0]?.x === outline[outline.length - 1]?.x &&
    outline[0]?.y === outline[outline.length - 1]?.y
  ) {
    outline.pop();
  }
  if (
    outline.length < 3 ||
    polygonAreaMm2(outline) === 0 ||
    hasSelfIntersection(outline)
  ) {
    return null;
  }

  const minX = Math.min(...outline.map((point) => point.x));
  const minY = Math.min(...outline.map((point) => point.y));
  const maxX = Math.max(...outline.map((point) => point.x));
  const maxY = Math.max(...outline.map((point) => point.y));
  return {
    id: createElementId(),
    type: "room",
    name: "Room",
    geometry: outline.map((point) => ({
      x: point.x - minX,
      y: point.y - minY,
    })),
    dimensions: { lengthMm: maxX - minX, widthMm: maxY - minY },
    position: { x: minX, y: minY },
    rotation: 0,
    properties: { roomType: "office" },
  };
}

export function createEditorElement(
  type: Exclude<EditorTool, "select" | "pan" | "polygonRoom">,
  first: Point,
  second: Point,
): EditorElement {
  const id = createElementId();
  const name = {
    wall: "Wall",
    dimension: "Dimension",
    room: "Room",
    rectangle: "Rectangle",
    door: "Door",
    window: "Window",
    column: "Column",
    staircase: "Stairs",
    elevator: "Elevator",
  }[type];
  const properties: Record<string, unknown> =
    type === "room"
      ? { roomType: "office" }
      : type === "wall"
        ? { thicknessMm: 150 }
        : type === "door"
          ? { swing: "inward" }
          : type === "window"
            ? { glazing: "double" }
            : type === "dimension"
              ? { annotationType: "measurement", unit: "m", offsetMm: 0 }
            : type === "staircase"
              ? { risers: 12 }
              : {};

  if (type === "wall") {
    const deltaX = second.x - first.x;
    const deltaY = second.y - first.y;
    const lengthMm = Math.max(100, Math.hypot(deltaX, deltaY));
    const widthMm = 150;
    const centerX = (first.x + second.x) / 2;
    const centerY = (first.y + second.y) / 2;
    return {
      id,
      type,
      name,
      geometry: [
        { x: 0, y: widthMm / 2 },
        { x: lengthMm, y: widthMm / 2 },
      ],
      dimensions: { lengthMm, widthMm },
      position: {
        x: centerX - lengthMm / 2,
        y: centerY - widthMm / 2,
      },
      rotation: (Math.atan2(deltaY, deltaX) * 180) / Math.PI,
      properties,
    };
  }

  if (type === "dimension") {
    const deltaX = second.x - first.x;
    const deltaY = second.y - first.y;
    const lengthMm = Math.max(1, Math.hypot(deltaX, deltaY));
    const centerX = (first.x + second.x) / 2;
    const centerY = (first.y + second.y) / 2;
    return {
      id,
      type,
      name,
      geometry: [
        { x: 0, y: 0 },
        { x: lengthMm, y: 0 },
      ],
      dimensions: { lengthMm, widthMm: 100 },
      position: { x: centerX - lengthMm / 2, y: centerY - 50 },
      rotation: (Math.atan2(deltaY, deltaX) * 180) / Math.PI,
      properties,
    };
  }

  const rect = getCanvasRect(first, second);
  return {
    id,
    type,
    name,
    geometry: [],
    dimensions: { lengthMm: rect.width, widthMm: rect.height },
    position: { x: rect.x, y: rect.y },
    rotation: 0,
    properties,
  };
}

export function updateProperties(
  element: EditorElement,
  changes: Record<string, unknown>,
): EditorElement {
  return {
    ...element,
    properties: { ...element.properties, ...changes },
  };
}
