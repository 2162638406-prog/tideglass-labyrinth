# tideglass-labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/2162638406-prog/tideglass-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/2162638406-prog/tideglass-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Tideglass Labyrinth is a timed maze game in three depths: each procedural
maze hides three tide shards in its far dead ends, and the exit gate — marked
on your parchment map from the start — opens only when you carry all three.
Wardens patrol and chase, silt pools slow you, flares light and chart the
dark, chalk marks tried junctions, and every run is timed and step-counted
against par, with a grade at the end.

## How to play

- **WASD / arrow keys** — move; **Shift** sprint (stamina), **Space** dash
- **Mouse click / F** — throw a flare toward the cursor; it reveals and charts the map
- **Right-click / C** — drop or remove a chalk mark at a junction
- **Click the map** — set a waypoint pin the compass points at
- **P** pause, **M** mute, **R** retry the depth, **Enter** confirm

A warden's touch costs a heart and adds 10 seconds. Coins, hearts, flares
and hourglasses reward detours. Clear the Moss Galleries, the Drowned
Archive and the Ember Vault to escape; mazes are seeded (daily by default,
`?seed=` to share one).

## Run it

```sh
node serve.ts
# open http://localhost:8080 in a desktop browser
```

No build step, no network request, no library: plain ES modules and a
canvas, with all sound synthesized by WebAudio. Hand it in with
`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`, which copies `game/`
and `screenshots/` to `out/` and writes `out/dossier.json`. Screenshots are
staged deterministically from the game's own code with
`?shot=play|title|deep|win&seed=…`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=k4bjy17v&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
