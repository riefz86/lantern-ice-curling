# Lantern Ice — Harbour Curling at First Light

[![make.fun](https://make.fun/badge.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![entries](https://make.fun/entries.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A complete curling game on a frozen harbour at dawn. You skip the amber
**LANTERN** stones against the teal **TIDE** AI skip, under strings of harbour
lanterns with moored boats frozen in around the sheet.

## Play

Serve `game/` with any static file server and open `index.html` in desktop
Chrome. No build step, no network requests, keyboard + mouse.

- **Mouse** aims (red dots preview the curling line), **hold & release**
  mouse/Space sets the weight and delivers.
- **Q / E** turn the handle for curl; **1–4** call Draw, Guard, Takeout,
  Freeze weight.
- **Sweep** while your stone slides: wiggle the mouse or hold **S**. Brushing
  polishes the ice — the stone runs farther and straighter, leaving a brush
  trail behind it.
- Quick 4-end or full 8-end matches, three AI difficulties, real scoring
  (closest to the button, hammer to the team that did not score, blank ends,
  extra end on a tie), free-guard-zone and hog-line rules, shot classification
  (draw / guard / takeout / freeze / double), last-shot replay (**R**),
  match statistics, and synthesised WebAudio ice rumble, stone clacks and
  brush swishes.

## Structure

- `game/src/physics.js` — stone motion: friction, curl, elastic collisions, sweeping.
- `game/src/match.js` — ends, hammer, scoring, free guard zone, shot classification.
- `game/src/ai.js` — the opposing skip: candidate shots simulated and valued.
- `game/src/render.js` — harbour, sheet, house, stones, brush trails, HUD.
- `game/src/audio.js` — WebAudio synthesis, no audio files.
- `game/src/main.js` — controller: input, turns, replay, staged scenes.
- `main.ts` — hand-in: copies `game/` + `screenshots/` out, writes `dossier.json`.

MIT licensed.

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/riefz86/lantern-ice-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/riefz86/lantern-ice-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
