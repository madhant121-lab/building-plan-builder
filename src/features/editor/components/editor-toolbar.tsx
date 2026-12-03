"use client";

import { MEASUREMENT_UNITS, type MeasurementUnit } from "@/constants";
import type { EditorTool } from "@/features/editor/geometry/canvas";

const tools: { id: EditorTool; label: string; shortcut: string }[] = [
  { id: "select", label: "Select", shortcut: "V" },
  { id: "pan", label: "Pan", shortcut: "H" },
  { id: "dimension", label: "Dimension", shortcut: "M" },
  { id: "wall", label: "Wall", shortcut: "W" },
  { id: "room", label: "Room", shortcut: "R" },
  { id: "polygonRoom", label: "Freeform room", shortcut: "P" },
  { id: "rectangle", label: "Rectangle", shortcut: "G" },
  { id: "door", label: "Door", shortcut: "D" },
  { id: "window", label: "Window", shortcut: "N" },
  { id: "column", label: "Column", shortcut: "C" },
  { id: "staircase", label: "Stairs", shortcut: "S" },
  { id: "elevator", label: "Elevator", shortcut: "E" },
];

export default function EditorToolbar({
  tool,
  snapping,
  unit,
  onToolChange,
  onSnappingChange,
  onUnitChange,
}: {
  tool: EditorTool;
  snapping: boolean;
  unit: MeasurementUnit;
  onToolChange: (tool: EditorTool) => void;
  onSnappingChange: (snapping: boolean) => void;
  onUnitChange: (unit: MeasurementUnit) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-[#e5e9ef] bg-white px-4 py-2.5">
      {tools.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={tool === item.id}
          onClick={() => onToolChange(item.id)}
          className={`inline-flex h-9 items-center gap-2 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
            tool === item.id
              ? "border-[#b6d0f1] bg-[#edf5ff] text-[#1f5fbf]"
              : "border-transparent text-[#5b697b] hover:border-[#e1e7ef] hover:bg-[#f8fafc]"
          }`}
        >
          <span>{item.label}</span>
          <span className="hidden text-[9px] font-medium text-[#99a4b2] sm:inline">{item.shortcut}</span>
        </button>
      ))}
      <label className="ml-auto inline-flex h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-[11px] font-medium text-[#5b697b] hover:bg-[#f8fafc]">
        <input
          type="checkbox"
          checked={snapping}
          onChange={(event) => onSnappingChange(event.target.checked)}
          className="accent-[#1f5fbf]"
        />
        Snap to grid
      </label>
      <label className="inline-flex h-9 items-center gap-2 px-2 text-[11px] font-medium text-[#5b697b]">
        Units
        <select
          value={unit}
          onChange={(event) => onUnitChange(event.target.value as MeasurementUnit)}
          aria-label="Measurement display units"
          className="h-7 rounded border border-[#dfe5ec] bg-white px-2 text-[10px] text-[#344154]"
        >
          {MEASUREMENT_UNITS.map((measurementUnit) => (
            <option key={measurementUnit} value={measurementUnit}>
              {measurementUnit}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
