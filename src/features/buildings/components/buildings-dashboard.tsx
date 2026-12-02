"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BUILDING_TYPES,
  MM_PER_UNIT,
  type BuildingType,
} from "@/constants";
import type { BuildingSummary } from "@/types/building";

type ApiResponse<T> = {
  data?: T;
  error?: string;
};

const BUILDING_TYPE_LABELS: Record<BuildingType, string> = {
  office: "Office",
  commercial: "Commercial",
  industrial: "Industrial",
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

function formatUpdatedAt(value: string): string {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function formatDimension(valueMm: number, unit: BuildingSummary["unit"]): string {
  const value = valueMm / MM_PER_UNIT[unit];
  return `${Number.isInteger(value) ? value : value.toFixed(1)} ${unit}`;
}

export default function BuildingsDashboard() {
  const router = useRouter();
  const [buildings, setBuildings] = useState<BuildingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | BuildingType>("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/buildings")
      .then(readResponse<BuildingSummary[]>)
      .then((items) => {
        if (active) setBuildings(items);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load buildings.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredBuildings = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return buildings.filter((building) => {
      const matchesName = building.name.toLowerCase().includes(normalizedQuery);
      const matchesType = filter === "all" || building.type === filter;
      return matchesName && matchesType;
    });
  }, [buildings, filter, query]);

  function openCreateDialog() {
    setError("");
    router.push("/buildings/new");
  }

  function openEditDialog(building: BuildingSummary) {
    router.push(`/buildings/${building.id}/configure`);
  }

  function openFloorManagement(building: BuildingSummary) {
    router.push(`/buildings/${building.id}/floors`);
  }

  async function removeBuilding(building: BuildingSummary) {
    const confirmed = window.confirm(
      `Delete "${building.name}" and all of its floors and saved versions?`,
    );
    if (!confirmed) return;

    setDeletingId(building.id);
    setError("");
    try {
      const response = await fetch(`/api/buildings/${building.id}`, {
        method: "DELETE",
      });
      await readResponse<{ id: string }>(response);
      setBuildings((current) =>
        current.filter((item) => item.id !== building.id),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to delete this building.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  const totalFloors = buildings.reduce(
    (total, building) => total + building.floorCount,
    0,
  );
  const officeCount = buildings.filter(
    (building) => building.type === "office",
  ).length;

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#182230]">
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-[248px] flex-col border-r border-[#e5e9ef] bg-white lg:flex">
        <div className="flex h-[76px] items-center gap-3 border-b border-[#edf0f4] px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1f5fbf] text-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
              <path d="M4 20V8l8-4 8 4v12M8 20v-6h8v6M8 9h.01M12 9h.01M16 9h.01" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight">Planform</p>
            <p className="text-[11px] text-[#8490a0]">STUDIO</p>
          </div>
        </div>
        <nav className="space-y-1 px-3 py-6" aria-label="Main navigation">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9aa4b2]">
            Workspace
          </p>
          <div className="flex items-center gap-3 rounded-lg bg-[#edf4ff] px-3 py-2.5 text-sm font-semibold text-[#1f5fbf]">
            <span className="text-base">▦</span>
            Buildings
          </div>
          <div className="flex items-center gap-3 px-3 py-2.5 text-sm text-[#7b8795]">
            <span className="text-base">▧</span>
            Recent designs
          </div>
        </nav>
        <div className="mt-auto border-t border-[#edf0f4] p-4">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e8eef7] text-xs font-semibold text-[#53657d]">
              FD
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">Design workspace</p>
              <p className="text-[11px] text-[#8994a2]">Local projects</p>
            </div>
          </div>
        </div>
      </aside>

      <main className="min-h-screen lg:ml-[248px]">
        <header className="flex h-[76px] items-center justify-between border-b border-[#e5e9ef] bg-white px-6 sm:px-10">
          <div className="flex items-center gap-2 text-xs text-[#8a95a3]">
            <span className="lg:hidden font-bold text-[#1f5fbf]">PLANFORM</span>
            <span className="hidden lg:inline">Workspace</span>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-[#364253]">Buildings</span>
          </div>
          <button
            type="button"
            onClick={openCreateDialog}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1f5fbf] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#174c9d] focus:outline-none focus:ring-2 focus:ring-[#1f5fbf] focus:ring-offset-2"
          >
            <span className="text-lg leading-none" aria-hidden="true">+</span>
            <span>New building</span>
          </button>
        </header>

        <div className="mx-auto max-w-[1400px] px-6 py-8 sm:px-10">
          <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#6e7c8e]">
                Project overview
              </p>
              <h1 className="text-[28px] font-semibold tracking-tight text-[#182230]">
                Your buildings
              </h1>
              <p className="mt-1.5 text-sm text-[#758193]">
                Organize your office building plans and design projects.
              </p>
            </div>
            <p className="text-xs text-[#929cab]">
              Geometry is managed in real-world units
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-6 flex items-start justify-between gap-4 rounded-lg border border-[#f1c7c4] bg-[#fff6f5] px-4 py-3 text-sm text-[#a63b34]"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError("")}
                className="font-semibold"
                aria-label="Dismiss error"
              >
                ×
              </button>
            </div>
          )}

          <section className="mb-8 grid gap-4 sm:grid-cols-3" aria-label="Project statistics">
            <StatCard label="Total buildings" value={loading ? "—" : String(buildings.length)} detail="Across your workspace" icon="▦" />
            <StatCard label="Total floors" value={loading ? "—" : String(totalFloors)} detail="Planned across buildings" icon="▤" />
            <StatCard label="Office projects" value={loading ? "—" : String(officeCount)} detail="Dedicated office buildings" icon="⌂" />
          </section>

          <section className="overflow-hidden rounded-xl border border-[#e6eaf0] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
            <div className="flex flex-col gap-4 border-b border-[#edf0f4] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <h2 className="text-sm font-semibold text-[#253143]">All projects</h2>
                <p className="mt-1 text-xs text-[#8792a0]">
                  {loading
                    ? "Loading buildings..."
                    : `${filteredBuildings.length} ${filteredBuildings.length === 1 ? "project" : "projects"}`}
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <label className="relative">
                  <span className="sr-only">Search buildings</span>
                  <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98a2af]" fill="none" aria-hidden="true">
                    <circle cx="8.8" cy="8.8" r="5.8" stroke="currentColor" strokeWidth="1.5" />
                    <path d="m13.2 13.2 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search buildings"
                    className="h-9 w-full rounded-md border border-[#e1e6ed] bg-white pl-9 pr-3 text-xs outline-none transition placeholder:text-[#a0a9b5] focus:border-[#8db4ec] focus:ring-2 focus:ring-[#e5f0ff] sm:w-52"
                  />
                </label>
                <label>
                  <span className="sr-only">Filter by building type</span>
                  <select
                    value={filter}
                    onChange={(event) =>
                      setFilter(event.target.value as "all" | BuildingType)
                    }
                    className="h-9 w-full rounded-md border border-[#e1e6ed] bg-white px-3 text-xs text-[#4c596b] outline-none focus:border-[#8db4ec] focus:ring-2 focus:ring-[#e5f0ff] sm:w-36"
                  >
                    <option value="all">All types</option>
                    {BUILDING_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {BUILDING_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {loading ? (
              <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map((item) => (
                  <div key={item} className="h-52 animate-pulse rounded-lg border border-[#edf0f4] bg-[#fafbfd]" />
                ))}
              </div>
            ) : filteredBuildings.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#f0f4f9] text-xl text-[#8391a3]">
                  ▦
                </div>
                <h3 className="text-sm font-semibold text-[#344154]">
                  {buildings.length === 0 ? "Start your first project" : "No buildings found"}
                </h3>
                <p className="mx-auto mt-1.5 max-w-sm text-xs leading-5 text-[#8490a0]">
                  {buildings.length === 0
                    ? "Create a building to begin organizing its floor plans and office spaces."
                    : "Try another search or change the building type filter."}
                </p>
                {buildings.length === 0 && (
                  <button
                    type="button"
                    onClick={openCreateDialog}
                    className="mt-5 rounded-lg bg-[#1f5fbf] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#174c9d]"
                  >
                    Create a building
                  </button>
                )}
              </div>
            ) : (
              <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
                {filteredBuildings.map((building) => (
                  <BuildingCard
                    key={building.id}
                    building={building}
                    deleting={deletingId === building.id}
                    onEdit={() => openEditDialog(building)}
                    onManageFloors={() => openFloorManagement(building)}
                    onDelete={() => void removeBuilding(building)}
                  />
                ))}
              </div>
            )}
          </section>
          <p className="mt-5 text-center text-[11px] text-[#a0a9b5]">
            Floor plan designer · 2D workspace
          </p>
        </div>
      </main>

    </div>
  );
}

function StatCard({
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
      <div className="flex items-start justify-between">
        <p className="text-xs font-medium text-[#788596]">{label}</p>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eff5fd] text-sm text-[#3975c4]">
          {icon}
        </span>
      </div>
      <p className="mt-3 text-[26px] font-semibold tracking-tight text-[#1d2938]">
        {value}
      </p>
      <p className="mt-1 text-[11px] text-[#9aa4b1]">{detail}</p>
    </article>
  );
}

function BuildingCard({
  building,
  deleting,
  onEdit,
  onManageFloors,
  onDelete,
}: {
  building: BuildingSummary;
  deleting: boolean;
  onEdit: () => void;
  onManageFloors: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="group overflow-hidden rounded-lg border border-[#e7ebf0] bg-white transition hover:border-[#cbd8e8] hover:shadow-[0_6px_18px_rgba(33,54,78,0.07)]">
      <button
        type="button"
        onClick={onEdit}
        className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1f5fbf]"
        aria-label={`Edit ${building.name}`}
      >
        <div className="relative flex h-[112px] items-center justify-center overflow-hidden bg-[#f7f9fc]">
          <div className="absolute inset-0 opacity-60" style={{ backgroundImage: "radial-gradient(#d6dde7 0.8px, transparent 0.8px)", backgroundSize: "13px 13px" }} />
          <div className="relative grid h-[62px] w-[100px] grid-cols-3 grid-rows-2 gap-1 border-2 border-[#7592b9] bg-white/80 p-1.5">
            <span className="border border-[#c7d4e4] bg-[#edf3fa]" />
            <span className="border border-[#c7d4e4] bg-[#edf3fa]" />
            <span className="border border-[#c7d4e4] bg-[#edf3fa]" />
            <span className="border border-[#c7d4e4] bg-[#edf3fa]" />
            <span className="border border-[#c7d4e4] bg-[#edf3fa]" />
            <span className="border border-[#c7d4e4] bg-[#edf3fa]" />
          </div>
          <span className="absolute left-3 top-3 rounded bg-white/90 px-2 py-1 text-[10px] font-medium text-[#5c6e84] shadow-sm">
            {BUILDING_TYPE_LABELS[building.type]}
          </span>
        </div>
        <div className="px-4 pb-3 pt-3.5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="truncate text-sm font-semibold text-[#2a3748]">
              {building.name}
            </h3>
            <span className="shrink-0 rounded-full bg-[#f1f5fa] px-2 py-0.5 text-[10px] capitalize text-[#6d7b8d]">
              {building.shape.replace("-", " ")}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-[#8793a2]">
            {formatDimension(building.lengthMm, building.unit)} ×{" "}
            {formatDimension(building.widthMm, building.unit)}
            <span className="mx-1.5 text-[#c2c9d2]">·</span>
            {building.floorCount} {building.floorCount === 1 ? "floor" : "floors"}
          </p>
        </div>
      </button>
      <div className="flex items-center justify-between border-t border-[#f0f2f5] px-4 py-2.5">
        <span className="text-[10px] text-[#9aa4b1]">
          Updated {formatUpdatedAt(building.updatedAt)}
        </span>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={onManageFloors}
            className="rounded px-2 py-1 text-[10px] font-medium text-[#1f5fbf] hover:bg-[#edf4ff]"
          >
            Floors
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="rounded px-2 py-1 text-[10px] font-medium text-[#62738a] hover:bg-[#f1f5fa] hover:text-[#1f5fbf]"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={deleting}
            className="rounded px-2 py-1 text-[10px] font-medium text-[#a56a68] hover:bg-[#fff3f2] hover:text-[#9b3833] disabled:opacity-50"
          >
            {deleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    </article>
  );
}
