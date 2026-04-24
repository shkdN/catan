import { useCallback, useEffect, useId, useMemo, useState, type ChangeEvent } from "react";
import { PLAYER_COLOR_SLOT_COUNT, type PlayerColorIndex, type PublicRoomSummary } from "@catan/shared";
import { PLAYER_ACCENT, PLAYER_COLOR_LABELS } from "../playerColorTheme";
import { ColorPickerDialog } from "./ColorPickerDialog";
import { slotsTakenByOtherPlayers } from "./colorPickerLogic";
import { ToggleSwitch } from "./ToggleSwitch";
import { generateRandomName } from "../randomName";
import { Select } from "./Select";

function LobbyPlayerRoster({
  lobbyPlayerNames,
  lobbyPlayerColorIndices,
  lobbyPlayerIsBot,
  viewerPlayerIndex,
  isHost,
  onKickPlayer,
  onSetPlayerColor,
}: {
  lobbyPlayerNames: string[];
  lobbyPlayerColorIndices: PlayerColorIndex[];
  lobbyPlayerIsBot: boolean[];
  viewerPlayerIndex: number | null;
  isHost?: boolean;
  onKickPlayer?: (playerIndex: number) => void;
  onSetPlayerColor?: (colorIndex: PlayerColorIndex) => void;
}) {
  const [colorPickerOpen, setColorPickerOpen] = useState(false);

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

  if (lobbyPlayerNames.length === 0) return null;
  return (
    <div className="lobby-players-block">
      <p className="lobby-roster-title">In this room</p>
      {viewerPlayerIndex != null && onSetPlayerColor ? (
        <ColorPickerDialog
          open={colorPickerOpen}
          onClose={() => setColorPickerOpen(false)}
          currentColor={viewerCurrentColor}
          slotsTakenByOthers={slotsOtherThanViewer}
          onPick={onSetPlayerColor}
        />
      ) : null}
      <ul className="lobby-roster">
        {lobbyPlayerNames.map((playerName, i) => {
          const myColor =
            lobbyPlayerColorIndices[i] ?? ((i % PLAYER_COLOR_SLOT_COUNT) as PlayerColorIndex);
          return (
            <li key={`${i}-${playerName}`} className="lobby-roster-item">
              <span className="lobby-player-name">{playerName}</span>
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
                    onClick={() => setColorPickerOpen(true)}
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

function RoomCodeHeading({ roomCode, onLeave }: { roomCode: string; onLeave?: () => void }) {
  const inviteUrl = useMemo(() => `${window.location.origin}/room/${roomCode}`, [roomCode]);
  const [copied, setCopied] = useState<"idle" | "copied">("idle");

  const copyInviteLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied("copied");
      window.setTimeout(() => setCopied("idle"), 1500);
    } catch {
      window.prompt("Copy this room link:", inviteUrl);
    }
  }, [inviteUrl]);

  return (
    <div className="room-code-heading">
      <div className="room-code-heading-main">
        <p className="room-code-heading-label">Room code</p>
        <p className="room-code-heading-value" translate="no">
          {roomCode}
        </p>
      </div>
      <div className="room-code-heading-actions">
        <button type="button" className="btn-ghost btn-compact" onClick={copyInviteLink}>
          {copied === "copied" ? "Copied link" : "Copy link"}
        </button>
        {onLeave ? (
          <button type="button" className="btn-ghost btn-compact" onClick={onLeave}>
            Leave
          </button>
        ) : null}
      </div>
    </div>
  );
}

type HostControlsProps = {
  idPrefix: string;
  roomPublic: boolean;
  onSetRoomPublic: (isPublic: boolean) => void;
  startCount: 2 | 3 | 4;
  setStartCount: (v: 2 | 3 | 4) => void;
  victoryPointsToWin: number;
  setVictoryPointsToWin: (v: number) => void;
  beginnerMap: boolean;
  setBeginnerMap: (v: boolean) => void;
  roomRollPhaseSecondsPerTurn: number | null;
  roomMainPhaseSecondsPerTurn: number | null;
  roomDiscardPhaseSecondsPerTurn: number | null;
  onRoomRollPhaseSecondsPerTurn: (v: number | null) => void;
  onRoomMainPhaseSecondsPerTurn: (v: number | null) => void;
  onRoomDiscardPhaseSecondsPerTurn: (v: number | null) => void;
  onStartGame: () => void;
};

const VP_MIN = 3;
const VP_MAX = 50;

const PHASE_TIMER_OPTS: { value: string; label: string }[] = [
  { value: "", label: "No limit" },
  { value: "10", label: "10 seconds" },
  { value: "15", label: "15 seconds" },
  { value: "30", label: "30 seconds" },
  { value: "45", label: "45 seconds" },
  { value: "60", label: "1 minute" },
  { value: "90", label: "1:30" },
  { value: "120", label: "2 minutes" },
  { value: "180", label: "3 minutes" },
  { value: "300", label: "5 minutes" },
];

function lobbyTimerSettingsNote(roll: number | null, main: number | null, discard: number | null): string {
  const r = roll == null ? "none" : `${roll} s`;
  const m = main == null ? "none" : `${main} s`;
  const d = discard == null ? "none" : `${discard} s`;
  return `Roll timer: ${r}. Main turn timer: ${m}. Shared discard timer: ${d}. The host can change these before the match starts.`;
}

function clampVictoryPoints(n: number): number {
  return Math.max(VP_MIN, Math.min(VP_MAX, Math.round(n)));
}

function HostLobbyControls({
  idPrefix,
  roomPublic,
  onSetRoomPublic,
  startCount,
  setStartCount,
  victoryPointsToWin,
  setVictoryPointsToWin,
  beginnerMap,
  setBeginnerMap,
  roomRollPhaseSecondsPerTurn,
  roomMainPhaseSecondsPerTurn,
  roomDiscardPhaseSecondsPerTurn,
  onRoomRollPhaseSecondsPerTurn,
  onRoomMainPhaseSecondsPerTurn,
  onRoomDiscardPhaseSecondsPerTurn,
  onStartGame,
}: HostControlsProps) {
  const [vpDraft, setVpDraft] = useState(() => String(victoryPointsToWin));

  useEffect(() => {
    setVpDraft(String(victoryPointsToWin));
  }, [victoryPointsToWin]);

  const commitVpFromDraft = useCallback(() => {
    const parsed = parseInt(vpDraft.trim(), 10);
    const c = Number.isFinite(parsed) ? clampVictoryPoints(parsed) : victoryPointsToWin;
    setVpDraft(String(c));
    setVictoryPointsToWin(c);
  }, [vpDraft, victoryPointsToWin, setVictoryPointsToWin]);

  const onVpInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      setVpDraft(v);
      const parsed = parseInt(v, 10);
      if (!Number.isFinite(parsed)) return;
      const c = clampVictoryPoints(parsed);
      if (v === String(c)) setVictoryPointsToWin(c);
    },
    [setVictoryPointsToWin],
  );

  return (
    <div className="lobby-host-settings">
      <div className="lobby-host-section">
        <p className="lobby-host-section-title">Visibility</p>
        <p className="lobby-host-section-hint">Let strangers find this lobby in the public list.</p>
        <div className="switch-field">
          <ToggleSwitch
            id={`${idPrefix}-room-public`}
            checked={roomPublic}
            onCheckedChange={onSetRoomPublic}
          />
          <label htmlFor={`${idPrefix}-room-public`} className="switch-field-label">
            List as a public room
          </label>
        </div>
      </div>
      <div className="lobby-host-section">
        <p className="lobby-host-section-title">Start match</p>
        <div className="lobby-start-row">
          <label className="field">
            <span>Players</span>
            <Select value={startCount} onChange={(e) => setStartCount(Number(e.target.value) as 2 | 3 | 4)}>
              <option value={2}>2 players</option>
              <option value={3}>3 players</option>
              <option value={4}>4 players</option>
            </Select>
          </label>
          <label className="field">
            <span>Victory points to win</span>
            <input
              id={`${idPrefix}-vp-to-win`}
              type="number"
              inputMode="numeric"
              min={VP_MIN}
              max={VP_MAX}
              step={1}
              className="lobby-vp-input"
              value={vpDraft}
              onChange={onVpInputChange}
              onBlur={commitVpFromDraft}
              aria-label="Victory points required to win"
            />
          </label>
          <label className="field">
            <span>Roll timer</span>
            <Select
              className="lobby-turn-time-select"
              id={`${idPrefix}-roll-time`}
              value={roomRollPhaseSecondsPerTurn == null ? "" : String(roomRollPhaseSecondsPerTurn)}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") onRoomRollPhaseSecondsPerTurn(null);
                else onRoomRollPhaseSecondsPerTurn(Number(raw));
              }}
            >
              {PHASE_TIMER_OPTS.map((o) => (
                <option key={`roll-${o.value || "x"}`} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="field">
            <span>Main turn timer</span>
            <Select
              className="lobby-turn-time-select"
              id={`${idPrefix}-main-time`}
              value={roomMainPhaseSecondsPerTurn == null ? "" : String(roomMainPhaseSecondsPerTurn)}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") onRoomMainPhaseSecondsPerTurn(null);
                else onRoomMainPhaseSecondsPerTurn(Number(raw));
              }}
            >
              {PHASE_TIMER_OPTS.map((o) => (
                <option key={`main-${o.value || "x"}`} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="field">
            <span>Discard timer</span>
            <Select
              className="lobby-turn-time-select"
              id={`${idPrefix}-discard-time`}
              value={roomDiscardPhaseSecondsPerTurn == null ? "" : String(roomDiscardPhaseSecondsPerTurn)}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") onRoomDiscardPhaseSecondsPerTurn(null);
                else onRoomDiscardPhaseSecondsPerTurn(Number(raw));
              }}
            >
              {PHASE_TIMER_OPTS.map((o) => (
                <option key={`discard-${o.value || "x"}`} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </label>
          <div className="switch-field switch-field--inline lobby-start-switch">
            <ToggleSwitch
              id={`${idPrefix}-beginner`}
              checked={beginnerMap}
              onCheckedChange={setBeginnerMap}
            />
            <label htmlFor={`${idPrefix}-beginner`} className="switch-field-label">
              Beginner map
            </label>
          </div>
          <button type="button" className="btn-primary lobby-start-btn" onClick={onStartGame}>
            Start game
          </button>
        </div>
      </div>
    </div>
  );
}

type Props = {
  name: string;
  setName: (v: string) => void;
  joinCode: string;
  setJoinCode: (v: string) => void;
  roomCode: string;
  version: number;
  isHost: boolean;
  roomPublic: boolean;
  createAsPublic: boolean;
  setCreateAsPublic: (v: boolean) => void;
  publicRooms: PublicRoomSummary[];
  onRefreshPublicRooms: () => void;
  onSetRoomPublic: (isPublic: boolean) => void;
  onCreateRoom: () => void;
  onKickPlayer: (playerIndex: number) => void;
  onLeave: () => void;
  startCount: 2 | 3 | 4;
  setStartCount: (v: 2 | 3 | 4) => void;
  victoryPointsToWin: number;
  setVictoryPointsToWin: (v: number) => void;
  beginnerMap: boolean;
  setBeginnerMap: (v: boolean) => void;
  roomRollPhaseSecondsPerTurn: number | null;
  roomMainPhaseSecondsPerTurn: number | null;
  roomDiscardPhaseSecondsPerTurn: number | null;
  onRoomRollPhaseSecondsPerTurn: (v: number | null) => void;
  onRoomMainPhaseSecondsPerTurn: (v: number | null) => void;
  onRoomDiscardPhaseSecondsPerTurn: (v: number | null) => void;
  onStartGame: () => void;
  onJoinRoomByCode: (code: string) => void;
  roomCardOnly?: boolean;
  lobbyPlayerNames: string[];
  lobbyPlayerColorIndices: PlayerColorIndex[];
  lobbyPlayerIsBot: boolean[];
  onSetPlayerColor: (colorIndex: PlayerColorIndex) => void;
  viewerPlayerIndex: number | null;
  onAddBot?: () => void;
};

function InRoomLobbyCard({
  roomCode,
  isHost,
  roomPublic,
  onSetRoomPublic,
  onKickPlayer,
  onLeave,
  startCount,
  setStartCount,
  victoryPointsToWin,
  setVictoryPointsToWin,
  beginnerMap,
  setBeginnerMap,
  onStartGame,
  roomRollPhaseSecondsPerTurn,
  roomMainPhaseSecondsPerTurn,
  roomDiscardPhaseSecondsPerTurn,
  onRoomRollPhaseSecondsPerTurn,
  onRoomMainPhaseSecondsPerTurn,
  onRoomDiscardPhaseSecondsPerTurn,
  lobbyPlayerNames,
  lobbyPlayerColorIndices,
  lobbyPlayerIsBot,
  onSetPlayerColor,
  viewerPlayerIndex,
  onAddBot,
}: Pick<
  Props,
  | "roomCode"
  | "isHost"
  | "roomPublic"
  | "onSetRoomPublic"
  | "onKickPlayer"
  | "onLeave"
  | "startCount"
  | "setStartCount"
  | "victoryPointsToWin"
  | "setVictoryPointsToWin"
  | "beginnerMap"
  | "setBeginnerMap"
  | "roomRollPhaseSecondsPerTurn"
  | "roomMainPhaseSecondsPerTurn"
  | "roomDiscardPhaseSecondsPerTurn"
  | "onRoomRollPhaseSecondsPerTurn"
  | "onRoomMainPhaseSecondsPerTurn"
  | "onRoomDiscardPhaseSecondsPerTurn"
  | "onStartGame"
  | "lobbyPlayerNames"
  | "lobbyPlayerColorIndices"
  | "lobbyPlayerIsBot"
  | "onSetPlayerColor"
  | "viewerPlayerIndex"
  | "onAddBot"
>) {
  const ids = useId();
  return (
    <div className="lobby-room-page">
      <div className="card lobby-room-card">
        <RoomCodeHeading roomCode={roomCode} onLeave={onLeave} />
        <p className="card-muted lobby-room-lead">
          Share the code or link with your group. Everyone appears below as they join.
        </p>
        <LobbyPlayerRoster
          lobbyPlayerNames={lobbyPlayerNames}
          lobbyPlayerColorIndices={lobbyPlayerColorIndices}
          lobbyPlayerIsBot={lobbyPlayerIsBot}
          viewerPlayerIndex={viewerPlayerIndex}
          isHost={isHost}
          onKickPlayer={onKickPlayer}
          onSetPlayerColor={onSetPlayerColor}
        />
        {isHost && onAddBot && lobbyPlayerNames.length < startCount ? (
          <div className="lobby-add-bot-row">
            <button type="button" className="btn-ghost btn-compact" onClick={onAddBot}>
              Add bot
            </button>
          </div>
        ) : null}
        {!isHost && (
          <p className="lobby-wait-note">
            You are in the room. Sit tight until the host starts the match.
          </p>
        )}
        {!isHost ? (
          <p className="card-muted lobby-turn-time-note">
            {lobbyTimerSettingsNote(
              roomRollPhaseSecondsPerTurn,
              roomMainPhaseSecondsPerTurn,
              roomDiscardPhaseSecondsPerTurn,
            )}
          </p>
        ) : null}
        {isHost ? (
          <HostLobbyControls
            idPrefix={ids}
            roomPublic={roomPublic}
            onSetRoomPublic={onSetRoomPublic}
            startCount={startCount}
            setStartCount={setStartCount}
            victoryPointsToWin={victoryPointsToWin}
            setVictoryPointsToWin={setVictoryPointsToWin}
            beginnerMap={beginnerMap}
            setBeginnerMap={setBeginnerMap}
            roomRollPhaseSecondsPerTurn={roomRollPhaseSecondsPerTurn}
            roomMainPhaseSecondsPerTurn={roomMainPhaseSecondsPerTurn}
            roomDiscardPhaseSecondsPerTurn={roomDiscardPhaseSecondsPerTurn}
            onRoomRollPhaseSecondsPerTurn={onRoomRollPhaseSecondsPerTurn}
            onRoomMainPhaseSecondsPerTurn={onRoomMainPhaseSecondsPerTurn}
            onRoomDiscardPhaseSecondsPerTurn={onRoomDiscardPhaseSecondsPerTurn}
            onStartGame={onStartGame}
          />
        ) : null}
      </div>
    </div>
  );
}

function LobbyHomePanel({
  name,
  setName,
  joinCode,
  setJoinCode,
  roomCode,
  isHost,
  roomPublic,
  createAsPublic,
  setCreateAsPublic,
  publicRooms,
  onRefreshPublicRooms,
  onSetRoomPublic,
  onCreateRoom,
  onKickPlayer,
  onLeave,
  startCount,
  setStartCount,
  victoryPointsToWin,
  setVictoryPointsToWin,
  beginnerMap,
  setBeginnerMap,
  onStartGame,
  roomRollPhaseSecondsPerTurn,
  roomMainPhaseSecondsPerTurn,
  roomDiscardPhaseSecondsPerTurn,
  onRoomRollPhaseSecondsPerTurn,
  onRoomMainPhaseSecondsPerTurn,
  onRoomDiscardPhaseSecondsPerTurn,
  onJoinRoomByCode,
  lobbyPlayerNames,
  lobbyPlayerColorIndices,
  lobbyPlayerIsBot,
  onSetPlayerColor,
  viewerPlayerIndex,
  onAddBot,
}: Omit<Props, "roomCardOnly">) {
  const homeIds = useId();

  return (
    <div className="lobby-home">
      {!roomCode ? (
        <div className="lobby-split">
          <div className="card lobby-panel">
            <p className="lobby-panel-eyebrow">New game</p>
            <h3 className="lobby-panel-title">Host a room</h3>
            <p className="lobby-panel-desc">You will get a four-letter code to share.</p>
            <div className="lobby-panel-actions">
              <label className="field lobby-field-grow">
                <span>Your name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="How you appear in the lobby" />
              </label>
              <button type="button" className="btn-ghost btn-compact" onClick={() => setName(generateRandomName())}>
                Randomize
              </button>
              <button type="button" className="btn-primary lobby-panel-primary" onClick={onCreateRoom}>
                Create room
              </button>
            </div>
            <div className="switch-field lobby-panel-switch">
              <ToggleSwitch
                id={`${homeIds}-create-public`}
                checked={createAsPublic}
                onCheckedChange={setCreateAsPublic}
              />
              <label htmlFor={`${homeIds}-create-public`} className="switch-field-label">
                List this room in the public browser so anyone can join
              </label>
            </div>
          </div>

          <div className="card lobby-panel">
            <p className="lobby-panel-eyebrow">Have a code?</p>
            <h3 className="lobby-panel-title">Join a room</h3>
            <p className="lobby-panel-desc">Enter the code the host shared (letters only).</p>
            <div className="lobby-join-row">
              <label className="field">
                <span>Room code</span>
                <input
                  className="lobby-code-input"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ABCD"
                  inputMode="text"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={8}
                />
              </label>
              <button type="button" className="btn-primary lobby-join-btn" onClick={() => onJoinRoomByCode(joinCode.trim())}>
                Join
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="card lobby-room-card">
          <RoomCodeHeading roomCode={roomCode} onLeave={onLeave} />
          <p className="card-muted lobby-room-lead">
            Share the code or link with your group. Everyone appears below as they join.
          </p>
          <LobbyPlayerRoster
            lobbyPlayerNames={lobbyPlayerNames}
            lobbyPlayerColorIndices={lobbyPlayerColorIndices}
            lobbyPlayerIsBot={lobbyPlayerIsBot}
            viewerPlayerIndex={viewerPlayerIndex}
            isHost={isHost}
            onKickPlayer={onKickPlayer}
            onSetPlayerColor={onSetPlayerColor}
          />
          {isHost && onAddBot && lobbyPlayerNames.length < startCount ? (
            <div className="lobby-add-bot-row">
              <button type="button" className="btn-ghost btn-compact" onClick={onAddBot}>
                Add bot
              </button>
            </div>
          ) : null}
          {!isHost && (
            <p className="lobby-wait-note">
              You are in the room. Sit tight until the host starts the match.
            </p>
          )}
          {!isHost ? (
            <p className="card-muted lobby-turn-time-note">
              {lobbyTimerSettingsNote(
                roomRollPhaseSecondsPerTurn,
                roomMainPhaseSecondsPerTurn,
                roomDiscardPhaseSecondsPerTurn,
              )}
            </p>
          ) : null}
          {isHost ? (
            <HostLobbyControls
              idPrefix={homeIds}
              roomPublic={roomPublic}
              onSetRoomPublic={onSetRoomPublic}
              startCount={startCount}
              setStartCount={setStartCount}
              victoryPointsToWin={victoryPointsToWin}
              setVictoryPointsToWin={setVictoryPointsToWin}
              beginnerMap={beginnerMap}
              setBeginnerMap={setBeginnerMap}
              roomRollPhaseSecondsPerTurn={roomRollPhaseSecondsPerTurn}
              roomMainPhaseSecondsPerTurn={roomMainPhaseSecondsPerTurn}
              roomDiscardPhaseSecondsPerTurn={roomDiscardPhaseSecondsPerTurn}
              onRoomRollPhaseSecondsPerTurn={onRoomRollPhaseSecondsPerTurn}
              onRoomMainPhaseSecondsPerTurn={onRoomMainPhaseSecondsPerTurn}
              onRoomDiscardPhaseSecondsPerTurn={onRoomDiscardPhaseSecondsPerTurn}
              onStartGame={onStartGame}
            />
          ) : null}
        </div>
      )}

      {!roomCode && (
        <div className="card lobby-public-card">
          <div className="public-rooms-header">
            <div>
              <p className="lobby-panel-eyebrow" style={{ marginBottom: "0.25rem" }}>
                Browse
              </p>
              <h3 className="lobby-public-title">Public rooms</h3>
            </div>
            <button type="button" className="btn-ghost btn-compact" onClick={onRefreshPublicRooms}>
              Refresh
            </button>
          </div>
          <p className="card-muted lobby-public-sub">
            Open lobbies that are not full and have not started yet. The list updates every few seconds.
          </p>
          {publicRooms.length === 0 ? (
            <p className="lobby-public-empty">No public rooms right now. Try creating one above.</p>
          ) : (
            <ul className="public-rooms-list">
              {publicRooms.map((r) => (
                <li key={r.code} className="public-rooms-row">
                  <div className="public-rooms-row-main">
                    <code className="public-rooms-code">{r.code}</code>
                    <span className="card-muted public-rooms-meta">
                      {r.players}/{r.maxPlayers} players · {r.hostName}
                    </span>
                  </div>
                  <button type="button" className="btn-primary btn-compact" onClick={() => onJoinRoomByCode(r.code)}>
                    Join
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function LobbyView({ roomCardOnly = false, ...rest }: Props) {
  if (roomCardOnly) {
    return (
      <InRoomLobbyCard
        roomCode={rest.roomCode}
        isHost={rest.isHost}
        roomPublic={rest.roomPublic}
        onSetRoomPublic={rest.onSetRoomPublic}
        onKickPlayer={rest.onKickPlayer}
        onLeave={rest.onLeave}
        startCount={rest.startCount}
        setStartCount={rest.setStartCount}
        victoryPointsToWin={rest.victoryPointsToWin}
        setVictoryPointsToWin={rest.setVictoryPointsToWin}
        beginnerMap={rest.beginnerMap}
        setBeginnerMap={rest.setBeginnerMap}
        roomRollPhaseSecondsPerTurn={rest.roomRollPhaseSecondsPerTurn}
        roomMainPhaseSecondsPerTurn={rest.roomMainPhaseSecondsPerTurn}
        roomDiscardPhaseSecondsPerTurn={rest.roomDiscardPhaseSecondsPerTurn}
        onRoomRollPhaseSecondsPerTurn={rest.onRoomRollPhaseSecondsPerTurn}
        onRoomMainPhaseSecondsPerTurn={rest.onRoomMainPhaseSecondsPerTurn}
        onRoomDiscardPhaseSecondsPerTurn={rest.onRoomDiscardPhaseSecondsPerTurn}
        onStartGame={rest.onStartGame}
        lobbyPlayerNames={rest.lobbyPlayerNames}
        lobbyPlayerColorIndices={rest.lobbyPlayerColorIndices}
        lobbyPlayerIsBot={rest.lobbyPlayerIsBot}
        onSetPlayerColor={rest.onSetPlayerColor}
        viewerPlayerIndex={rest.viewerPlayerIndex}
        onAddBot={rest.onAddBot}
      />
    );
  }

  return <LobbyHomePanel {...rest} />;
}
