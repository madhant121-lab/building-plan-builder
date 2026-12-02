"use client";

import { FormEvent, useState } from "react";
import { DESIGN_STATUSES, MM_PER_UNIT, type DesignStatus } from "@/constants";
import type { BuildingSummary } from "@/types/building";
import type { FloorSummary } from "@/types/floor";

export interface FloorInput {
  name: string;
  number: number;
  heightMm: number;
  lengthMm: number;
  widthMm: number;
  boundary: FloorSummary["boundary"];
  status: DesignStatus;
}

const STATUS_LABELS: Record<DesignStatus, string> = {
  draft: "Draft",
  in_progress: "In progress",
  completed: "Completed",
};

const fieldClass =
  "h-10 w-full rounded-md border border-[#dfe5ec] bg-white px-3 text-sm text-[#253143] outline-none focus:border-[#80a9e3] focus:ring-2 focus:ring-[#e8f1fd]";

function toDisplay(valueMm: number, unit: BuildingSummary["unit"]): number {
  const value = valueMm / MM_PER_UNIT[unit];
  return Number(value.toFixed(3));
}

function toMm(value: string, unit: BuildingSummary["unit"]): number {
  return Number(value) * MM_PER_UNIT[unit];
}

export default function FloorForm({
  building,
  floor,
  floorNumbers,
  onCancel,
  onSave,
}: {
  building: BuildingSummary;
  floor: FloorSummary | null;
  floorNumbers: number[];
  onCancel: () => void;
  onSave: (input: FloorInput) => Promise<void>;
}) {
  const [name, setName] = useState(floor?.name ?? "");
  const [number, setNumber] = useState(
    floor?.number ??
      Math.max(0, ...floorNumbers) + 1,
  );
  const [height, setHeight] = useState(
    toDisplay(
      floor?.heightMm ?? building.totalHeightMm / Math.max(building.floorCount, 1),
      building.unit,
    ),
  );
  const [length, setLength] = useState(
    toDisplay(floor?.lengthMm ?? building.lengthMm, building.unit),
  );
  const [width, setWidth] = useState(
    toDisplay(floor?.widthMm ?? building.widthMm, building.unit),
  );
  const [status, setStatus] = useState<DesignStatus>(floor?.status ?? "draft");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        number: Math.floor(number),
        heightMm: toMm(String(height), building.unit),
        lengthMm: toMm(String(length), building.unit),
        widthMm: toMm(String(width), building.unit),
        boundary: floor?.boundary.length
          ? floor.boundary
          : building.boundary,
        status,
      });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save this floor.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#172234]/40 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onCancel();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="floor-form-title"
        className="w-full max-w-xl rounded-xl border border-[#e4e9ef] bg-white p-5 shadow-xl sm:p-6"
      >
        <div className="mb-5">
          <h2 id="floor-form-title" className="text-lg font-semibold text-[#253143]">
            {floor ? "Edit floor" : "Add a floor"}
          </h2>
          <p className="mt-1 text-xs text-[#8792a0]">
            Measurements are stored in millimetres and displayed in {building.unit}.
          </p>
        </div>
        {error && (
          <p role="alert" className="mb-4 rounded-md bg-[#fff4f2] px-3 py-2 text-xs text-[#a63b34]">
            {error}
          </p>
        )}
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_130px]">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[#465366]">Floor name</span>
              <input
                required
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={fieldClass}
                placeholder="e.g. Reception"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[#465366]">Floor number</span>
              <input
                required
                type="number"
                min="1"
                max="10000"
                step="1"
                value={number}
                onChange={(event) => setNumber(Number(event.target.value))}
                className={fieldClass}
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <MeasurementField label={`Height (${building.unit})`} value={height} onChange={setHeight} />
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[#465366]">Design status</span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as DesignStatus)}
                className={fieldClass}
              >
                {DESIGN_STATUSES.map((value) => (
                  <option key={value} value={value}>{STATUS_LABELS[value]}</option>
                ))}
              </select>
            </label>
            <MeasurementField label={`Length (${building.unit})`} value={length} onChange={setLength} />
            <MeasurementField label={`Width (${building.unit})`} value={width} onChange={setWidth} />
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-[#edf0f4] pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="rounded-md border border-[#dfe5ec] px-4 py-2.5 text-xs font-semibold text-[#536176] hover:bg-[#f7f9fc] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[#1f5fbf] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#174c9d] disabled:opacity-50"
            >
              {saving ? "Saving..." : floor ? "Save changes" : "Create floor"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function MeasurementField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-[#465366]">{label}</span>
      <input
        required
        type="number"
        min="0.001"
        step="any"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className={fieldClass}
      />
    </label>
  );
}
