import assert from "node:assert/strict";
import test from "node:test";
import { clampCanvasPosition, createPolygonRoom } from "./canvas.ts";

test("a floor that fits the viewport stays centered while panning", () => {
  assert.deepEqual(
    clampCanvasPosition(
      { x: -1_000, y: 1_000 },
      { width: 800, height: 600 },
      { lengthMm: 1_000, widthMm: 1_000 },
      0.5,
    ),
    { x: 150, y: 50 },
  );
});

test("zoomed-in floor remains present while panning within its bounds", () => {
  assert.deepEqual(
    clampCanvasPosition(
      { x: 100, y: -2_000 },
      { width: 800, height: 600 },
      { lengthMm: 1_000, widthMm: 1_000 },
      2,
    ),
    { x: 0, y: -1_400 },
  );
});

test("freeform rooms retain an irregular outline in floor coordinates", () => {
  const room = createPolygonRoom([
    { x: 1_000, y: 2_000 },
    { x: 5_000, y: 2_000 },
    { x: 5_000, y: 4_000 },
    { x: 3_000, y: 4_000 },
    { x: 3_000, y: 6_000 },
    { x: 1_000, y: 6_000 },
  ]);

  assert.ok(room);
  assert.equal(room.type, "room");
  assert.deepEqual(room.position, { x: 1_000, y: 2_000 });
  assert.deepEqual(room.dimensions, { lengthMm: 4_000, widthMm: 4_000 });
  assert.deepEqual(room.geometry[3], { x: 2_000, y: 2_000 });
});

test("freeform rooms reject invalid outlines and remove a repeated closing point", () => {
  assert.equal(
    createPolygonRoom([
      { x: 0, y: 0 },
      { x: 2_000, y: 2_000 },
      { x: 0, y: 2_000 },
      { x: 2_000, y: 0 },
    ]),
    null,
  );
  const room = createPolygonRoom([
    { x: 0, y: 0 },
    { x: 2_000, y: 0 },
    { x: 2_000, y: 2_000 },
    { x: 0, y: 2_000 },
    { x: 0, y: 0 },
  ]);
  assert.equal(room?.geometry.length, 4);
});
