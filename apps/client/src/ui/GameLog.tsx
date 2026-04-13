import { useEffect, useRef } from "react";
import type { Resource } from "@catan/shared";
import { Cloud, Mountain, ToyBrick, Trees, Wheat } from "lucide-react";
import type { LogEntry, LogPart } from "../gameLogEvents";

const iconFor: Record<Resource, typeof Trees> = {
  wood: Trees,
  brick: ToyBrick,
  sheep: Cloud,
  wheat: Wheat,
  ore: Mountain,
};

function Part({ p }: { p: LogPart }) {
  if (p.kind === "text") return <span>{p.text}</span>;
  const Icon = iconFor[p.resource];
  const n = p.count;
  return (
    <span className="game-log-res" title={p.resource}>
      <Icon size={14} strokeWidth={2} aria-hidden />
      {n != null && n > 1 ? <span className="game-log-res-n">×{n}</span> : null}
    </span>
  );
}

type Props = {
  entries: LogEntry[];
};

export function GameLog({ entries }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [entries.length]);

  return (
    <section className="game-log" aria-label="Game log">
      <header className="game-log-header">Log</header>
      <div className="game-log-body">
        {entries.length === 0 ? (
          <p className="game-log-empty">Events from the match will appear here.</p>
        ) : (
          entries.map((e) => (
            <div key={e.id} className={`game-log-line game-log-line--${e.tone ?? "info"}`}>
              {e.parts.map((p, i) => (
                <Part key={`${e.id}-${i}`} p={p} />
              ))}
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </section>
  );
}
