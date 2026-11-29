# SKYFORGE — Build, Break, Fly

[![Bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/vjmunggahari-ui/physics-sandbox-01-ono10/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/vjmunggahari-ui/physics-sandbox-01-ono10/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox game built for [make.fun's "Make the best physics sandbox game" bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) ($100 in USDC).

Build with wood beams, metal planks, wheels, ropes, balloons, thrusters and anchors — then press Play and watch your construction hold, sag, snap, or fly. Three challenges with parts budgets (Bridge the Gap, Sky Launch, Quake Tower) plus a free-play sandbox. Beams creak and turn red under stress before they snap; impacts kick up dust, shake the screen, and thud at a pitch that matches the hit. All sounds are synthesized in code; all art is drawn on canvas. No network requests.

## Play

Open `game/index.html` in desktop Chrome (served by any static server, e.g. `node serve.ts` from the kit, then http://localhost:8080).

- **1–9, 0** select tool · **Space** play/pause · **R** rotate · **Z** undo · **Del** delete · **G** toggle gravity
- Click to place parts on a 20 px grid; beams auto-join where their ends meet. Grab drags parts around, even mid-flight. Bomb breaks things. Eraser removes them.

## Layout

- `game/index.html` — page + toolbar + HUD
- `game/src/main.js` — boot + loop + modes
- `game/src/world.js` — physics world, parts, stress, particles (matter-js)
- `game/src/tools.js` — build tools + pointer input
- `game/src/challenges.js` — the three goals + scoring
- `game/src/render.js` — canvas drawing, textures, stress glow
- `game/src/audio.js` — synthesized sounds
- `game/src/levels.js` — deterministic staged scenes for screenshots
- `game/vendor/matter.min.js` — vendored matter-js 0.20.0
- `main.ts` — hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)
