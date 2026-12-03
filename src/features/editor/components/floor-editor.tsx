"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { MM_PER_UNIT, type MeasurementUnit } from "@/constants";
import ElementProperties from "@/features/editor/components/element-properties";
import EditorToolbar from "@/features/editor/components/editor-toolbar";
import FloorCanvas from "@/features/editor/components/floor-canvas";
import DrawingExportPanel from "@/features/editor/components/drawing-export-panel";
import {
  FloorSaveConflictError,
  saveFloorSnapshot,
} from "@/features/editor/services/floor-autosave";
import VersionHistoryPanel, {
  type FloorVersion,
} from "@/features/editor/components/version-history-panel";
import { useEditorHistory } from "@/features/editor/hooks/use-editor-history";
import type { EditorTool } from "@/features/editor/geometry/canvas";
import type { EditorElement, FloorEditorData } from "@/types/editor";

type ApiResponse<T> = { data?: T; error?: string };
type SaveStatus = "saved" | "saving" | "unsaved" | "error" | "conflict";
const TOOL_SHORTCUTS: Record<string, EditorTool> = {
  v: "select",
  h: "pan",
  w: "wall",
  r: "room",
  p: "polygonRoom",
  g: "rectangle",
  d: "door",
  n: "window",
  c: "column",
  s: "staircase",
  e: "elevator",
  m: "dimension",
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

function formatDimension(valueMm: number, unit: keyof typeof MM_PER_UNIT) {
  const value = valueMm / MM_PER_UNIT[unit];
  return `${Number(value.toFixed(2))} ${unit}`;
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  const text =
    status === "conflict"
      ? "Conflict: reload required"
      : status === "error"
        ? "Save failed"
        : status === "saving"
          ? "Saving…"
          : status === "unsaved"
            ? "Unsaved changes"
            : "All changes saved";
  const color =
    status === "conflict" || status === "error"
      ? "text-[#a63b34]"
      : status === "unsaved"
        ? "text-[#996d24]"
        : status === "saving"
          ? "text-[#5a6d88]"
          : "text-[#328153]";
  return (
    <span className={`inline-flex items-center gap-1.5 text-[10px] font-medium ${color}`} aria-live="polite">
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {text}
    </span>
  );
}

const noop = () => {};

export default function FloorEditor({
  buildingId,
  floorId,
}: {
  buildingId: string;
  floorId: string;
}) {
  const [data, setData] = useState<FloorEditorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [conflict, setConflict] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [previewVersion, setPreviewVersion] = useState<{
    versionNumber: number;
    snapshot: EditorElement[];
  } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tool, setTool] = useState<EditorTool>("select");
  const [snapping, setSnapping] = useState(true);
  const [displayUnit, setDisplayUnit] = useState<MeasurementUnit>("m");
  const history = useEditorHistory();
  const {
    elements,
    commit,
    reset: resetHistory,
    undo,
    redo,
    canUndo,
    canRedo,
  } = history;
  const elementsSnapshot = useMemo(
    () => JSON.stringify(elements),
    [elements],
  );
  const dirty = elementsSnapshot !== savedSnapshot;
  const latestSnapshotRef = useRef(elementsSnapshot);
  const savedSnapshotRef = useRef("");
  const revisionRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const conflictRef = useRef(false);
  latestSnapshotRef.current = elementsSnapshot;
  conflictRef.current = conflict;
  const selectedElement =
    elements.find((element) => element.id === selectedId) ?? null;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/buildings/${buildingId}/floors/${floorId}/elements`,
        { cache: "no-store" },
      );
      const result = await readResponse<FloorEditorData>(response);
      setData(result);
      setDisplayUnit(result.building.unit);
      resetHistory(result.elements);
      const snapshot = JSON.stringify(result.elements);
      setSavedSnapshot(snapshot);
      savedSnapshotRef.current = snapshot;
      revisionRef.current = result.revision;
      setConflict(false);
      setSelectedId(null);
      setPreviewVersion(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load this floor.");
    } finally {
      setLoading(false);
    }
  }, [buildingId, floorId, resetHistory]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const save = useCallback(async () => {
    if (!data || saveInFlightRef.current || conflictRef.current) return;
    saveInFlightRef.current = true;
    setSaving(true);
    setError("");
    try {
      while (latestSnapshotRef.current !== savedSnapshotRef.current) {
        const snapshot = latestSnapshotRef.current;
        const elementsToSave = JSON.parse(snapshot) as EditorElement[];
        try {
          const result = await saveFloorSnapshot({
            url: `/api/buildings/${buildingId}/floors/${floorId}/elements`,
            revision: revisionRef.current,
            elements: elementsToSave,
          });
          revisionRef.current = result.revision;
          savedSnapshotRef.current = snapshot;
          setSavedSnapshot(snapshot);
        } catch (cause) {
          if (cause instanceof FloorSaveConflictError) {
            conflictRef.current = true;
            setConflict(true);
          }
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to save this floor plan. Try saving again.",
          );
          return;
        }
      }
    } finally {
      saveInFlightRef.current = false;
      setSaving(false);
    }
  }, [buildingId, data, floorId]);

  useEffect(() => {
    if (!data || !dirty || conflict) return;
    const timeout = window.setTimeout(() => void save(), 700);
    return () => window.clearTimeout(timeout);
  }, [data, dirty, elementsSnapshot, savedSnapshot, conflict, save]);

  async function reload() {
    if (dirty && !window.confirm("Discard unsaved changes and reload the saved floor plan?")) {
      return;
    }
    await loadData();
  }

  async function restoreVersion(version: FloorVersion): Promise<boolean> {
    const message = dirty
      ? `Restore version ${version.versionNumber}? This replaces the selected floor and discards unsaved changes.`
      : `Restore version ${version.versionNumber}? This replaces the selected floor with that saved layout.`;
    if (!window.confirm(message)) return false;
    setRestoring(true);
    setError("");
    try {
      const response = await fetch(
        `/api/buildings/${buildingId}/floors/${floorId}/versions/${version.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revision: revisionRef.current }),
        },
      );
      const result = await readResponse<{
        elements: EditorElement[];
        revision: number;
      }>(response);
      resetHistory(result.elements);
      const snapshot = JSON.stringify(result.elements);
      savedSnapshotRef.current = snapshot;
      setSavedSnapshot(snapshot);
      revisionRef.current = result.revision;
      conflictRef.current = false;
      setConflict(false);
      setSelectedId(null);
      setPreviewVersion(null);
      return true;
    } catch (cause) {
      if (cause instanceof Error && cause.message.includes("another session")) {
        conflictRef.current = true;
        setConflict(true);
      }
      setError(
        cause instanceof Error ? cause.message : "Unable to restore this version.",
      );
      return false;
    } finally {
      setRestoring(false);
    }
  }

  const updateElement = useCallback(
    (id: string, changes: Partial<EditorElement>) => {
      commit(
        elements.map((element) =>
          element.id === id
            ? {
                ...element,
                ...changes,
                ...(element.type === "wall" && changes.dimensions
                  ? {
                      geometry: [
                        { x: 0, y: changes.dimensions.widthMm / 2 },
                        {
                          x: changes.dimensions.lengthMm,
                          y: changes.dimensions.widthMm / 2,
                        },
                      ],
                    }
                  : {}),
              }
            : element,
        ),
      );
    },
    [commit, elements],
  );

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    commit(elements.filter((element) => element.id !== selectedId));
    setSelectedId(null);
  }, [commit, elements, selectedId]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (previewVersion) {
        if (event.key === "Escape") setPreviewVersion(null);
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
      ) {
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "y"
      ) {
        event.preventDefault();
        redo();
      } else if (event.key === "Delete" || event.key === "Backspace") {
        deleteSelected();
      } else if (event.key === "Escape") {
        setSelectedId(null);
        setTool("select");
      } else {
        const shortcut = TOOL_SHORTCUTS[event.key.toLowerCase()];
        if (shortcut) setTool(shortcut);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteSelected, previewVersion, redo, undo]);

  if (loading && !data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7fa] px-5">
        <div className="rounded-xl border border-[#e5e9ef] bg-white px-8 py-7 text-center shadow-sm">
          <div className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full border-2 border-[#d7e4f5] border-t-[#1f5fbf]" />
          <p className="text-sm font-medium text-[#526176]">Loading floor workspace…</p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7fa] px-5">
        <section className="max-w-md rounded-xl border border-[#e6eaf0] bg-white p-7 text-center shadow-sm">
          <h1 className="text-base font-semibold text-[#253143]">Floor could not be loaded</h1>
          <p role="alert" className="mt-2 text-sm text-[#a63b34]">
            {error || "The selected floor is unavailable."}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button type="button" onClick={() => void loadData()} className="rounded-md bg-[#1f5fbf] px-4 py-2 text-xs font-semibold text-white">
              Try again
            </button>
            <Link href={`/buildings/${buildingId}/floors`} className="rounded-md border border-[#dfe5ec] px-4 py-2 text-xs font-semibold text-[#536176]">
              Back to floors
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="flex h-screen min-h-[620px] flex-col overflow-hidden bg-[#f5f7fa] text-[#182230]">
      <header className="z-10 flex min-h-[62px] items-center justify-between gap-3 border-b border-[#e5e9ef] bg-white px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={`/buildings/${buildingId}/floors`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#e4e9ef] text-sm text-[#617086] hover:bg-[#f7f9fc]"
            aria-label="Back to floor management"
          >
            ←
          </Link>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#334155]">
              {data.building.name}
            </p>
            <p className="truncate text-[10px] text-[#8591a0]">
              {data.floor.name} · Floor {data.floor.number}
            </p>
          </div>
          <div className="hidden border-l border-[#e7ebf0] pl-3 md:block">
            <p className="text-[10px] font-medium text-[#5d6b7e]">
              {formatDimension(data.floor.lengthMm, data.building.unit)} ×{" "}
              {formatDimension(data.floor.widthMm, data.building.unit)}
            </p>
            <p className="mt-0.5 text-[9px] capitalize text-[#98a2af]">
              {data.floor.status.replace("_", " ")} · {elements.length} elements
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <SaveIndicator
            status={
              conflict
                ? "conflict"
                : error
                  ? "error"
                  : saving
                    ? "saving"
                    : dirty
                      ? "unsaved"
                      : "saved"
            }
          />
          <div className="hidden h-6 border-l border-[#e7ebf0] sm:block" />
          <button
            type="button"
            disabled={!canUndo || Boolean(previewVersion)}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            className="hidden h-8 rounded-md border border-[#dfe5ec] px-2.5 text-[10px] font-semibold text-[#536176] hover:bg-[#f7f9fc] disabled:opacity-40 sm:inline-flex sm:items-center"
          >
            Undo
          </button>
          <button
            type="button"
            disabled={!canRedo || Boolean(previewVersion)}
            onClick={redo}
            title="Redo (Ctrl+Y)"
            className="hidden h-8 rounded-md border border-[#dfe5ec] px-2.5 text-[10px] font-semibold text-[#536176] hover:bg-[#f7f9fc] disabled:opacity-40 sm:inline-flex sm:items-center"
          >
            Redo
          </button>
          <button
            type="button"
            onClick={() => void reload()}
            disabled={saving || loading}
            className="h-8 rounded-md border border-[#dfe5ec] px-2.5 text-[10px] font-semibold text-[#536176] hover:bg-[#f7f9fc] disabled:opacity-40"
          >
            {loading ? "Reloading…" : "Reload"}
          </button>
          <button
            type="button"
            onClick={() => {
              setExportOpen(false);
              setHistoryOpen((open) => !open);
            }}
            disabled={restoring}
            className="h-8 rounded-md border border-[#dfe5ec] px-2.5 text-[10px] font-semibold text-[#536176] hover:bg-[#f7f9fc] disabled:opacity-40"
          >
            History
          </button>
          <button
            type="button"
            onClick={() => {
              setHistoryOpen(false);
              setExportOpen((open) => !open);
            }}
            className="h-8 rounded-md border border-[#dfe5ec] px-2.5 text-[10px] font-semibold text-[#536176] hover:bg-[#f7f9fc]"
          >
            Export
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={(!dirty && !error) || saving || conflict}
            className="h-8 rounded-md bg-[#1f5fbf] px-3 text-[10px] font-semibold text-white hover:bg-[#174c9d] disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
          >
            {saving ? "Saving…" : error ? "Retry save" : "Save"}
          </button>
        </div>
      </header>

      <EditorToolbar
        tool={tool}
        snapping={snapping}
        unit={displayUnit}
        onToolChange={setTool}
        onSnappingChange={setSnapping}
        onUnitChange={setDisplayUnit}
      />

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 border-b border-[#f1c7c4] bg-[#fff6f5] px-4 py-2 text-xs text-[#a63b34]">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error" className="font-semibold">×</button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        <section className="relative min-w-0 flex-1" aria-label="2D floor plan canvas">
          {previewVersion && (
            <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-3 rounded-md border border-[#cbdcf5] bg-white px-3 py-2 shadow-sm">
              <span className="text-[10px] font-semibold text-[#345b91]">
                Read-only preview · Version {previewVersion.versionNumber}
              </span>
              <button
                type="button"
                onClick={() => setPreviewVersion(null)}
                className="text-[10px] font-semibold text-[#1f5fbf] hover:underline"
              >
                Exit preview
              </button>
            </div>
          )}
          <FloorCanvas
            floor={data.floor}
            elements={previewVersion?.snapshot ?? elements}
            selectedId={previewVersion ? null : selectedId}
            tool={previewVersion ? "pan" : tool}
            snapping={snapping}
            unit={displayUnit}
            onSelect={previewVersion ? noop : setSelectedId}
            onCreate={(element) => {
              if (previewVersion) return;
              const nextElement =
                element.type === "dimension"
                  ? {
                      ...element,
                      properties: {
                        ...element.properties,
                        unit: displayUnit,
                      },
                    }
                  : element;
              commit([...elements, nextElement]);
              setSelectedId(nextElement.id);
            }}
            onUpdate={previewVersion ? noop : updateElement}
          />
          {!previewVersion && elements.length === 0 && !loading && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 max-w-xs -translate-x-1/2 -translate-y-1/2 rounded-lg border border-[#dfe5ec] bg-white/95 px-5 py-4 text-center shadow-sm">
              <p className="text-xs font-semibold text-[#45546a]">Start your floor plan</p>
              <p className="mt-1 text-[10px] leading-5 text-[#8490a0]">
                Choose a drawing tool, then drag on the canvas to add an element.
              </p>
            </div>
          )}
        </section>
        {!previewVersion && (
        <div className="hidden w-[280px] shrink-0 lg:block">
          <ElementProperties
            element={selectedElement}
            unit={data.building.unit}
            onChange={updateElement}
            onClose={() => setSelectedId(null)}
            onDelete={(id) => {
              commit(elements.filter((element) => element.id !== id));
              setSelectedId(null);
            }}
          />
        </div>
        )}
        {!previewVersion && selectedElement && (
          <div className="absolute inset-y-0 right-0 z-10 w-[min(280px,85vw)] bg-white shadow-xl lg:hidden">
            <ElementProperties
              element={selectedElement}
              unit={data.building.unit}
              onChange={updateElement}
              onClose={() => setSelectedId(null)}
              onDelete={(id) => {
                commit(elements.filter((element) => element.id !== id));
                setSelectedId(null);
              }}
            />
          </div>
        )}
        {historyOpen && (
          <VersionHistoryPanel
            buildingId={buildingId}
            floorId={floorId}
            onClose={() => setHistoryOpen(false)}
            onPreview={(version) =>
              setPreviewVersion(
                version
                  ? {
                      versionNumber: version.versionNumber,
                      snapshot: version.snapshot,
                    }
                  : null,
              )
            }
            onRestore={restoreVersion}
            restoring={restoring || saving}
          />
        )}
        {exportOpen && (
          <DrawingExportPanel
            key={`${buildingId}:${floorId}`}
            buildingName={data.building.name}
            floor={data.floor}
            elements={previewVersion?.snapshot ?? elements}
            unit={displayUnit}
            onClose={() => setExportOpen(false)}
          />
        )}
      </div>
    </main>
  );
}
