import { useEffect, useId, useRef, useState } from "react";
import type { PlayerColorIndex } from "@catan/shared";
import type { ChatEntry } from "../chat/types";
import { colorSlotForPlayer, PLAYER_ACCENT } from "../playerColorTheme";

const MAX_DRAFT = 500;

type Props = {
  messages: ChatEntry[];
  viewerIndex: number;
  playerColorIndices: PlayerColorIndex[];
  onSend: (text: string) => void;
  /** When true, the composer is hidden (spectator mode — read-only). */
  readOnly?: boolean;
};

export function GameChatPanel({ messages, viewerIndex, playerColorIndices, onSend, readOnly }: Props) {
  const formId = useId();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages]);

  const submit = () => {
    const t = draft.trim();
    if (!t) return;
    onSend(t.slice(0, MAX_DRAFT));
    setDraft("");
  };

  return (
    <div className="game-chat-panel-inner">
      <div className="game-chat-scroller" ref={scrollerRef}>
        {messages.length === 0 ? (
          <p className="game-chat-empty card-muted">No messages yet.</p>
        ) : (
          messages.map((m) => {
            const self = m.playerIndex === viewerIndex;
            const accent =
              PLAYER_ACCENT[colorSlotForPlayer(m.playerIndex, playerColorIndices)] ?? PLAYER_ACCENT[0];
            return (
              <div
                key={m.id}
                className={`game-chat-line${self ? " game-chat-line--self" : ""}`}
              >
                <span className="game-chat-dot" style={{ backgroundColor: accent }} aria-hidden />
                <div className="game-chat-line-main">
                  <span className="game-chat-author">{self ? "You" : m.playerName}</span>
                  <span className="game-chat-text">{m.text}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
      {readOnly ? (
        <p className="game-chat-readonly card-muted" role="note">
          You're watching as a spectator — chat is read-only.
        </p>
      ) : (
        <form
          className="game-chat-form"
          id={formId}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            id={`${formId}-input`}
            className="game-chat-input"
            type="text"
            value={draft}
            maxLength={MAX_DRAFT}
            placeholder="Message the table…"
            aria-label="Message"
            autoComplete="off"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <button type="submit" className="btn-primary btn-compact game-chat-send">
            Send
          </button>
        </form>
      )}
    </div>
  );
}
