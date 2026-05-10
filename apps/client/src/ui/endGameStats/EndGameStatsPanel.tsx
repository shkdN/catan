import type { GameState } from "@catan/engine";
import { teamMembers, teamOf, teamTotalVp } from "@catan/engine";
import { buildEndGameStatsModel } from "./buildEndGameStatsModel";
import { DiceRollDistributionChart } from "./DiceRollDistributionChart";
import type { EndGameStatsModel, PlayerEndGameRow } from "./types";

type Props = {
  game: GameState;
  playerNames: string[];
};

function maxHistogramCount(model: EndGameStatsModel): number {
  let m = 0;
  for (const e of model.diceHistogram) m = Math.max(m, e.count);
  return m;
}

function devPlayedLine(row: PlayerEndGameRow): string {
  const parts: string[] = []
  const k = row.devPlayed.knights
  if (k > 0) parts.push(`${k} ${k === 1 ? "Knight" : "Knights"}`)
  const m = row.devPlayed.monopoly
  if (m > 0) parts.push(`${m} Monopoly`)
  const y = row.devPlayed.yearOfPlenty
  if (y > 0) parts.push(`${y} Year of Plenty`)
  const r = row.devPlayed.roadBuilding
  if (r > 0) parts.push(`${r} Road Building`)
  return parts.length > 0 ? parts.join(", ") : "None"
}

export function EndGameStatsPanel({ game, playerNames }: Props) {
  const model = buildEndGameStatsModel(game, playerNames);
  const peak = maxHistogramCount(model);
  const scaleMax = Math.max(peak, 1);

  return (
    <div className="end-game-stats">
      <h3 className="end-game-stats-heading">Game stats</h3>
      <p className="end-game-stats-meta">
        {model.totalDiceRolls} dice rolls
        {model.totalDiceRolls > 0 ? ` · ${model.sevensRolled} sevens` : null}
        {model.roundNumber > 0 ? ` · round ${model.roundNumber}` : null}
      </p>
      <p className="end-game-dice-desc" id="end-game-dice-desc">
        {model.totalDiceRolls > 0
          ? "Roll distribution. Tallest bar: most common dice total."
          : "No dice in this game."}
      </p>
      {model.totalDiceRolls > 0 ? (
        <div
          className="end-game-dice-figure"
          role="img"
          aria-labelledby="end-game-dice-desc"
        >
          <DiceRollDistributionChart
            histogram={model.diceHistogram}
            scaleMax={scaleMax}
          />
        </div>
      ) : null}
      {game.gameMode === "2v2" ? (
        <div className="end-game-team-totals">
          <div className="end-game-team-totals-row">
            <span className="end-game-team-totals-label">Team A</span>
            <span className="end-game-team-totals-value">
              {teamTotalVp(game, "A")} VP
              {game.winningTeam === "A" ? " · winner" : ""}
            </span>
            <span className="end-game-team-totals-members">
              {teamMembers(game, "A")
                .map((m) => playerNames[m] ?? `Player ${m}`)
                .join(" + ")}
            </span>
          </div>
          <div className="end-game-team-totals-row">
            <span className="end-game-team-totals-label">Team B</span>
            <span className="end-game-team-totals-value">
              {teamTotalVp(game, "B")} VP
              {game.winningTeam === "B" ? " · winner" : ""}
            </span>
            <span className="end-game-team-totals-members">
              {teamMembers(game, "B")
                .map((m) => playerNames[m] ?? `Player ${m}`)
                .join(" + ")}
            </span>
          </div>
        </div>
      ) : null}
      <ul className="end-game-stats-players">
        {model.players.map((row) => {
          const t = game.gameMode === "2v2" ? teamOf(game, row.playerIndex) : null;
          return (
          <li key={row.playerIndex} className="end-game-stats-player">
            <div className="end-game-stats-player-top">
              <span className="end-game-stats-player-name">
                {row.displayName}
                {t ? (
                  <span
                    className={`player-roster-team-badge player-roster-team-badge--${t.toLowerCase()}`}
                    style={{ marginLeft: 6 }}
                    title={`Team ${t}`}
                  >
                    {t}
                  </span>
                ) : null}
              </span>
              <span className="end-game-stats-player-vp">{row.totalVp} VP</span>
            </div>
            <div className="end-game-stats-player-detail">
              {row.visibleVp} on board
              {row.vpCardsInHand > 0 ? ` · ${row.vpCardsInHand} VP card${row.vpCardsInHand === 1 ? "" : "s"} in hand` : ""}
            </div>
            <div className="end-game-stats-player-detail">Played: {devPlayedLine(row)}</div>
            <div className="end-game-stats-player-detail">
              {row.roadsBuilt} roads · {row.settlementsBuilt} settlements · {row.citiesBuilt} cities ·{" "}
              {row.playedKnights} knights toward army
            </div>
            <div className="end-game-stats-badges">
              {row.hasLongestRoad ? <span className="end-game-stats-badge">Longest road</span> : null}
              {row.hasLargestArmy ? <span className="end-game-stats-badge">Largest army</span> : null}
            </div>
          </li>
          );
        })}
      </ul>
    </div>
  );
}
