import type { MeasurementUnit } from "../../../constants/units.ts";
import {
  formatMeasurement,
  getElementPolygon,
  measureElement,
} from "../geometry/measurements.ts";
import type { EditorElement } from "../../../types/editor.ts";
import type { FloorSummary } from "../../../types/floor.ts";
import type { Point } from "../../../types/geometry.ts";

export type PaperSize = "A4" | "A3" | "A2";
export type PageOrientation = "portrait" | "landscape";
export type DrawingScale = 50 | 100 | 200 | 500;
export type DrawingPrecision = 0 | 1 | 2 | 3 | 4;

export interface DrawingPrintOptions {
  paperSize: PaperSize;
  orientation: PageOrientation;
  scaleDenominator: DrawingScale;
  title: string;
  designer: string;
  revision: string;
}

export interface DrawingExportInput {
  buildingName: string;
  floor: FloorSummary;
  elements: EditorElement[];
  unit: MeasurementUnit;
  precision?: DrawingPrecision;
}

const ELEMENT_STYLES: Record<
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

const PAPER_DIMENSIONS_MM: Record<PaperSize, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
  A2: { width: 420, height: 594 },
};

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    throw new Error("The drawing contains a non-finite coordinate or dimension.");
  }
  return value.toFixed(3).replace(/\.?0+$/, "");
}

function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function escapeHtml(value: string): string {
  return escapeXml(value);
}

function escapeDxfText(value: string): string {
  return Array.from(value.replace(/[\r\n\t]/g, " "), (character) => {
    const codePoint = character.codePointAt(0);
    if (codePoint === undefined || codePoint < 32) return "";
    if (character === "\\" || character === "%") {
      return `\\U+${codePoint.toString(16).toUpperCase().padStart(4, "0")}`;
    }
    if (codePoint > 126) {
      if (codePoint > 0xffff) {
        const adjusted = codePoint - 0x10000;
        const high = 0xd800 + (adjusted >> 10);
        const low = 0xdc00 + (adjusted & 0x3ff);
        return `\\U+${high.toString(16).toUpperCase()}\\U+${low.toString(16).toUpperCase()}`;
      }
      return `\\U+${codePoint.toString(16).toUpperCase().padStart(4, "0")}`;
    }
    return character;
  }).join("");
}

function getAnnotationUnit(
  element: EditorElement,
  fallback: MeasurementUnit,
): MeasurementUnit {
  const unit = element.properties.unit;
  return unit === "m" || unit === "cm" || unit === "mm" || unit === "ft" || unit === "in"
    ? unit
    : fallback;
}

function getElementLayer(type: EditorElement["type"]): string {
  switch (type) {
    case "wall":
      return "WALLS";
    case "room":
      return "ROOMS";
    case "door":
    case "window":
      return "OPENINGS";
    case "dimension":
      return "DIMENSIONS";
    case "text":
      return "ANNOTATIONS";
    case "column":
      return "COLUMNS";
    case "rectangle":
    case "staircase":
    case "elevator":
      return "FURNITURE";
  }
}

function svgElement(
  element: EditorElement,
  unit: MeasurementUnit,
  precision: DrawingPrecision,
): string {
  const { fill, stroke } = ELEMENT_STYLES[element.type];
  const width = element.dimensions.lengthMm;
  const height = element.dimensions.widthMm;
  const name = escapeXml(element.name || element.type);
  const transform =
    `translate(${formatNumber(element.position.x + width / 2)} ${formatNumber(element.position.y + height / 2)}) ` +
    `rotate(${formatNumber(element.rotation)})`;

  if (
    element.type === "dimension" &&
    element.properties.annotationType === "measurement"
  ) {
    const offsetMm = element.properties.offsetMm ?? 0;
    if (typeof offsetMm !== "number" || !Number.isFinite(offsetMm)) {
      throw new Error(`Dimension "${element.name || element.id}" has an invalid label offset.`);
    }
    const y = -offsetMm;
    const annotationUnit = getAnnotationUnit(element, unit);
    return `<g transform="${transform}" fill="none" stroke="#c2413b" stroke-width="45"><title>${name}</title><line x1="${formatNumber(-width / 2)}" y1="${formatNumber(y)}" x2="${formatNumber(width / 2)}" y2="${formatNumber(y)}" marker-start="url(#dimension-arrow)" marker-end="url(#dimension-arrow)"/><text x="0" y="${formatNumber(y - 120)}" fill="#9f302a" stroke="none" font-family="Arial,sans-serif" font-size="135" text-anchor="middle">${escapeXml(formatMeasurement(width, annotationUnit, precision))}</text></g>`;
  }

  const shape =
    element.type === "room" && element.geometry.length >= 3
      ? `<polygon points="${element.geometry.map((point) => `${formatNumber(point.x - width / 2)},${formatNumber(point.y - height / 2)}`).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="55"/>`
      : `<rect x="${formatNumber(-width / 2)}" y="${formatNumber(-height / 2)}" width="${formatNumber(width)}" height="${formatNumber(height)}" ${element.type === "column" ? `rx="${formatNumber(Math.min(width, height) * 0.15)}"` : ""} fill="${fill}" stroke="${stroke}" stroke-width="${element.type === "wall" ? "20" : "55"}"/>`;

  let details = "";
  if (element.type === "window") {
    details += `<line x1="${formatNumber(-width / 2)}" y1="0" x2="${formatNumber(width / 2)}" y2="0" stroke="${stroke}" stroke-width="45"/>`;
  } else if (element.type === "door") {
    details += `<line x1="${formatNumber(-width / 2)}" y1="${formatNumber(-height / 2)}" x2="${formatNumber(width / 2)}" y2="${formatNumber(height / 2)}" stroke="${stroke}" stroke-width="35"/>`;
  } else if (element.type === "staircase") {
    for (let index = 1; index <= 5; index += 1) {
      const x = -width / 2 + (index * width) / 6;
      details += `<line x1="${formatNumber(x)}" y1="${formatNumber(-height / 2)}" x2="${formatNumber(x)}" y2="${formatNumber(height / 2)}" stroke="${stroke}" stroke-width="35"/>`;
    }
  } else if (element.type === "elevator") {
    details += `<rect x="${formatNumber(-width * 0.32)}" y="${formatNumber(-height * 0.32)}" width="${formatNumber(width * 0.64)}" height="${formatNumber(height * 0.64)}" fill="none" stroke="${stroke}" stroke-width="35"/>`;
  }

  const textSize = Math.min(240, Math.max(90, Math.min(width, height) * 0.08));
  const label =
    element.type === "wall"
      ? formatMeasurement(width, unit, precision)
      : name;
  const labelText = `<text x="0" y="0" fill="#344154" font-family="Arial,sans-serif" font-size="${formatNumber(textSize)}" text-anchor="middle" dominant-baseline="middle">${escapeXml(label)}</text>`;
  const measurement = measureElement(element);
  const roomSummary =
    element.type === "room"
      ? `<text x="0" y="${formatNumber(textSize * 1.35)}" fill="#3c526e" font-family="Arial,sans-serif" font-size="${formatNumber(Math.max(80, textSize * 0.72))}" text-anchor="middle">A ${(measurement.areaMm2 / 1_000_000).toFixed(precision)} m² · P ${formatMeasurement(measurement.perimeterMm, unit, precision)}</text>`
      : "";

  return `<g transform="${transform}"><title>${name}</title>${shape}${details}${element.type !== "wall" ? labelText : ""}${roomSummary}</g>`;
}

export function createFloorPlanSvg(
  input: DrawingExportInput,
  scaleDenominator = 1,
): string {
  if (!Number.isFinite(scaleDenominator) || scaleDenominator <= 0) {
    throw new Error("The export scale must be a positive number.");
  }
  const { floor, elements } = input;
  const precision = input.precision ?? 2;
  const boundary =
    floor.boundary.length >= 3
      ? `<polygon points="${floor.boundary.map((point) => `${formatNumber(point.x)},${formatNumber(point.y)}`).join(" ")}" fill="#ffffff" stroke="#54647a" stroke-width="80"/>`
      : `<rect x="0" y="0" width="${formatNumber(floor.lengthMm)}" height="${formatNumber(floor.widthMm)}" fill="#ffffff" stroke="#54647a" stroke-width="80"/>`;
  const title = `${input.buildingName} — ${floor.name} floor plan`;
  const drawing = elements
    .map((element) => svgElement(element, input.unit, precision))
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:dc="http://purl.org/dc/elements/1.1/" width="${formatNumber(floor.lengthMm / scaleDenominator)}mm" height="${formatNumber(floor.widthMm / scaleDenominator)}mm" viewBox="0 0 ${formatNumber(floor.lengthMm)} ${formatNumber(floor.widthMm)}" role="img" aria-labelledby="drawing-title drawing-description"><title id="drawing-title">${escapeXml(title)}</title><desc id="drawing-description">Editable vector floor plan. Source geometry is in millimetres. Printed scale 1:${formatNumber(scaleDenominator)}.</desc><metadata><dc:title>${escapeXml(title)}</dc:title><dc:description>Floor boundary and elements in millimetres; exported at scale 1:${formatNumber(scaleDenominator)}.</dc:description></metadata><defs><marker id="dimension-arrow" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto-start-reverse" markerUnits="strokeWidth"><path d="M 0 0 L 8 4 L 0 8 z" fill="#c2413b"/></marker></defs>${boundary}${drawing}</svg>`;
}

function dxfPair(code: number, value: string | number): string {
  return `${code}\n${value}\n`;
}

function dxfLine(layer: string, start: Point, end: Point): string {
  return (
    dxfPair(0, "LINE") +
    dxfPair(100, "AcDbEntity") +
    dxfPair(8, layer) +
    dxfPair(100, "AcDbLine") +
    dxfPair(10, formatNumber(start.x)) +
    dxfPair(20, formatNumber(start.y)) +
    dxfPair(30, 0) +
    dxfPair(11, formatNumber(end.x)) +
    dxfPair(21, formatNumber(end.y)) +
    dxfPair(31, 0)
  );
}

function dxfPolyline(layer: string, points: Point[], closed: boolean): string {
  return (
    dxfPair(0, "LWPOLYLINE") +
    dxfPair(100, "AcDbEntity") +
    dxfPair(8, layer) +
    dxfPair(100, "AcDbPolyline") +
    dxfPair(90, points.length) +
    dxfPair(70, closed ? 1 : 0) +
    points
      .map(
        (point) =>
          dxfPair(10, formatNumber(point.x)) +
          dxfPair(20, formatNumber(point.y)),
      )
      .join("")
  );
}

function dxfText(
  layer: string,
  text: string,
  position: Point,
  height: number,
  rotation = 0,
): string {
  return (
    dxfPair(0, "TEXT") +
    dxfPair(100, "AcDbEntity") +
    dxfPair(8, layer) +
    dxfPair(100, "AcDbText") +
    dxfPair(10, formatNumber(position.x)) +
    dxfPair(20, formatNumber(position.y)) +
    dxfPair(30, 0) +
    dxfPair(40, formatNumber(height)) +
    dxfPair(1, escapeDxfText(text)) +
    dxfPair(50, formatNumber(rotation))
  );
}

function toDxfPoint(point: Point, floorHeightMm: number): Point {
  return { x: point.x, y: floorHeightMm - point.y };
}

function elementLocalToWorld(element: EditorElement, x: number, y: number): Point {
  const radians = (element.rotation * Math.PI) / 180;
  const center = {
    x: element.position.x + element.dimensions.lengthMm / 2,
    y: element.position.y + element.dimensions.widthMm / 2,
  };
  return {
    x: center.x + x * Math.cos(radians) - y * Math.sin(radians),
    y: center.y + x * Math.sin(radians) + y * Math.cos(radians),
  };
}

function dxfElement(
  element: EditorElement,
  floor: FloorSummary,
  unit: MeasurementUnit,
  precision: DrawingPrecision,
): string {
  const layer = getElementLayer(element.type);
  const polygon = getElementPolygon(element);
  if (element.type === "dimension" && element.properties.annotationType === "measurement") {
    const offsetMm = element.properties.offsetMm ?? 0;
    if (typeof offsetMm !== "number" || !Number.isFinite(offsetMm)) {
      throw new Error(`Dimension "${element.name || element.id}" has an invalid label offset.`);
    }
    const radians = (element.rotation * Math.PI) / 180;
    const center = {
      x: element.position.x + element.dimensions.lengthMm / 2,
      y: element.position.y + element.dimensions.widthMm / 2,
    };
    const halfLength = element.dimensions.lengthMm / 2;
    const offsetCenter = {
      x: center.x + Math.sin(radians) * offsetMm,
      y: center.y - Math.cos(radians) * offsetMm,
    };
    const worldStart = {
      x: offsetCenter.x - Math.cos(radians) * halfLength,
      y: offsetCenter.y - Math.sin(radians) * halfLength,
    };
    const worldEnd = {
      x: offsetCenter.x + Math.cos(radians) * halfLength,
      y: offsetCenter.y + Math.sin(radians) * halfLength,
    };
    const start = toDxfPoint(worldStart, floor.widthMm);
    const end = toDxfPoint(worldEnd, floor.widthMm);
    const labelPosition = toDxfPoint(
      { x: offsetCenter.x, y: offsetCenter.y - 120 },
      floor.widthMm,
    );
    const annotationUnit = getAnnotationUnit(element, unit);
    const arrowLength = 140;
    const arrowLines = [worldStart, worldEnd]
      .map((tip, index) => {
        const inwardAngle = radians + (index === 0 ? 0 : Math.PI);
        const first = {
          x: tip.x + Math.cos(inwardAngle - Math.PI / 6) * arrowLength,
          y: tip.y + Math.sin(inwardAngle - Math.PI / 6) * arrowLength,
        };
        const second = {
          x: tip.x + Math.cos(inwardAngle + Math.PI / 6) * arrowLength,
          y: tip.y + Math.sin(inwardAngle + Math.PI / 6) * arrowLength,
        };
        return (
          dxfLine(
            layer,
            toDxfPoint(tip, floor.widthMm),
            toDxfPoint(first, floor.widthMm),
          ) +
          dxfLine(
            layer,
            toDxfPoint(tip, floor.widthMm),
            toDxfPoint(second, floor.widthMm),
          )
        );
      })
      .join("");
    return (
      dxfLine(layer, start, end) +
      arrowLines +
      dxfText(
        layer,
        formatMeasurement(element.dimensions.lengthMm, annotationUnit, precision),
        labelPosition,
        135,
        -element.rotation,
      )
    );
  }

  let output = dxfPolyline(
    layer,
    polygon.map((point) => toDxfPoint(point, floor.widthMm)),
    true,
  );
  const width = element.dimensions.lengthMm;
  const height = element.dimensions.widthMm;
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    dxfLine(
      layer,
      toDxfPoint(elementLocalToWorld(element, x1, y1), floor.widthMm),
      toDxfPoint(elementLocalToWorld(element, x2, y2), floor.widthMm),
    );
  if (element.type === "window") {
    output += line(-width / 2, 0, width / 2, 0);
  } else if (element.type === "door") {
    output += line(-width / 2, -height / 2, width / 2, height / 2);
  } else if (element.type === "staircase") {
    for (let index = 1; index <= 5; index += 1) {
      const x = -width / 2 + (index * width) / 6;
      output += line(x, -height / 2, x, height / 2);
    }
  } else if (element.type === "elevator") {
    const insetX = width * 0.32;
    const insetY = height * 0.32;
    const insetCoordinates: [number, number][] = [
      [-insetX, -insetY],
      [insetX, -insetY],
      [insetX, insetY],
      [-insetX, insetY],
    ];
    const inset = insetCoordinates.map(([x, y]) =>
      elementLocalToWorld(element, x, y),
    );
    output += dxfPolyline(
      layer,
      inset.map((point) => toDxfPoint(point, floor.widthMm)),
      true,
    );
  }
  if (element.type !== "wall") {
    const center = toDxfPoint(
      {
        x: element.position.x + element.dimensions.lengthMm / 2,
        y: element.position.y + element.dimensions.widthMm / 2,
      },
      floor.widthMm,
    );
    output += dxfText(
      layer,
      element.name || element.type,
      center,
      Math.max(90, Math.min(240, Math.min(element.dimensions.lengthMm, element.dimensions.widthMm) * 0.08)),
      -element.rotation,
    );
  }
  return output;
}

export function createFloorPlanDxf(input: DrawingExportInput): string {
  const { floor, elements } = input;
  const precision = input.precision ?? 2;
  const layers = [
    "BOUNDARY",
    "WALLS",
    "ROOMS",
    "OPENINGS",
    "COLUMNS",
    "FURNITURE",
    "DIMENSIONS",
    "ANNOTATIONS",
  ];
  const header =
    dxfPair(0, "SECTION") +
    dxfPair(2, "HEADER") +
    dxfPair(9, "$ACADVER") +
    dxfPair(1, "AC1015") +
    dxfPair(9, "$INSUNITS") +
    dxfPair(70, 4) +
    dxfPair(9, "$MEASUREMENT") +
    dxfPair(70, 1) +
    dxfPair(0, "ENDSEC");
  const table =
    dxfPair(0, "SECTION") +
    dxfPair(2, "TABLES") +
    dxfPair(0, "TABLE") +
    dxfPair(2, "LAYER") +
    dxfPair(70, layers.length) +
    layers
      .map(
        (layer) =>
          dxfPair(0, "LAYER") +
          dxfPair(100, "AcDbSymbolTableRecord") +
          dxfPair(100, "AcDbLayerTableRecord") +
          dxfPair(2, layer) +
          dxfPair(70, 0) +
          dxfPair(62, 7) +
          dxfPair(6, "CONTINUOUS"),
      )
      .join("") +
    dxfPair(0, "ENDTAB") +
    dxfPair(0, "ENDSEC");
  const boundaryPoints =
    floor.boundary.length >= 3
      ? floor.boundary
      : [
          { x: 0, y: 0 },
          { x: floor.lengthMm, y: 0 },
          { x: floor.lengthMm, y: floor.widthMm },
          { x: 0, y: floor.widthMm },
        ];
  const entities =
    dxfPair(0, "SECTION") +
    dxfPair(2, "ENTITIES") +
    dxfPolyline(
      "BOUNDARY",
      boundaryPoints.map((point) => toDxfPoint(point, floor.widthMm)),
      true,
    ) +
    elements
      .map((element) => dxfElement(element, floor, input.unit, precision))
      .join("") +
    dxfPair(0, "ENDSEC") +
    dxfPair(0, "EOF");
  return header + table + entities;
}

function getPaperDimensions(
  paperSize: PaperSize,
  orientation: PageOrientation,
) {
  const dimensions = PAPER_DIMENSIONS_MM[paperSize];
  return orientation === "landscape"
    ? { widthMm: dimensions.height, heightMm: dimensions.width }
    : { widthMm: dimensions.width, heightMm: dimensions.height };
}

export function drawingFitsPage(
  floor: FloorSummary,
  options: Pick<DrawingPrintOptions, "paperSize" | "orientation" | "scaleDenominator">,
): boolean {
  const page = getPaperDimensions(options.paperSize, options.orientation);
  const drawingWidthMm = floor.lengthMm / options.scaleDenominator;
  const drawingHeightMm = floor.widthMm / options.scaleDenominator;
  const printableWidthMm = page.widthMm - 24;
  const printableHeightMm = page.heightMm - 68;
  return drawingWidthMm <= printableWidthMm && drawingHeightMm <= printableHeightMm;
}

function getLegend(input: DrawingExportInput): string {
  const types = [...new Set(input.elements.map((element) => element.type))];
  return types
    .map((type) => {
      const style = ELEMENT_STYLES[type];
      return `<span class="legend-item"><i style="background:${style.fill};border-color:${style.stroke}"></i>${escapeHtml(type.replaceAll("_", " "))}</span>`;
    })
    .join("");
}

export function createPrintDocument(
  input: DrawingExportInput,
  options: DrawingPrintOptions,
): string {
  if (!drawingFitsPage(input.floor, options)) {
    throw new Error("The selected scale does not fit the floor plan on this page. Choose a smaller scale denominator or larger page.");
  }
  const page = getPaperDimensions(options.paperSize, options.orientation);
  const svg = createFloorPlanSvg(input, options.scaleDenominator);
  const precision = input.precision ?? 2;
  const title = options.title.trim() || `${input.buildingName} — ${input.floor.name} floor plan`;
  const scaleBarLengthMm = Math.min(
    10_000 / options.scaleDenominator,
    20,
  );
  const scaleBarRealLengthMm = scaleBarLengthMm * options.scaleDenominator;
  const scaleBarLabel = formatMeasurement(
    scaleBarRealLengthMm,
    input.unit,
    precision,
  );
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>@page{size:${options.paperSize} ${options.orientation};margin:12mm}*{box-sizing:border-box}html,body{margin:0;padding:0;color:#111;font-family:Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}.sheet{width:100%;height:${formatNumber(page.heightMm - 24)}mm;display:flex;flex-direction:column;gap:3mm}.header{height:12mm;display:flex;align-items:center;justify-content:space-between;border-bottom:.3mm solid #333;font-size:3mm}.header h1{margin:0;font-size:4mm}.drawing{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden}.drawing svg{display:block;max-width:100%;max-height:100%}.title-block{height:22mm;border:.3mm solid #333;display:grid;grid-template-columns:2fr 1fr 1fr}.title-block>div{padding:2mm 3mm;border-right:.2mm solid #888;font-size:2.5mm}.title-block>div:last-child{border-right:0}.label{display:block;margin-bottom:1mm;color:#555;font-size:2mm;text-transform:uppercase}.legend{display:flex;flex-wrap:wrap;gap:1mm 4mm}.legend-item{display:inline-flex;align-items:center;gap:1mm;text-transform:capitalize}.legend-item i{width:3mm;height:3mm;border:.3mm solid;display:inline-block}.scale-indicator{display:flex;align-items:center;gap:2mm}.scale-bar{width:${formatNumber(scaleBarLengthMm)}mm;max-width:20mm;border-top:.4mm solid #111;position:relative}.scale-bar:before,.scale-bar:after{content:"";position:absolute;top:-1mm;height:1.6mm;border-left:.4mm solid #111}.scale-bar:before{left:0}.scale-bar:after{right:0}@media screen{body{padding:12mm;background:#e8ebef}.sheet{max-width:${formatNumber(page.widthMm - 24)}mm;margin:0 auto;padding:0;background:#fff;box-shadow:0 1mm 5mm #0002}}</style></head><body><main class="sheet"><header class="header"><h1>${escapeHtml(title)}</h1><span>North ↑</span></header><section class="drawing">${svg}</section><footer class="title-block"><div><span class="label">Building · Floor</span>${escapeHtml(input.buildingName)} · ${escapeHtml(input.floor.name)} (${input.floor.number})<div class="legend">${getLegend(input)}</div></div><div><span class="label">Designer · Revision</span>${escapeHtml(options.designer || "—")} · ${escapeHtml(options.revision || "—")}<div class="scale-indicator"><span class="scale-bar"></span>${escapeHtml(scaleBarLabel)}</div></div><div><span class="label">Drawing scale · Sheet</span>1:${options.scaleDenominator} · ${options.paperSize} ${options.orientation}<br>${escapeHtml(new Date().toLocaleDateString())}</div></footer></main></body></html>`;
}

export function downloadTextFile(
  contents: string,
  filename: string,
  mimeType: string,
): void {
  const blob = new Blob([contents], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function openPrintPreview(html: string): void {
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    throw new Error("The print preview was blocked. Allow pop-ups for this site and try again.");
  }
  printWindow.opener = null;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  window.setTimeout(() => {
    if (printWindow.closed) return;
    printWindow.focus();
    printWindow.print();
  }, 250);
}

