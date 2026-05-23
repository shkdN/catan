import type { ActionHint, Resource } from '@catan/shared'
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
  lastAction: ActionHint | null,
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

  /* --- Crazy numbers: the board's number tokens were re-shuffled. --- */
  if (lastAction?.kind === 'numbersShuffled') {
    push([{ kind: 'text', text: 'Crazy numbers! The board has been reshuffled.' }], 'info', true)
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
      if (ns.p === viewerIndex) {
        // Viewer's own resources are unmasked — diff to log per-resource detail.
        const d = resDelta(prev.resources[ns.p]!, next.resources[ns.p]!)
        const gained = RESOURCES.filter((r) => (d[r] ?? 0) > 0)
        if (gained.length > 0) {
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
        }
      } else {
        // Opponent: derive count from public board state (one card per non-desert hex
        // adjacent to the placed settlement, capped by bank availability — but in setup
        // the bank is always full, so the hex count is the true count).
        let n = 0
        for (const h of next.graph.vertexHexes[ns.v] ?? []) {
          if (next.terrain[h] !== 'desert') n++
        }
        if (n > 0) {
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
      const viewerResPrev = prev.resources[viewerIndex]
      const viewerResNext = next.resources[viewerIndex]
      if (viewerResPrev && viewerResNext) {
        const viewerDelta = resDelta(viewerResPrev, viewerResNext)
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
      }

      // Per-opponent production totals: derive from public state (settlements
      // and cities adjacent to producing hexes), since opponent resources are
      // masked on the wire.
      const producingHexes: number[] = []
      for (let h = 0; h < next.graph.hexCount; h++) {
        if (h === next.robberHex) continue
        if (next.number[h] !== sum) continue
        if (next.terrain[h] === 'desert') continue
        producingHexes.push(h)
      }
      for (let p = 0; p < next.playerCount; p++) {
        if (p === viewerIndex) continue
        let n = 0
        for (const h of producingHexes) {
          for (const v of next.graph.hexVertices[h] ?? []) {
            if (next.settlements.get(v) === p) n += 1
            else if (next.cities.get(v) === p) n += 2
          }
        }
        if (n === 0) continue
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

  /* --- Steal: single random card from one victim to active player.
     Reveal the stolen resource ONLY to the thief and the victim; others see "a card". --- */
  if (lastAction && lastAction.kind === 'steal') {
    const { thief, victim, resource } = lastAction
    if (thief === viewerIndex && resource !== null) {
      push(
        [
          { kind: 'text', text: 'You stole ' },
          { kind: 'res', resource, count: 1 },
          { kind: 'text', text: ` from ${name(names, victim)}.` },
        ],
        'you-gain',
        true,
      )
    } else if (victim === viewerIndex && resource !== null) {
      push(
        [
          { kind: 'text', text: name(names, thief) },
          { kind: 'text', text: ' stole ' },
          { kind: 'res', resource, count: 1 },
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

  /* --- Discard ---
     Each DISCARD command produces one hint. The hint carries the count for all
     viewers and the per-resource bundle only for the discarder. --- */
  if (lastAction && lastAction.kind === 'discard') {
    const { player, count, bundle } = lastAction
    if (player === viewerIndex && bundle) {
      const lost = RESOURCES.filter((r) => (bundle[r] ?? 0) > 0)
      const parts: LogPart[] = [
        { kind: 'text', text: 'You' },
        { kind: 'text', text: ' discarded ' },
      ]
      lost.forEach((r, i) => {
        const n = bundle[r] ?? 0
        if (i > 0) parts.push({ kind: 'text', text: ', ' })
        parts.push({ kind: 'res', resource: r, count: n })
      })
      parts.push({ kind: 'text', text: '.' })
      push(parts, 'you-lose')
    } else {
      push(
        [
          { kind: 'text', text: name(names, player) },
          {
            kind: 'text',
            text: ` discarded ${count} card${count === 1 ? '' : 's'}.`,
          },
        ],
        undefined,
        true,
      )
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

  /* --- Dev buy (driven by lastAction; opponent dev hands are masked). --- */
  if (lastAction && lastAction.kind === 'devBuy') {
    push(
      [
        {
          kind: 'text',
          text: `${name(names, lastAction.player)} bought a development card.`,
        },
      ],
      undefined,
      true,
    )
  }

  /* --- Fog-of-war discovery (driven by lastAction). In personal-fog games the
     server empties the hex list for non-builders, so those viewers log nothing. --- */
  if (lastAction && lastAction.kind === 'discovery' && lastAction.hexes.length > 0) {
    const rewards = lastAction.hexes.filter((h) => h.resource != null)
    if (rewards.length > 0) {
      const parts: LogPart[] = [
        { kind: 'text', text: `${name(names, lastAction.player)} uncovered new land: ` },
      ]
      rewards.forEach((h, i) => {
        if (i > 0) parts.push({ kind: 'text', text: ', ' })
        parts.push({ kind: 'res', resource: h.resource! })
      })
      parts.push({ kind: 'text', text: ' (pioneer bonus).' })
      push(parts, lastAction.player === viewerIndex ? 'you-gain' : 'info', true)
    } else {
      push(
        [{ kind: 'text', text: `${name(names, lastAction.player)} explored the fog.` }],
        undefined,
        true,
      )
    }
  }

  /* --- Monopoly (driven by lastAction; resource and per-player counts are public). --- */
  if (lastAction && lastAction.kind === 'monopoly') {
    const { player, resource, perPlayerLost } = lastAction
    const total = perPlayerLost.reduce((s, n) => s + n, 0)
    if (total > 0) {
      const parts: LogPart[] = [
        { kind: 'text', text: name(names, player) },
        { kind: 'text', text: ' played Monopoly and took all ' },
        { kind: 'res', resource },
        {
          kind: 'text',
          text: ` from opponents (${total} card${total > 1 ? 's' : ''}).`,
        },
      ]
      push(parts, player === viewerIndex ? 'you-gain' : 'info', true)
    } else {
      push(
        [
          { kind: 'text', text: name(names, player) },
          { kind: 'text', text: ' played Monopoly, but nobody had any ' },
          { kind: 'res', resource },
          { kind: 'text', text: '.' },
        ],
        undefined,
        true,
      )
    }
  }

  /* --- Year of plenty (driven by lastAction; picks are public). --- */
  if (lastAction && lastAction.kind === 'yop') {
    const { player, resources: picks } = lastAction
    // Collapse [r, r] to "2× r" for the natural reading.
    const counts: Partial<Record<Resource, number>> = {}
    for (const r of picks) counts[r] = (counts[r] ?? 0) + 1
    const taken = RESOURCES.filter((r) => (counts[r] ?? 0) > 0)
    const parts: LogPart[] = [
      { kind: 'text', text: name(names, player) },
      { kind: 'text', text: ' played Year of Plenty and took ' },
    ]
    taken.forEach((r, i) => {
      if (i > 0) parts.push({ kind: 'text', text: ' and ' })
      parts.push({ kind: 'res', resource: r, count: counts[r] })
    })
    parts.push({ kind: 'text', text: ' from the bank.' })
    push(parts, player === viewerIndex ? 'you-gain' : 'info', true)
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

  /* --- Trade offer cleared ---
     A trade resolution emits a `trade` hint. Anything else that clears the
     offer (cancel / reject) leaves lastAction unset or carrying a different
     kind, so we know it was a withdraw. --- */
  if (prev.tradeOffer && !next.tradeOffer) {
    if (lastAction && lastAction.kind === 'trade') {
      const { from, partner } = lastAction
      push(
        [
          {
            kind: 'text',
            text: `${name(names, from)} and ${name(names, partner)} completed a trade.`,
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
