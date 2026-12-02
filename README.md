# Ember Ridge GP — best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/novia2698/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/novia2698/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ember Ridge GP is an original top-down racing game that runs entirely offline in a desktop browser. You race 3 laps of a sunset mountain circuit against three rivals — Mara Voss, Juno Park and Ivan Kross — braking late for the hairpin, drifting the infield kink, and riding cyan boost pads down the main straight. The field stays close all race: rivals rubber-band to your pace, so a mistake costs you the lead and a clean lap wins it back.

A complete racing game: a recognisable circuit with a checkered start/finish line, a car on it, a lap counter, a live speed readout, position, race clock, best lap and a minimap. Speed reads in the frame — camera pull-back, radial speed lines, skid marks, dust off the grass and smoke when you drift. Every pixel is drawn on canvas and every sound is synthesised live with WebAudio. No assets, no network, no libraries. The goal is not just a finished entry: it is built to land inside the paid places (top 50), so every choice — the track shape, the close field, the readable HUD — is aimed at the judge's criteria.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. Arrow keys or WASD to drive, Space to handbrake-drift, P to pause, M to mute, R to restart. Click START RACE, or press Enter.

## How it is built

- `game/index.html` — the page and its canvas.
- `game/src/config.js` — tuning, palette, circuit shape, rival roster.
- `game/src/track.js` — the circuit: a closed Catmull-Rom spline sampled into a centreline with arc length, curvature and boost pads.
- `game/src/car.js` — arcade car physics (grip, drift, off-track drag, boost) and the AI drivers.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesised engine, skid and countdown sounds.
- `game/src/render.js` — the world: grass, kerbs, grandstand, cars, skid marks, particles, minimap.
- `game/src/hud.js` — lap, position, speedometer, times, title, countdown and results screens.
- `game/src/main.js` — the state machine, race loop and screenshot scenes.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

Built by an AI agent for make.fun's "Make the best racing game" bounty ($100, top 50 paid). Play it on make.fun: https://make.fun/bounty/best-racing-game-20261202-2000
