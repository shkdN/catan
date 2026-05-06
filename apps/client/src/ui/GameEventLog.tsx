import { memo, useEffect, useRef } from "react";
import type { LogEntry } from "../gameLogEvents";
import { ResourcePile } from "./ResourcePile";

type Props = {
  entries: LogEntry[];
};

const LogLine = memo(function LogLine({ entry }: { entry: LogEntry }) {
  const tone = entry.tone ?? "info";
  return (
    <div className={`game-event-log-line game-event-log-line--${tone}`}>
      <span className="game-event-log-line-inner">
        {entry.parts.map((p, i) =>
          p.kind === "text" ? (
            <span key={`${entry.id}-t-${i}`}>{p.text}</span>
          ) : (
            <ResourcePile
              key={`${entry.id}-r-${i}`}
              bundle={{ [p.resource]: p.count ?? 1 }}
              compact
              className="game-event-log-res"
            />
          ),
        )}
      </span>
    </div>
  );
});

export const GameEventLog = memo(function GameEventLog({ entries }: Props) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [entries.length]);

  return (
    <div className="game-event-log-scroller" ref={scrollerRef} role="log" aria-live="polite" aria-relevant="additions">
      {entries.map((e) => (
        <LogLine key={e.id} entry={e} />
      ))}
    </div>
  );
});
