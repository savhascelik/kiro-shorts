/**
 * `useReducedMotion()` reports whether the user's system requests reduced
 * motion (Requirements 6.5, 12.6). It reads
 * `matchMedia("(prefers-reduced-motion: reduce)")`, falls back to `false`
 * where `matchMedia` is unavailable, and re-renders when the preference
 * changes.
 */
import { useSyncExternalStore } from "react";

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** The media query list, or `undefined` where `matchMedia` is missing. */
function reducedMotionQuery(): MediaQueryList | undefined {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return undefined;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY);
}

/** Current preference, `false` when it cannot be read. */
export function prefersReducedMotion(): boolean {
  return reducedMotionQuery()?.matches ?? false;
}

function subscribe(onChange: () => void): () => void {
  const query = reducedMotionQuery();
  if (query === undefined || typeof query.addEventListener !== "function") {
    return () => undefined;
  }
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function serverSnapshot(): boolean {
  return false;
}

/** `true` while the system requests reduced motion. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, serverSnapshot);
}
