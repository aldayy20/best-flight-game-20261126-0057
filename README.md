# Merpati Ridge — Island Courier

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/aldayy20/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/aldayy20/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A complete original flight game for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261126-0057). Fly the Merpati-7 courier prop plane around Kepulauan Merpati, a tropical island chain rendered in flat-shaded low-poly 3D by a software renderer written for this game — no engine, no library, no network request.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open http://localhost:8080). Pick a sortie on the title screen, read the briefing, press Enter to take off.

| Control | Action |
| --- | --- |
| W / S or ↑ / ↓ | Pitch nose up / down |
| A / D or ← / → | Bank left / right (bank to turn) |
| Shift / Ctrl (or R / F) | Throttle up / down |
| Mouse wheel | Throttle |
| Mouse drag | Free-look around the aeroplane |
| C | Toggle chase / cockpit camera |
| G | Landing gear up / down |
| X | Flaps up / down |
| P or Esc | Pause |
| M | Mute |

## The three sorties

1. **Ring Run — Teluk Merpati.** Fly through all 8 rings in order before the fuel runs out. Full throttle drinks fuel fast; land on a strip to refuel.
2. **Parcel Run — Tiga Landasan.** Land at three airstrips in order (Merpati, Sawah, Karang) and deliver the parcels. A gentle landing — gear down, slow sink, wings level — or the hull pays for it.
3. **Beacon Dash — Badai Senja.** Reach the beacon islet through storm gusts, then put her down on Karang strip. The wind pushes you sideways the whole way.

## What makes a sortie a decision

- **Fuel** burns with the throttle, so every knot of speed is a choice.
- **Damage** comes from hard landings, gear-up touchdowns and terrain. At 100% the sortie is over.
- **Stall:** below 17 m/s the wing stops flying and the nose drops on its own. Flaps lower the stall speed for landing.
- **Wind** gusts grow with altitude — and on the beacon sortie, with the storm.

## Files

- `game/` — the game: `index.html` plus `src/` (one clear job per file: config, random, math3d, terrain, plane, camera, render, hud, missions, audio, input, shots, main).
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — 4 real renders of the game in a browser (see `shots.json` for the scenes).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## Screenshots

1. `1-cover.jpg` — chase view on the run-in to the first ring.
2. `2-rings.jpg` — chase view through ring 4 over the western ridges, ring 5 ahead.
3. `3-landing.jpg` — short final to Lapangan Karang (beach strip), gear and flaps down.
4. `4-cockpit.jpg` — cockpit view with the lit instrument panel.

## License

MIT — see [LICENSE](LICENSE).
