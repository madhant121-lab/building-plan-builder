"use client";

import { useCallback, useState } from "react";
import type { EditorElement } from "@/types/editor";

interface HistoryState {
  past: EditorElement[][];
  present: EditorElement[];
  future: EditorElement[][];
}

const HISTORY_LIMIT = 100;

export function useEditorHistory(initialElements: EditorElement[] = []) {
  const [history, setHistory] = useState<HistoryState>({
    past: [],
    present: initialElements,
    future: [],
  });

  const commit = useCallback((elements: EditorElement[]) => {
    setHistory((current) => {
      if (JSON.stringify(current.present) === JSON.stringify(elements)) {
        return current;
      }
      return {
        past: [...current.past, current.present].slice(-HISTORY_LIMIT),
        present: elements,
        future: [],
      };
    });
  }, []);

  const reset = useCallback((elements: EditorElement[]) => {
    setHistory({ past: [], present: elements, future: [] });
  }, []);

  const undo = useCallback(() => {
    setHistory((current) => {
      const previous = current.past[current.past.length - 1];
      if (!previous) return current;
      return {
        past: current.past.slice(0, -1),
        present: previous,
        future: [current.present, ...current.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((current) => {
      const next = current.future[0];
      if (!next) return current;
      return {
        past: [...current.past, current.present].slice(-HISTORY_LIMIT),
        present: next,
        future: current.future.slice(1),
      };
    });
  }, []);

  return {
    elements: history.present,
    commit,
    reset,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
