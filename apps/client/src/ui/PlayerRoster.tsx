import { motion, LayoutGroup } from "framer-motion";
import type { GameState } from "@catan/engine";
import {
  longestRoadLength,
  teamMembers,
  teamOf,
  teamTotalVp,
  totalCards,
  totalVp,
  visibleVp,
} from "@catan/engine";
import type { PlayerColorIndex, TeamLabel } from "@catan/shared";
import { Hand, Trophy, User, Users } from "lucide-react";
import { colorSlotForPlayer, PLAYER_ACCENT } from "../playerColorTheme";
import { SPRITES } from "./spriteAssets";

const AVATAR_ICON = 30;
const STAT_ICON = 22;
const VP_TROPHY = 16;

type Props = {
  game: GameState;
  viewerIndex: number;
  playerNames: string[];
  playerColorIndices?: PlayerColorIndex[];
  /** Hide your own card (e.g. right sidebar opponents only). */
  excludeSelf?: boolean;
  orientation?: "row" | "column";
};

export function PlayerRoster({
  game,
  viewerIndex,
  playerNames,
  playerColorIndices,
  excludeSelf,
  orientation = "row",
}: Props) {
  const players = Array.from({ length: game.playerCount }, (_, p) => p).filter(
    (p) => !(excludeSelf && p === viewerIndex),
  );

  const isTeamMode = game.gameMode === "2v2";
  const viewerTeam = isTeamMode && viewerIndex >= 0 ? teamOf(game, viewerIndex) : null;
  const teamTotalsForViewer = (t: TeamLabel | null): number | null => {
    if (!isTeamMode || !t) return null;
    if (t === viewerTeam || game.phase === "ENDED") {
      return teamTotalVp(game, t);
    }
    let total = 0;
    for (const m of teamMembers(game, t)) total += visibleVp(game, m);
    return total;
  };
  const aTotal = teamTotalsForViewer("A");
  const bTotal = teamTotalsForViewer("B");

  return (
    <LayoutGroup>
    <div className={`player-roster${orientation === "column" ? " player-roster--column" : ""}`}>
      {isTeamMode && (aTotal !== null || bTotal !== null) ? (
        <div className="player-roster-team-totals" aria-label="Team totals">
          <span className="player-roster-team-total player-roster-team-total--a">
            Team A: <strong>{aTotal ?? "?"}</strong> / {game.victoryPointsToWin}
            {viewerTeam !== "A" && game.phase !== "ENDED" ? " (visible)" : ""}
          </span>
          <span className="player-roster-team-total player-roster-team-total--b">
            Team B: <strong>{bTotal ?? "?"}</strong> / {game.victoryPointsToWin}
            {viewerTeam !== "B" && game.phase !== "ENDED" ? " (visible)" : ""}
          </span>
        </div>
      ) : null}
      {players.map((p) => {
        const name = playerNames[p] ?? `Player ${p}`;
        const isSelf = p === viewerIndex;
        const isTurn = game.activePlayer === p;
        const hasLongestRoad = game.longestRoadPlayer === p;
        const hasLargestArmy = game.largestArmyPlayer === p;
        const hand = totalCards(game.resources[p]);
        const devCount = game.devHands[p]?.length ?? 0;
        const roadLen = longestRoadLength(game.graph, p, game.roads, game.settlements, game.cities);
        const knights = game.playedKnights[p] ?? 0;
        const vpShown =
          isSelf || p === game.winner
            ? totalVp(game, p)
            : visibleVp(game, p);
        const accent = PLAYER_ACCENT[colorSlotForPlayer(p, playerColorIndices)]!;
        return (
          <motion.div
            key={p}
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
                title={isSelf ? "You" : "Player"}
              >
                {isSelf ? (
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
                    {isTeamMode ? (
                      (() => {
                        const t = teamOf(game, p);
                        if (!t) return null;
                        return (
                          <span
                            className={`player-roster-team-badge player-roster-team-badge--${t.toLowerCase()}`}
                            title={`Team ${t}`}
                          >
                            {t}
                          </span>
                        );
                      })()
                    ) : null}
                    {isTurn && <span className="player-roster-turn-badge">Playing now</span>}
                    {(hasLongestRoad || hasLargestArmy) && (
                      <span className="player-roster-awards">
                        {hasLongestRoad && (
                          <img
                            className="player-roster-award"
                            src={SPRITES.road}
                            width={22}
                            height={22}
                            alt=""
                            aria-hidden
                            title="Longest Road"
                          />
                        )}
                        {hasLargestArmy && (
                          <img
                            className="player-roster-award"
                            src={SPRITES.knight}
                            width={22}
                            height={22}
                            alt=""
                            aria-hidden
                            title="Largest Army"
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
