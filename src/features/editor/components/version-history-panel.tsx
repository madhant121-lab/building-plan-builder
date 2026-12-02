"use client";

import { useCallback, useEffect, useState } from "react";
import type { EditorElement } from "@/types/editor";

interface ApiResponse<T> {
  data?: T;
  error?: string;
}

export interface FloorVersion {
  id: string;
  versionNumber: number;
  modifiedAt: string;
  modifiedBy: string;
  elementCount: number;
}

interface FloorVersionDetails extends FloorVersion {
  snapshot: EditorElement[];
}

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

export default function VersionHistoryPanel({
  buildingId,
  floorId,
  onClose,
  onPreview,
  onRestore,
  restoring,
}: {
  buildingId: string;
  floorId: string;
  onClose: () => void;
  onPreview: (version: FloorVersionDetails | null) => void;
  onRestore: (version: FloorVersion) => Promise<boolean>;
  restoring: boolean;
}) {
  const [versions, setVersions] = useState<FloorVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewingId, setViewingId] = useState<string | null>(null);

  const loadVersions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/buildings/${buildingId}/floors/${floorId}/versions`,
        { cache: "no-store" },
      );
      setVersions(await readResponse<FloorVersion[]>(response));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load version history.");
    } finally {
      setLoading(false);
    }
  }, [buildingId, floorId]);

  useEffect(() => {
    void loadVersions();
  }, [loadVersions]);

  async function viewVersion(version: FloorVersion) {
    setError("");
    try {
      const response = await fetch(
        `/api/buildings/${buildingId}/floors/${floorId}/versions/${version.id}`,
        { cache: "no-store" },
      );
      onPreview(await readResponse<FloorVersionDetails>(response));
      setViewingId(version.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load this version.");
    }
  }

  async function restoreVersion(version: FloorVersion) {
    const restored = await onRestore(version);
    if (!restored) return;
    await loadVersions();
    setViewingId(null);
    onPreview(null);
  }

  return (
    <aside className="absolute inset-y-0 right-0 z-20 flex w-[min(360px,92vw)] flex-col border-l border-[#e5e9ef] bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-[#edf0f4] px-4 py-4">
        <div>
          <h2 className="text-sm font-semibold text-[#334155]">Design history</h2>
          <p className="mt-1 text-[10px] text-[#8a95a3]">Saved versions for this floor</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close version history"
          className="rounded-md px-2 py-1.5 text-sm text-[#7b8795] hover:bg-[#f5f7fa]"
        >
          ×
        </button>
      </div>
      {error && (
        <p role="alert" className="border-b border-[#f1c7c4] bg-[#fff6f5] px-4 py-2 text-xs text-[#a63b34]">
          {error}
        </p>
      )}
      {loading ? (
        <p className="p-4 text-xs text-[#718096]">Loading saved versions…</p>
      ) : versions.length === 0 ? (
        <p className="p-4 text-xs leading-5 text-[#718096]">
          No saved versions yet. A version is created each time this floor is saved.
        </p>
      ) : (
        <ol className="flex-1 space-y-3 overflow-y-auto p-3">
          {versions.map((version) => (
            <li key={version.id} className="rounded-lg border border-[#e5e9ef] p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#334155]">
                    Version {version.versionNumber}
                  </p>
                  <p className="mt-1 text-[10px] text-[#788598]">
                    {new Date(version.modifiedAt).toLocaleString()}
                  </p>
                  <p className="mt-1 text-[10px] text-[#8a95a3]">
                    {version.modifiedBy} · {version.elementCount} elements
                  </p>
                </div>
                {viewingId === version.id && (
                  <span className="rounded bg-[#edf4ff] px-2 py-1 text-[9px] font-semibold text-[#1f5fbf]">
                    Previewing
                  </span>
                )}
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => void viewVersion(version)}
                  className="rounded-md border border-[#dfe5ec] px-2.5 py-1.5 text-[10px] font-semibold text-[#536176] hover:bg-[#f7f9fc] disabled:opacity-50"
                >
                  View
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => void restoreVersion(version)}
                  className="rounded-md border border-[#e9c9c6] px-2.5 py-1.5 text-[10px] font-semibold text-[#a04c46] hover:bg-[#fff4f2] disabled:opacity-50"
                >
                  Restore
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        onClick={() => void loadVersions()}
        disabled={loading || restoring}
        className="m-3 rounded-md border border-[#dfe5ec] px-3 py-2 text-[10px] font-semibold text-[#536176] hover:bg-[#f7f9fc] disabled:opacity-50"
      >
        Refresh history
      </button>
    </aside>
  );
}
