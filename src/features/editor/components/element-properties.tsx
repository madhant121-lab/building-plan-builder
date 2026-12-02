"use client";

import {
  MEASUREMENT_UNITS,
  MM_PER_UNIT,
  ROOM_TYPES,
  type MeasurementUnit,
} from "@/constants";
import type { EditorElement } from "@/types/editor";
import type { ReactNode } from "react";

const fieldClass =
  "h-8 w-full rounded-md border border-[#dfe5ec] bg-white px-2.5 text-xs text-[#344154] outline-none focus:border-[#80a9e3] focus:ring-2 focus:ring-[#e8f1fd]";

function displayValue(valueMm: number, unit: MeasurementUnit): number {
  return Number((valueMm / MM_PER_UNIT[unit]).toFixed(3));
}

function PropertyField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wide text-[#8591a0]">
        {label}
      </span>
      {children}
    </label>
  );
}

export default function ElementProperties({
  element,
  unit,
  onChange,
  onDelete,
  onClose,
}: {
  element: EditorElement | null;
  unit: MeasurementUnit;
  onChange: (id: string, changes: Partial<EditorElement>) => void;
  onDelete: (id: string) => void;
  onClose?: () => void;
}) {
  if (!element) {
    return (
      <aside className="flex h-full flex-col border-l border-[#e5e9ef] bg-white">
        <div className="border-b border-[#edf0f4] px-4 py-4">
          <h2 className="text-xs font-semibold text-[#334155]">Properties</h2>
        </div>
        <div className="px-4 py-6">
          <p className="text-xs font-medium text-[#576579]">Nothing selected</p>
          <p className="mt-1.5 text-[11px] leading-5 text-[#8a95a3]">
            Select an item on the canvas to edit its position, dimensions, and details.
          </p>
        </div>
        <div className="mt-auto border-t border-[#edf0f4] p-4 text-[10px] leading-5 text-[#8a95a3]">
          Measurements are stored in millimetres. Display unit: {unit}.
        </div>
      </aside>
    );
  }

  const selected = element;
  const updateProperty = (key: string, value: unknown) => {
    const changes: Partial<EditorElement> = {
      properties: { ...selected.properties, [key]: value },
    };
    if (
      selected.type === "wall" &&
      key === "thicknessMm" &&
      typeof value === "number"
    ) {
      changes.dimensions = {
        ...selected.dimensions,
        widthMm: value,
      };
    }
    onChange(selected.id, changes);
  };

  function updateDimension(key: "lengthMm" | "widthMm", value: string) {
    if (value === "") return;
    const parsed = Number(value) * MM_PER_UNIT[unit];
    if (!Number.isFinite(parsed)) return;
    onChange(selected.id, {
      dimensions: { ...selected.dimensions, [key]: parsed },
    });
  }

  function updatePosition(axis: "x" | "y", value: string) {
    if (value === "") return;
    const parsed = Number(value) * MM_PER_UNIT[unit];
    if (!Number.isFinite(parsed)) return;
    onChange(selected.id, {
      position: { ...selected.position, [axis]: parsed },
    });
  }

  return (
    <aside className="flex h-full flex-col border-l border-[#e5e9ef] bg-white">
      <div className="flex items-center justify-between border-b border-[#edf0f4] px-4 py-4">
        <div>
          <h2 className="text-xs font-semibold text-[#334155]">Properties</h2>
          <p className="mt-1 text-[10px] capitalize text-[#8a95a3]">{element.type}</p>
        </div>
        <div className="flex items-center gap-1">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close properties"
              className="rounded-md px-2 py-1.5 text-sm text-[#7b8795] hover:bg-[#f5f7fa]"
            >
              ×
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(element.id)}
            className="rounded-md px-2.5 py-1.5 text-[10px] font-semibold text-[#a04c46] hover:bg-[#fff4f2]"
          >
            Delete
          </button>
        </div>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <PropertyField label="Name">
          <input
            value={element.name}
            maxLength={120}
            onChange={(event) => onChange(element.id, { name: event.target.value })}
            className={fieldClass}
          />
        </PropertyField>

        <section>
          <h3 className="mb-2.5 text-[10px] font-semibold uppercase tracking-wide text-[#8591a0]">
            Position ({unit})
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {(["x", "y"] as const).map((axis) => (
              <PropertyField key={axis} label={axis.toUpperCase()}>
                <input
                  type="number"
                  step="any"
                  value={displayValue(element.position[axis], unit)}
                  onChange={(event) => updatePosition(axis, event.target.value)}
                  className={fieldClass}
                />
              </PropertyField>
            ))}
          </div>
        </section>

        <section>
          <h3 className="mb-2.5 text-[10px] font-semibold uppercase tracking-wide text-[#8591a0]">
            Dimensions ({unit})
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <PropertyField label="Length">
              <input
                type="number"
                min="0.001"
                step="any"
                value={displayValue(element.dimensions.lengthMm, unit)}
                onChange={(event) => updateDimension("lengthMm", event.target.value)}
                className={fieldClass}
              />
            </PropertyField>
            <PropertyField label="Width">
              <input
                type="number"
                min="0.001"
                step="any"
                value={displayValue(element.dimensions.widthMm, unit)}
                onChange={(event) => updateDimension("widthMm", event.target.value)}
                className={fieldClass}
              />
            </PropertyField>
          </div>
        </section>

        <PropertyField label="Rotation (degrees)">
          <input
            type="number"
            step="1"
            value={element.rotation}
            onChange={(event) => {
              if (event.target.value === "") return;
              const rotation = Number(event.target.value);
              if (Number.isFinite(rotation)) onChange(element.id, { rotation });
            }}
            className={fieldClass}
          />
        </PropertyField>

        {element.type === "room" && (
          <PropertyField label="Room type">
            <select
              value={String(element.properties.roomType ?? "office")}
              onChange={(event) => updateProperty("roomType", event.target.value)}
              className={fieldClass}
            >
              {ROOM_TYPES.map((roomType) => (
                <option key={roomType} value={roomType}>
                  {roomType.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </PropertyField>
        )}

        {element.type === "wall" && (
          <PropertyField label={`Thickness (${unit})`}>
            <input
              type="number"
              min="0.001"
              step="any"
              value={displayValue(
                Number(element.properties.thicknessMm ?? 150),
                unit,
              )}
              onChange={(event) => {
                if (event.target.value === "") return;
                updateProperty(
                  "thicknessMm",
                  Number(event.target.value) * MM_PER_UNIT[unit],
                );
              }}
              className={fieldClass}
            />
          </PropertyField>
        )}

        {element.type === "door" && (
          <PropertyField label="Swing">
            <select
              value={String(element.properties.swing ?? "inward")}
              onChange={(event) => updateProperty("swing", event.target.value)}
              className={fieldClass}
            >
              <option value="inward">Inward</option>
              <option value="outward">Outward</option>
              <option value="sliding">Sliding</option>
            </select>
          </PropertyField>
        )}

        {element.type === "window" && (
          <PropertyField label="Glazing">
            <select
              value={String(element.properties.glazing ?? "double")}
              onChange={(event) => updateProperty("glazing", event.target.value)}
              className={fieldClass}
            >
              <option value="single">Single</option>
              <option value="double">Double</option>
              <option value="triple">Triple</option>
            </select>
          </PropertyField>
        )}

        {element.type === "dimension" &&
          element.properties.annotationType === "measurement" && (
            <>
              <PropertyField label="Annotation units">
                <select
                  value={String(element.properties.unit ?? unit)}
                  onChange={(event) => updateProperty("unit", event.target.value)}
                  className={fieldClass}
                >
                  {MEASUREMENT_UNITS.map((measurementUnit) => (
                    <option key={measurementUnit} value={measurementUnit}>
                      {measurementUnit}
                    </option>
                  ))}
                </select>
              </PropertyField>
              <PropertyField label={`Label offset (${unit})`}>
                <input
                  type="number"
                  step="any"
                  value={displayValue(Number(element.properties.offsetMm ?? 0), unit)}
                  onChange={(event) => {
                    if (event.target.value !== "") {
                      updateProperty(
                        "offsetMm",
                        Number(event.target.value) * MM_PER_UNIT[unit],
                      );
                    }
                  }}
                  className={fieldClass}
                />
              </PropertyField>
            </>
          )}

        {element.type === "staircase" && (
          <PropertyField label="Risers">
            <input
              type="number"
              min="1"
              step="1"
              value={Number(element.properties.risers ?? 12)}
              onChange={(event) => {
                if (event.target.value !== "") {
                  updateProperty("risers", Math.max(1, Math.floor(Number(event.target.value))));
                }
              }}
              className={fieldClass}
            />
          </PropertyField>
        )}
      </div>
      <div className="border-t border-[#edf0f4] px-4 py-3 text-[10px] text-[#8a95a3]">
        ID {element.id.slice(0, 8)}
      </div>
    </aside>
  );
}
