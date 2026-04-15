export type MapToast = { id: string; text: string; tone: "steal" | "error" | "info" };

type Props = {
  toasts: MapToast[]
}

export function MapGameToast({ toasts }: Props) {
  if (!toasts || toasts.length === 0) return null
  const anyError = toasts.some((t) => t.tone === "error");
  const role = anyError ? "alert" : "status";
  return (
    <div className="map-game-toast-wrap" role={role}>
      {toasts.map((t) => (
        <div key={t.id} className={`map-game-toast map-game-toast--${t.tone}`}>
          {t.text}
        </div>
      ))}
    </div>
  )
}
