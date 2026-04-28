import { ToggleSwitch } from "./ToggleSwitch";
import type { MapThemeToggleProps } from "./mapThemeToggle.types";

export function MapThemeToggle({ theme, onThemeChange }: MapThemeToggleProps) {
  const isNight = theme === "night";
  return (
    <div className="map-theme-toggle" role="group" aria-label="Map lighting">
      <span className="map-theme-toggle-label">Day</span>
      <ToggleSwitch
        checked={isNight}
        onCheckedChange={(checked) => onThemeChange(checked ? "night" : "day")}
        aria-label="Switch map between day and night"
      />
      <span className="map-theme-toggle-label">Night</span>
    </div>
  );
}
