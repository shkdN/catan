import { useCallback, useEffect, useId, useMemo, useState, type ChangeEvent } from "react";
import { isBalancedTwoVTwoFour, VP_TO_WIN_MIN_2V2 } from "@catan/shared";
import { ToggleSwitch } from "./ToggleSwitch";
import { Select } from "./Select";
import { MenuHero } from "./menu/MenuHero";
import { HostRoomDialog } from "./menu/HostRoomDialog";
import { JoinRoomDialog } from "./menu/JoinRoomDialog";
import { PublicRoomsDialog } from "./menu/PublicRoomsDialog";
import { WaxSealChip } from "./menu/WaxSealChip";
import { LobbyPlayerRoster } from "./LobbyPlayerRoster";
import { LobbyRoomChat } from "./LobbyRoomChat";
import { LobbyGameSettingsPreview } from "./LobbyGameSettingsPreview";
import type { HostControlsProps, LobbyViewProps } from "./lobbyView.types";

const VP_MIN_FFA = 3;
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

function HostLobbyControls({
  idPrefix,
  roomPublic,
  onSetRoomPublic,
  startCount,
  setStartCount,
  victoryPointsToWin,
  setVictoryPointsToWin,
  gameMode,
  setGameMode,
  teamLayout,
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
  const vpMin = gameMode === "2v2" ? VP_TO_WIN_MIN_2V2 : VP_MIN_FFA;
  const clampVictoryPoints = useCallback(
    (n: number) => Math.max(vpMin, Math.min(VP_MAX, Math.round(n))),
    [vpMin],
  );
  const [vpDraft, setVpDraft] = useState(() => String(victoryPointsToWin));

  useEffect(() => {
    setVpDraft(String(victoryPointsToWin));
  }, [victoryPointsToWin]);

  const commitVpFromDraft = useCallback(() => {
    const parsed = parseInt(vpDraft.trim(), 10);
    const c = Number.isFinite(parsed) ? clampVictoryPoints(parsed) : victoryPointsToWin;
    setVpDraft(String(c));
    setVictoryPointsToWin(c);
  }, [vpDraft, victoryPointsToWin, setVictoryPointsToWin, clampVictoryPoints]);

  const onVpInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      setVpDraft(v);
      const parsed = parseInt(v, 10);
      if (!Number.isFinite(parsed)) return;
      const c = clampVictoryPoints(parsed);
      if (v === String(c)) setVictoryPointsToWin(c);
    },
    [setVictoryPointsToWin, clampVictoryPoints],
  );

  const stepVp = useCallback(
    (delta: number) => {
      const next = clampVictoryPoints(victoryPointsToWin + delta);
      setVpDraft(String(next));
      setVictoryPointsToWin(next);
    },
    [victoryPointsToWin, setVictoryPointsToWin, clampVictoryPoints],
  );

  const teamLayoutValid = gameMode !== "2v2" || isBalancedTwoVTwoFour(teamLayout);

  return (
    <div className="lobby-host-settings">
      <div className="lobby-host-section">
        <p className="lobby-host-section-title engraved-ink">Match Rules</p>
        <div className="lobby-host-grid">
          <label className="field">
            <span>Game mode</span>
            <Select
              value={gameMode}
              onChange={(e) => setGameMode(e.target.value === "2v2" ? "2v2" : "ffa")}
            >
              <option value="ffa">Free-for-all</option>
              <option value="2v2">Teams (2v2)</option>
            </Select>
          </label>
          <label className="field">
            <span>Players</span>
            <Select
              value={startCount}
              onChange={(e) => setStartCount(Number(e.target.value) as 2 | 3 | 4)}
              disabled={gameMode === "2v2"}
            >
              <option value={2}>2 players</option>
              <option value={3}>3 players</option>
              <option value={4}>4 players</option>
            </Select>
          </label>
          <label className="field">
            <span>Victory points{gameMode === "2v2" ? " (team total)" : ""}</span>
            <div className="lobby-vp-stepper">
              <input
                id={`${idPrefix}-vp-to-win`}
                type="number"
                inputMode="numeric"
                min={vpMin}
                max={VP_MAX}
                step={1}
                className="lobby-vp-stepper-input"
                value={vpDraft}
                onChange={onVpInputChange}
                onBlur={commitVpFromDraft}
                aria-label="Victory points required to win"
              />
              <div className="lobby-vp-stepper-buttons">
                <button
                  type="button"
                  className="lobby-vp-stepper-btn"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => stepVp(1)}
                  aria-label="Increase victory points"
                >
                  <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden>
                    <path d="M0 6 L5 0 L10 6 Z" fill="currentColor" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="lobby-vp-stepper-btn"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => stepVp(-1)}
                  aria-label="Decrease victory points"
                >
                  <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden>
                    <path d="M0 0 L5 6 L10 0 Z" fill="currentColor" />
                  </svg>
                </button>
              </div>
            </div>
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
      <div className="lobby-host-start-stack">
        {gameMode === "2v2" ? (
          <div
            className={`lobby-team-banner lobby-team-banner--${teamLayoutValid ? "ok" : "warn"}`}
            role="status"
          >
            {teamLayoutValid
              ? "Teams ready!!"
              : "Pick two seats for Team A and two for Team B before starting."}
          </div>
        ) : null}
        <button
          type="button"
          className="btn-primary lobby-start-btn glow-bronze"
          onClick={onStartGame}
          disabled={gameMode === "2v2" && !teamLayoutValid}
          title={
            gameMode === "2v2" && !teamLayoutValid
              ? "Assign two players to Team A and two to Team B"
              : undefined
          }
        >
          Start the Match
        </button>
      </div>
    </div>
  );
}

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
  gameMode,
  setGameMode,
  teamLayout,
  setTeamLabelAt,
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
  lobbyPlayerBotDifficulty,
  onSetPlayerColor,
  onSetBotLobby,
  viewerPlayerIndex,
  onAddBot,
  aiBotAvailable,
  chatMessages,
  onSendChat,
  version,
  hostPlayerIndex,
}: Pick<
  LobbyViewProps,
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
  | "gameMode"
  | "setGameMode"
  | "teamLayout"
  | "setTeamLabelAt"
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
  | "lobbyPlayerBotDifficulty"
  | "onSetPlayerColor"
  | "onSetBotLobby"
  | "viewerPlayerIndex"
  | "onAddBot"
  | "aiBotAvailable"
  | "chatMessages"
  | "onSendChat"
  | "hostPlayerIndex"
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
              lobbyPlayerBotDifficulty={lobbyPlayerBotDifficulty}
              viewerPlayerIndex={viewerPlayerIndex}
              isHost={isHost}
              hostSeatIndex={hostPlayerIndex ?? 0}
              onKickPlayer={onKickPlayer}
              onSetPlayerColor={onSetPlayerColor}
              onSetBotLobby={onSetBotLobby}
              onAddBot={onAddBot}
              aiBotAvailable={aiBotAvailable}
              expectedCount={startCount}
              gameMode={gameMode}
              teamLayout={teamLayout}
              onSetTeamLabel={setTeamLabelAt}
            />
            {isHost ? (
              <LobbyRoomChat
                messages={chatMessages}
                viewerIndex={viewerPlayerIndex}
                playerColorIndices={lobbyPlayerColorIndices}
                onSend={onSendChat}
              />
            ) : null}
            {!isHost ? (
              <LobbyGameSettingsPreview
                startCount={startCount}
                victoryPointsToWin={victoryPointsToWin}
                beginnerMap={beginnerMap}
                roomPublic={roomPublic}
                roomRollPhaseSecondsPerTurn={roomRollPhaseSecondsPerTurn}
                roomMainPhaseSecondsPerTurn={roomMainPhaseSecondsPerTurn}
                roomDiscardPhaseSecondsPerTurn={roomDiscardPhaseSecondsPerTurn}
                gameMode={gameMode}
                lobbyPlayerNames={lobbyPlayerNames}
                teamLayout={teamLayout}
              />
            ) : null}
          </section>
          <aside className="lobby-scroll-main-right">
            {!isHost && (
              <p className="lobby-wait-note">
                You're at the table. The host will sound the horn to begin.
              </p>
            )}
            {!isHost ? (
              <LobbyRoomChat
                messages={chatMessages}
                viewerIndex={viewerPlayerIndex}
                playerColorIndices={lobbyPlayerColorIndices}
                onSend={onSendChat}
              />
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
                gameMode={gameMode}
                setGameMode={setGameMode}
                teamLayout={teamLayout}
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
  totalPlayersOverall,
  onRefreshPublicRooms,
  onSetRoomPublic,
  onCreateRoom,
  onKickPlayer,
  onLeave,
  startCount,
  setStartCount,
  victoryPointsToWin,
  setVictoryPointsToWin,
  gameMode,
  setGameMode,
  teamLayout,
  setTeamLabelAt,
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
  lobbyPlayerBotDifficulty,
  onSetPlayerColor,
  onSetBotLobby,
  viewerPlayerIndex,
  onAddBot,
  aiBotAvailable,
  chatMessages,
  onSendChat,
  hostPlayerIndex,
}: Omit<LobbyViewProps, "roomCardOnly">) {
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
        gameMode={gameMode}
        setGameMode={setGameMode}
        teamLayout={teamLayout}
        setTeamLabelAt={setTeamLabelAt}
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
        lobbyPlayerBotDifficulty={lobbyPlayerBotDifficulty}
        onSetPlayerColor={onSetPlayerColor}
        onSetBotLobby={onSetBotLobby}
        viewerPlayerIndex={viewerPlayerIndex}
        onAddBot={onAddBot}
        aiBotAvailable={aiBotAvailable}
        chatMessages={chatMessages}
        onSendChat={onSendChat}
        version={version}
        hostPlayerIndex={hostPlayerIndex}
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
        overallPlayerCount={totalPlayersOverall}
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

export function LobbyView({ roomCardOnly = false, ...rest }: LobbyViewProps) {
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
        gameMode={rest.gameMode}
        setGameMode={rest.setGameMode}
        teamLayout={rest.teamLayout}
        setTeamLabelAt={rest.setTeamLabelAt}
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
        lobbyPlayerBotDifficulty={rest.lobbyPlayerBotDifficulty}
        onSetPlayerColor={rest.onSetPlayerColor}
        onSetBotLobby={rest.onSetBotLobby}
        viewerPlayerIndex={rest.viewerPlayerIndex}
        onAddBot={rest.onAddBot}
        aiBotAvailable={rest.aiBotAvailable}
        chatMessages={rest.chatMessages}
        onSendChat={rest.onSendChat}
        version={rest.version}
        hostPlayerIndex={rest.hostPlayerIndex}
      />
    );
  }

  return <LobbyHomePanel {...rest} />;
}
