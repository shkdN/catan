import { useCallback, useEffect, useId, useMemo, useState, type ChangeEvent } from "react";
import { type PlayerColorIndex, type PublicRoomSummary } from "@catan/shared";
import { ToggleSwitch } from "./ToggleSwitch";
import { Select } from "./Select";
import { MenuHero } from "./menu/MenuHero";
import { HostRoomDialog } from "./menu/HostRoomDialog";
import { JoinRoomDialog } from "./menu/JoinRoomDialog";
import { PublicRoomsDialog } from "./menu/PublicRoomsDialog";
import { WaxSealChip } from "./menu/WaxSealChip";
import { LobbyPlayerRoster } from "./LobbyPlayerRoster";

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

function lobbyTimerSettingsNote(
  roll: number | null,
  main: number | null,
  discard: number | null,
): string {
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
        <p className="lobby-host-section-title engraved-ink">Match Rules</p>
        <div className="lobby-host-grid">
          <label className="field">
            <span>Players</span>
            <Select
              value={startCount}
              onChange={(e) => setStartCount(Number(e.target.value) as 2 | 3 | 4)}
            >
              <option value={2}>2 players</option>
              <option value={3}>3 players</option>
              <option value={4}>4 players</option>
            </Select>
          </label>
          <label className="field">
            <span>Victory points</span>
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
              value={
                roomDiscardPhaseSecondsPerTurn == null ? "" : String(roomDiscardPhaseSecondsPerTurn)
              }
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
          <div className="switch-field lobby-switch-row">
            <ToggleSwitch
              id={`${idPrefix}-beginner`}
              checked={beginnerMap}
              onCheckedChange={setBeginnerMap}
            />
            <label htmlFor={`${idPrefix}-beginner`} className="switch-field-label">
              Beginner map
            </label>
          </div>
          <div className="switch-field lobby-switch-row">
            <ToggleSwitch
              id={`${idPrefix}-public-visibility`}
              checked={roomPublic}
              onCheckedChange={onSetRoomPublic}
            />
            <label htmlFor={`${idPrefix}-public-visibility`} className="switch-field-label">
              Public lobby
            </label>
          </div>
        </div>
      </div>
      <button
        type="button"
        className="btn-primary lobby-start-btn glow-bronze"
        onClick={onStartGame}
      >
        Start the Match
      </button>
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
  onSetBotLobby?: (playerIndex: number, name: string, colorIndex: PlayerColorIndex) => void;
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
  onSetBotLobby,
  viewerPlayerIndex,
  onAddBot,
  version,
}: Pick<
  Props,
  | "roomCode"
  | "version"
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
  | "onSetBotLobby"
  | "viewerPlayerIndex"
  | "onAddBot"
>) {
  const ids = useId();
  const inviteUrl = useMemo(() => `${window.location.origin}/room/${roomCode}`, [roomCode]);
  return (
    <div className="lobby-room-page">
      <div className="lobby-scroll surface-parchment frame-bronze">
        <div className="lobby-scroll-header">
          <WaxSealChip code={roomCode} inviteUrl={inviteUrl} />
          <h2 className="lobby-scroll-title engraved-ink">Gathering the Settlers</h2>
          <button type="button" className="btn-ghost btn-compact lobby-leave-btn" onClick={onLeave}>
            Leave room
          </button>
        </div>
        <p className="lobby-scroll-lead">
          Share the code or link with your group. The match begins when the host raises the banner.
        </p>
        <div className={`lobby-scroll-main${isHost ? "" : " lobby-scroll-main--solo"}`}>
          <section className="lobby-scroll-main-left">
            <LobbyPlayerRoster
              roomVersion={version}
              lobbyPlayerNames={lobbyPlayerNames}
              lobbyPlayerColorIndices={lobbyPlayerColorIndices}
              lobbyPlayerIsBot={lobbyPlayerIsBot}
              viewerPlayerIndex={viewerPlayerIndex}
              isHost={isHost}
              onKickPlayer={onKickPlayer}
              onSetPlayerColor={onSetPlayerColor}
              onSetBotLobby={onSetBotLobby}
              expectedCount={startCount}
            />
            {isHost && onAddBot && lobbyPlayerNames.length < startCount ? (
              <div className="lobby-add-bot-row">
                <button type="button" className="btn-ghost btn-compact" onClick={onAddBot}>
                  Add bot
                </button>
              </div>
            ) : null}
            {!isHost ? (
              <p className="card-muted lobby-turn-time-note">
                {lobbyTimerSettingsNote(
                  roomRollPhaseSecondsPerTurn,
                  roomMainPhaseSecondsPerTurn,
                  roomDiscardPhaseSecondsPerTurn,
                )}
              </p>
            ) : null}
          </section>
          <aside className="lobby-scroll-main-right">
            {!isHost && (
              <p className="lobby-wait-note">
                You're at the table. The host will sound the horn to begin.
              </p>
            )}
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
          </aside>
        </div>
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
  version,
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
  onSetBotLobby,
  viewerPlayerIndex,
  onAddBot,
}: Omit<Props, "roomCardOnly">) {
  const [hostOpen, setHostOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [browseOpen, setBrowseOpen] = useState(false);

  if (roomCode) {
    return (
      <InRoomLobbyCard
        roomCode={roomCode}
        isHost={isHost}
        roomPublic={roomPublic}
        onSetRoomPublic={onSetRoomPublic}
        onKickPlayer={onKickPlayer}
        onLeave={onLeave}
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
        lobbyPlayerNames={lobbyPlayerNames}
        lobbyPlayerColorIndices={lobbyPlayerColorIndices}
        lobbyPlayerIsBot={lobbyPlayerIsBot}
        onSetPlayerColor={onSetPlayerColor}
        onSetBotLobby={onSetBotLobby}
        viewerPlayerIndex={viewerPlayerIndex}
        onAddBot={onAddBot}
        version={version}
      />
    );
  }

  return (
    <>
      <MenuHero
        onHost={() => setHostOpen(true)}
        onJoin={() => setJoinOpen(true)}
        onBrowse={() => {
          onRefreshPublicRooms();
          setBrowseOpen(true);
        }}
        publicRoomCount={publicRooms.length}
      />
      <HostRoomDialog
        open={hostOpen}
        onClose={() => setHostOpen(false)}
        name={name}
        setName={setName}
        createAsPublic={createAsPublic}
        setCreateAsPublic={setCreateAsPublic}
        onCreateRoom={onCreateRoom}
      />
      <JoinRoomDialog
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        name={name}
        setName={setName}
        joinCode={joinCode}
        setJoinCode={setJoinCode}
        onJoinRoomByCode={onJoinRoomByCode}
      />
      <PublicRoomsDialog
        open={browseOpen}
        onClose={() => setBrowseOpen(false)}
        publicRooms={publicRooms}
        onRefresh={onRefreshPublicRooms}
        onJoinRoomByCode={onJoinRoomByCode}
      />
    </>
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
        onSetBotLobby={rest.onSetBotLobby}
        viewerPlayerIndex={rest.viewerPlayerIndex}
        onAddBot={rest.onAddBot}
        version={rest.version}
      />
    );
  }

  return <LobbyHomePanel {...rest} />;
}
