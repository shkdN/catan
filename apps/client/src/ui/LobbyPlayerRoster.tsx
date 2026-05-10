import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
  PLAYER_COLOR_SLOT_COUNT,
  type BotDifficulty,
  type PlayerColorIndex,
  type TeamLabel,
} from "@catan/shared";
import { PLAYER_ACCENT, PLAYER_COLOR_LABELS } from "../playerColorTheme";
import { ColorPickerDialog } from "./ColorPickerDialog";
import { slotsTakenByOtherPlayers } from "./colorPickerLogic";
import { PlayerCrest } from "./menu/PlayerCrest";
import type { LobbyColorPickerTarget, LobbyPlayerRosterProps } from "./lobbyPlayerRoster.types";

const BOT_NAME_MAX = 48;

export function LobbyPlayerRoster({
  roomVersion,
  lobbyPlayerNames,
  lobbyPlayerColorIndices,
  lobbyPlayerIsBot,
  lobbyPlayerBotDifficulty,
  viewerPlayerIndex,
  isHost,
  hostSeatIndex,
  onKickPlayer,
  onSetPlayerColor,
  onSetBotLobby,
  onAddBot,
  aiBotAvailable,
  expectedCount,
  gameMode,
  teamLayout,
  onSetTeamLabel,
}: LobbyPlayerRosterProps) {
  const teamMode2v2: boolean = gameMode === "2v2";
  const [colorPickerTarget, setColorPickerTarget] = useState<LobbyColorPickerTarget | null>(null);
  const [addBotSeat, setAddBotSeat] = useState<number | null>(null);
  const openSeatRef = useRef<HTMLLIElement | null>(null);
  const addBotPopoverRef = useRef<HTMLDivElement | null>(null);
  const [addBotPopoverStyle, setAddBotPopoverStyle] = useState<CSSProperties>({});

  useLayoutEffect(() => {
    if (addBotSeat == null) return;
    const el = openSeatRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      const gap = 8;
      const edge = 8;
      const space = window.innerHeight - r.bottom - edge - gap;
      const maxH = Math.max(0, Math.min(400, space));
      setAddBotPopoverStyle({
        position: "fixed",
        top: r.bottom + gap,
        left: r.left,
        width: r.width,
        maxHeight: maxH > 8 ? maxH : undefined,
        overflowY: maxH > 8 ? "auto" : undefined,
        zIndex: 10050,
        boxSizing: "border-box",
      });
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [addBotSeat, aiBotAvailable]);

  useEffect(() => {
    if (addBotSeat == null) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const seatNode = openSeatRef.current;
      const popNode = addBotPopoverRef.current;
      if (e.target instanceof Node) {
        if (seatNode?.contains(e.target)) return;
        if (popNode?.contains(e.target)) return;
      }
      setAddBotSeat(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAddBotSeat(null);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("touchstart", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("touchstart", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [addBotSeat]);

  const handlePickAddBotDifficulty = useCallback(
    (difficulty: BotDifficulty) => {
      setAddBotSeat(null);
      onAddBot?.(difficulty);
    },
    [onAddBot],
  );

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
    return lobbyPlayerColorIndices[bi] ?? ((bi % PLAYER_COLOR_SLOT_COUNT) as PlayerColorIndex);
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
      const nm = (lobbyPlayerNames[idx] ?? "").trim().slice(0, BOT_NAME_MAX) || "Bot";
      const difficulty: BotDifficulty = lobbyPlayerBotDifficulty[idx] ?? "hard";
      onSetBotLobby?.(idx, nm, c, difficulty);
    },
    [
      colorPickerTarget,
      onSetPlayerColor,
      onSetBotLobby,
      lobbyPlayerNames,
      lobbyPlayerBotDifficulty,
    ],
  );

  const handleToggleDifficulty = useCallback(
    (botIndex: number) => {
      if (!onSetBotLobby) return;
      const nm = (lobbyPlayerNames[botIndex] ?? "").trim().slice(0, BOT_NAME_MAX) || "Bot";
      const color =
        lobbyPlayerColorIndices[botIndex] ??
        ((botIndex % PLAYER_COLOR_SLOT_COUNT) as PlayerColorIndex);
      const current = lobbyPlayerBotDifficulty[botIndex] ?? "hard";
      // Cycle: hard → easy → ai (when available) → hard
      let next: BotDifficulty;
      if (current === "hard") next = "easy";
      else if (current === "easy") next = aiBotAvailable ? "ai" : "hard";
      else next = "hard";
      onSetBotLobby(botIndex, nm, color, next);
    },
    [
      onSetBotLobby,
      lobbyPlayerNames,
      lobbyPlayerColorIndices,
      lobbyPlayerBotDifficulty,
      aiBotAvailable,
    ],
  );

  const closePicker = useCallback(() => setColorPickerTarget(null), []);

  const totalSlots = Math.max(expectedCount, lobbyPlayerNames.length);

  return (
    <div className="lobby-crest-roster">
      <p className="lobby-crest-roster-title engraved-ink">At the Table</p>
      {colorPickerTarget ? (
        <ColorPickerDialog
          open
          onClose={closePicker}
          currentColor={pickerCurrentColor}
          slotsTakenByOthers={pickerSlotsTaken}
          onPick={handleColorPicked}
        />
      ) : null}
      <ul className="lobby-crest-list">
        {Array.from({ length: totalSlots }, (_, i) => {
          const playerName = lobbyPlayerNames[i];
          const occupied = Boolean(playerName);
          if (!occupied) {
            const canAddBot = Boolean(isHost && onAddBot);
            const isPopoverOpen = canAddBot && addBotSeat === i;
            return (
              <li
                key={`empty-${i}`}
                ref={isPopoverOpen ? openSeatRef : null}
                className={`lobby-crest-item lobby-crest-item--empty${
                  canAddBot ? " lobby-crest-item--addable" : ""
                }${isPopoverOpen ? " lobby-crest-item--popover-open" : ""}`}
              >
                {canAddBot ? (
                  <button
                    type="button"
                    className={`lobby-empty-seat-btn${
                      isPopoverOpen ? " lobby-empty-seat-btn--open" : ""
                    }`}
                    onClick={() => setAddBotSeat((cur) => (cur === i ? null : i))}
                    aria-haspopup="menu"
                    aria-expanded={isPopoverOpen}
                    aria-label={`Add a bot to seat ${i + 1}`}
                  >
                    <span
                      className="lobby-crest-slot-placeholder lobby-empty-seat-placeholder"
                      aria-hidden
                    >
                      <span className="lobby-crest-slot-glyph lobby-empty-seat-glyph">+</span>
                    </span>
                    <span className="lobby-crest-item-body">
                      <span className="lobby-crest-name lobby-empty-seat-cta">Add a bot</span>
                      <span className="lobby-crest-meta">Seat {i + 1} · choose difficulty</span>
                    </span>
                  </button>
                ) : (
                  <>
                    <span className="lobby-crest-slot-placeholder" aria-hidden>
                      <span className="lobby-crest-slot-glyph">?</span>
                    </span>
                    <div className="lobby-crest-item-body">
                      <span className="lobby-crest-name lobby-crest-name--empty">
                        Waiting for settler…
                      </span>
                      <span className="lobby-crest-meta">Seat {i + 1}</span>
                    </div>
                  </>
                )}
              </li>
            );
          }
          const myColor =
            lobbyPlayerColorIndices[i] ?? ((i % PLAYER_COLOR_SLOT_COUNT) as PlayerColorIndex);
          const isViewer = viewerPlayerIndex === i;
          const isHostSlot = i === hostSeatIndex;
          const isBot = lobbyPlayerIsBot[i];
          const hostCanEditBot = Boolean(isHost && onSetBotLobby && isBot);
          const monogram = (playerName || "?").slice(0, 1);
          const botDifficulty: BotDifficulty | null = isBot
            ? (lobbyPlayerBotDifficulty[i] ?? "hard")
            : null;
          const seatTeam: TeamLabel | undefined = teamMode2v2 ? teamLayout?.[i] : undefined;
          const seatTeamResolved: TeamLabel = seatTeam ?? "A";
          const showTeamPickHost =
            teamMode2v2 && Boolean(isHost && onSetTeamLabel);
          const showTeamPickGuest =
            teamMode2v2 && !isHost && seatTeam !== undefined;
          return (
            <li
              key={`${i}-${playerName}-${roomVersion}`}
              className={`lobby-crest-item${isViewer ? " lobby-crest-item--you" : ""}`}
            >
              <PlayerCrest colorIndex={myColor} size="md" monogram={monogram} pulse={isHostSlot} />
              <div className="lobby-crest-item-body">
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
                      onSetBotLobby(i, v, myColor, botDifficulty ?? "hard");
                    }}
                  />
                ) : (
                  <span className="lobby-crest-name">{playerName}</span>
                )}
                <span className="lobby-crest-meta">
                  {isHostSlot ? "Host" : `Seat ${i + 1}`}
                  {isBot ? <span className="lobby-crest-badge-you">Bot</span> : null}
                  {isBot && botDifficulty ? (
                    <span
                      className={`lobby-crest-badge-you lobby-bot-difficulty lobby-bot-difficulty--${botDifficulty}`}
                      title={
                        botDifficulty === "hard"
                          ? "Hard bot — plans ahead, plays sharp"
                          : botDifficulty === "easy"
                            ? "Easy bot — casual, makes mistakes"
                            : "AI bot — LLM-driven, may chat"
                      }
                    >
                      {botDifficulty === "hard" ? "Hard" : botDifficulty === "easy" ? "Easy" : "AI"}
                    </span>
                  ) : null}
                  {isViewer ? <span className="lobby-crest-badge-you">You</span> : null}
                  <span
                    className="lobby-crest-color-dot"
                    style={{ backgroundColor: PLAYER_ACCENT[myColor] }}
                    title={PLAYER_COLOR_LABELS[myColor]}
                  />
                </span>
              </div>
              <div className="lobby-crest-item-actions">
                {showTeamPickHost ? (
                  <div className="lobby-crest-team-pick">
                    <span className="lobby-crest-team-pick-caption">Team</span>
                    <button
                      type="button"
                      className={`lobby-crest-team-pick-toggle lobby-crest-team-pick-toggle--${seatTeamResolved.toLowerCase()}`}
                      onClick={() =>
                        onSetTeamLabel?.(i, seatTeamResolved === "A" ? "B" : "A")
                      }
                      aria-label={`Currently Team ${seatTeamResolved}. Click to switch.`}
                    >
                      Team {seatTeamResolved}
                    </button>
                  </div>
                ) : showTeamPickGuest && seatTeam ? (
                  <div className="lobby-crest-team-pick">
                    <span className="lobby-crest-team-pick-caption">Team</span>
                    <span
                      className={`lobby-crest-team-pick-display lobby-crest-team-pick-display--${seatTeam.toLowerCase()}`}
                    >
                      Team {seatTeam}
                    </span>
                  </div>
                ) : null}
                {isViewer && onSetPlayerColor ? (
                  <button
                    type="button"
                    className="btn-ghost btn-compact"
                    onClick={() => setColorPickerTarget({ kind: "viewer" })}
                  >
                    Color
                  </button>
                ) : null}
                {hostCanEditBot ? (
                  <button
                    type="button"
                    className="btn-ghost btn-compact"
                    onClick={() => setColorPickerTarget({ kind: "bot", playerIndex: i })}
                  >
                    Color
                  </button>
                ) : null}
                {hostCanEditBot ? (
                  <button
                    type="button"
                    className="btn-ghost btn-compact"
                    onClick={() => handleToggleDifficulty(i)}
                    title={(() => {
                      const cur = botDifficulty ?? "hard";
                      if (cur === "hard") return "Switch to easy bot";
                      if (cur === "easy") {
                        return aiBotAvailable ? "Switch to AI bot" : "Switch to hard bot";
                      }
                      return "Switch to hard bot";
                    })()}
                  >
                    {(() => {
                      const cur = botDifficulty ?? "hard";
                      if (cur === "hard") return "→ Easy";
                      if (cur === "easy") {
                        return aiBotAvailable ? "→ AI" : "→ Hard";
                      }
                      return "→ Hard";
                    })()}
                  </button>
                ) : null}
                {isHost && !isHostSlot ? (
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
              </div>
            </li>
          );
        })}
      </ul>
      {addBotSeat != null && isHost && onAddBot
        ? createPortal(
            <div
              ref={addBotPopoverRef}
              className="lobby-add-bot-popover"
              style={addBotPopoverStyle}
              role="menu"
              aria-label={`Add bot to seat ${addBotSeat + 1}`}
            >
              <button
                type="button"
                className="lobby-add-bot-option lobby-add-bot-option--hard"
                role="menuitem"
                onClick={() => handlePickAddBotDifficulty("hard")}
              >
                <span className="lobby-add-bot-option-glyph" aria-hidden>
                  ♛
                </span>
                <span className="lobby-add-bot-option-text">
                  <span className="lobby-add-bot-option-title">Hard bot</span>
                  <span className="lobby-add-bot-option-meta">Plans ahead, plays sharp</span>
                </span>
              </button>
              <button
                type="button"
                className="lobby-add-bot-option lobby-add-bot-option--easy"
                role="menuitem"
                onClick={() => handlePickAddBotDifficulty("easy")}
              >
                <span className="lobby-add-bot-option-glyph" aria-hidden>
                  ♟
                </span>
                <span className="lobby-add-bot-option-text">
                  <span className="lobby-add-bot-option-title">Easy bot</span>
                  <span className="lobby-add-bot-option-meta">
                    Casual opponent that makes mistakes
                  </span>
                </span>
              </button>
              {aiBotAvailable ? (
                <button
                  type="button"
                  className="lobby-add-bot-option lobby-add-bot-option--ai"
                  role="menuitem"
                  onClick={() => handlePickAddBotDifficulty("ai")}
                >
                  <span className="lobby-add-bot-option-glyph" aria-hidden>
                    ✦
                  </span>
                  <span className="lobby-add-bot-option-text">
                    <span className="lobby-add-bot-option-title">AI bot</span>
                    <span className="lobby-add-bot-option-meta">
                      LLM-driven opponent · may chat
                    </span>
                  </span>
                </button>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
