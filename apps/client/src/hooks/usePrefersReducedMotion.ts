import { useEffect, useState } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof matchMedia === "undefined") return false;
    return matchMedia(QUERY).matches;
  });

  useEffect(() => {
    const m = matchMedia(QUERY);
    const onChange = () => setReduced(m.matches);
    m.addEventListener("change", onChange);
    return () => m.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

export function motionDurations(prefsReduced: boolean): { fast: number; med: number; slow: number } {
  if (prefsReduced) return { fast: 0.1, med: 0.12, slow: 0.16 };
  return { fast: 0.2, med: 0.32, slow: 0.5 };
}
