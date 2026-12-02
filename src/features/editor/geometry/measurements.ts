import {
  MM_PER_UNIT,
  type MeasurementUnit,
} from "../../../constants/units.ts";
import type { EditorElement } from "@/types/editor";
import type { Point } from "@/types/geometry";
import {
  hasSelfIntersection,
  polygonAreaMm2,
  polygonPerimeterMm,
} from "../../geometry/polygon.ts";

export type GeometryIssueCode =
  | "outside-boundary"
  | "overlap"
  | "opening-off-wall"
  | "invalid-dimensions";

export interface GeometryIssue {
  code: GeometryIssueCode;
  elementIds: string[];
  message: string;
}

export interface ElementMeasurement {
  lengthMm: number;
  widthMm: number;
  areaMm2: number;
  perimeterMm: number;
}

const GEOMETRY_EPSILON = 1;
const OPENING_ANGLE_TOLERANCE = 15;
const OPENING_POSITION_TOLERANCE_MM = 100;

export function distance(first: Point, second: Point): number {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

export function formatMeasurement(
  valueMm: number,
  unit: MeasurementUnit,
  precision = 2,
): string {
  const value = valueMm / MM_PER_UNIT[unit];
  return `${Number(value.toFixed(precision))} ${unit}`;
}

export function getElementPolygon(element: EditorElement): Point[] {
  const halfLength = element.dimensions.lengthMm / 2;
  const halfWidth = element.dimensions.widthMm / 2;
  const radians = (element.rotation * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const center = {
    x: element.position.x + halfLength,
    y: element.position.y + halfWidth,
  };

  const localPoints =
    element.type === "room" && element.geometry.length >= 3
      ? element.geometry.map((point) => ({
          x: point.x - halfLength,
          y: point.y - halfWidth,
        }))
      : [
          { x: -halfLength, y: -halfWidth },
          { x: halfLength, y: -halfWidth },
          { x: halfLength, y: halfWidth },
          { x: -halfLength, y: halfWidth },
        ];
  return localPoints.map((point) => ({
    x: center.x + point.x * cosine - point.y * sine,
    y: center.y + point.x * sine + point.y * cosine,
  }));
}

export function getWallCenterline(element: EditorElement): [Point, Point] {
  const radians = (element.rotation * Math.PI) / 180;
  const halfLength = element.dimensions.lengthMm / 2;
  const center = {
    x: element.position.x + halfLength,
    y: element.position.y + element.dimensions.widthMm / 2,
  };
  const direction = { x: Math.cos(radians), y: Math.sin(radians) };
  return [
    {
      x: center.x - direction.x * halfLength,
      y: center.y - direction.y * halfLength,
    },
    {
      x: center.x + direction.x * halfLength,
      y: center.y + direction.y * halfLength,
    },
  ];
}

export function measureElement(element: EditorElement): ElementMeasurement {
  const polygon = getElementPolygon(element);
  const lengthMm = element.dimensions.lengthMm;
  const widthMm = element.dimensions.widthMm;
  return {
    lengthMm,
    widthMm,
    areaMm2: polygonAreaMm2(polygon),
    perimeterMm: polygonPerimeterMm(polygon),
  };
}

function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (
    let currentIndex = 0, previousIndex = polygon.length - 1;
    currentIndex < polygon.length;
    previousIndex = currentIndex, currentIndex += 1
  ) {
    const current = polygon[currentIndex];
    const previous = polygon[previousIndex];
    if (!current || !previous) continue;
    const cross =
      (point.x - previous.x) * (current.y - previous.y) -
      (point.y - previous.y) * (current.x - previous.x);
    const within =
      point.x >= Math.min(previous.x, current.x) - GEOMETRY_EPSILON &&
      point.x <= Math.max(previous.x, current.x) + GEOMETRY_EPSILON &&
      point.y >= Math.min(previous.y, current.y) - GEOMETRY_EPSILON &&
      point.y <= Math.max(previous.y, current.y) + GEOMETRY_EPSILON;
    if (Math.abs(cross) <= GEOMETRY_EPSILON && within) return true;

    const intersects =
      current.y > point.y !== previous.y > point.y &&
      point.x <
        ((previous.x - current.x) * (point.y - current.y)) /
          (previous.y - current.y) +
          current.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

function projectPointToSegment(point: Point, start: Point, end: Point): Point {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  if (lengthSquared === 0) return start;
  const ratio = Math.max(
    0,
    Math.min(
      1,
      ((point.x - start.x) * deltaX + (point.y - start.y) * deltaY) /
        lengthSquared,
    ),
  );
  return { x: start.x + ratio * deltaX, y: start.y + ratio * deltaY };
}

function segmentIntersection(
  firstStart: Point,
  firstEnd: Point,
  secondStart: Point,
  secondEnd: Point,
): Point | null {
  const firstX = firstEnd.x - firstStart.x;
  const firstY = firstEnd.y - firstStart.y;
  const secondX = secondEnd.x - secondStart.x;
  const secondY = secondEnd.y - secondStart.y;
  const denominator = firstX * secondY - firstY * secondX;
  if (Math.abs(denominator) < GEOMETRY_EPSILON) return null;

  const offsetX = secondStart.x - firstStart.x;
  const offsetY = secondStart.y - firstStart.y;
  const firstRatio = (offsetX * secondY - offsetY * secondX) / denominator;
  const secondRatio = (offsetX * firstY - offsetY * firstX) / denominator;
  if (
    firstRatio < 0 ||
    firstRatio > 1 ||
    secondRatio < 0 ||
    secondRatio > 1
  ) {
    return null;
  }
  return {
    x: firstStart.x + firstRatio * firstX,
    y: firstStart.y + firstRatio * firstY,
  };
}

export function snapPointToWalls(
  point: Point,
  elements: EditorElement[],
  toleranceMm: number,
): Point {
  const walls = elements.filter((element) => element.type === "wall");
  const endpoints: Point[] = [];
  const projections: Point[] = [];
  const intersections: Point[] = [];
  for (const wall of walls) {
    const [start, end] = getWallCenterline(wall);
    endpoints.push(start, end);
    projections.push(projectPointToSegment(point, start, end));
  }
  for (let firstIndex = 0; firstIndex < walls.length; firstIndex += 1) {
    const first = walls[firstIndex];
    if (!first) continue;
    const [firstStart, firstEnd] = getWallCenterline(first);
    for (let secondIndex = firstIndex + 1; secondIndex < walls.length; secondIndex += 1) {
      const second = walls[secondIndex];
      if (!second) continue;
      const [secondStart, secondEnd] = getWallCenterline(second);
      const intersection = segmentIntersection(
        firstStart,
        firstEnd,
        secondStart,
        secondEnd,
      );
      if (intersection) {
        intersections.push(intersection);
      }
    }
  }

  const nearestWithinTolerance = (candidates: Point[]) =>
    candidates.reduce<{ point: Point; distance: number } | null>(
      (best, candidate) => {
        const candidateDistance = distance(point, candidate);
        return candidateDistance <= toleranceMm &&
          (!best || candidateDistance < best.distance)
          ? { point: candidate, distance: candidateDistance }
          : best;
      },
      null,
    )?.point;
  return (
    nearestWithinTolerance(intersections) ??
    nearestWithinTolerance(endpoints) ??
    nearestWithinTolerance(projections) ??
    point
  );
}

function polygonsOverlap(first: Point[], second: Point[]): boolean {
  for (const polygon of [first, second]) {
    for (let index = 0; index < polygon.length; index += 1) {
      const start = polygon[index];
      const end = polygon[(index + 1) % polygon.length];
      if (!start || !end) continue;
      const axis = { x: -(end.y - start.y), y: end.x - start.x };
      const firstProjection = first.map((point) => point.x * axis.x + point.y * axis.y);
      const secondProjection = second.map((point) => point.x * axis.x + point.y * axis.y);
      const firstMin = Math.min(...firstProjection);
      const firstMax = Math.max(...firstProjection);
      const secondMin = Math.min(...secondProjection);
      const secondMax = Math.max(...secondProjection);
      if (
        firstMax <= secondMin + GEOMETRY_EPSILON ||
        secondMax <= firstMin + GEOMETRY_EPSILON
      ) {
        return false;
      }
    }
  }
  return true;
}

function isOpeningOnWall(
  opening: EditorElement,
  wall: EditorElement,
): boolean {
  const [start, end] = getWallCenterline(wall);
  const center = {
    x: opening.position.x + opening.dimensions.lengthMm / 2,
    y: opening.position.y + opening.dimensions.widthMm / 2,
  };
  const projectedCenter = projectPointToSegment(center, start, end);
  const wallAngle =
    ((Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI + 360) %
    180;
  const openingAngle = ((opening.rotation % 180) + 180) % 180;
  const angleDifference = Math.min(
    Math.abs(wallAngle - openingAngle),
    180 - Math.abs(wallAngle - openingAngle),
  );
  const centerOffset = distance(center, projectedCenter);
  const openingHalfLength = opening.dimensions.lengthMm / 2;
  const [wallStart] = getWallCenterline(wall);
  const alongWall =
    (center.x - wallStart.x) * Math.cos((wall.rotation * Math.PI) / 180) +
    (center.y - wallStart.y) * Math.sin((wall.rotation * Math.PI) / 180);

  return (
    angleDifference <= OPENING_ANGLE_TOLERANCE &&
    centerOffset <=
      wall.dimensions.widthMm / 2 +
        opening.dimensions.widthMm / 2 +
        OPENING_POSITION_TOLERANCE_MM &&
    alongWall - openingHalfLength >= -OPENING_POSITION_TOLERANCE_MM &&
    alongWall + openingHalfLength <=
      wall.dimensions.lengthMm + OPENING_POSITION_TOLERANCE_MM &&
    opening.dimensions.lengthMm <=
      wall.dimensions.lengthMm + OPENING_POSITION_TOLERANCE_MM
  );
}

function isOpening(element: EditorElement): boolean {
  return element.type === "door" || element.type === "window";
}

function isDimensionAnnotation(element: EditorElement): boolean {
  return (
    element.type === "dimension" &&
    element.properties.annotationType === "measurement"
  );
}

function isValidElement(element: EditorElement): boolean {
  return (
    Number.isFinite(element.position.x) &&
    Number.isFinite(element.position.y) &&
    Number.isFinite(element.rotation) &&
    Number.isFinite(element.dimensions.lengthMm) &&
    Number.isFinite(element.dimensions.widthMm) &&
    element.dimensions.lengthMm > 0 &&
    element.dimensions.widthMm > 0 &&
    element.geometry.every(
      (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
    ) &&
    !(
      element.type === "room" &&
      element.geometry.length >= 3 &&
      hasSelfIntersection(element.geometry)
    ) &&
    !(
      element.type === "room" &&
      element.geometry.length >= 3 &&
      polygonAreaMm2(element.geometry) <= 0
    ) &&
    !(
      element.type === "room" &&
      element.geometry.length > 0 &&
      element.geometry.length < 3
    )
  );
}

export function analyzeFloorGeometry(
  elements: EditorElement[],
  boundary: Point[],
  floorLengthMm: number,
  floorWidthMm: number,
): GeometryIssue[] {
  const floorPolygon =
    boundary.length >= 3
      ? boundary
      : [
          { x: 0, y: 0 },
          { x: floorLengthMm, y: 0 },
          { x: floorLengthMm, y: floorWidthMm },
          { x: 0, y: floorWidthMm },
        ];
  const issues: GeometryIssue[] = [];
  const polygons = new Map<string, Point[]>();

  for (const element of elements) {
    if (isDimensionAnnotation(element) || element.type === "text") continue;
    if (!isValidElement(element)) {
      issues.push({
        code: "invalid-dimensions",
        elementIds: [element.id],
        message: `${element.name || element.type} has invalid or zero dimensions.`,
      });
      continue;
    }
    const polygon = getElementPolygon(element);
    polygons.set(element.id, polygon);
    const samples = [
      ...polygon,
      ...polygon.flatMap((point, index) => {
        const next = polygon[(index + 1) % polygon.length] ?? point;
        return [0.25, 0.5, 0.75].map((ratio) => ({
          x: point.x + (next.x - point.x) * ratio,
          y: point.y + (next.y - point.y) * ratio,
        }));
      }),
    ];
    if (
      samples.some((point) => !pointInPolygon(point, floorPolygon)) ||
      floorPolygon.some((point) => pointInPolygon(point, polygon))
    ) {
      issues.push({
        code: "outside-boundary",
        elementIds: [element.id],
        message: `${element.name || element.type} extends outside the floor boundary.`,
      });
    }
  }

  for (const element of elements.filter(isOpening)) {
    const onWall = elements.some(
      (wall) => wall.type === "wall" && isOpeningOnWall(element, wall),
    );
    if (!onWall) {
      issues.push({
        code: "opening-off-wall",
        elementIds: [element.id],
        message: `${element.name || element.type} is not positioned on a wall.`,
      });
    }
  }

  for (let firstIndex = 0; firstIndex < elements.length; firstIndex += 1) {
    const first = elements[firstIndex];
    if (!first || first.type === "room" || first.type === "text" || isDimensionAnnotation(first)) {
      continue;
    }
    const firstPolygon = polygons.get(first.id);
    if (!firstPolygon) continue;
    for (let secondIndex = firstIndex + 1; secondIndex < elements.length; secondIndex += 1) {
      const second = elements[secondIndex];
      if (!second || second.type === "room" || second.type === "text" || isDimensionAnnotation(second)) {
        continue;
      }
      if (first.type === "wall" && second.type === "wall") {
        const [firstStart, firstEnd] = getWallCenterline(first);
        const [secondStart, secondEnd] = getWallCenterline(second);
        if (
          segmentIntersection(firstStart, firstEnd, secondStart, secondEnd)
        ) {
          continue;
        }
      }
      if (first.type === "wall" && isOpening(second) && isOpeningOnWall(second, first)) {
        continue;
      }
      if (second.type === "wall" && isOpening(first) && isOpeningOnWall(first, second)) {
        continue;
      }
      const secondPolygon = polygons.get(second.id);
      if (secondPolygon && polygonsOverlap(firstPolygon, secondPolygon)) {
        issues.push({
          code: "overlap",
          elementIds: [first.id, second.id],
          message: `${first.name || first.type} overlaps ${second.name || second.type}.`,
        });
      }
    }
  }
  return issues;
}
