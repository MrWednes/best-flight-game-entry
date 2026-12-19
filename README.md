# Sky Courier — 12 Routes, Ring Boosts, Storms & Unlockable Liveries

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/MrWednes/best-flight-game-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/MrWednes/best-flight-game-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A low-poly 3D flight-delivery game. You fly a little courier plane with a parcel
slung underneath through **12 hand-tuned routes** — a red-rock canyon, lagoon
islands, snow peaks, desert mesas, a dusk coast, a neon night city, a rain
valley, autumn forest, a volcano with a lava river, arctic dawn, a lightning
storm strait, and a grand-tour finale. Thread the gold rings for **+4 seconds**
and combo score, dodge storm cells, hot-air balloons and bird flocks, and reach
the green landing pad before the timer runs out — with the parcel intact.

## What's in the game

- **12 routes**, each with its own terrain, palette, sky, weather (clear, dusk,
  night, rain, snow, ash, thunderstorm), ring count (10–18), timer and
  difficulty (1–5 stars). Finishing a route unlocks the next.
- **6 unlockable liveries** (Courier Red → Midnight Gold), earned with total
  stars (up to 36) and visibly recolouring the plane.
- **Ring boosts & combos**: every ring adds time; consecutive rings build a
  combo multiplier with rising chime arpeggios. Missing one breaks the chain.
- **Hazards**: storm cells with turbulence, rain shafts and lightning;
  drifting hot-air balloons; bird flocks; terrain, water and lava collisions
  that damage hull and parcel integrity.
- **Full flight model feel**: bank-to-turn, pitch, boost, dive-boost, stall
  warnings, speed/altitude gauges, compass with objective marker, guide
  reticle, route progress bar, hull/parcel bars, pause and restart.
- **Scoring & grades**: rings, parcel, hull and time bonus combine into
  S/A/B/C grades, 1–3 stars, best time/score per route, saved in
  `localStorage`.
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
| `Shift` | Boost |
| `Space` | Dive-boost (trade altitude for speed) |
| Hold mouse | Steer toward the pointer |
| `P` / `Esc` | Pause |
| `R` | Restart route |
| `M` | Mute |

## How to play

Open `game/index.html` in a desktop browser (or serve the folder with any
static server). Pick an unlocked route, wait for the countdown, then follow the
gold guide diamond through each ring to the green landing pad. Rings are worth
time, so a clean line beats raw speed; storms and balloons are solid, and the
parcel is fragile. Grades earn stars, stars unlock liveries, finishes unlock
routes — clear the Storm Strait to open The Grand Tour.

## Tech notes

- Plain scripts under `game/src/` (`data.js`, `audio.js`, `render.js`,
  `ui.js`, `main.js`) — no build step, works from `file://` or any static host.
- Deterministic seeded terrain and route layouts; screenshot scenes are the
  real game rendered via `?shot=1..4` hooks.
- `main.ts` copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` with the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).
