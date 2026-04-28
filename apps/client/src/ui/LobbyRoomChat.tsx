import { GameChatPanel } from "./GameChatPanel";
import type { LobbyRoomChatProps } from "./lobbyRoomChat.types";

export function LobbyRoomChat({
  messages,
  viewerIndex,
  playerColorIndices,
  onSend,
}: LobbyRoomChatProps) {
  return (
    <section className="game-chat-panel lobby-room-chat-panel" aria-label="Room chat">
      <h3 className="sidebar-section-title">Room chat</h3>
      <GameChatPanel
        messages={messages}
        viewerIndex={viewerIndex ?? -1}
        playerColorIndices={playerColorIndices}
        onSend={onSend}
      />
    </section>
  );
}
