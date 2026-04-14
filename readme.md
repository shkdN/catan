# 🧠 Multiplayer Catan Game Plan (React + Node.js)

## 1. Game Overview

**Game type:** Turn-based multiplayer strategy
**Players:** 3–4 (extendable to 6)
**Goal:** Reach 10 victory points first

Players:

- Collect resources via dice rolls
- Trade resources
- Build roads, settlements, cities
- Use development cards
- Block others (robber)

---

## 2. Core Gameplay Loop

### Turn Flow

1. Roll Dice (2d6)
2. Distribute resources
3. Trade phase
4. Build phase
5. Optional dev card usage

---

## 3. Dice & Resource Distribution

- Each hex has a number (2–12 except 7)
- When rolled:
  - Settlements → 1 resource
  - Cities → 2 resources

### Special Case: Roll = 7

- Players with >7 cards → discard half
- Current player:
  - Moves robber
  - Steals 1 random resource from adjacent player

---

## 4. Data Models

### Board

```ts
type Hex = {
  id: string
  resource: 'wood' | 'brick' | 'sheep' | 'wheat' | 'ore' | 'desert'
  number: number | null
}

type Node = {
  id: string
  building?: {
    playerId: string
    type: 'settlement' | 'city'
  }
}

type Edge = {
  id: string
  road?: {
    playerId: string
  }
}
```

### Player

```ts
type Player = {
  id: string
  resources: Record<string, number>
  devCards: string[]
  victoryPoints: number
  roads: number
  settlements: number
  cities: number
}
```

---

## 5. Rules

### Building

#### Settlement

- Cost: wood + brick + sheep + wheat
- Must connect to road
- Must be 2 edges away from others

#### City

- Cost: 3 ore + 2 wheat
- Upgrades settlement

#### Road

- Cost: wood + brick
- Must connect to your network

---

### Development Cards

Types:

- Knight
- Victory Point
- Road Building
- Monopoly
- Year of Plenty

Rules:

- Cannot play same turn bought
- Only 1 per turn

---

## 6. Victory Conditions

- First to 10 points
- Must occur on your turn

Points:

- Settlement = 1
- City = 2
- Longest Road = +2
- Largest Army = +2
- VP cards hidden

---

## 7. Edge Cases

### Placement

- No adjacent settlements
- Roads must be continuous
- Cannot cut roads

### Robber

- Blocks resource production
- Steal is random
- No adjacent players → no steal

### Dev Cards

- VP hidden until win
- Knight counts when played

### Longest Road

- Can be broken
- Loops count

### Largest Army

- Min 3 knights
- Transferable

### Trading

- No same-resource trades
- No future promises
- Bank trades allowed

### Hidden Info

- Dev cards private
- Resources optionally hidden

### Winning

- Must declare on turn

---

## 8. Multiplayer Architecture

### Frontend

- React + Vite
- Zustand / Redux

### Client routes (SPA)

- `/` — home: create a room, browse public lobbies, or join using a room code.
- `/room/<CODE>` — shareable room URL (Richup-style). If you are not already in that room, you pick a name and join; otherwise you see the lobby or the live match. Refreshing this path requires static hosting to fall back to `index.html` for all routes (for example Netlify `_redirects`: `/* /index.html 200`, or the equivalent rewrite on Vercel / CloudFront).

### Backend

- Node.js + Socket.IO

### Server Responsibilities

- Authoritative state
- Validate moves
- Dice RNG

---

## 9. Game State Machine

```
LOBBY
SETUP_PHASE
PLAYER_TURN
TRADE_PHASE
BUILD_PHASE
GAME_OVER
```

---

## 10. Board Generation

- 19 hexes
- No adjacent 6 & 8
- Randomized layout

---

## 11. UI Components

- HexTile
- IntersectionNode
- RoadEdge
- PlayerHUD
- TradeModal
- Dice

---

## 12. Assets

Use free assets from:

- OpenGameArt
- Kenney.nl
- itch.io

Search terms:

- "catan hex tiles"
- "board game resource icons svg"

---

## 13. AI Prompt

```
Build a multiplayer Catan-style game using React + Node.js.

Requirements:
- Full rules implementation
- Edge case handling
- WebSocket multiplayer
- Server authoritative logic
- Interactive UI
- Randomized board
- Free assets
```

---

## 14. Bonus Features

- Matchmaking
- AI bots
- Replay system
- Spectator mode
- Mobile support

---

## 15. Key Challenges

- Multiplayer sync
- Longest road logic
- Trading UX
- Robber mechanics
