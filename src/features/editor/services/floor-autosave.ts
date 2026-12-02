import type { EditorElement, FloorEditorData } from "@/types/editor";

type ApiResponse<T> = { data?: T; error?: string };

export class FloorSaveConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FloorSaveConflictError";
  }
}

export class FloorSaveRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FloorSaveRejectedError";
  }
}

function sameSnapshot(first: EditorElement[], second: EditorElement[]) {
  const sortById = (elements: EditorElement[]) =>
    [...elements].sort((left, right) => left.id.localeCompare(right.id));
  return JSON.stringify(sortById(first)) === JSON.stringify(sortById(second));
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

async function wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function saveFloorSnapshot({
  url,
  revision,
  elements,
  fetcher = fetch,
  delay = wait,
}: {
  url: string;
  revision: number;
  elements: EditorElement[];
  fetcher?: typeof fetch;
  delay?: (milliseconds: number) => Promise<unknown>;
}): Promise<{ revision: number }> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetcher(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision, elements }),
      });
      if (response.status === 409) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        const latest = await readResponse<FloorEditorData>(
          await fetcher(url, { cache: "no-store" }),
        );
        if (sameSnapshot(latest.elements, elements)) {
          return { revision: latest.revision };
        }
        throw new FloorSaveConflictError(
          payload.error ??
            "This floor was changed in another session. Reload the latest version before saving.",
        );
      }
      if (response.status >= 500) {
        throw new Error("The server could not save this floor plan.");
      }
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new FloorSaveRejectedError(
          payload.error ?? "The server rejected this floor plan.",
        );
      }
      const result = await readResponse<{
        elements: EditorElement[];
        revision: number;
      }>(response);
      return { revision: result.revision };
    } catch (cause) {
      if (
        cause instanceof FloorSaveConflictError ||
        cause instanceof FloorSaveRejectedError ||
        attempt === 2
      ) {
        throw cause;
      }
      await delay(500 * 2 ** attempt);
    }
  }
  throw new Error("Unable to save this floor plan.");
}
