import { useEffect, useRef } from "react";
import type { LogEntry } from "../gameLogEvents";
import { ResourceStack } from "./ResourceStack";

type Props = {
  entries: LogEntry[];
};

function LogLine({ entry }: { entry: LogEntry }) {
  const tone = entry.tone ?? "info";
  return (
    <div className={`game-event-log-line game-event-log-line--${tone}`}>
      <span className="game-event-log-line-inner">
        {entry.parts.map((p, i) =>
          p.kind === "text" ? (
            <span key={`${entry.id}-t-${i}`}>{p.text}</span>
          ) : (
            <span key={`${entry.id}-r-${i}`} className="game-event-log-res">
              <ResourceStack
                resource={p.resource}
                count={p.count ?? 1}
                size="xs"
                title={
                  (p.count ?? 1) > 1
                    ? `${p.count ?? 1}× ${p.resource}`
                    : p.resource
                }
              />
            </span>
          ),
        )}
      </span>
    </div>
  );
}

export function GameEventLog({ entries }: Props) {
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
}
