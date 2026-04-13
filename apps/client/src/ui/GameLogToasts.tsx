export type ToastItem = {
  id: string;
  text: string;
  tone: "info" | "you-gain" | "you-lose" | "error";
};

type Props = {
  items: ToastItem[];
  onDismiss: (id: string) => void;
};

export function GameLogToasts({ items, onDismiss }: Props) {
  if (items.length === 0) return null;

  return (
    <div className="game-log-toasts" aria-live="polite" aria-relevant="additions">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className={`game-log-toast game-log-toast--${it.tone}`}
          onClick={() => onDismiss(it.id)}
          title="Dismiss"
        >
          {it.text}
        </button>
      ))}
    </div>
  );
}
