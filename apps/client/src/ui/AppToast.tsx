type Toast = { text: string; tone: "error" | "steal" | "info" };

type Props = {
  toast: Toast | null;
};

/** Fixed-position toast for lobby / app-level messages (not tied to the map canvas). */
export function AppToast({ toast }: Props) {
  if (!toast) return null;
  const role = toast.tone === "error" ? "alert" : "status";
  return (
    <div className="app-toast-wrap" role={role}>
      <div className={`map-game-toast map-game-toast--${toast.tone}`}>{toast.text}</div>
    </div>
  );
}
