"use client";

// useReducedMotion — reactive prefers-reduced-motion (WCAG 2.3.3).
//
// Implemented with useSyncExternalStore: the server snapshot is `false` (no
// hydration mismatch), the client snapshot reflects the live media query, and
// updates arrive reactively without setState-in-effect cascades.

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false // server snapshot: static-safe default until hydration
  );
}
