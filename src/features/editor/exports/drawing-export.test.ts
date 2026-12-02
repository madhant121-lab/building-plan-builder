import assert from "node:assert/strict";
import test from "node:test";
import type { EditorElement } from "../../../types/editor.ts";
import type { FloorSummary } from "../../../types/floor.ts";
import {
  createFloorPlanDxf,
  createFloorPlanSvg,
  createPrintDocument,
  drawingFitsPage,
  type DrawingPrintOptions,
} from "./drawing-export.ts";

const floor: FloorSummary = {
  id: "floor-id",
  buildingId: "building-id",
  name: "Ground",
  number: 1,
  heightMm: 3000,
  lengthMm: 10_000,
  widthMm: 8_000,
  boundary: [],
  status: "draft",
  areaMm2: 80_000_000,
  createdAt: "",
  updatedAt: "",
};

function element(
  type: EditorElement["type"],
  changes: Partial<EditorElement> = {},
): EditorElement {
  return {
    id: "111111111111111111111111",
    type,
    name: "Room",
    geometry: [],
    dimensions: { lengthMm: 4000, widthMm: 3000 },
    position: { x: 1000, y: 2000 },
    rotation: 0,
    properties: {},
    ...changes,
  };
}

const printOptions: DrawingPrintOptions = {
  paperSize: "A3",
  orientation: "landscape",
  scaleDenominator: 100,
  title: "Ground floor plan",
  designer: "A. Architect",
  revision: "C",
};

test("SVG export retains editable millimetre geometry and escapes metadata", () => {
  const svg = createFloorPlanSvg({
    buildingName: "R&D <North>",
    floor,
    elements: [element("wall", { name: "Wall & partition\u0001" })],
    unit: "m",
  });

  assert.match(svg, /width="10000mm" height="8000mm"/);
  assert.match(svg, /viewBox="0 0 10000 8000"/);
  assert.match(svg, /R&amp;D &lt;North&gt; — Ground floor plan/);
  assert.match(svg, /Wall &amp; partition/);
  assert.doesNotMatch(svg, /\u0001/);
  assert.match(svg, /<rect[^>]+stroke-width="20"/);
  assert.doesNotMatch(svg, /NaN|undefined/);
});

test("SVG export uses custom room polygon measurements instead of its bounding box", () => {
  const room = element("room", {
    geometry: [
      { x: 0, y: 0 },
      { x: 4000, y: 0 },
      { x: 0, y: 3000 },
    ],
  });
  const svg = createFloorPlanSvg({
    buildingName: "Studio",
    floor,
    elements: [room],
    unit: "m",
  });

  assert.match(svg, /A 6\.00 m² · P 12 m/);
  assert.match(svg, /<polygon points="-2000,-1500 2000,-1500 -2000,1500"/);
});

test("DXF export declares millimetres and separates geometry into named layers", () => {
  const dxf = createFloorPlanDxf({
    buildingName: "Studio",
    floor,
    elements: [
      element("wall", { name: "Wall" }),
      element("room", {
        name: "Café %\\",
        position: { x: 5000, y: 1000 },
      }),
    ],
    unit: "m",
  });

  assert.match(dxf, /\$INSUNITS\n70\n4\n/);
  assert.match(dxf, /\$ACADVER\n1\nAC1015\n/);
  assert.match(dxf, /8\nBOUNDARY\n/);
  assert.match(dxf, /8\nWALLS\n/);
  assert.match(dxf, /8\nROOMS\n/);
  assert.match(dxf, /0\nLWPOLYLINE\n/);
  assert.match(dxf, /0\nTEXT\n/);
  assert.match(dxf, /\\U\+00E9/);
  assert.match(dxf, /\\U\+0025\\U\+005C/);
  assert.match(dxf, /20\n6000\n/);
  assert.match(dxf, /0\nEOF\n$/);
});

test("dimension exports use the annotation unit, including exact inch conversion", () => {
  const dimension = element("dimension", {
    name: "Width",
    dimensions: { lengthMm: 1000, widthMm: 100 },
    properties: { annotationType: "measurement", unit: "in", offsetMm: 200 },
  });
  const input = {
    buildingName: "Studio",
    floor,
    elements: [dimension],
    unit: "m" as const,
  };

  assert.match(createFloorPlanSvg(input), /39\.37 in/);
  assert.match(createFloorPlanDxf(input), /39\.37 in/);
});

test("export precision changes formatted dimensions without changing source millimetres", () => {
  const dimension = element("dimension", {
    name: "Width",
    dimensions: { lengthMm: 1234, widthMm: 100 },
    properties: { annotationType: "measurement", unit: "m", offsetMm: 0 },
  });
  const input = {
    buildingName: "Studio",
    floor,
    elements: [dimension],
    unit: "m" as const,
  };
  const precise = { ...input, precision: 3 as const };

  assert.match(createFloorPlanSvg(input), /1\.23 m/);
  assert.match(createFloorPlanSvg(precise), /1\.234 m/);
  assert.match(createFloorPlanDxf(precise), /1\.234 m/);
});

test("DXF export retains door and window symbol linework", () => {
  const dxf = createFloorPlanDxf({
    buildingName: "Studio",
    floor,
    elements: [
      element("door", { name: "Entry door" }),
      element("window", {
        name: "Window",
        position: { x: 5000, y: 1000 },
      }),
    ],
    unit: "m",
  });

  assert.equal((dxf.match(/0\nLINE\n/g) ?? []).length, 2);
});

test("print sheet uses a fixed paper size and rejects scales that do not fit", () => {
  const options = { ...printOptions, paperSize: "A4" as const };
  assert.equal(drawingFitsPage(floor, { ...options, scaleDenominator: 50 }), false);
  assert.equal(drawingFitsPage(floor, { ...options, scaleDenominator: 100 }), true);

  const html = createPrintDocument(
    { buildingName: "Studio", floor, elements: [], unit: "m" },
    options,
  );
  assert.match(html, /@page\{size:A4 landscape;margin:12mm\}/);
  assert.match(html, /Studio · Ground \(1\)/);
  assert.match(html, /North ↑/);
  assert.match(html, /1:100 · A4 landscape/);
  assert.match(html, /width="100mm" height="80mm"/);
  assert.throws(
    () =>
      createPrintDocument(
        { buildingName: "Studio", floor, elements: [], unit: "m" },
        { ...options, scaleDenominator: 50 },
      ),
    /does not fit/,
  );
});
