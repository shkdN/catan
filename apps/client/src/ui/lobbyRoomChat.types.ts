import type { PlayerColorIndex } from "@catan/shared";
import type { ChatEntry } from "../chat/types";

export type LobbyRoomChatProps = {
  messages: ChatEntry[];
  viewerIndex: number | null;
  playerColorIndices: PlayerColorIndex[];
  onSend: (text: string) => void;
};
