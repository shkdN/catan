import type { Resource } from '@catan/shared'
import { RESOURCES } from '@catan/shared'
import { totalVp, type GameState } from '@catan/engine'

export type LogPart =
  | { kind: 'text'; text: string }
  | { kind: 'res'; resource: Resource; count?: number }

export type LogEntry = {
  id: string
  at: number
  parts: LogPart[]
  /** Emphasis for the local player (or errors from the server) */
  tone?: 'info' | 'you-gain' | 'you-lose' | 'error'
  /** Also show as a short-lived banner on the board (game log still receives the line). */
  mapToast?: true
  mapToastStickyUntilDiscardDone?: true
}

const RES_LABEL: Record<Resource, string> = {
  wood: 'wood',
  brick: 'brick',
  sheep: 'sheep',
  wheat: 'wheat',
  ore: 'ore',
}

/** Plain text for a log line (no HTML). */
export function logEntryToPlainText(e: LogEntry): string {
  return e.parts
    .map((p) => {
      if (p.kind === 'text') return p.text
      const lab = RES_LABEL[p.resource]
      const n = p.count
      if (n != null && n > 1) return `${n}× ${lab}`
      return lab
    })
    .join('')
}

function name(names: string[], i: number) {
  return names[i] ?? `Player ${i}`
}

function resDelta(
  prev: Record<Resource, number>,
  next: Record<Resource, number>,
): Partial<Record<Resource, number>> {
  const d: Partial<Record<Resource, number>> = {}
  for (const r of RESOURCES) {
    const v = (next[r] ?? 0) - (prev[r] ?? 0)
    if (v !== 0) d[r] = v
  }
  return d
}

function findNewSettlement(
  prev: GameState,
  next: GameState,
): { v: number; p: number } | null {
  for (const [v, p] of next.settlements) {
    if (!prev.settlements.has(v)) return { v, p }
  }
  return null
}

function findNewRoad(
  prev: GameState,
  next: GameState,
): { e: number; p: number } | null {
  for (const [e, p] of next.roads) {
    if (!prev.roads.has(e)) return { e, p }
  }
  return null
}

function findNewCity(
  prev: GameState,
  next: GameState,
): { v: number; p: number } | null {
  for (const [v, p] of next.cities) {
    if (!prev.cities.has(v)) return { v, p }
  }
  return null
}

/** Infer log lines from one authoritative state transition (prev → next). */
export function deriveGameLogEvents(
  prev: GameState,
  next: GameState,
  names: string[],
  viewerIndex: number,
): LogEntry[] {
  const out: LogEntry[] = []
  const stamp = next.version
  const push = (
    parts: LogPart[],
    tone?: LogEntry['tone'],
    mapToast?: boolean,
    mapToastStickyUntilDiscardDone?: boolean,
  ) => {
    out.push({
      id: `v${stamp}-${out.length}`,
      at: Date.now(),
      parts,
      tone,
      ...(mapToast ? { mapToast: true as const } : {}),
      ...(mapToastStickyUntilDiscardDone ? { mapToastStickyUntilDiscardDone: true as const } : {}),
    })
  }

  if (
    next.phase === 'PRE_ROLL' &&
    next.dice === null &&
    prev.phase !== 'PRE_ROLL' &&
    prev.phase !== 'ENDED'
  ) {
    const p = next.activePlayer
    if (p === viewerIndex) {
      push([{ kind: 'text', text: 'Your turn — roll the dice.' }], 'info', true)
    } else {
      push(
        [
          { kind: 'text', text: name(names, p) },
          { kind: 'text', text: "'s turn." },
        ],
        undefined,
        true,
      )
    }
  }

  /* --- Setup --- */
  const ns = findNewSettlement(prev, next)
  if (ns) {
    const isSetup = prev.phase.startsWith('SETUP')
    push(
      [
        { kind: 'text', text: name(names, ns.p) },
        {
          kind: 'text',
          text: isSetup ? ' placed a settlement.' : ' built a settlement.',
        },
      ],
      undefined,
      true,
    )
    if (
      prev.phase === 'SETUP_R2_SETTLEMENT' &&
      next.phase === 'SETUP_R2_ROAD'
    ) {
      const d = resDelta(prev.resources[ns.p]!, next.resources[ns.p]!)
      const gained = RESOURCES.filter((r) => (d[r] ?? 0) > 0)
      if (gained.length > 0) {
        if (ns.p === viewerIndex) {
          const parts: LogPart[] = [
            { kind: 'text', text: name(names, ns.p) },
            { kind: 'text', text: ' received starting resources: ' },
          ]
          gained.forEach((r, i) => {
            if (i > 0) parts.push({ kind: 'text', text: ', ' })
            parts.push({ kind: 'res', resource: r, count: d[r] })
          })
          parts.push({ kind: 'text', text: '.' })
          push(parts, 'you-gain')
        } else {
          const n = gained.reduce((s, r) => s + (d[r] ?? 0), 0)
          push([
            { kind: 'text', text: name(names, ns.p) },
            {
              kind: 'text',
              text: ` received ${n} starting resource card${n === 1 ? '' : 's'}.`,
            },
          ])
        }
      }
    }
  }
  const nr = findNewRoad(prev, next)
  if (nr && !ns && prev.phase.startsWith('SETUP')) {
    push(
      [
        { kind: 'text', text: name(names, nr.p) },
        { kind: 'text', text: ' placed a road.' },
      ],
      undefined,
      true,
    )
  }

  /* --- Dice --- */
  if (prev.dice === null && next.dice !== null) {
    const [d1, d2] = next.dice
    const sum = d1 + d2
    const roller = prev.activePlayer
    push([
      { kind: 'text', text: name(names, roller) },
      { kind: 'text', text: ` rolled ${sum}.` },
    ])
    if (sum === 7) {
      if (next.discardRequired.size > 0) {
        push(
          [
            {
              kind: 'text',
              text: 'A 7 was rolled — players holding more than 7 cards must discard half (rounded down).',
            },
          ],
          undefined,
          next.discardRequired.has(viewerIndex) ? true : undefined,
        )
        if (!next.discardRequired.has(viewerIndex)) {
          push(
            [
              {
                kind: 'text',
                text: 'Waiting for players to discard their cards…',
              },
            ],
            'info',
            true,
            true,
          )
        }
      } else {
        push(
          [{ kind: 'text', text: 'A 7 was rolled — the robber will move.' }],
          undefined,
          true,
        )
      }
    } else {
      const viewerDelta = resDelta(
        prev.resources[viewerIndex]!,
        next.resources[viewerIndex]!,
      )
      const viewerGained = RESOURCES.filter((r) => (viewerDelta[r] ?? 0) > 0)
      const viewerParts: LogPart[] = [
        { kind: 'text', text: `${sum} was rolled — ` },
      ]
      if (viewerGained.length === 0) {
        viewerParts.push({ kind: 'text', text: 'you got no resources.' })
      } else {
        viewerParts.push({ kind: 'text', text: 'you got ' })
        viewerGained.forEach((r, i) => {
          const n = viewerDelta[r]!
          if (i > 0)
            viewerParts.push({
              kind: 'text',
              text: i === viewerGained.length - 1 ? ' and ' : ', ',
            })
          viewerParts.push({ kind: 'res', resource: r, count: n })
        })
        viewerParts.push({ kind: 'text', text: '.' })
      }
      push(viewerParts, viewerGained.length > 0 ? 'you-gain' : 'info', true)

      for (let p = 0; p < next.playerCount; p++) {
        if (p === viewerIndex) continue
        const d = resDelta(prev.resources[p]!, next.resources[p]!)
        const gained = RESOURCES.filter((r) => (d[r] ?? 0) > 0)
        if (gained.length === 0) continue
        const n = gained.reduce((s, r) => s + (d[r] ?? 0), 0)
        push([
          { kind: 'text', text: name(names, p) },
          {
            kind: 'text',
            text: ` received ${n} resource card${n === 1 ? '' : 's'}.`,
          },
        ])
      }
    }
  }

  /* --- Knight (before roll or from hand) → robber --- */
  if (next.phase === 'ROBBER_MOVE' && prev.phase !== 'ROBBER_MOVE') {
    const k = next.activePlayer
    if (next.playedKnights[k]! > prev.playedKnights[k]!) {
      if (prev.phase === 'PRE_ROLL' && prev.dice === null) {
        push(
          [
            {
              kind: 'text',
              text: `${name(names, k)} played a Knight (before rolling).`,
            },
          ],
          undefined,
          true,
        )
      } else {
        push(
          [{ kind: 'text', text: `${name(names, k)} played a Knight.` }],
          undefined,
          true,
        )
      }
    }
  }

  /* --- Steal: single random card from one victim to active player (robber resolve).
     Reveal the stolen resource ONLY to the thief and the victim; others see “a card”. --- */
  const stealPhase =
    (prev.phase === 'ROBBER_STEAL' && next.phase === 'MAIN') ||
    (prev.phase === 'ROBBER_STEAL' && next.phase === 'PRE_ROLL') ||
    (prev.phase === 'ROBBER_MOVE' && next.phase === 'MAIN') ||
    (prev.phase === 'ROBBER_MOVE' && next.phase === 'PRE_ROLL')
  if (stealPhase) {
    const thief = prev.activePlayer
    for (let victim = 0; victim < next.playerCount; victim++) {
      if (victim === thief) continue
      const vd = resDelta(prev.resources[victim]!, next.resources[victim]!)
      const td = resDelta(prev.resources[thief]!, next.resources[thief]!)
      const vLost = RESOURCES.filter((r) => (vd[r] ?? 0) < 0)
      const tGain = RESOURCES.filter((r) => (td[r] ?? 0) > 0)
      if (vLost.length === 1 && tGain.length === 1 && vLost[0] === tGain[0]) {
        const r = vLost[0]!
        if (vd[r] === -1 && td[r] === 1) {
          if (thief === viewerIndex) {
            push(
              [
                { kind: 'text', text: 'You stole ' },
                { kind: 'res', resource: r, count: 1 },
                { kind: 'text', text: ` from ${name(names, victim)}.` },
              ],
              'you-gain',
              true,
            )
          } else if (victim === viewerIndex) {
            push(
              [
                { kind: 'text', text: name(names, thief) },
                { kind: 'text', text: ' stole ' },
                { kind: 'res', resource: r, count: 1 },
                { kind: 'text', text: ' from you.' },
              ],
              'you-lose',
              true,
            )
          } else {
            push(
              [
                { kind: 'text', text: name(names, thief) },
                {
                  kind: 'text',
                  text: ` stole a card from ${name(names, victim)}.`,
                },
              ],
              undefined,
              true,
            )
          }
          break
        }
      }
    }
  }

  /* --- Robber hex moved --- */
  if (prev.robberHex !== next.robberHex) {
    push(
      [
        { kind: 'text', text: name(names, next.activePlayer) },
        { kind: 'text', text: ' moved the robber.' },
      ],
      undefined,
      true,
    )
  }

  /* --- Discard --- */
  for (let p = 0; p < next.playerCount; p++) {
    const had = prev.discardRequired.has(p)
    const has = next.discardRequired.has(p)
    if (had && !has) {
      const d = resDelta(prev.resources[p]!, next.resources[p]!)
      const lost = RESOURCES.filter((r) => (d[r] ?? 0) < 0)
      if (lost.length > 0) {
        if (p === viewerIndex) {
          const parts: LogPart[] = [
            { kind: 'text', text: 'You' },
            { kind: 'text', text: ' discarded ' },
          ]
          lost.forEach((r, i) => {
            const n = -(d[r] ?? 0)
            if (i > 0) parts.push({ kind: 'text', text: ', ' })
            parts.push({ kind: 'res', resource: r, count: n })
          })
          parts.push({ kind: 'text', text: '.' })
          push(parts, 'you-lose')
        } else {
          const n = lost.reduce((s, r) => s - (d[r] ?? 0), 0)
          push(
            [
              { kind: 'text', text: name(names, p) },
              {
                kind: 'text',
                text: ` discarded ${n} card${n === 1 ? '' : 's'}.`,
              },
            ],
            undefined,
            true,
          )
        }
      }
    }
  }

  /* --- Build (main) — avoid duplicate with setup logs above --- */
  const nc = findNewCity(prev, next)
  if (nc && (prev.phase === 'MAIN' || prev.phase === 'ROAD_BUILDING')) {
    push(
      [{ kind: 'text', text: `${name(names, nc.p)} upgraded to a city.` }],
      undefined,
      true,
    )
  }
  if (
    nr &&
    !prev.phase.startsWith('SETUP') &&
    (prev.phase === 'MAIN' || prev.phase === 'ROAD_BUILDING')
  ) {
    push([{ kind: 'text', text: `${name(names, nr.p)} built a road.` }], undefined, true)
  }

  /* --- Dev buy --- */
  for (let p = 0; p < next.playerCount; p++) {
    if (next.devHands[p]!.length <= prev.devHands[p]!.length) continue
    const last = next.devHands[p]!.at(-1)
    if (last && last.boughtOnTurn === next.turnNumber) {
      push(
        [{ kind: 'text', text: `${name(names, p)} bought a development card.` }],
        undefined,
        true,
      )
      break
    }
  }

  /* --- Monopoly (must match a monopoly card leaving the active player's hand) --- */
  const ap = next.activePlayer
  const monoRemoved =
    prev.phase === 'MAIN' &&
    next.phase === 'MAIN' &&
    prev.devHands[ap]!.length > next.devHands[ap]!.length &&
    prev.devHands[ap]!.some(
      (c) =>
        c.kind === 'monopoly' &&
        !next.devHands[ap]!.some((nc) => nc.id === c.id),
    )
  if (monoRemoved) {
    for (const r of RESOURCES) {
      let othersLost = 0
      for (let p = 0; p < next.playerCount; p++) {
        if (p === ap) continue
        const lost = (prev.resources[p]![r] ?? 0) - (next.resources[p]![r] ?? 0)
        if (lost > 0) othersLost += lost
      }
      const g = (next.resources[ap]![r] ?? 0) - (prev.resources[ap]![r] ?? 0)
      if (othersLost > 0 && g === othersLost) {
        const parts: LogPart[] = [
          { kind: 'text', text: name(names, ap) },
          { kind: 'text', text: ' played Monopoly and took all ' },
          { kind: 'res', resource: r },
          {
            kind: 'text',
            text: ` from opponents (${othersLost} card${othersLost > 1 ? 's' : ''}).`,
          },
        ]
        push(parts, ap === viewerIndex ? 'you-gain' : 'info', true)
        break
      }
    }
  }

  /* --- Year of plenty --- */
  if (next.phase === 'MAIN' && prev.phase === 'MAIN') {
    const d = resDelta(
      prev.resources[next.activePlayer]!,
      next.resources[next.activePlayer]!,
    )
    const up = RESOURCES.filter((r) => (d[r] ?? 0) > 0)
    if (
      up.length >= 1 &&
      prev.devHands[next.activePlayer]!.length >
        next.devHands[next.activePlayer]!.length
    ) {
      const playedYop = prev.devHands[next.activePlayer]!.some(
        (c) =>
          !next.devHands[next.activePlayer]!.some((nc) => nc.id === c.id) &&
          c.kind === 'year_of_plenty',
      )
      if (playedYop) {
        if (next.activePlayer === viewerIndex) {
          const parts: LogPart[] = [
            { kind: 'text', text: name(names, next.activePlayer) },
            { kind: 'text', text: ' played Year of Plenty and took ' },
          ]
          up.forEach((r, i) => {
            if (i > 0) parts.push({ kind: 'text', text: ' and ' })
            parts.push({ kind: 'res', resource: r, count: d[r] })
          })
          parts.push({ kind: 'text', text: ' from the bank.' })
          push(parts, 'you-gain', true)
        } else {
          push(
            [
              {
                kind: 'text',
                text: `${name(names, next.activePlayer)} played Year of Plenty.`,
              },
            ],
            undefined,
            true,
          )
        }
      }
    }
  }

  /* --- Road building card --- */
  if (next.phase === 'ROAD_BUILDING' && prev.phase === 'MAIN') {
    push(
      [
        {
          kind: 'text',
          text: `${name(names, next.activePlayer)} plays Road Building.`,
        },
      ],
      undefined,
      true,
    )
  }

  /* --- Trade offer cleared --- */
  if (prev.tradeOffer && !next.tradeOffer) {
    const from = prev.tradeOffer.from
    const kind = prev.tradeOffer.kind
    const to = kind === 'direct' ? prev.tradeOffer.to : undefined
    const gaveFrom = resDelta(prev.resources[from]!, next.resources[from]!)
    const partner =
      kind === 'direct'
        ? (to as number)
        : (() => {
            for (let i = 0; i < prev.playerCount; i++) {
              if (i === from) continue
              const d = resDelta(prev.resources[i]!, next.resources[i]!)
              if (RESOURCES.some((r) => (d[r] ?? 0) !== 0)) return i
            }
            return null
          })()
    const gavePartner =
      partner === null
        ? ({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 } as const)
        : resDelta(prev.resources[partner]!, next.resources[partner]!)
    const traded =
      RESOURCES.some((r) => (gaveFrom[r] ?? 0) > 0 || (gavePartner[r] ?? 0) > 0) &&
      RESOURCES.some((r) => (gaveFrom[r] ?? 0) < 0 || (gavePartner[r] ?? 0) < 0)
    if (traded) {
      push(
        [
          {
            kind: 'text',
            text:
              partner === null
                ? `${name(names, from)} completed a trade.`
                : `${name(names, from)} and ${name(names, partner)} completed a trade.`,
          },
        ],
        undefined,
        true,
      )
    } else {
      push(
        [{ kind: 'text', text: 'A trade offer was withdrawn or rejected.' }],
        undefined,
        true,
      )
    }
  }

  /* --- Trade offer created --- */
  if (!prev.tradeOffer && next.tradeOffer) {
    const { from, kind } = next.tradeOffer
    const to = kind === 'direct' ? next.tradeOffer.to : undefined
    if (kind === 'broadcast') {
      push(
        [
          {
            kind: 'text',
            text:
              from === viewerIndex
                ? 'You broadcast a trade offer.'
                : `${name(names, from)} broadcast a trade offer.`,
          },
        ],
        undefined,
        true,
      )
    } else if (to === viewerIndex) {
      push(
        [
          {
            kind: 'text',
            text: `${name(names, from)} offered you a trade.`,
          },
        ],
        undefined,
        true,
      )
    } else if (from === viewerIndex) {
      push(
        [
          {
            kind: 'text',
            text: `You offered a trade to ${name(names, to as number)}.`,
          },
        ],
        undefined,
        true,
      )
    } else {
      push(
        [
          {
            kind: 'text',
            text: `${name(names, from)} offered a trade to ${name(names, to as number)}.`,
          },
        ],
        undefined,
        true,
      )
    }
  }

  /* --- Awards (Longest Road / Largest Army) --- */
  const awardTone = (prevHolder: number | null, nextHolder: number | null): LogEntry['tone'] => {
    if (nextHolder === viewerIndex) return 'you-gain'
    if (prevHolder === viewerIndex) return 'you-lose'
    return 'info'
  }

  if (prev.longestRoadPlayer !== next.longestRoadPlayer) {
    const from = prev.longestRoadPlayer
    const to = next.longestRoadPlayer
    if (to === null) {
      push(
        [{ kind: 'text', text: 'Longest Road is now unclaimed.' }],
        awardTone(from, to),
        true,
      )
    } else if (from === null) {
      push(
        [{ kind: 'text', text: `${name(names, to)} claimed Longest Road.` }],
        awardTone(from, to),
        true,
      )
    } else {
      push(
        [
          { kind: 'text', text: `${name(names, to)} took Longest Road from ` },
          { kind: 'text', text: `${name(names, from)}.` },
        ],
        awardTone(from, to),
        true,
      )
    }
  }

  if (prev.largestArmyPlayer !== next.largestArmyPlayer) {
    const from = prev.largestArmyPlayer
    const to = next.largestArmyPlayer
    if (to === null) {
      push(
        [{ kind: 'text', text: 'Largest Army is now unclaimed.' }],
        awardTone(from, to),
        true,
      )
    } else if (from === null) {
      push(
        [{ kind: 'text', text: `${name(names, to)} claimed Largest Army.` }],
        awardTone(from, to),
        true,
      )
    } else {
      push(
        [
          { kind: 'text', text: `${name(names, to)} took Largest Army from ` },
          { kind: 'text', text: `${name(names, from)}.` },
        ],
        awardTone(from, to),
        true,
      )
    }
  }

  if (next.winner !== null && prev.winner === null) {
    const w = next.winner
    const vp = totalVp(next, w)
    const goal = next.victoryPointsToWin
    push(
      [
        {
          kind: 'text',
          text: `${name(names, w)} wins the game with ${vp} victory points (${goal} to win).`,
        },
      ],
      'info',
      true,
    )
  }

  return out
}
