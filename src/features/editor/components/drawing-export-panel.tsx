"use client";

import { useState } from "react";
import {
  createFloorPlanDxf,
  createFloorPlanSvg,
  createPrintDocument,
  downloadTextFile,
  drawingFitsPage,
  openPrintPreview,
  type DrawingPrecision,
  type DrawingPrintOptions,
} from "@/features/editor/exports/drawing-export";
import type { MeasurementUnit } from "@/constants";
import type { EditorElement } from "@/types/editor";
import type { FloorSummary } from "@/types/floor";

const fieldClass =
  "h-8 w-full rounded-md border border-[#dfe5ec] bg-white px-2.5 text-xs text-[#344154]";

function safeFilename(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase() || "floor-plan";
}

export default function DrawingExportPanel({
  buildingName,
  floor,
  elements,
  unit,
  onClose,
}: {
  buildingName: string;
  floor: FloorSummary;
  elements: EditorElement[];
  unit: MeasurementUnit;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<DrawingPrintOptions>({
    paperSize: "A3",
    orientation: "landscape",
    scaleDenominator: 100,
    title: `${buildingName} — ${floor.name} floor plan`,
    designer: "",
    revision: "",
  });
  const [precision, setPrecision] = useState<DrawingPrecision>(2);
  const [error, setError] = useState("");
  const exportInput = { buildingName, floor, elements, unit, precision };
  const fitsPage = drawingFitsPage(floor, options);
  const filename = safeFilename(`${buildingName}-${floor.name}`);

  function updateOptions(changes: Partial<DrawingPrintOptions>) {
    setOptions((current) => ({ ...current, ...changes }));
    setError("");
  }

  function exportFile(format: "svg" | "dxf") {
    try {
      const contents =
        format === "svg"
          ? createFloorPlanSvg(exportInput)
          : createFloorPlanDxf(exportInput);
      downloadTextFile(
        contents,
        `${filename}.${format}`,
        format === "svg" ? "image/svg+xml;charset=utf-8" : "application/dxf",
      );
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to export this drawing.");
    }
  }

  function print() {
    try {
      openPrintPreview(createPrintDocument(exportInput, options));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to open print preview.");
    }
  }

  return (
    <aside
      aria-label="Drawing export and print setup"
      className="absolute inset-y-0 right-0 z-20 flex w-[min(360px,92vw)] flex-col border-l border-[#e5e9ef] bg-white shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-[#edf0f4] px-4 py-4">
        <div>
          <h2 className="text-sm font-semibold text-[#334155]">Export drawing</h2>
          <p className="mt-1 text-[10px] text-[#8a95a3]">
            Vector files use real-world millimetre geometry.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close export panel"
          className="rounded-md px-2 py-1.5 text-sm text-[#7b8795] hover:bg-[#f5f7fa]"
        >
          ×
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <section className="space-y-2">
          <h3 className="text-[10px] font-semibold uppercase tracking-wide text-[#8591a0]">
            Vector formats
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => exportFile("svg")}
              className="h-9 rounded-md border border-[#dfe5ec] text-xs font-semibold text-[#40516a] hover:bg-[#f7f9fc]"
            >
              Download SVG
            </button>
            <button
              type="button"
              onClick={() => exportFile("dxf")}
              className="h-9 rounded-md border border-[#dfe5ec] text-xs font-semibold text-[#40516a] hover:bg-[#f7f9fc]"
            >
              Download DXF
            </button>
          </div>
          <p className="text-[10px] leading-4 text-[#8994a2]">
            SVG remains editable. DXF contains millimetre geometry, element-category layers, and dimension labels. DWG is not supported.
          </p>
        </section>

        <section className="space-y-3 border-t border-[#edf0f4] pt-4">
          <h3 className="text-[10px] font-semibold uppercase tracking-wide text-[#8591a0]">
            Print / PDF sheet
          </h3>
          <label className="block">
            <span className="mb-1 block text-[10px] font-medium text-[#718096]">Drawing title</span>
            <input
              className={fieldClass}
              maxLength={120}
              value={options.title}
              onChange={(event) => updateOptions({ title: event.target.value })}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="mb-1 block text-[10px] font-medium text-[#718096]">Designer</span>
              <input
                className={fieldClass}
                maxLength={80}
                value={options.designer}
                onChange={(event) => updateOptions({ designer: event.target.value })}
              />
            </label>
            <label>
              <span className="mb-1 block text-[10px] font-medium text-[#718096]">Revision</span>
              <input
                className={fieldClass}
                maxLength={40}
                value={options.revision}
                onChange={(event) => updateOptions({ revision: event.target.value })}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="mb-1 block text-[10px] font-medium text-[#718096]">Paper</span>
              <select
                className={fieldClass}
                value={options.paperSize}
                onChange={(event) =>
                  updateOptions({ paperSize: event.target.value as DrawingPrintOptions["paperSize"] })
                }
              >
                <option value="A4">A4</option>
                <option value="A3">A3</option>
                <option value="A2">A2</option>
              </select>
            </label>
            <label>
              <span className="mb-1 block text-[10px] font-medium text-[#718096]">Orientation</span>
              <select
                className={fieldClass}
                value={options.orientation}
                onChange={(event) =>
                  updateOptions({ orientation: event.target.value as DrawingPrintOptions["orientation"] })
                }
              >
                <option value="landscape">Landscape</option>
                <option value="portrait">Portrait</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="mb-1 block text-[10px] font-medium text-[#718096]">Scale</span>
              <select
                className={fieldClass}
                value={options.scaleDenominator}
                onChange={(event) =>
                  updateOptions({
                    scaleDenominator: Number(event.target.value) as DrawingPrintOptions["scaleDenominator"],
                  })
                }
              >
                <option value={50}>1:50</option>
                <option value={100}>1:100</option>
                <option value={200}>1:200</option>
                <option value={500}>1:500</option>
              </select>
            </label>
            <label>
              <span className="mb-1 block text-[10px] font-medium text-[#718096]">Precision</span>
              <select
                className={fieldClass}
                value={precision}
                onChange={(event) =>
                  setPrecision(Number(event.target.value) as DrawingPrecision)
                }
              >
                <option value={0}>0 decimals</option>
                <option value={1}>1 decimal</option>
                <option value={2}>2 decimals</option>
                <option value={3}>3 decimals</option>
                <option value={4}>4 decimals</option>
              </select>
            </label>
          </div>
          <p
            className={`text-[10px] leading-4 ${fitsPage ? "text-[#718096]" : "text-[#a63b34]"}`}
            role={fitsPage ? undefined : "alert"}
          >
            {fitsPage
              ? "The selected drawing scale fits the chosen page. In the print dialog, keep scale at 100% for the stated scale."
              : "This floor plan will not fit at this scale. Choose a larger sheet or smaller drawing scale."}
          </p>
        </section>
        {error && (
          <p role="alert" className="rounded-md bg-[#fff6f5] px-3 py-2 text-xs text-[#a63b34]">
            {error}
          </p>
        )}
      </div>

      <div className="border-t border-[#edf0f4] p-4">
        <button
          type="button"
          onClick={print}
          disabled={!fitsPage}
          className="h-9 w-full rounded-md bg-[#1f5fbf] text-xs font-semibold text-white hover:bg-[#174c9d] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Print / Save as PDF
        </button>
        <p className="mt-2 text-[10px] leading-4 text-[#8994a2]">
          Opens your browser print dialog; select “Save as PDF”. PDF generation and printer scaling are handled by the browser.
        </p>
      </div>
    </aside>
  );
}
