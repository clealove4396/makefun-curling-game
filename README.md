# Aurora Sheet — curling under the northern lights

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/clealove4396/makefun-curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/clealove4396/makefun-curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling game in the browser: you skip **EMBER** against the AI's
**FROST** over six ends on an aurora-lit night rink, seen from above. Eight
stones each per end, hammer to the team that did not score, blank ends keep
the hammer — the real rules, on ice that curls late and punishes greed.

![House battle](screenshots/1-house-battle.jpg)

## How to play

- **Mouse** aims the release line (the dotted guide integrates the same curl
  model the stone will fly, so it bends the way the stone bends).
- **A / D** (or ←/→) set the turn: IN, STRAIGHT or OUT. Start the stone wide
  and let the curl bring it home.
- **Hold SPACE or the mouse** to charge the weight — the meter is marked in
  shot weights (LIGHT · GUARD · DRAW · HIT · PEEL) — release to throw.
- **Hold SPACE / mouse while your stone slides** to sweep: brushing melts a
  film of water, friction drops and the line holds. Sweep a dying draw the
  last metres home, or hold a takeout straight.
- Hogged stones (stopped short of the hog line with no contact) are pulled.
  Stones fully past the back line or a sideline are out.
- **M** mutes, **R** restarts the match.

## The AI skip

FROST thinks like a skip and verifies like a simulator. Every turn it
generates the shots a human would call — draws to tucked spots, centre
guards, freezes on shot rock, takeouts, peels, hit-and-rolls with the
hammer — runs each one through the exact physics integrator the live game
uses, evaluates the settled house (points, shot-rock distance, guard cover),
and throws the best. Believable error is added after the choice, scaled by
shot difficulty, so it misses like a curler rather than a dice roll. It also
sweeps its own dying draws.

## Physics

- Constant-deceleration friction, so the weight control maps to a stopping
  distance (`d = v²/2a`) and small adjustments stay predictable.
- Curl rotates the velocity vector (never adds energy); the turn rate grows
  quadratically as the stone slows, so draws bend late and hit-weight stones
  run almost straight.
- Equal-mass elastic collisions with a whisper of loss, positional
  separation in a crowded house, and a struck stone inherits a trace of the
  striker's turn.
- Sweeping multiplies friction by 0.80 and curl by 0.42 while brushing.

## Structure

- `game/index.html` — the page; everything it loads lives under `game/`.
- `game/src/config.js` — sheet geometry, teams, tuning constants.
- `game/src/physics.js` — friction, curl, collisions, hog/score judging;
  pure and DOM-free so the AI simulates with it.
- `game/src/ai.js` — candidate shots, house evaluation, error model.
- `game/src/render.js` — aurora rink, pebbled ice, house, stones, brush
  trails, scoreboard HUD.
- `game/src/audio.js` — synthesised granite clicks, slide rumble, brush
  swish and score chimes (no audio files).
- `game/src/main.js` — match flow, input, staged screenshot scenes
  (`?shot=1..4`).
- `main.ts` — make.fun hand-in: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
  (kit copy, unchanged).
- `serve.ts` — local static server: `node serve.ts`, then
  http://localhost:8080.

No dependencies, no network requests, no assets — plain static files that
play offline in a desktop browser.

## License

MIT — see [LICENSE](LICENSE).
