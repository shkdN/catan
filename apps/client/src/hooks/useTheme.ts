import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { ThemeMode } from "../theme/types";

const STORAGE_KEY = "islandMatchTheme";
const THEME_CHANGE = "islandmatch:themechange";

function readStored(): ThemeMode | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === "light" || v === "dark") return v;
  } catch {}
  return null;
}

function systemIsDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolveTheme(stored: ThemeMode | null): ThemeMode {
  if (stored != null) return stored;
  return systemIsDark() ? "dark" : "light";
}

function getThemeSnapshot(): ThemeMode {
  return resolveTheme(readStored());
}

function getServerThemeSnapshot(): ThemeMode {
  return "light";
}

function subscribeTheme(onStoreChange: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => {
    if (readStored() == null) onStoreChange();
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) onStoreChange();
  };
  const onLocal = () => onStoreChange();
  mq.addEventListener("change", onSystem);
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_CHANGE, onLocal);
  return () => {
    mq.removeEventListener("change", onSystem);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_CHANGE, onLocal);
  };
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const setTheme = useCallback((t: ThemeMode) => {
    try {
      localStorage.setItem(STORAGE_KEY, t);
    } catch {}
    window.dispatchEvent(new Event(THEME_CHANGE));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [setTheme, theme]);

  return { theme, setTheme, toggleTheme };
}
