import { useCallback, useMemo, useState } from "react";
import { PLAYER_COLOR_SLOT_COUNT, type PlayerColorIndex } from "@catan/shared";
import { PLAYER_ACCENT, PLAYER_COLOR_LABELS } from "../playerColorTheme";
import { ColorPickerDialog } from "./ColorPickerDialog";
import { slotsTakenByOtherPlayers } from "./colorPickerLogic";
import type { LobbyColorPickerTarget, LobbyPlayerRosterProps } from "./lobbyPlayerRoster.types";

const BOT_NAME_MAX = 48;

export function LobbyPlayerRoster({
  roomVersion,
  lobbyPlayerNames,
  lobbyPlayerColorIndices,
  lobbyPlayerIsBot,
  viewerPlayerIndex,
  isHost,
  onKickPlayer,
  onSetPlayerColor,
  onSetBotLobby,
}: LobbyPlayerRosterProps) {
  const [colorPickerTarget, setColorPickerTarget] = useState<LobbyColorPickerTarget | null>(null);

  const slotsOtherThanViewer = useMemo(() => {
    if (viewerPlayerIndex == null) return new Set() as Set<PlayerColorIndex>;
    return slotsTakenByOtherPlayers(lobbyPlayerColorIndices, viewerPlayerIndex);
  }, [lobbyPlayerColorIndices, viewerPlayerIndex]);

  const viewerCurrentColor: PlayerColorIndex = useMemo(() => {
    if (viewerPlayerIndex == null) return 0;
    return (
      lobbyPlayerColorIndices[viewerPlayerIndex] ??
      ((viewerPlayerIndex % PLAYER_COLOR_SLOT_COUNT) as PlayerColorIndex)
    );
  }, [lobbyPlayerColorIndices, viewerPlayerIndex]);

  const pickerCurrentColor = useMemo((): PlayerColorIndex => {
    if (!colorPickerTarget) return 0;
    if (colorPickerTarget.kind === "viewer") return viewerCurrentColor;
    const bi = colorPickerTarget.playerIndex;
    return (
      lobbyPlayerColorIndices[bi] ?? ((bi % PLAYER_COLOR_SLOT_COUNT) as PlayerColorIndex)
    );
  }, [colorPickerTarget, viewerCurrentColor, lobbyPlayerColorIndices]);

  const pickerSlotsTaken = useMemo((): Set<PlayerColorIndex> => {
    if (!colorPickerTarget) return new Set();
    if (colorPickerTarget.kind === "viewer") return slotsOtherThanViewer;
    return slotsTakenByOtherPlayers(lobbyPlayerColorIndices, colorPickerTarget.playerIndex);
  }, [colorPickerTarget, slotsOtherThanViewer, lobbyPlayerColorIndices]);

  const handleColorPicked = useCallback(
    (c: PlayerColorIndex) => {
      if (!colorPickerTarget) return;
      if (colorPickerTarget.kind === "viewer") {
        onSetPlayerColor?.(c);
        return;
      }
      const idx = colorPickerTarget.playerIndex;
      const nm =
        (lobbyPlayerNames[idx] ?? "").trim().slice(0, BOT_NAME_MAX) || "Bot";
      onSetBotLobby?.(idx, nm, c);
    },
    [colorPickerTarget, onSetPlayerColor, onSetBotLobby, lobbyPlayerNames],
  );

  const closePicker = useCallback(() => setColorPickerTarget(null), []);

  if (lobbyPlayerNames.length === 0) return null;
  return (
    <div className="lobby-players-block">
      <p className="lobby-roster-title">In this room</p>
      {colorPickerTarget ? (
        <ColorPickerDialog
          open
          onClose={closePicker}
          currentColor={pickerCurrentColor}
          slotsTakenByOthers={pickerSlotsTaken}
          onPick={handleColorPicked}
        />
      ) : null}
      <ul className="lobby-roster">
        {lobbyPlayerNames.map((playerName, i) => {
          const myColor =
            lobbyPlayerColorIndices[i] ?? ((i % PLAYER_COLOR_SLOT_COUNT) as PlayerColorIndex);
          const hostCanEditBot = Boolean(isHost && onSetBotLobby && lobbyPlayerIsBot[i]);
          return (
            <li key={i} className="lobby-roster-item">
              {hostCanEditBot ? (
                <input
                  className="lobby-bot-name-input"
                  key={`bot-name-${i}-${roomVersion}`}
                  defaultValue={playerName}
                  maxLength={BOT_NAME_MAX}
                  aria-label={`Bot ${i + 1} name`}
                  onBlur={(e) => {
                    if (!onSetBotLobby) return;
                    const v = e.currentTarget.value.trim().slice(0, BOT_NAME_MAX);
                    if (!v) {
                      e.currentTarget.value = playerName;
                      return;
                    }
                    if (v === playerName.trim()) return;
                    onSetBotLobby(i, v, myColor);
                  }}
                />
              ) : (
                <span className="lobby-player-name">{playerName}</span>
              )}
              {i === 0 ? <span className="lobby-player-badge">Host</span> : null}
              {lobbyPlayerIsBot[i] ? <span className="lobby-player-badge">Bot</span> : null}
              {viewerPlayerIndex === i ? (
                <span className="lobby-player-badge lobby-player-badge--you">You</span>
              ) : null}
              <div className="lobby-color-row">
                <span
                  className="lobby-color-preview"
                  style={{ backgroundColor: PLAYER_ACCENT[myColor] }}
                  title={PLAYER_COLOR_LABELS[myColor]}
                />
                {viewerPlayerIndex === i && onSetPlayerColor ? (
                  <button
                    type="button"
                    className="btn-ghost btn-compact lobby-choose-color-btn"
                    onClick={() => setColorPickerTarget({ kind: "viewer" })}
                  >
                    Choose color
                  </button>
                ) : null}
                {hostCanEditBot ? (
                  <button
                    type="button"
                    className="btn-ghost btn-compact lobby-choose-color-btn"
                    onClick={() => setColorPickerTarget({ kind: "bot", playerIndex: i })}
                  >
                    Choose color
                  </button>
                ) : null}
              </div>
              {isHost && i !== 0 ? (
                <button
                  type="button"
                  className="btn-ghost btn-compact lobby-kick-btn"
                  onClick={() => onKickPlayer?.(i)}
                  aria-label={`Remove ${playerName} from room`}
                  title="Remove player"
                >
                  Remove
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
