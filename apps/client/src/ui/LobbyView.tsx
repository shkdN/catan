import { useCallback, useEffect, useId, useMemo, useState, type ChangeEvent } from "react";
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
import { LobbyMapPreview } from "./LobbyMapPreview";
import { MapPickerDialog } from "./MapPickerDialog";
import { MapPreviewThumb } from "./MapPreviewThumb";
import { InfoTooltip } from "./InfoTooltip";
import {
  CRAZY_NUMBERS_HELP,
  FOG_COVERAGE_HELP,
  FOG_MODE_HELP,
  FOG_VISIBILITY_HELP,
  MAP_VARIANT_HELP,
  TERRAIN_MODE_HELP,
} from "./gameModeHelp";
import type { HostControlsProps, LobbyViewProps } from "./lobbyView.types";
import {
  GAME_MODES,
  GAME_MODE_LABELS,
  isFogMode,
  MAP_MAX_PLAYERS,
  MAP_VARIANT_LABELS,
  TERRAIN_MODES,
  TERRAIN_MODE_LABELS,
  type GameMode,
  type PlayerCount,
  type TerrainMode,
} from "@catan/shared";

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

function clampVictoryPoints(n: number): number {
  return Math.max(VP_MIN, Math.min(VP_MAX, Math.round(n)));
}

const CRAZY_MIN = 1;
const CRAZY_MAX = 20;

function clampCrazyNumbers(n: number): number {
  return Math.max(CRAZY_MIN, Math.min(CRAZY_MAX, Math.round(n)));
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
  crazyNumbers,
  setCrazyNumbers,
  crazyNumbersEvery,
  setCrazyNumbersEvery,
  gameMode,
  setGameMode,
  fogCoverage,
  setFogCoverage,
  fogVisibility,
  setFogVisibility,
  mapVariant,
  setMapVariant,
  terrainMode,
  setTerrainMode,
  roomRollPhaseSecondsPerTurn,
  roomMainPhaseSecondsPerTurn,
  roomDiscardPhaseSecondsPerTurn,
  onRoomRollPhaseSecondsPerTurn,
  onRoomMainPhaseSecondsPerTurn,
  onRoomDiscardPhaseSecondsPerTurn,
  onStartGame,
}: HostControlsProps) {
  const [vpDraft, setVpDraft] = useState(() => String(victoryPointsToWin));
  const [mapPickerOpen, setMapPickerOpen] = useState(false);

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

  const stepVp = useCallback(
    (delta: number) => {
      const next = clampVictoryPoints(victoryPointsToWin + delta);
      setVpDraft(String(next));
      setVictoryPointsToWin(next);
    },
    [victoryPointsToWin, setVictoryPointsToWin],
  );

  const [crazyDraft, setCrazyDraft] = useState(() => String(crazyNumbersEvery));

  useEffect(() => {
    setCrazyDraft(String(crazyNumbersEvery));
  }, [crazyNumbersEvery]);

  const commitCrazyFromDraft = useCallback(() => {
    const parsed = parseInt(crazyDraft.trim(), 10);
    const c = Number.isFinite(parsed) ? clampCrazyNumbers(parsed) : crazyNumbersEvery;
    setCrazyDraft(String(c));
    setCrazyNumbersEvery(c);
  }, [crazyDraft, crazyNumbersEvery, setCrazyNumbersEvery]);

  const onCrazyInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      setCrazyDraft(v);
      const parsed = parseInt(v, 10);
      if (!Number.isFinite(parsed)) return;
      const c = clampCrazyNumbers(parsed);
      if (v === String(c)) setCrazyNumbersEvery(c);
    },
    [setCrazyNumbersEvery],
  );

  const stepCrazy = useCallback(
    (delta: number) => {
      const next = clampCrazyNumbers(crazyNumbersEvery + delta);
      setCrazyDraft(String(next));
      setCrazyNumbersEvery(next);
    },
    [crazyNumbersEvery, setCrazyNumbersEvery],
  );

  return (
    <div className="lobby-host-settings">
      <div className="lobby-host-section">
        <p className="lobby-host-section-title engraved-ink">Match Rules</p>
        <div className="lobby-host-grid">
          <div className="field">
            <span>
              Map
              {mapVariant === "israel" ? <InfoTooltip lines={MAP_VARIANT_HELP} /> : null}
            </span>
            <button
              type="button"
              className="map-picker-trigger"
              onClick={() => setMapPickerOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={mapPickerOpen}
              title="Choose a map"
            >
              <span className="map-picker-trigger-thumb" aria-hidden>
                <MapPreviewThumb mapVariant={mapVariant} />
              </span>
              <span className="map-picker-trigger-text">
                <span className="map-picker-trigger-name">
                  {MAP_VARIANT_LABELS[mapVariant]}
                </span>
                <span className="map-picker-trigger-sub">
                  Up to {MAP_MAX_PLAYERS[mapVariant]} players · Tap to change
                </span>
              </span>
            </button>
            <MapPickerDialog
              open={mapPickerOpen}
              onClose={() => setMapPickerOpen(false)}
              currentMap={mapVariant}
              onPick={setMapVariant}
            />
          </div>
          {mapVariant === "israel" ? (
            <label className="field">
              <span>
                Terrain
                <InfoTooltip lines={TERRAIN_MODE_HELP} />
              </span>
              <Select
                value={terrainMode}
                onChange={(e) => setTerrainMode(e.target.value as TerrainMode)}
              >
                {TERRAIN_MODES.map((t) => (
                  <option key={t} value={t}>
                    {TERRAIN_MODE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
          <label className="field">
            <span>Players</span>
            <Select
              value={startCount}
              onChange={(e) => setStartCount(Number(e.target.value) as PlayerCount)}
            >
              {Array.from(
                { length: MAP_MAX_PLAYERS[mapVariant] - 1 },
                (_, i) => i + 2,
              ).map((n) => (
                <option key={n} value={n}>
                  {n} players
                </option>
              ))}
            </Select>
          </label>
          <label className="field">
            <span>
              Game mode
              {isFogMode(gameMode) ? <InfoTooltip lines={FOG_MODE_HELP} /> : null}
            </span>
            <Select
              value={gameMode}
              onChange={(e) => setGameMode(e.target.value as GameMode)}
            >
              {GAME_MODES.map((m) => (
                <option key={m} value={m}>
                  {GAME_MODE_LABELS[m]}
                </option>
              ))}
            </Select>
          </label>
          {isFogMode(gameMode) ? (
            <>
              <div className="switch-field lobby-switch-row">
                <ToggleSwitch
                  id={`${idPrefix}-fog-full`}
                  checked={fogCoverage === "full"}
                  onCheckedChange={(on) => setFogCoverage(on ? "full" : "rim")}
                />
                <label htmlFor={`${idPrefix}-fog-full`} className="switch-field-label">
                  Full-map fog
                  <InfoTooltip lines={FOG_COVERAGE_HELP} />
                </label>
              </div>
              <div className="switch-field lobby-switch-row">
                <ToggleSwitch
                  id={`${idPrefix}-fog-personal`}
                  checked={fogVisibility === "personal"}
                  onCheckedChange={(on) => setFogVisibility(on ? "personal" : "shared")}
                />
                <label htmlFor={`${idPrefix}-fog-personal`} className="switch-field-label">
                  Personal fog
                  <InfoTooltip lines={FOG_VISIBILITY_HELP} />
                </label>
              </div>
            </>
          ) : null}
          <label className="field">
            <span>Victory points</span>
            <div className="lobby-vp-stepper">
              <input
                id={`${idPrefix}-vp-to-win`}
                type="number"
                inputMode="numeric"
                min={VP_MIN}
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
          {mapVariant === "standard" ? (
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
          ) : null}
          <div className="switch-field lobby-switch-row">
            <ToggleSwitch
              id={`${idPrefix}-crazy-numbers`}
              checked={crazyNumbers}
              onCheckedChange={setCrazyNumbers}
            />
            <label htmlFor={`${idPrefix}-crazy-numbers`} className="switch-field-label">
              Crazy numbers
              <InfoTooltip lines={CRAZY_NUMBERS_HELP} />
            </label>
          </div>
          {crazyNumbers ? (
            <label className="field">
              <span>Turns between shuffles</span>
              <div className="lobby-vp-stepper">
                <input
                  id={`${idPrefix}-crazy-every`}
                  type="number"
                  inputMode="numeric"
                  min={CRAZY_MIN}
                  max={CRAZY_MAX}
                  step={1}
                  className="lobby-vp-stepper-input"
                  value={crazyDraft}
                  onChange={onCrazyInputChange}
                  onBlur={commitCrazyFromDraft}
                  aria-label="Player turns between board number shuffles"
                />
                <div className="lobby-vp-stepper-buttons">
                  <button
                    type="button"
                    className="lobby-vp-stepper-btn"
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => stepCrazy(1)}
                    aria-label="Increase turns between shuffles"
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
                    onClick={() => stepCrazy(-1)}
                    aria-label="Decrease turns between shuffles"
                  >
                    <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden>
                      <path d="M0 0 L5 6 L10 0 Z" fill="currentColor" />
                    </svg>
                  </button>
                </div>
              </div>
            </label>
          ) : null}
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
  crazyNumbers,
  setCrazyNumbers,
  crazyNumbersEvery,
  setCrazyNumbersEvery,
  gameMode,
  setGameMode,
  fogCoverage,
  setFogCoverage,
  fogVisibility,
  setFogVisibility,
  mapVariant,
  setMapVariant,
  terrainMode,
  setTerrainMode,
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
  | "beginnerMap"
  | "setBeginnerMap"
  | "crazyNumbers"
  | "setCrazyNumbers"
  | "crazyNumbersEvery"
  | "setCrazyNumbersEvery"
  | "gameMode"
  | "setGameMode"
  | "fogCoverage"
  | "setFogCoverage"
  | "fogVisibility"
  | "setFogVisibility"
  | "mapVariant"
  | "setMapVariant"
  | "terrainMode"
  | "setTerrainMode"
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
        <div className={`lobby-room-layout${isHost ? "" : " lobby-room-layout--solo"}`}>
          <div className="lobby-room-layout-top">
            <section className="lobby-room-layout-stage">
              <LobbyMapPreview
                mapVariant={mapVariant}
                terrainMode={terrainMode}
                beginnerMap={beginnerMap}
                gameMode={gameMode}
                fogCoverage={fogCoverage}
                fogVisibility={fogVisibility}
                crazyNumbers={crazyNumbers}
                crazyNumbersEvery={crazyNumbersEvery}
                roomRollPhaseSecondsPerTurn={roomRollPhaseSecondsPerTurn}
                roomMainPhaseSecondsPerTurn={roomMainPhaseSecondsPerTurn}
                roomDiscardPhaseSecondsPerTurn={roomDiscardPhaseSecondsPerTurn}
              />
              <LobbyPlayerRoster
                roomVersion={version}
                lobbyPlayerNames={lobbyPlayerNames}
                lobbyPlayerColorIndices={lobbyPlayerColorIndices}
                lobbyPlayerIsBot={lobbyPlayerIsBot}
                lobbyPlayerBotDifficulty={lobbyPlayerBotDifficulty}
                viewerPlayerIndex={viewerPlayerIndex}
                isHost={isHost}
                onKickPlayer={onKickPlayer}
                onSetPlayerColor={onSetPlayerColor}
                onSetBotLobby={onSetBotLobby}
                onAddBot={onAddBot}
                aiBotAvailable={aiBotAvailable}
                expectedCount={startCount}
                layout="chips"
              />
            </section>
            <aside className="lobby-room-layout-side">
              {!isHost ? (
                <p className="lobby-wait-note">
                  You're at the table. The host will sound the horn to begin.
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
                  crazyNumbers={crazyNumbers}
                  setCrazyNumbers={setCrazyNumbers}
                  crazyNumbersEvery={crazyNumbersEvery}
                  setCrazyNumbersEvery={setCrazyNumbersEvery}
                  gameMode={gameMode}
                  setGameMode={setGameMode}
                  fogCoverage={fogCoverage}
                  setFogCoverage={setFogCoverage}
                  fogVisibility={fogVisibility}
                  setFogVisibility={setFogVisibility}
                  mapVariant={mapVariant}
                  setMapVariant={setMapVariant}
                  terrainMode={terrainMode}
                  setTerrainMode={setTerrainMode}
                  roomRollPhaseSecondsPerTurn={roomRollPhaseSecondsPerTurn}
                  roomMainPhaseSecondsPerTurn={roomMainPhaseSecondsPerTurn}
                  roomDiscardPhaseSecondsPerTurn={roomDiscardPhaseSecondsPerTurn}
                  onRoomRollPhaseSecondsPerTurn={onRoomRollPhaseSecondsPerTurn}
                  onRoomMainPhaseSecondsPerTurn={onRoomMainPhaseSecondsPerTurn}
                  onRoomDiscardPhaseSecondsPerTurn={onRoomDiscardPhaseSecondsPerTurn}
                  onStartGame={onStartGame}
                />
              ) : (
                <LobbyGameSettingsPreview
                  startCount={startCount}
                  victoryPointsToWin={victoryPointsToWin}
                  beginnerMap={beginnerMap}
                  gameMode={gameMode}
                  fogCoverage={fogCoverage}
                  fogVisibility={fogVisibility}
                  mapVariant={mapVariant}
                  terrainMode={terrainMode}
                  roomPublic={roomPublic}
                  roomRollPhaseSecondsPerTurn={roomRollPhaseSecondsPerTurn}
                  roomMainPhaseSecondsPerTurn={roomMainPhaseSecondsPerTurn}
                  roomDiscardPhaseSecondsPerTurn={roomDiscardPhaseSecondsPerTurn}
                  crazyNumbers={crazyNumbers}
                  crazyNumbersEvery={crazyNumbersEvery}
                />
              )}
            </aside>
          </div>
          <LobbyRoomChat
            messages={chatMessages}
            viewerIndex={viewerPlayerIndex}
            playerColorIndices={lobbyPlayerColorIndices}
            onSend={onSendChat}
          />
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
  beginnerMap,
  setBeginnerMap,
  crazyNumbers,
  setCrazyNumbers,
  crazyNumbersEvery,
  setCrazyNumbersEvery,
  gameMode,
  setGameMode,
  fogCoverage,
  setFogCoverage,
  fogVisibility,
  setFogVisibility,
  mapVariant,
  setMapVariant,
  terrainMode,
  setTerrainMode,
  onStartGame,
  roomRollPhaseSecondsPerTurn,
  roomMainPhaseSecondsPerTurn,
  roomDiscardPhaseSecondsPerTurn,
  onRoomRollPhaseSecondsPerTurn,
  onRoomMainPhaseSecondsPerTurn,
  onRoomDiscardPhaseSecondsPerTurn,
  onJoinRoomByCode,
  onSelectPublicRoom,
  onSpectateRoomByCode,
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
        beginnerMap={beginnerMap}
        setBeginnerMap={setBeginnerMap}
        crazyNumbers={crazyNumbers}
        setCrazyNumbers={setCrazyNumbers}
        crazyNumbersEvery={crazyNumbersEvery}
        setCrazyNumbersEvery={setCrazyNumbersEvery}
        gameMode={gameMode}
        setGameMode={setGameMode}
        fogCoverage={fogCoverage}
        setFogCoverage={setFogCoverage}
        fogVisibility={fogVisibility}
        setFogVisibility={setFogVisibility}
        mapVariant={mapVariant}
        setMapVariant={setMapVariant}
        terrainMode={terrainMode}
        setTerrainMode={setTerrainMode}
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
        onSpectateRoomByCode={onSpectateRoomByCode}
      />
      <PublicRoomsDialog
        open={browseOpen}
        onClose={() => setBrowseOpen(false)}
        publicRooms={publicRooms}
        onRefresh={onRefreshPublicRooms}
        onSelectPublicRoom={onSelectPublicRoom}
        onSpectateRoomByCode={onSpectateRoomByCode}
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
        beginnerMap={rest.beginnerMap}
        setBeginnerMap={rest.setBeginnerMap}
        crazyNumbers={rest.crazyNumbers}
        setCrazyNumbers={rest.setCrazyNumbers}
        crazyNumbersEvery={rest.crazyNumbersEvery}
        setCrazyNumbersEvery={rest.setCrazyNumbersEvery}
        gameMode={rest.gameMode}
        setGameMode={rest.setGameMode}
        fogCoverage={rest.fogCoverage}
        setFogCoverage={rest.setFogCoverage}
        fogVisibility={rest.fogVisibility}
        setFogVisibility={rest.setFogVisibility}
        mapVariant={rest.mapVariant}
        setMapVariant={rest.setMapVariant}
        terrainMode={rest.terrainMode}
        setTerrainMode={rest.setTerrainMode}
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
      />
    );
  }

  return <LobbyHomePanel {...rest} />;
}
