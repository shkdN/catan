type MapToast = { text: string; tone: "steal" | "error" | "info" };

type Props = {
  toast: MapToast | null
}

export function MapGameToast({ toast }: Props) {
  if (!toast) return null
  const role = toast.tone === "error" ? "alert" : "status";
  return (
    <div className="map-game-toast-wrap" role={role}>
      <div className={`map-game-toast map-game-toast--${toast.tone}`}>
        {toast.text}
      </div>
    </div>
  )
}
