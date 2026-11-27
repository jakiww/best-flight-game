# Sky Courier — Alpine Run

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/jakiww/best-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/jakiww/best-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A 2D arcade flight game built for the
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261126-0057)
bounty on make.fun. Play code: `makefun-glove-pony-raven`.

## The game

You fly the mail run through an alpine valley at dusk. Thread the gold rings,
grab stars, top up at fuel cans, and dodge storm clouds, birds and balloons —
then bring the plane down on the strip at the end of the sortie to bank the
landing bonus and start the next, longer run. Fuel drains as you fly, damage
costs lives, and the valley gets busier the further you get.

- **Fly:** ↑ ↓ or W S to climb and descend, ← → or A D for throttle,
  Shift to boost, Space to brake, P to pause. Mouse or touch: hold and drag
  to steer toward your pointer.
- **Score:** rings +100, stars +25, fuel cans +35 fuel, a landing +250,
  a finished sortie +500 plus a fuel bonus. Distance flown adds a trickle.
- **Survive:** 3 lives. Storms shove the plane down, birds and balloons hit
  hard, hills and hard touchdowns crash it. Run out of fuel and the engine
  quits.
- **HUD:** altitude, speed, heading, rings, sortie, distance to the runway,
  fuel gauge and lives — plus a banner when a sortie completes.

## Play it

The game has no dependencies and no build step — it is plain files served
straight to the browser:

```sh
node serve.ts            # serves game/ on http://localhost:8080
node serve.ts --port 8091
```

Open the printed address and press Space or click to take off.
`?seed=N` fixes the route; `?shot=start|play|land|end` stages a scene
for screenshots.

## How it is built

Plain JavaScript and a 2D canvas, no libraries and no assets to download:
the art is drawn in code and the sound is synthesised with WebAudio.

- `game/src/world.js` — the flight model, the valley, rings, weather,
  fuel and damage, sorties and landings.
- `game/src/render.js` — the dusk alpine scene, the plane, and the HUD.
- `game/src/input.js` — keyboard and pointer steering.
- `game/src/audio.js` — engine, wind, chimes and impacts, all synthesised.
- `game/src/config.js`, `game/src/random.js` — tuning and the seeded
  random stream that makes every route reproducible.
- `game/src/shots.js` — the four staged scenes behind the screenshots.
- `main.ts` — copies the game and the screenshots into `/output` and
  writes `/output/dossier.json`.

## License

MIT — see [LICENSE](LICENSE).
