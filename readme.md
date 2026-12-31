# Catan

Play Catan in the browser with friends, bots, or both. Host a room, share the link, and start.

**[Play it now](https://catan.wbl.is)**

![A match against three bots](docs/game.webp)

## What's in it

- Online rooms for up to 4 players, or up to 8 on the bigger maps. Watch as a spectator, and reconnect if you drop.
- Easy and hard bots. The hard ones simulate the game ahead (Monte Carlo tree search) before they move.
- Fog of war: the board starts hidden and opens up as you build.
- A 40-hex map shaped like Israel, from the Galilee to Eilat.
- Crazy numbers: the number tokens jump to new hexes every few turns.
- Turn timers, player trades, chat, and stats at the end of a match.

![The Israel map](docs/israel.webp)

## Run it

You need Node 22 and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev
```

Open http://localhost:5173.

With Docker:

```bash
docker build -t catan .
docker run --rm -p 3000:3000 -v catan-data:/data catan
```

Open http://localhost:3000. Games are saved in `/data`, so they survive a restart. Run one copy only: two copies can't share the save file.

There is also an optional bot that plays and chats through any OpenAI-compatible model. Copy `.env.example` to `.env` to set it up.

## How it's built

| Folder | What it does |
| --- | --- |
| `packages/engine` | The rules: board, turns, trades, scoring. No network or UI code. |
| `packages/shared` | Types and constants used by both sides |
| `apps/server` | Express and Socket.IO. It holds the real game state, checks every move, and runs the bots. |
| `apps/client` | React and Vite |

```bash
pnpm test        # engine and bots
pnpm typecheck
pnpm build
```

## Credits

Made by [Shaked](https://github.com/shkdN) and [99ofir99](https://github.com/99ofir99).

The code is under the [MIT license](LICENSE). Third-party parts are listed in [LICENSE-THIRD-PARTY.txt](apps/client/LICENSE-THIRD-PARTY.txt).

This is a free fan project. It isn't affiliated with or endorsed by Catan GmbH or Catan Studio, and the CATAN name and brand belong to them. The MIT license doesn't cover them.
