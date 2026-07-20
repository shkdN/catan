import { useSyncExternalStore } from "react";

type MediaStore = {
  subscribe: (onStoreChange: () => void) => () => void;
  getSnapshot: () => boolean;
};

const stores = new Map<string, MediaStore>();

function getMediaStore(query: string): MediaStore {
  let store = stores.get(query);
  if (store) return store;

  store = {
    subscribe(onStoreChange) {
      if (typeof window === "undefined") return () => undefined;
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onStoreChange);
      return () => mql.removeEventListener("change", onStoreChange);
    },
    getSnapshot() {
      if (typeof window === "undefined") return false;
      return window.matchMedia(query).matches;
    },
  };
  stores.set(query, store);
  return store;
}

export function useMatchMedia(query: string): boolean {
  const store = getMediaStore(query);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, () => false);
}
