"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MM_PER_UNIT,
  type DesignStatus,
  type MeasurementUnit,
} from "@/constants";
import type { FloorInput } from "@/features/floors/components/floor-form";
import FloorForm from "@/features/floors/components/floor-form";
import type { FloorManagementData, FloorSummary } from "@/types/floor";

type ApiResponse<T> = {
  data?: T;
  error?: string;
};

const STATUS_LABELS: Record<DesignStatus, string> = {
  draft: "Draft",
  in_progress: "In progress",
  completed: "Completed",
};

const STATUS_STYLES: Record<DesignStatus, string> = {
  draft: "bg-[#f1f4f8] text-[#65748a]",
  in_progress: "bg-[#fff4df] text-[#936b23]",
  completed: "bg-[#e9f7ef] text-[#328153]",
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

function formatDimension(valueMm: number, unit: MeasurementUnit): string {
  const value = valueMm / MM_PER_UNIT[unit];
  return `${Number(value.toFixed(2))} ${unit}`;
}

function formatArea(valueMm2: number): string {
  return `${(valueMm2 / 1_000_000).toLocaleString("en", {
    maximumFractionDigits: 2,
  })} m²`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

export default function FloorManagement({ buildingId }: { buildingId: string }) {
  const router = useRouter();
  const [data, setData] = useState<FloorManagementData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingFloor, setEditingFloor] = useState<FloorSummary | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busyFloorId, setBusyFloorId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [layoutNotice, setLayoutNotice] = useState("");

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/buildings/${buildingId}/floors`);
    const result = await readResponse<FloorManagementData>(response);
    setData(result);
  }, [buildingId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/buildings/${buildingId}/floors`)
      .then(readResponse<FloorManagementData>)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Unable to load floors.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildingId]);

  const designCounts = useMemo(() => {
    const floors = data?.floors ?? [];
    return {
      draft: floors.filter((floor) => floor.status === "draft").length,
      in_progress: floors.filter((floor) => floor.status === "in_progress").length,
      completed: floors.filter((floor) => floor.status === "completed").length,
    };
  }, [data]);

  function openCreateForm() {
    setEditingFloor(null);
    setFormOpen(true);
  }

  function openEditForm(floor: FloorSummary) {
    setEditingFloor(floor);
    setFormOpen(true);
  }

  async function saveFloor(input: FloorInput) {
    const url = editingFloor
      ? `/api/buildings/${buildingId}/floors/${editingFloor.id}`
      : `/api/buildings/${buildingId}/floors`;
    const response = await fetch(url, {
      method: editingFloor ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    await readResponse<FloorSummary>(response);
    await refresh();
    setFormOpen(false);
    setEditingFloor(null);
  }

  async function duplicate(floor: FloorSummary) {
    setBusyFloorId(floor.id);
    setError("");
    try {
      const response = await fetch(
        `/api/buildings/${buildingId}/floors/${floor.id}/duplicate`,
        { method: "POST" },
      );
      await readResponse<FloorSummary>(response);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to duplicate floor.");
    } finally {
      setBusyFloorId(null);
    }
  }

  async function remove(floor: FloorSummary) {
    const confirmed = window.confirm(
      `Delete ${floor.name} and only its floor elements and saved design versions? This cannot be undone.`,
    );
    if (!confirmed) return;
    setBusyFloorId(floor.id);
    setError("");
    try {
      const response = await fetch(
        `/api/buildings/${buildingId}/floors/${floor.id}`,
        { method: "DELETE" },
      );
      await readResponse<{ id: string }>(response);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to delete floor.");
    } finally {
      setBusyFloorId(null);
    }
  }

  async function generateConfiguredFloors() {
    setGenerating(true);
    setError("");
    try {
      const response = await fetch(
        `/api/buildings/${buildingId}/floors/generate`,
        { method: "POST" },
      );
      await readResponse<FloorSummary[]>(response);
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to generate configured floors.",
      );
    } finally {
      setGenerating(false);
    }
  }

  async function generateOfficeLayouts() {
    setGenerating(true);
    setError("");
    setLayoutNotice("");
    try {
      const response = await fetch(
        `/api/buildings/${buildingId}/floors/layouts`,
        { method: "POST" },
      );
      const result = await readResponse<{
        createdFloors: Array<{ id: string; name: string; elementCount: number }>;
        skippedFloors: Array<{ id: string; name: string }>;
      }>(response);
      await refresh();
      const generatedElements = result.createdFloors.reduce(
        (total, floor) => total + floor.elementCount,
        0,
      );
      setLayoutNotice(
        result.createdFloors.length === 0
          ? "No layouts were changed because all floors already contain design elements."
          : `Created ${generatedElements} plan elements across ${result.createdFloors.length} floors.${result.skippedFloors.length > 0 ? ` Preserved ${result.skippedFloors.length} floor${result.skippedFloors.length === 1 ? "" : "s"} that already had drawings.` : ""}`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to generate professional office layouts.",
      );
    } finally {
      setGenerating(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f5f7fa] px-6 py-24 text-center text-sm text-[#758193]">
        Loading floor management...
      </main>
    );
  }

  if (!data) {
    return (
      <main className="min-h-screen bg-[#f5f7fa] px-6 py-24 text-center">
        <p role="alert" className="text-sm text-[#a63b34]">
          {error || "Unable to load this building."}
        </p>
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="mt-4 text-xs font-semibold text-[#1f5fbf]"
        >
          Return to buildings
        </button>
      </main>
    );
  }

  const { building, floors, missingConfigurations } = data;
  const totalFloorHeightMm = floors.reduce(
    (total, floor) => total + floor.heightMm,
    0,
  );
  const displayedHeight =
    floors.length > 0 ? totalFloorHeightMm : building.totalHeightMm;

  return (
    <main className="min-h-screen bg-[#f5f7fa] text-[#182230]">
      <header className="border-b border-[#e5e9ef] bg-white">
        <div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1f5fbf] text-white">
              <span aria-hidden="true">⌂</span>
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight">Planform</p>
              <p className="text-[10px] uppercase tracking-[0.12em] text-[#8490a0]">
                Floor management
              </p>
            </div>
          </div>
          <Link
            href="/dashboard"
            className="text-xs font-medium text-[#617086] hover:text-[#1f5fbf]"
          >
            Back to buildings
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1320px] px-5 py-7 sm:px-8 sm:py-9">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs text-[#8a95a3]">
              <Link href="/dashboard" className="hover:text-[#1f5fbf]">Buildings</Link>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-[#364253]">{building.name}</span>
            </div>
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6e7c8e]">
              Building floors
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-[#182230]">
              {building.name}
            </h1>
            <p className="mt-1.5 text-sm text-[#758193]">
              Manage floor configurations and open individual design workspaces.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/buildings/${buildingId}/configure`}
              className="inline-flex h-10 items-center rounded-lg border border-[#dfe5ec] bg-white px-4 text-xs font-semibold text-[#536176] hover:bg-[#f7f9fc]"
            >
              Building configuration
            </Link>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1f5fbf] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#174c9d]"
            >
              <span className="text-base leading-none" aria-hidden="true">+</span>
              Add floor
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start justify-between gap-4 rounded-lg border border-[#f1c7c4] bg-[#fff6f5] px-4 py-3 text-sm text-[#a63b34]"
          >
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} aria-label="Dismiss error" className="font-semibold">
              ×
            </button>
          </div>
        )}

        {missingConfigurations.length > 0 && (
          <section className="mb-5 flex flex-col gap-3 rounded-xl border border-[#cfe0f8] bg-[#f1f7ff] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div>
              <h2 className="text-sm font-semibold text-[#244b7b]">
                {missingConfigurations.length} configured {missingConfigurations.length === 1 ? "floor is" : "floors are"} not created
              </h2>
              <p className="mt-1 text-xs leading-5 text-[#607998]">
                Generate them from the building configuration. Existing floors and saved designs will not be changed.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void generateConfiguredFloors()}
              disabled={generating}
              className="shrink-0 rounded-md bg-[#1f5fbf] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#174c9d] disabled:opacity-50"
            >
              {generating ? "Generating..." : "Generate configured floors"}
            </button>
          </section>
        )}

        {building.type === "office" &&
          building.floorCount === 5 &&
          floors.length === 5 &&
          floors.some((floor) => (floor.elementCount ?? 0) === 0) && (
            <section className="mb-5 flex flex-col gap-3 rounded-xl border border-[#d8e6f7] bg-white px-4 py-4 shadow-[0_1px_2px_rgba(16,24,40,0.03)] sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <h2 className="text-sm font-semibold text-[#253143]">
                  Five-floor corporate office plan
                </h2>
                <p className="mt-1 max-w-2xl text-xs leading-5 text-[#738197]">
                  Create distinct reception, workplace, executive, and staff-amenity layouts. Floors with existing drawings are left untouched.
                </p>
                {layoutNotice && (
                  <p role="status" className="mt-2 text-xs font-medium text-[#328153]">
                    {layoutNotice}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void generateOfficeLayouts()}
                disabled={generating}
                className="shrink-0 rounded-md bg-[#1f5fbf] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#174c9d] disabled:opacity-50"
              >
                {generating ? "Creating layouts..." : "Create office layouts"}
              </button>
            </section>
          )}

        <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Building summary">
          <SummaryCard label="Managed floors" value={String(floors.length)} detail={`${building.floorCount} configured`} icon="▤" />
          <SummaryCard label="Total floor height" value={formatDimension(displayedHeight, building.unit)} detail="Sum of managed floor heights" icon="↕" />
          <SummaryCard label="Footprint" value={`${formatDimension(building.lengthMm, building.unit)} × ${formatDimension(building.widthMm, building.unit)}`} detail={building.shape.replace("-", " ")} icon="⌑" />
          <SummaryCard label="Completed designs" value={String(designCounts.completed)} detail={`${designCounts.in_progress} in progress · ${designCounts.draft} draft`} icon="✓" />
        </section>

        <section className="overflow-hidden rounded-xl border border-[#e6eaf0] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
          <div className="flex flex-col gap-2 border-b border-[#edf0f4] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-sm font-semibold text-[#253143]">Floor list</h2>
              <p className="mt-1 text-xs text-[#8792a0]">
                {floors.length} {floors.length === 1 ? "floor" : "floors"} · Building geometry in {building.unit}
              </p>
            </div>
            <p className="text-[11px] text-[#929cab]">
              Total height follows managed floor heights
            </p>
          </div>

          {floors.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#f0f4f9] text-xl text-[#8391a3]">▤</div>
              <h3 className="text-sm font-semibold text-[#344154]">No floors yet</h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-[#8490a0]">
                Add a floor manually or generate the floors already defined in building configuration.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#edf0f4]">
              {floors.map((floor) => (
                <FloorRow
                  key={floor.id}
                  floor={floor}
                  unit={building.unit}
                  busy={busyFloorId === floor.id}
                  onEdit={() => openEditForm(floor)}
                  onDuplicate={() => void duplicate(floor)}
                  onDelete={() => void remove(floor)}
                />
              ))}
            </div>
          )}
        </section>
        <p className="mt-5 text-center text-[11px] text-[#a0a9b5]">
          Floor plan designer · 2D workspace
        </p>
      </div>

      {formOpen && (
        <FloorForm
          key={editingFloor?.id ?? "new-floor"}
          building={building}
          floor={editingFloor}
          floorNumbers={floors.map((floor) => floor.number)}
          onCancel={() => {
            setFormOpen(false);
            setEditingFloor(null);
          }}
          onSave={saveFloor}
        />
      )}
    </main>
  );
}

function SummaryCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: string;
}) {
  return (
    <article className="rounded-xl border border-[#e6eaf0] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-[#788596]">{label}</p>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eff5fd] text-sm text-[#3975c4]">{icon}</span>
      </div>
      <p className="mt-3 truncate text-xl font-semibold tracking-tight text-[#1d2938]">{value}</p>
      <p className="mt-1 text-[11px] text-[#9aa4b1]">{detail}</p>
    </article>
  );
}

function FloorRow({
  floor,
  unit,
  busy,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  floor: FloorSummary;
  unit: MeasurementUnit;
  busy: boolean;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="flex flex-col gap-4 px-5 py-5 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex min-w-0 items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg border border-[#e4e9ef] bg-[#f8fafc]">
          <span className="text-[9px] font-semibold uppercase tracking-wide text-[#98a2af]">Floor</span>
          <span className="text-sm font-semibold text-[#40516a]">{String(floor.number).padStart(2, "0")}</span>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-[#2a3748]">{floor.name}</h3>
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${STATUS_STYLES[floor.status]}`}>
              {STATUS_LABELS[floor.status]}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#7c8999]">
            <span>{formatDimension(floor.heightMm, unit)} high</span>
            <span>{formatDimension(floor.lengthMm, unit)} × {formatDimension(floor.widthMm, unit)}</span>
            <span>{formatArea(floor.areaMm2)}</span>
            <span>{floor.elementCount ?? 0} plan elements</span>
            <span>Modified {formatDate(floor.updatedAt)}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 xl:justify-end">
        <Link
          href={`/buildings/${floor.buildingId}/floors/${floor.id}/editor`}
          className="inline-flex h-9 items-center rounded-md bg-[#1f5fbf] px-3.5 text-[11px] font-semibold text-white hover:bg-[#174c9d]"
        >
          Open floor designer
        </Link>
        <button type="button" onClick={onEdit} className="h-9 rounded-md border border-[#dfe5ec] px-3 text-[11px] font-semibold text-[#536176] hover:bg-[#f7f9fc]">
          Edit
        </button>
        <button type="button" onClick={onDuplicate} disabled={busy} className="h-9 rounded-md border border-[#dfe5ec] px-3 text-[11px] font-semibold text-[#536176] hover:bg-[#f7f9fc] disabled:opacity-50">
          Duplicate
        </button>
        <button type="button" onClick={onDelete} disabled={busy} className="h-9 rounded-md border border-[#f0d7d4] px-3 text-[11px] font-semibold text-[#a04c46] hover:bg-[#fff6f5] disabled:opacity-50">
          {busy ? "Working..." : "Delete"}
        </button>
      </div>
    </article>
  );
}
