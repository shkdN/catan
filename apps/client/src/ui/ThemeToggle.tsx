import { Moon, Sun } from "lucide-react";
import { useTheme } from "../hooks/useTheme";

type Props = {
  variant?: "floating" | "inline";
};

export function ThemeToggle({ variant = "floating" }: Props) {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";
  const cls =
    variant === "floating" ? "theme-toggle theme-toggle--floating" : "theme-toggle theme-toggle--inline";
  return (
    <button
      type="button"
      className={cls}
      onClick={toggleTheme}
      aria-label={dark ? "Use light theme" : "Use dark theme"}
      title={dark ? "Light mode" : "Dark mode"}
    >
      {dark ? <Sun size={20} strokeWidth={2.2} aria-hidden /> : <Moon size={20} strokeWidth={2.2} aria-hidden />}
    </button>
  );
}
