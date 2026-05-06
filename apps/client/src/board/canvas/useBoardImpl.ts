import { useEffect, useState } from "react";

export type BoardImpl = "canvas" | "svg";

const STORAGE_KEY = "catan.board.impl";
const CHANGE_EVENT = "catan-board-impl-change";

function readImpl(): BoardImpl {
  if (typeof window === "undefined") return "canvas";
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (v === "svg" || v === "canvas") return v;
  } catch {
    /* localStorage may be unavailable */
  }
  return "canvas";
}

/**
 * Reads the board renderer flag, defaulting to the new Canvas 2D implementation.
 * Override at runtime via DevTools:
 *   localStorage.setItem('catan.board.impl', 'svg')   // fallback to legacy SVG
 *   localStorage.setItem('catan.board.impl', 'canvas') // re-enable canvas
 *   window.dispatchEvent(new Event('catan-board-impl-change'))
 */
export function useBoardImpl(): BoardImpl {
  const [impl, setImpl] = useState<BoardImpl>(readImpl);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sync = () => setImpl(readImpl());
    window.addEventListener("storage", sync);
    window.addEventListener(CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(CHANGE_EVENT, sync);
    };
  }, []);
  return impl;
}
