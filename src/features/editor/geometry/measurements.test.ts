import assert from "node:assert/strict";
import test from "node:test";
import type { EditorElement } from "@/types/editor";
import {
  analyzeFloorGeometry,
  formatMeasurement,
  measureElement,
  snapPointToWalls,
} from "./measurements.ts";

function element(
  id: string,
  type: EditorElement["type"],
  x: number,
  y: number,
  lengthMm: number,
  widthMm: number,
  rotation = 0,
): EditorElement {
  return {
    id,
    type,
    name: type,
    geometry: [],
    dimensions: { lengthMm, widthMm },
    position: { x, y },
    rotation,
    properties: {},
  };
}

const boundary = [
  { x: 0, y: 0 },
  { x: 10_000, y: 0 },
  { x: 10_000, y: 8_000 },
  { x: 0, y: 8_000 },
];

test("room measurements use millimetre geometry and calculate area/perimeter", () => {
  const room = element("room", "room", 1_000, 2_000, 4_000, 3_000, 90);
  const measurement = measureElement(room);
  assert.equal(measurement.areaMm2, 12_000_000);
  assert.equal(measurement.perimeterMm, 14_000);
  assert.equal(formatMeasurement(1_000, "m"), "1 m");
  assert.equal(formatMeasurement(304.8, "ft"), "1 ft");
  assert.equal(formatMeasurement(25.4, "in"), "1 in");
});

test("custom room outlines use their real polygon area and perimeter", () => {
  const room = element("room", "room", 1_000, 2_000, 4_000, 3_000);
  room.geometry = [
    { x: 0, y: 0 },
    { x: 4_000, y: 0 },
    { x: 0, y: 3_000 },
  ];
  const measurement = measureElement(room);
  assert.equal(measurement.areaMm2, 6_000_000);
  assert.equal(measurement.perimeterMm, 12_000);
});

test("self-intersecting room outlines are reported as invalid geometry", () => {
  const room = element("room", "room", 1_000, 2_000, 4_000, 3_000);
  room.geometry = [
    { x: 0, y: 0 },
    { x: 4_000, y: 3_000 },
    { x: 0, y: 3_000 },
    { x: 4_000, y: 0 },
  ];
  const results = analyzeFloorGeometry([room], boundary, 10_000, 8_000);
  assert.ok(results.some((issue) => issue.code === "invalid-dimensions"));

  room.geometry = [
    { x: 0, y: 0 },
    { x: 2_000, y: 0 },
    { x: 4_000, y: 0 },
  ];
  const degenerate = analyzeFloorGeometry([room], boundary, 10_000, 8_000);
  assert.ok(degenerate.some((issue) => issue.code === "invalid-dimensions"));
});

test("wall snapping connects endpoints and projects to wall intersections", () => {
  const horizontal = element("wall-a", "wall", 1_000, 3_925, 4_000, 150);
  const vertical = element("wall-b", "wall", 1_000, 3_925, 4_000, 150, 90);
  const intersection = snapPointToWalls({ x: 2_990, y: 3_990 }, [horizontal, vertical], 100);
  assert.ok(Math.abs(intersection.x - 3_000) < 1);
  assert.ok(Math.abs(intersection.y - 4_000) < 1);
  const endpoint = snapPointToWalls({ x: 1_020, y: 3_950 }, [horizontal], 100);
  assert.ok(Math.abs(endpoint.x - 1_000) < 1);
  assert.ok(Math.abs(endpoint.y - 4_000) < 1);
});

test("geometry analysis reports outside elements, overlaps, and unattached openings", () => {
  const results = analyzeFloorGeometry(
    [
      element("outside", "column", 9_800, 1_000, 500, 500),
      element("first", "column", 2_000, 2_000, 1_000, 1_000),
      element("second", "column", 2_500, 2_500, 1_000, 1_000),
      element("door", "door", 5_000, 5_000, 900, 200),
    ],
    boundary,
    10_000,
    8_000,
  );
  assert.ok(results.some((issue) => issue.code === "outside-boundary"));
  assert.ok(results.some((issue) => issue.code === "overlap"));
  assert.ok(results.some((issue) => issue.code === "opening-off-wall"));
});

test("a door aligned on a wall is not flagged as off-wall or overlapping it", () => {
  const wall = element("wall", "wall", 1_000, 3_925, 4_000, 150);
  const door = element("door", "door", 2_500, 3_550, 900, 900);
  const results = analyzeFloorGeometry([wall, door], boundary, 10_000, 8_000);
  assert.ok(!results.some((issue) => issue.code === "opening-off-wall"));
  assert.ok(!results.some((issue) => issue.code === "overlap"));
});

test("wall intersections are allowed while duplicate overlapping walls are reported", () => {
  const horizontal = element("wall-a", "wall", 1_000, 3_925, 4_000, 150);
  const crossing = element("wall-b", "wall", 1_000, 3_925, 4_000, 150, 90);
  const duplicate = element("wall-c", "wall", 1_000, 3_925, 4_000, 150);
  const intersections = analyzeFloorGeometry(
    [horizontal, crossing],
    boundary,
    10_000,
    8_000,
  );
  const duplicates = analyzeFloorGeometry(
    [horizontal, duplicate],
    boundary,
    10_000,
    8_000,
  );
  assert.ok(!intersections.some((issue) => issue.code === "overlap"));
  assert.ok(duplicates.some((issue) => issue.code === "overlap"));
});
