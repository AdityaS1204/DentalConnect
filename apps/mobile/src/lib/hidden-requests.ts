import { useSyncExternalStore } from 'react';

/**
 * Open requests the specialist just hid ("Not Interested") while the undo window
 * is still open: feeds drop them at once instead of waiting for the server.
 */
let hidden: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function set(next: ReadonlySet<string>) {
  hidden = next;
  listeners.forEach((l) => l());
}

export function hideRequest(id: string) {
  set(new Set(hidden).add(id));
}

export function unhideRequest(id: string) {
  const next = new Set(hidden);
  next.delete(id);
  set(next);
}

export function useHiddenRequests(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, () => hidden);
}
