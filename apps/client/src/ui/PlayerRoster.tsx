import { motion, LayoutGroup } from "framer-motion";
import type { GameState } from "@catan/engine";
import { longestRoadLength, totalCards, totalVp, visibleVp } from "@catan/engine";
import type { BotDifficulty, PlayerColorIndex } from "@catan/shared";
import { Bot, Hand, Trophy, User, Users } from "lucide-react";
import { colorSlotForPlayer, PLAYER_ACCENT } from "../playerColorTheme";
import { SPRITES } from "./spriteAssets";
import { Tooltip } from "./Tooltip";

const AVATAR_ICON = 30;
const STAT_ICON = 22;
const VP_TROPHY = 16;

type Props = {
  game: GameState;
  viewerIndex: number;
  playerNames: string[];
  playerColorIndices?: PlayerColorIndex[];
  /**
   * Per-seat total resource card count. Used for opponent rosters since
   * `game.resources[p]` is masked to zeros for non-viewer seats on the wire.
   * Falls back to summing `game.resources[p]` (works for the viewer's seat and
   * for legacy callers).
   */
  playerHandSizes?: number[];
  /** Per-seat total dev card count (preserved for opponents even when kinds are hidden). */
  playerDevCounts?: number[];
  /** Per-seat flag: true if the seat is filled by a bot rather than a real player. */
  playerIsBot?: boolean[];
  /** Per-seat bot difficulty (null for humans). Surfaced in the bot badge tooltip. */
  playerBotDifficulty?: (BotDifficulty | null)[];
  /** Hide your own card (e.g. right sidebar opponents only). */
  excludeSelf?: boolean;
  orientation?: "row" | "column";
};

type BotInfo = { title: string; desc: string };
const DEFAULT_BOT_INFO: BotInfo = { title: "Bot", desc: "Computer-controlled player" };
const BOT_DIFFICULTY_INFO: Record<BotDifficulty, BotInfo> = {
  hard: { title: "Hard bot", desc: "Plans ahead, plays sharp" },
  easy: { title: "Easy bot", desc: "Casual — makes mistakes" },
  ai: { title: "AI bot", desc: "LLM-driven, may chat" },
  conversational: { title: "Conversational bot", desc: "LLM-driven player that chats throughout the match" },
};

export function PlayerRoster({
  game,
  viewerIndex,
  playerNames,
  playerColorIndices,
  playerHandSizes,
  playerDevCounts,
  playerIsBot,
  playerBotDifficulty,
  excludeSelf,
  orientation = "row",
}: Props) {
  const players = Array.from({ length: game.playerCount }, (_, p) => p).filter(
    (p) => !(excludeSelf && p === viewerIndex),
  );

  return (
    <LayoutGroup>
      <div className={`player-roster${orientation === "column" ? " player-roster--column" : ""}`}>
        {players.map((p) => {
          const name = playerNames[p] ?? `Player ${p}`;
          const isSelf = p === viewerIndex;
          const isBot = playerIsBot?.[p] ?? false;
          const botDifficulty = isBot ? (playerBotDifficulty?.[p] ?? "hard") : null;
          const botInfo = botDifficulty ? BOT_DIFFICULTY_INFO[botDifficulty] : DEFAULT_BOT_INFO;
          const isTurn = game.activePlayer === p;
          const hasLongestRoad = game.longestRoadPlayer === p;
          const hasLargestArmy = game.largestArmyPlayer === p;
          // Prefer wire-supplied totals (accurate even when opponent state is
          // masked); fall back to summing the local game state for compatibility.
          const hand = playerHandSizes?.[p] ?? totalCards(game.resources[p]);
          const devCount = playerDevCounts?.[p] ?? game.devHands[p]?.length ?? 0;
          const roadLen = longestRoadLength(
            game.graph,
            p,
            game.roads,
            game.settlements,
            game.cities,
          );
          const knights = game.playedKnights[p] ?? 0;
          const vpShown = isSelf || p === game.winner ? totalVp(game, p) : visibleVp(game, p);
          const accent = PLAYER_ACCENT[colorSlotForPlayer(p, playerColorIndices)]!;
          return (
            <motion.div
              key={p}
              data-player-index={p}
              className={`player-roster-card${isTurn ? " is-turn" : ""}${isSelf ? " is-self" : ""}`}
              style={{ borderLeftColor: accent }}
              layout
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
            >
              <div className="player-roster-row">
                <div
                  className="player-roster-avatar"
                  style={{ borderColor: accent }}
                  aria-hidden
                  title={isBot ? "Bot player" : isSelf ? "You" : "Player"}
                >
                  {isBot ? (
                    <Bot size={AVATAR_ICON} strokeWidth={2.2} />
                  ) : isSelf ? (
                    <User size={AVATAR_ICON} strokeWidth={2.2} />
                  ) : (
                    <Users size={AVATAR_ICON} strokeWidth={2.2} />
                  )}
                  <span
                    className="player-roster-vp-badge"
                    title={isSelf ? "Your victory points" : "Victory points"}
                  >
                    <Trophy size={VP_TROPHY} aria-hidden />
                    {vpShown}
                  </span>
                </div>
                <div className="player-roster-main">
                  <div className="player-roster-top">
                    <span className="player-roster-name">{name}</span>
                    <span className="player-roster-top-right">
                      {isBot && (
                        <Tooltip
                          placement="top"
                          content={
                            <>
                              <strong className="tooltip-title">{botInfo.title}</strong>
                              <span className="tooltip-desc">{botInfo.desc}</span>
                            </>
                          }
                        >
                          <span
                            className={`player-roster-bot-badge player-roster-bot-badge--${botDifficulty ?? "hard"}`}
                          >
                            <Bot size={12} strokeWidth={2.4} aria-hidden />
                            {botDifficulty === "conversational"
                              ? "Chat Bot"
                              : botDifficulty === "ai"
                                ? "AI Bot"
                                : "Bot"}
                          </span>
                        </Tooltip>
                      )}
                      {isTurn && <span className="player-roster-turn-badge">Playing now</span>}
                      {(hasLongestRoad || hasLargestArmy) && (
                        <span className="player-roster-awards">
                          {hasLongestRoad && (
                            <motion.img
                              layoutId="award-longest-road"
                              className="player-roster-award"
                              src={SPRITES.road}
                              width={22}
                              height={22}
                              alt=""
                              aria-hidden
                              title="Longest Road"
                              transition={{ type: "spring", stiffness: 420, damping: 30 }}
                            />
                          )}
                          {hasLargestArmy && (
                            <motion.img
                              layoutId="award-largest-army"
                              className="player-roster-award"
                              src={SPRITES.knight}
                              width={22}
                              height={22}
                              alt=""
                              aria-hidden
                              title="Largest Army"
                              transition={{ type: "spring", stiffness: 420, damping: 30 }}
                            />
                          )}
                        </span>
                      )}
                      {isSelf && <span className="player-roster-you">You</span>}
                    </span>
                  </div>
                  <div className="player-roster-stats">
                    <span className="player-roster-stat" title="Resource cards held">
                      <Hand size={STAT_ICON} strokeWidth={2.1} aria-hidden />
                      {hand}
                    </span>
                    <span
                      className="player-roster-stat"
                      title="Development cards held (hidden until played)"
                    >
                      <img
                        className="player-roster-stat-icon"
                        src={SPRITES.developmentCard}
                        width={STAT_ICON}
                        height={STAT_ICON}
                        alt=""
                        aria-hidden
                      />
                      {devCount}
                    </span>
                    <span className="player-roster-stat" title="Longest road length">
                      <img
                        className="player-roster-stat-icon"
                        src={SPRITES.road}
                        width={STAT_ICON}
                        height={STAT_ICON}
                        alt=""
                        aria-hidden
                      />
                      {roadLen}
                    </span>
                    <span
                      className="player-roster-stat"
                      title="Knights played (largest army progress)"
                    >
                      <img
                        className="player-roster-stat-icon"
                        src={SPRITES.knight}
                        width={STAT_ICON}
                        height={STAT_ICON}
                        alt=""
                        aria-hidden
                      />
                      {knights}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
