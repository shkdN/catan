import { useSyncExternalStore } from "react";

function getTheme(): "light" | "dark" {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof document === "undefined") return () => undefined;
  const el = document.documentElement;
  const o = new MutationObserver(() => onStoreChange());
  o.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
  return () => o.disconnect();
}

export function useDocumentTheme(): "light" | "dark" {
  return useSyncExternalStore(subscribeTheme, getTheme, () => "light");
}
