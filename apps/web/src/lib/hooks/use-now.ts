"use client";

import { useCallback, useSyncExternalStore } from "react";

let now = Date.now();
let intervalId: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function start(intervalMs: number) {
  if (intervalId !== null) {
    return;
  }

  now = Date.now();
  intervalId = setInterval(() => {
    now = Date.now();
    listeners.forEach((listener) => listener());
  }, intervalMs);
}

function stop() {
  if (intervalId === null || listeners.size > 0) {
    return;
  }

  clearInterval(intervalId);
  intervalId = null;
}

export function useNow(intervalMs = 30_000): number | null {
  const subscribe = useCallback((onStoreChange: () => void) => {
    listeners.add(onStoreChange);
    start(intervalMs);

    return () => {
      listeners.delete(onStoreChange);
      stop();
    };
  }, [intervalMs]);

  return useSyncExternalStore<number | null>(
    subscribe,
    () => now,
    () => null,
  );
}
