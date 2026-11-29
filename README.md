# grainworks-physics-sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/dikadavidsatu/grainworks-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/dikadavidsatu/grainworks-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

GRAINWORKS — a falling-sand physics sandbox that runs entirely in the browser from static files. Paint 25 materials, drop rigid balls, light fuses, grow a garden, and knock structures down — no account, no network, no build step.

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=vyqgkf3p&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>

---

## How to play

Open `game/index.html` in a desktop browser, or serve the `game/` folder:

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

- **Paint** — pick a material in the left toolbar and drag on the canvas.
  Right-drag erases. The mouse wheel changes the brush size.
- **Balls** — press `B` to spawn a ball (rubber, steel, or bomb). Balls roll,
  bounce, crush powder piles, and shove liquids aside.
- **Tools** — eraser (`E`), bomb (`X`), gust of wind (`W`), torch (`T`),
  frost (`F`).
- **World** — gravity slider and flip (`G`), wind slider, rain slider,
  shake (`J`), pause (`Space`), save (`S`), load (`L`), clear (`C`).
- **Scenes** — six one-click builds in the toolbar: Hourglass, Volcano,
  Dam Break, Avalanche, Sky Garden, Wrecking Yard.
- **Goals** — grow 50 sprouts, hold 900 water cells, detonate 300 powder.
  Finish all three to master the sandbox.

## Materials

Sand, gravel, dust, salt, water, oil, lava, acid, fire, smoke, steam,
ember, wood, metal, stone, glass, ice, snow, seed, sprout, leaf, powder,
fuse, ash. Water cools lava into stone and steam; fire spreads through wood,
oil, powder and fuse; acid dissolves metal, stone and glass; seeds drink
water and grow into sprouts; ice melts near heat and freezes water when cold.

## Files

- `game/index.html` — the page and all of its styling.
- `game/src/sim.js` — the cellular grid, the material table, reactions.
- `game/src/bodies.js` — rigid balls and explosion debris.
- `game/src/presets.js` — the six one-click scenes.
- `game/src/audio.js` — synthesized WebAudio effects, no audio files.
- `game/src/interface.js` — toolbar, goals, save/load, keyboard shortcuts.
- `game/src/boot.js` — input, the main loop, screenshot mode.
- `main.ts` — builds `dossier.json` from `game/` + `screenshots/`.
- `serve.ts` — tiny static server for local play-testing.
- `shots.json` — the four screenshot scenes.
- `screenshots/` — real renders of the game.

## Screenshots

Rendered headless in Chromium from the game's own code at 1280x720:

1. `1-cover.jpg` — Hourglass scene, sand pouring, balls in motion.
2. `2-collapse.jpg` — Wrecking Yard mid-collapse, tower falling.
3. `3-volcano.jpg` — Volcano erupting: lava, fire, smoke, steam.
4. `4-garden.jpg` — Sky Garden grown out, sprouts and leaves everywhere.

## License

MIT — see `LICENSE`.
