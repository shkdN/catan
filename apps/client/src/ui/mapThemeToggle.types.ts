export type MapTheme = "day" | "night";

export type MapThemeToggleProps = {
  theme: MapTheme;
  onThemeChange: (nextTheme: MapTheme) => void;
};
