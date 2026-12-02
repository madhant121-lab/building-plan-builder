import assert from "node:assert/strict";
import test from "node:test";
import type { EditorElement, FloorEditorData } from "@/types/editor";
import { FloorSaveConflictError, saveFloorSnapshot } from "./floor-autosave.ts";

const elements: EditorElement[] = [
  {
    id: "111111111111111111111111",
    type: "wall",
    name: "Wall",
    geometry: [],
    dimensions: { lengthMm: 2000, widthMm: 150 },
    position: { x: 1000, y: 2000 },
    rotation: 0,
    properties: { thicknessMm: 150 },
  },
];

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(status >= 400 ? data : { data }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function floorData(snapshot: EditorElement[], revision: number): FloorEditorData {
  return {
    revision,
    building: { id: "building", name: "Office", unit: "m" },
    floor: {
      id: "floor",
      buildingId: "building",
      name: "Ground",
      number: 1,
      heightMm: 3000,
      lengthMm: 10000,
      widthMm: 8000,
      boundary: [],
      status: "draft",
      areaMm2: 80_000_000,
      createdAt: "",
      updatedAt: "",
    },
    elements: snapshot,
  };
}

test("retries a transient request failure and saves with the supplied revision", async () => {
  let requests = 0;
  const result = await saveFloorSnapshot({
    url: "/elements",
    revision: 3,
    elements,
    delay: async () => {},
    fetcher: async (_input, init) => {
      requests += 1;
      assert.equal(init?.method, "PUT");
      assert.equal(JSON.parse(String(init?.body)).revision, 3);
      if (requests === 1) throw new TypeError("Network unavailable");
      return response({ elements, revision: 4 });
    },
  });

  assert.equal(requests, 2);
  assert.deepEqual(result, { revision: 4 });
});

test("recognizes an already-committed snapshot after a lost response without saving twice", async () => {
  let writes = 0;
  const result = await saveFloorSnapshot({
    url: "/elements",
    revision: 3,
    elements,
    delay: async () => {},
    fetcher: async (_input, init) => {
      if (init?.method === "PUT") {
        writes += 1;
        return writes === 1
          ? response({ error: "Revision changed" }, 409)
          : response({ elements, revision: 4 });
      }
      return response(floorData(elements, 4));
    },
  });

  assert.equal(writes, 1);
  assert.deepEqual(result, { revision: 4 });
});

test("rejects a stale session when the server has a different floor snapshot", async () => {
  const changed = [{ ...elements[0]!, name: "Concurrent edit" }];
  await assert.rejects(
    saveFloorSnapshot({
      url: "/elements",
      revision: 3,
      elements,
      delay: async () => {},
      fetcher: async (_input, init) =>
        init?.method === "PUT"
          ? response({ error: "This floor was changed in another session." }, 409)
          : response(floorData(changed, 4)),
    }),
    FloorSaveConflictError,
  );
});
