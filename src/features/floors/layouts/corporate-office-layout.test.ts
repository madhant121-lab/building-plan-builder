import assert from "node:assert/strict";
import test from "node:test";
import { createCorporateOfficeLayout } from "./corporate-office-layout.ts";

test("creates a distinct, bounded office plan for each of five floors", () => {
  for (let number = 1; number <= 5; number += 1) {
    const floor = { number, lengthMm: 30_000, widthMm: 24_000 };
    const elements = createCorporateOfficeLayout(floor);
    const rooms = elements.filter((element) => element.type === "room");

    assert.ok(rooms.length >= 12);
    assert.ok(elements.some((element) => element.type === "elevator"));
    assert.ok(elements.some((element) => element.type === "staircase"));

    for (const element of elements) {
      assert.ok(element.position.x >= 0);
      assert.ok(element.position.y >= 0);
      assert.ok(element.position.x + element.dimensions.lengthMm <= floor.lengthMm);
      assert.ok(element.position.y + element.dimensions.widthMm <= floor.widthMm);
    }

    for (const room of rooms) {
      assert.equal(room.geometry.length, 4);
      assert.equal(room.geometry[2]?.x, room.dimensions.lengthMm);
      assert.equal(room.geometry[2]?.y, room.dimensions.widthMm);
    }
  }

  const groundFloorNames = createCorporateOfficeLayout({
    number: 1,
    lengthMm: 30_000,
    widthMm: 24_000,
  }).map((element) => element.name);
  const executiveFloorNames = createCorporateOfficeLayout({
    number: 4,
    lengthMm: 30_000,
    widthMm: 24_000,
  }).map((element) => element.name);

  assert.ok(groundFloorNames.includes("Reception & Welcome"));
  assert.ok(executiveFloorNames.includes("Boardroom"));
  assert.notDeepEqual(groundFloorNames, executiveFloorNames);
});
