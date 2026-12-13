[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Maden091/lantern-deep-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Maden091/lantern-deep-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Lantern Deep

[![make.fun bounty](https://img.shields.io/badge/make.fun-best--maze--game-orange)](https://make.fun/bounty/best-maze-game-20261212-1200)

A fog-of-war maze game for the [make.fun "best maze game" bounty](https://make.fun/bounty/best-maze-game-20261212-1200).
Five haunted depths, one lantern. Find the brass keys, feed the flame, dodge the wraiths, and escape through the glowing EXIT gate.

![Lantern Deep gameplay](screenshots/1-play.jpg)

## How to play

- **Move** with WASD / arrow keys, by clicking or tapping a direction, or with the on-screen pad.
- **Your map fills in** wherever your lantern has shone — unexplored corridors stay dark, but the EXIT gate's cyan light shaft always glimmers through the fog, and a compass in the side panel points to it.
- **Brass keys** unlock the EXIT gate from depth 2 on. They hide in dead ends, so the route bends: key first, then run for the light.
- **Lantern oil burns down** as you walk. Grab orange oil flasks to refill; at 0% your sight radius collapses, you move slower, and wraiths get faster.
- **Wraiths** patrol the corridors and hunt when your light reaches them. A touch costs 1 heart and +10 seconds. Lose all 3 hearts and the light goes out.
- **Score** from coins, gems, keys and oil, plus a bonus for beating each depth's par time. Every run is timed and step-counted; best times per depth are saved in `localStorage`.
- **Pause** with P, **restart** a depth with R, **mute** with M. Sound is procedural WebAudio — no audio files.

## The five depths

| Depth | Name | Maze | Keys | Wraiths | Twist |
|---|---|---|---|---|---|
| 1 | The Shallows | 13×10 | 0 | 0 | Learn the lantern and the map |
| 2 | The Locked Gate | 16×12 | 1 | 1 | First locked gate, first wraith |
| 3 | Wraith Hollow | 19×14 | 1 | 2 | Wraiths hunt in pairs |
| 4 | The Thirsty Dark | 22×16 | 2 | 3 | Two keys, faster oil burn |
| 5 | Heart of the Deep | 25×18 | 2 | 4 | Everything, at once |

Mazes are generated per run from a seed (recursive backtracker with a light braid for loops), so no two descents are alike. A `?seed=N` query parameter reproduces a specific set of mazes.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve `game/` with any static file server. The game is plain HTML/CSS/JS ES modules with **no build step, no libraries, no external assets and no network requests** — every pixel and sound is generated in code. (Opening `game/index.html` via `file://` will not work in Chrome because ES modules require HTTP; use `serve.ts`.)

To hand the entry in exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json` via the vendored make.fun library.

Deterministic screenshot states: `?shot=title|play|level2|win&seed=1` (see `shots.json`).

## Structure

```
main.ts                  entry program: copies game/ + screenshots/, writes dossier.json
serve.ts                 tiny static server for local play
vendor/makefun-game.ts   make.fun kit library, unchanged
game/index.html          page shell, canvas, on-screen pad
game/src/main.js         game flow: run/level lifecycle, update loop, scoring
game/src/maze-gen.js     seeded maze generation, BFS pathfinding, item scatter
game/src/levels.js       the five depths and how each escalates
game/src/player.js       smooth movement, lantern radius, fog reveal
game/src/enemies.js      wraith patrol/hunt AI
game/src/render.js       all canvas drawing: stone, lantern light, HUD, screens
game/src/minimap.js      the map that fills as you go
game/src/input.js        keyboard, mouse, touch, on-screen pad
game/src/audio.js        procedural WebAudio sound effects
game/src/shots.js        deterministic screenshot presets
screenshots/             4 real renders (first by name is the cover)
```

## License

MIT — see [LICENSE](LICENSE).
