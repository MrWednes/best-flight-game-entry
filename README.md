# Sky Courier — 12 Routes, Ring Boosts, Cargo Drops, Storms & Unlockable Liveries

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/MrWednes/best-flight-game-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/MrWednes/best-flight-game-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**The loop: thread gold rings for time, parachute cargo crates onto glowing
pink drop zones for score, dodge storms and balloons, and land before the
timer runs out.**

A low-poly 3D flight-delivery game. You fly a little courier plane with cargo
slung underneath through **12 hand-tuned routes** — a red-rock canyon, lagoon
islands, snow peaks, desert mesas, a dusk coast, a neon night city, a rain
valley, autumn forest, a volcano with a lava river, arctic dawn, a lightning
storm strait, and a grand-tour finale. Rings and drop zones alternate as
objectives along every route: each ring adds **+4 seconds** and combo score,
each mid-route cargo drop is scored by where the parachuting crate lands, and
the green landing pad waits at the end — reach it before the timer runs out,
with the parcel intact.

## What's in the game

- **12 routes**, each with its own terrain, palette, sky, weather (clear, dusk,
  night, rain, snow, ash, thunderstorm), ring count (10–18), cargo drops
  (2–3), timer and difficulty (1–5 stars) — all readable on the route cards.
  Finishing a route unlocks the next.
- **33 cargo drop zones** across the 12 routes: glowing pink ground targets
  with beacon pillars and parachute-crate icons, interleaved between the
  rings. Press **Space** to release a crate; it free-falls, opens its
  parachute and drifts with the route's crosswind (strongest in storms).
  Landing on the bullseye is a **PERFECT DROP (+400, +6s)**, inside the
  target a **GOOD DROP (+200, +3s)**, otherwise a miss. A white dashed
  marker on the ground shows exactly where a crate dropped right now would
  land — it turns green when you are on target, and the HUD prompt calls
  "DROP NOW!". Flying past a zone marks it missed but the route continues.
- **6 unlockable liveries** (Courier Red → Midnight Gold), earned with total
  stars (up to 36) and visibly recolouring the plane.
- **Ring boosts & combos**: every ring adds time; consecutive rings build a
  combo multiplier with rising chime arpeggios. Missing one breaks the chain.
- **Hazards**: storm cells with turbulence, rain shafts and lightning;
  drifting hot-air balloons; bird flocks; terrain, water and lava collisions
  that damage hull and parcel integrity.
- **Full flight model feel**: bank-to-turn, pitch, boost, dive-boost, stall
  warnings, speed/altitude gauges, compass with objective marker, guide
  reticle, route progress bar with ring and drop-zone markers, hull/parcel
  bars, parcel pips and a clickable DROP button, pause and restart. Opening
  routes have generous timers and gentler collision damage.
- **Scoring & grades**: rings, cargo-drop accuracy, parcel, hull and time
  bonus combine into S/A/B/C grades, 1–3 stars, best time/score/drops per
  route, saved in `localStorage`. The results screen breaks out drops
  hit/total and accuracy.
- **Generated everything**: a hand-written software-3D renderer (projected
  terrain heightfield, painter's algorithm) on Canvas 2D, vector-drawn plane,
  trees, buildings with lit windows, balloons and weather particles; WebAudio
  engine hum, wind, chimes, thuds, thunder and jingles. No libraries, no
  assets, no network — fully offline static files.

## Controls

| Input | Action |
| --- | --- |
| `W`/`S` or `↑`/`↓` | Climb / dive |
| `A`/`D` or `←`/`→` | Bank and turn |
| `Space` / `F` | **Drop cargo** onto the pink target |
| `Shift` | Boost |
| `C` | Dive-boost (trade altitude for speed) |
| Hold mouse | Steer toward the pointer (click the DROP button to drop) |
| `P` / `Esc` | Pause |
| `R` | Restart route |
| `M` | Mute |

## How to play

Open `game/index.html` in a desktop browser (or serve the folder with any
static server). Pick an unlocked route, wait for the countdown, then follow the
guide diamond: gold for the next ring, pink for the next cargo drop zone,
green for the landing pad. Rings are worth time, so a clean line beats raw
speed; over a drop zone, release the crate when the white landing marker
turns green inside the pink target — and mind the crosswind shown in the
prompt. Storms and balloons are solid, and the parcel is fragile. Grades earn
stars, stars unlock liveries, finishes unlock routes — clear the Storm Strait
to open The Grand Tour.

## Tech notes

- Plain scripts under `game/src/` (`data.js`, `audio.js`, `render.js`,
  `ui.js`, `main.js`) — no build step, works from `file://` or any static host.
- Deterministic seeded terrain and route layouts; screenshot scenes are the
  real game rendered via `?shot=1..4` hooks.
- `main.ts` copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` with the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).
