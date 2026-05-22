import type {
  BotDifficulty,
  FogCoverage,
  FogVisibility,
  GameMode,
  MapVariant,
  PlayerColorIndex,
  PlayerCount,
  PublicRoomSummary,
  TerrainMode,
} from "@catan/shared";
import type { ChatEntry } from "../chat/types";

export type HostControlsProps = {
  idPrefix: string;
  roomPublic: boolean;
  onSetRoomPublic: (isPublic: boolean) => void;
  startCount: PlayerCount;
  setStartCount: (v: PlayerCount) => void;
  victoryPointsToWin: number;
  setVictoryPointsToWin: (v: number) => void;
  beginnerMap: boolean;
  setBeginnerMap: (v: boolean) => void;
  crazyNumbers: boolean;
  setCrazyNumbers: (v: boolean) => void;
  crazyNumbersEvery: number;
  setCrazyNumbersEvery: (v: number) => void;
  gameMode: GameMode;
  setGameMode: (v: GameMode) => void;
  fogCoverage: FogCoverage;
  setFogCoverage: (v: FogCoverage) => void;
  fogVisibility: FogVisibility;
  setFogVisibility: (v: FogVisibility) => void;
  mapVariant: MapVariant;
  setMapVariant: (v: MapVariant) => void;
  terrainMode: TerrainMode;
  setTerrainMode: (v: TerrainMode) => void;
  roomRollPhaseSecondsPerTurn: number | null;
  roomMainPhaseSecondsPerTurn: number | null;
  roomDiscardPhaseSecondsPerTurn: number | null;
  onRoomRollPhaseSecondsPerTurn: (v: number | null) => void;
  onRoomMainPhaseSecondsPerTurn: (v: number | null) => void;
  onRoomDiscardPhaseSecondsPerTurn: (v: number | null) => void;
  onStartGame: () => void;
};

export type LobbyViewProps = {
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
  totalPlayersOverall: number;
  onRefreshPublicRooms: () => void;
  onSetRoomPublic: (isPublic: boolean) => void;
  onCreateRoom: () => void;
  onKickPlayer: (playerIndex: number) => void;
  onLeave: () => void;
  startCount: PlayerCount;
  setStartCount: (v: PlayerCount) => void;
  victoryPointsToWin: number;
  setVictoryPointsToWin: (v: number) => void;
  beginnerMap: boolean;
  setBeginnerMap: (v: boolean) => void;
  crazyNumbers: boolean;
  setCrazyNumbers: (v: boolean) => void;
  crazyNumbersEvery: number;
  setCrazyNumbersEvery: (v: number) => void;
  gameMode: GameMode;
  setGameMode: (v: GameMode) => void;
  fogCoverage: FogCoverage;
  setFogCoverage: (v: FogCoverage) => void;
  fogVisibility: FogVisibility;
  setFogVisibility: (v: FogVisibility) => void;
  mapVariant: MapVariant;
  setMapVariant: (v: MapVariant) => void;
  terrainMode: TerrainMode;
  setTerrainMode: (v: TerrainMode) => void;
  roomRollPhaseSecondsPerTurn: number | null;
  roomMainPhaseSecondsPerTurn: number | null;
  roomDiscardPhaseSecondsPerTurn: number | null;
  onRoomRollPhaseSecondsPerTurn: (v: number | null) => void;
  onRoomMainPhaseSecondsPerTurn: (v: number | null) => void;
  onRoomDiscardPhaseSecondsPerTurn: (v: number | null) => void;
  onStartGame: () => void;
  onJoinRoomByCode: (code: string) => void;
  onSelectPublicRoom: (code: string) => void;
  onSpectateRoomByCode: (code: string) => void;
  roomCardOnly?: boolean;
  lobbyPlayerNames: string[];
  lobbyPlayerColorIndices: PlayerColorIndex[];
  lobbyPlayerIsBot: boolean[];
  lobbyPlayerBotDifficulty: (BotDifficulty | null)[];
  onSetPlayerColor: (colorIndex: PlayerColorIndex) => void;
  onSetBotLobby?: (
    playerIndex: number,
    name: string,
    colorIndex: PlayerColorIndex,
    difficulty: BotDifficulty,
  ) => void;
  viewerPlayerIndex: number | null;
  onAddBot?: (difficulty: BotDifficulty) => void;
  aiBotAvailable: boolean;
  chatMessages: ChatEntry[];
  onSendChat: (text: string) => void;
};
