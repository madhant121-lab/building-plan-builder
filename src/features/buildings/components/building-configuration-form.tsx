"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BUILDING_SHAPES,
  BUILDING_TYPES,
  MEASUREMENT_UNITS,
  type BuildingShape,
  type BuildingType,
  type MeasurementUnit,
} from "@/constants";
import {
  createPresetBoundary,
  defaultFloorConfigurations,
  formatMeasurement,
  fromMillimetres,
  hasSelfIntersection,
  polygonAreaMm2,
  scaleBoundary,
  toMillimetres,
} from "@/features/buildings/geometry/building-geometry";
import type { Point } from "@/types";
import type { BuildingSummary, FloorConfiguration } from "@/types/building";
import BoundaryPreview from "./boundary-preview";

interface ConfigurationForm {
  name: string;
  type: BuildingType;
  shape: BuildingShape;
  lengthMm: number;
  widthMm: number;
  totalHeightMm: number;
  floorCount: number;
  unit: MeasurementUnit;
  boundary: Point[];
  floorConfigurations: FloorConfiguration[];
}

interface ApiResponse<T> {
  data?: T;
  error?: string;
}

const TYPE_LABELS: Record<BuildingType, string> = {
  office: "Office",
  commercial: "Commercial",
  industrial: "Industrial",
};

const SHAPE_LABELS: Record<BuildingShape, string> = {
  rectangle: "Rectangle",
  square: "Square",
  "l-shaped": "L-shaped",
  "u-shaped": "U-shaped",
  custom: "Custom polygon",
};

const UNIT_LABELS: Record<MeasurementUnit, string> = {
  m: "Meters (m)",
  cm: "Centimeters (cm)",
  mm: "Millimeters (mm)",
  ft: "Feet (ft)",
  in: "Inches (in)",
};

const INITIAL_FORM: ConfigurationForm = {
  name: "Corporate Office",
  type: "office",
  shape: "rectangle",
  lengthMm: 24_000,
  widthMm: 18_000,
  totalHeightMm: 18_600,
  floorCount: 5,
  unit: "m",
  boundary: createPresetBoundary("rectangle", 24_000, 18_000),
  floorConfigurations: defaultFloorConfigurations(
    5,
    18_600,
    24_000,
    18_000,
  ).map((floor, index) => ({
    ...floor,
    heightMm: index === 0 ? 4_200 : 3_600,
    name: [
      "Ground Floor · Reception & Client Services",
      "Level 01 · Collaboration & Meeting",
      "Level 02 · Corporate Offices",
      "Level 03 · Executive & Board Suite",
      "Level 04 · Training & Staff Amenities",
    ][index] ?? floor.name,
  })),
};

async function readResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as ApiResponse<T>;
  if (!response.ok) {
    throw new Error(payload.error ?? "The request could not be completed.");
  }
  if (payload.data === undefined) {
    throw new Error("The server returned an invalid response.");
  }
  return payload.data;
}

function formFromBuilding(building: BuildingSummary): ConfigurationForm {
  const floors =
    building.floorConfigurations?.length === building.floorCount
      ? building.floorConfigurations
      : defaultFloorConfigurations(
          building.floorCount,
          building.totalHeightMm,
          building.lengthMm,
          building.widthMm,
        );
  const boundary =
    building.boundary?.length > 0
      ? building.boundary
      : building.shape === "custom"
        ? createPresetBoundary("rectangle", building.lengthMm, building.widthMm)
        : createPresetBoundary(
            building.shape,
            building.lengthMm,
            building.widthMm,
          );
  return {
    name: building.name,
    type: building.type,
    shape: building.shape,
    lengthMm: building.lengthMm,
    widthMm: building.widthMm,
    totalHeightMm: building.totalHeightMm,
    floorCount: building.floorCount,
    unit: building.unit,
    boundary,
    floorConfigurations: floors,
  };
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-[#465366]">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  "h-10 w-full rounded-md border border-[#dfe5ec] bg-white px-3 text-sm text-[#253143] outline-none focus:border-[#80a9e3] focus:ring-2 focus:ring-[#e8f1fd]";
const selectClass =
  "h-10 w-full rounded-md border border-[#dfe5ec] bg-white px-3 text-sm text-[#253143] outline-none focus:border-[#80a9e3] focus:ring-2 focus:ring-[#e8f1fd]";

export default function BuildingConfigurationForm({
  buildingId,
}: {
  buildingId?: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(Boolean(buildingId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [addingPoint, setAddingPoint] = useState(false);
  const [originalFloorCount, setOriginalFloorCount] = useState<number | null>(
    null,
  );

  useEffect(() => {
    if (!buildingId) return;
    let active = true;
    fetch(`/api/buildings/${buildingId}`)
      .then(readResponse<BuildingSummary>)
      .then((building) => {
        if (active) {
          setForm(formFromBuilding(building));
          setOriginalFloorCount(building.floorCount);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load building.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildingId]);

  const floorHeightTotal = useMemo(
    () =>
      form.floorConfigurations.reduce(
        (total, floor) => total + floor.heightMm,
        0,
      ),
    [form.floorConfigurations],
  );
  const heightDifference = floorHeightTotal - form.totalHeightMm;
  const areaM2 = polygonAreaMm2(form.boundary) / 1_000_000;
  const customBoundaryError =
    form.shape === "custom" &&
    (form.boundary.length < 3 ||
      polygonAreaMm2(form.boundary) <= 0 ||
      hasSelfIntersection(form.boundary) ||
      form.boundary.some(
        (point) =>
          point.x < 0 ||
          point.y < 0 ||
          point.x > form.lengthMm ||
          point.y > form.widthMm,
      ));

  function updateDimensions(field: "lengthMm" | "widthMm", rawValue: string) {
    const value = toMillimetres(Number(rawValue), form.unit);
    setForm((current) => {
      const lengthMm =
        current.shape === "square" ? value : field === "lengthMm" ? value : current.lengthMm;
      const widthMm =
        current.shape === "square" ? value : field === "widthMm" ? value : current.widthMm;
      const boundary =
        current.shape === "custom"
          ? scaleBoundary(current.boundary, lengthMm, widthMm)
          : createPresetBoundary(current.shape, lengthMm, widthMm);
      return { ...current, lengthMm, widthMm, boundary };
    });
  }

  function updateShape(shape: BuildingShape) {
    setForm((current) => {
      const widthMm = shape === "square" ? current.lengthMm : current.widthMm;
      const boundary =
        shape === "custom"
          ? createPresetBoundary("rectangle", current.lengthMm, widthMm)
          : createPresetBoundary(shape, current.lengthMm, widthMm);
      return { ...current, shape, widthMm, boundary };
    });
  }

  function updateFloorCount(rawValue: string) {
    const floorCount = Math.min(200, Math.max(1, Math.floor(Number(rawValue) || 1)));
    setForm((current) => {
      const currentFloors = current.floorConfigurations.slice(0, floorCount);
      const newFloors = defaultFloorConfigurations(
        Math.max(0, floorCount - currentFloors.length),
        current.totalHeightMm / floorCount,
        current.lengthMm,
        current.widthMm,
      ).map((floor, index) => {
        const number = currentFloors.length + index + 1;
        return { ...floor, name: `Floor ${number}`, number };
      });
      return {
        ...current,
        floorCount,
        floorConfigurations: [...currentFloors, ...newFloors],
      };
    });
  }

  function updateFloor(
    index: number,
    field: keyof FloorConfiguration,
    value: string,
  ) {
    setForm((current) => ({
      ...current,
      floorConfigurations: current.floorConfigurations.map((floor, floorIndex) => {
        if (floorIndex !== index) return floor;
        if (field === "name") return { ...floor, name: value };
        if (field === "number") {
          return { ...floor, number: Math.max(1, Math.floor(Number(value) || 1)) };
        }
        return {
          ...floor,
          [field]: toMillimetres(Number(value), current.unit),
        };
      }),
    }));
  }

  function setBoundary(boundary: Point[]) {
    setForm((current) => ({ ...current, boundary }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (customBoundaryError) {
      setError(
        "The custom boundary must contain at least three points and cannot cross itself.",
      );
      return;
    }
    if (form.floorConfigurations.some((floor) => floor.number < 1)) {
      setError("Floor numbers must be positive.");
      return;
    }

    if (
      buildingId &&
      originalFloorCount !== null &&
      form.floorCount < originalFloorCount &&
      !window.confirm(
        "The configured floor count is decreasing. Existing floors, elements, and saved designs will be kept. Remove floors separately from floor management if that is intended. Continue?",
      )
    ) {
      return;
    }

    const generateAdditionalFloors =
      Boolean(buildingId) &&
      originalFloorCount !== null &&
      form.floorCount > originalFloorCount &&
      window.confirm(
        "The floor count is increasing. Create floor records for the additional configured floors now?",
      );

    setSaving(true);
    try {
      const response = await fetch(
        buildingId ? `/api/buildings/${buildingId}` : "/api/buildings",
        {
          method: buildingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        },
      );
      const savedBuilding = await readResponse<BuildingSummary>(response);
      if (generateAdditionalFloors) {
        const generateResponse = await fetch(
          `/api/buildings/${savedBuilding.id}/floors/generate`,
          { method: "POST" },
        );
        await readResponse<unknown[]>(generateResponse);
      }
      router.push(
        buildingId ? "/dashboard" : `/buildings/${savedBuilding.id}/floors`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save this building.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f5f7fa] px-6 py-20 text-center text-sm text-[#758193]">
        Loading building configuration...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f7fa] text-[#182230]">
      <header className="border-b border-[#e5e9ef] bg-white">
        <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1f5fbf] text-white">
              <span aria-hidden="true">⌂</span>
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight">Planform</p>
              <p className="text-[10px] uppercase tracking-[0.12em] text-[#8490a0]">
                Building setup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="text-xs font-medium text-[#617086] hover:text-[#1f5fbf]"
          >
            Back to buildings
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] px-5 py-7 sm:px-8 sm:py-9">
        <div className="mb-7">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6e7c8e]">
            Building configuration
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#182230]">
            {buildingId ? "Customize your building" : "Configure a new building"}
          </h1>
          <p className="mt-1.5 text-sm text-[#758193]">
            Define its footprint, dimensions and floor-by-floor setup.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-[#f1c7c4] bg-[#fff6f5] px-4 py-3 text-sm text-[#a63b34]"
          >
            {error}
          </div>
        )}

        <form onSubmit={submit} className="grid items-start gap-5 xl:grid-cols-[minmax(0,0.95fr)_minmax(540px,1.05fr)]">
          <div className="space-y-5">
            <section className="rounded-xl border border-[#e4e9ef] bg-white p-5 sm:p-6">
              <div className="mb-5">
                <h2 className="text-sm font-semibold text-[#253143]">Building details</h2>
                <p className="mt-1 text-xs text-[#8792a0]">Identity and measurement preferences</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field label="Building name">
                    <input
                      required
                      maxLength={120}
                      value={form.name}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, name: event.target.value }))
                      }
                      placeholder="e.g. Northstar Office"
                      className={inputClass}
                    />
                  </Field>
                </div>
                <Field label="Building type">
                  <select
                    value={form.type}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        type: event.target.value as BuildingType,
                      }))
                    }
                    className={selectClass}
                  >
                    {BUILDING_TYPES.map((type) => (
                      <option key={type} value={type}>{TYPE_LABELS[type]}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Measurement units">
                  <select
                    value={form.unit}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        unit: event.target.value as MeasurementUnit,
                      }))
                    }
                    className={selectClass}
                  >
                    {MEASUREMENT_UNITS.map((unit) => (
                      <option key={unit} value={unit}>{UNIT_LABELS[unit]}</option>
                    ))}
                  </select>
                </Field>
              </div>
            </section>

            <section className="rounded-xl border border-[#e4e9ef] bg-white p-5 sm:p-6">
              <div className="mb-5">
                <h2 className="text-sm font-semibold text-[#253143]">Footprint and dimensions</h2>
                <p className="mt-1 text-xs text-[#8792a0]">All geometry is saved as real-world coordinates</p>
              </div>
              <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {BUILDING_SHAPES.map((shape) => (
                  <button
                    key={shape}
                    type="button"
                    aria-pressed={form.shape === shape}
                    onClick={() => updateShape(shape)}
                    className={`rounded-lg border px-2 py-2.5 text-[11px] font-medium transition ${
                      form.shape === shape
                        ? "border-[#81a9df] bg-[#eff6ff] text-[#1f5fbf]"
                        : "border-[#e5e9ef] text-[#647286] hover:border-[#c5d2e2]"
                    }`}
                  >
                    {SHAPE_LABELS[shape]}
                  </button>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={`Length (${form.unit})`}>
                  <input
                    required
                    type="number"
                    min={fromMillimetres(1, form.unit)}
                    step="any"
                    value={fromMillimetres(form.lengthMm, form.unit)}
                    onChange={(event) => updateDimensions("lengthMm", event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label={`Width (${form.unit})`}>
                  <input
                    required
                    type="number"
                    min={fromMillimetres(1, form.unit)}
                    step="any"
                    value={fromMillimetres(form.widthMm, form.unit)}
                    onChange={(event) => updateDimensions("widthMm", event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label={`Total building height (${form.unit})`}>
                  <input
                    required
                    type="number"
                    min={fromMillimetres(1, form.unit)}
                    step="any"
                    value={fromMillimetres(form.totalHeightMm, form.unit)}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        totalHeightMm: toMillimetres(Number(event.target.value), current.unit),
                      }))
                    }
                    className={inputClass}
                  />
                </Field>
                <Field label="Floor count">
                  <input
                    required
                    type="number"
                    min="1"
                    max="200"
                    step="1"
                    value={form.floorCount}
                    onChange={(event) => updateFloorCount(event.target.value)}
                    className={inputClass}
                  />
                </Field>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f6f8fb] px-3.5 py-3">
                <span className="text-xs text-[#637186]">Calculated footprint area</span>
                <strong className="text-sm text-[#284e7d]">
                  {areaM2.toLocaleString("en", { maximumFractionDigits: 2 })} m²
                </strong>
              </div>
              {form.shape === "square" && (
                <p className="mt-2 text-[11px] text-[#78879a]">
                  Square footprints keep length and width equal.
                </p>
              )}
              {form.shape === "custom" && (
                <div className="mt-4 rounded-lg border border-[#e7edf5] bg-[#f9fbfe] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#3d4c61]">Custom boundary editor</p>
                      <p className="mt-1 text-[11px] text-[#8390a0]">
                        Add vertices on the preview, then drag the handles to refine the outline.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAddingPoint((current) => !current)}
                      className={`rounded-md px-3 py-2 text-[11px] font-semibold ${
                        addingPoint
                          ? "bg-[#dceafe] text-[#1f5fbf]"
                          : "bg-[#1f5fbf] text-white hover:bg-[#174c9d]"
                      }`}
                    >
                      {addingPoint ? "Done adding points" : "Add boundary point"}
                    </button>
                  </div>
                  {form.boundary.length > 0 && (
                    <ol className="mt-3 grid gap-2 sm:grid-cols-2">
                      {form.boundary.map((point, index) => (
                        <li
                          key={`coord-${index}`}
                          className="flex items-center justify-between rounded-md border border-[#e6ebf1] bg-white px-3 py-2 text-[10px] text-[#647286]"
                        >
                          <span>
                            Point {index + 1}: {fromMillimetres(point.x, form.unit).toFixed(2)},{" "}
                            {fromMillimetres(point.y, form.unit).toFixed(2)} {form.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setBoundary(form.boundary.filter((_, pointIndex) => pointIndex !== index))
                            }
                            aria-label={`Remove point ${index + 1}`}
                            className="ml-2 font-semibold text-[#9b5551] hover:text-[#772a26]"
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                  {customBoundaryError && (
                    <p role="alert" className="mt-3 text-[11px] text-[#a63b34]">
                      Polygon must have three or more points, fit the dimensions and not intersect itself.
                    </p>
                  )}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-[#e4e9ef] bg-white p-5 sm:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#253143]">Floor configuration</h2>
                  <p className="mt-1 text-xs text-[#8792a0]">
                    Set each floor&apos;s label, number, clear height and footprint.
                  </p>
                </div>
                <span className="rounded-full bg-[#f1f5fa] px-2.5 py-1 text-[10px] font-semibold text-[#68788e]">
                  {form.floorCount} {form.floorCount === 1 ? "floor" : "floors"}
                </span>
              </div>
              <div className="space-y-3">
                {form.floorConfigurations.map((floor, index) => (
                  <article
                    key={`floor-${index}`}
                    className="rounded-lg border border-[#e8edf2] bg-[#fcfdff] p-3.5"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#35445a]">
                        Floor configuration {index + 1}
                      </h3>
                      <span className="text-[10px] text-[#8c98a7]">
                        {formatMeasurement(floor.heightMm, form.unit)} high
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                      <Field label="Floor name">
                        <input
                          required
                          maxLength={80}
                          value={floor.name}
                          onChange={(event) => updateFloor(index, "name", event.target.value)}
                          className={`${inputClass} h-9 px-2 text-xs`}
                        />
                      </Field>
                      <Field label="Number">
                        <input
                          required
                          type="number"
                          min="1"
                          max="10000"
                          step="1"
                          value={floor.number}
                          onChange={(event) => updateFloor(index, "number", event.target.value)}
                          className={`${inputClass} h-9 px-2 text-xs`}
                        />
                      </Field>
                      <Field label={`Height (${form.unit})`}>
                        <input
                          required
                          type="number"
                          min={fromMillimetres(1, form.unit)}
                          step="any"
                          value={fromMillimetres(floor.heightMm, form.unit)}
                          onChange={(event) => updateFloor(index, "heightMm", event.target.value)}
                          className={`${inputClass} h-9 px-2 text-xs`}
                        />
                      </Field>
                      <Field label={`Length (${form.unit})`}>
                        <input
                          required
                          type="number"
                          min={fromMillimetres(1, form.unit)}
                          step="any"
                          value={fromMillimetres(floor.lengthMm, form.unit)}
                          onChange={(event) => updateFloor(index, "lengthMm", event.target.value)}
                          className={`${inputClass} h-9 px-2 text-xs`}
                        />
                      </Field>
                      <Field label={`Width (${form.unit})`}>
                        <input
                          required
                          type="number"
                          min={fromMillimetres(1, form.unit)}
                          step="any"
                          value={fromMillimetres(floor.widthMm, form.unit)}
                          onChange={(event) => updateFloor(index, "widthMm", event.target.value)}
                          className={`${inputClass} h-9 px-2 text-xs`}
                        />
                      </Field>
                    </div>
                  </article>
                ))}
              </div>
              <div className="mt-4 rounded-lg border border-[#e6ebf1] bg-[#f8fafc] px-3.5 py-3">
                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <span className="text-[#68778a]">Sum of configured floor heights</span>
                  <strong className="text-[#33445b]">
                    {formatMeasurement(floorHeightTotal, form.unit)}
                  </strong>
                </div>
                {Math.abs(heightDifference) > 0.5 && (
                  <p className="mt-2 text-[11px] leading-5 text-[#946b26]">
                    Floor heights differ from the declared building height of{" "}
                    {formatMeasurement(form.totalHeightMm, form.unit)} by{" "}
                    {formatMeasurement(Math.abs(heightDifference), form.unit)}. Adjust the
                    building height or individual floor heights to reconcile them.
                  </p>
                )}
              </div>
              <p className="mt-3 text-[10px] leading-4 text-[#8995a4]">
                Changing the configured floor count does not delete existing floor plans or design elements.
              </p>
            </section>
          </div>

          <div className="space-y-5 xl:sticky xl:top-5">
            <BoundaryPreview
              shape={form.shape}
              lengthMm={form.lengthMm}
              widthMm={form.widthMm}
              unit={form.unit}
              boundary={form.boundary}
              onBoundaryChange={setBoundary}
              addingPoint={addingPoint}
            />
            <section className="rounded-xl border border-[#e4e9ef] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#36465c]">Configuration summary</p>
                  <p className="mt-1 text-[11px] text-[#8792a0]">
                    {form.shape === "custom" ? "Custom outline" : SHAPE_LABELS[form.shape]} ·{" "}
                    {form.floorCount} {form.floorCount === 1 ? "floor" : "floors"}
                  </p>
                </div>
                <p className="text-right text-xs font-semibold text-[#284e7d]">
                  {formatMeasurement(form.lengthMm, form.unit)} ×{" "}
                  {formatMeasurement(form.widthMm, form.unit)}
                </p>
              </div>
              <div className="mt-4 flex flex-col-reverse gap-2 border-t border-[#edf0f4] pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => router.push("/dashboard")}
                  className="h-10 rounded-md border border-[#dfe5ec] px-4 text-xs font-semibold text-[#566274] hover:bg-[#f8f9fb] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !form.name.trim() || customBoundaryError}
                  className="h-10 rounded-md bg-[#1f5fbf] px-5 text-xs font-semibold text-white hover:bg-[#174c9d] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? "Saving configuration..." : buildingId ? "Save configuration" : "Create building"}
                </button>
              </div>
            </section>
          </div>
        </form>
      </div>
    </main>
  );
}
