# TEST_REPORT.md — Merpati Ridge (Island Courier)

Entry for the make.fun best-flight-game bounty
(`best-flight-game-20261126-0057`). Built and tested 27 Nov 2026 in
`~/workspace/best-flight-game-20261126-0057/`. All tests below were run
against the final code in this directory, unless a line says otherwise.

## How it was tested

- **Real browser:** headless Chromium (Playwright, cached headless shell),
  viewport 1280×720, served locally with `node serve.ts`. Every page load
  was watched for console errors, page errors, failed requests, and any
  request outside the local server.
- **Module probes (Node):** the game's own modules (`terrain`, `plane`,
  `missions`, `camera`, `math3d`) imported directly, to check ring
  placement, approach clearances, screen positions, and mission logic
  without a browser in the loop.
- **Handover:** `main.ts` run locally with `MAKEFUN_OUTPUT_DIR`, and the
  written `dossier.json` compared byte-for-byte against a fresh
  `buildDossier` call with the same options.

## Screenshots (real renders, verified visually)

Taken in a real browser from `?shot=…&seed=1` (see `shots.json`).
All four are 1280×720 JPEGs, each under 256 KiB, no console errors and
no external requests on any of them.

| File | Size | Shows |
| --- | --- | --- |
| `1-cover.jpg` | 64,151 B | Chase view on the run-in to ring 1, island + sea, full HUD |
| `2-rings.jpg` | 64,394 B | Chase view through ring 4 over the ridges, ring 5 ahead |
| `3-landing.jpg` | 49,236 B | Short final to Lapangan Karang, gear + flaps down, runway ahead |
| `4-cockpit.jpg` | 59,480 B | Cockpit view, faint prop blur, ring 1 ahead, lit dials |

SHA-256 of the final renders (seed 1, deterministic — re-shoots match):

| File | SHA-256 |
| --- | --- |
| `1-cover.jpg` | `22f37f731bebb9dba206f3a33771c5e385d10f44dbc7df0e273a74bb3b3cc877` |
| `2-rings.jpg` | `343dba2933659c25dfa09e7f40c44c851ba57798b2f04299658d7d8c822fce6c` |
| `3-landing.jpg` | `04765d8d884d6fdbd40869dcc1dad292e1445c90d0e85fd95de79269aac9da18` |
| `4-cockpit.jpg` | `1a70c0ce9894bf8cb7a10a13dcd19020a67f55faf38364f14b9eca914f2efb11` |

## Interactive play-test (browser, scripted keys)

Sequence, all in one session, no console errors, no external requests:

| Step | Input | Observed |
| --- | --- | --- |
| Title | load | `Merpati Ridge. Pick a sortie.` |
| Pick by click | click (640, 353) | Briefing: `Parcel Run. Land at all three airstrips…` |
| Pick by key | `1` | Briefing: `Ring Run. Fly through all 8 rings…` |
| Start flying | `Enter` | `Flying Ring Run. Fly through all 8 rings…` |
| Take-off | hold `Shift` 5 s | Airborne, 169 km/h, heading 160° (runway heading), no dust cloud |
| Fly | `W`+`D` 2.5 s | Climbed to 71 m, turned 160° → 64°, ring 1 in view |
| Camera | `C`, wait 5 s | `COCKPIT VIEW`, forward view from the pilot's seat |
| Pause / resume | `P`, `P` | `Paused.` then `Flying.` |
| Crash | climb, then hold `S` at full throttle | `Sortie over. Score 0.` + `SORTIE OVER` panel, hull empty |

The camera wait is long on purpose: the headless renderer runs far
below 60 fps, so the camera ease needs seconds to converge there. On a
real desktop it converges in well under a second.

## Mission logic (Node simulation with the real modules)

| Mission | Result |
| --- | --- |
| Ring Run | Flown at ring 1: `ringIndex=1`, score 100, passed at t=0.92 s, damage 0 |
| Parcel Run | Gentle final onto Merpati: `EVENT_LANDED` at t=9.88 s, `stripsDone=["merpati"]`, score 500, damage 0 |
| Beacon Dash | Flew at the islet: `beaconReached` at t=8.37 s, score 300, damage 0 |

A straight 400 m run-in to a ring misses it: the wind drifts the
plane ~10–20 m sideways and the pass window is 13.6 m. That is the
wind doing its job, not a bug — a player corrects for it.

## Handover (`main.ts`) and gate limits

Run: `MAKEFUN_OUTPUT_DIR=/tmp/out-final node main.ts` → exit 0.

| Check | Limit | Actual |
| --- | --- | --- |
| `game/` files | ≤ 993 | 14 |
| `game/` bytes | ≤ 48 MiB | 88,458 |
| `/output` entries | ≤ 1000 | 19 |
| `/output` bytes | ≤ 64 MiB | 734,631 |
| `dossier.json` bytes | ≤ 1.5 MiB | 408,912 |
| `dossier.json` vs fresh `buildDossier` | byte-identical | **true** (compared as buffers; the helper returns a `Uint8Array`) |
| Screenshots | 3–4, each ≤ 256 KiB, long side ≤ 1280, short side ≥ 480 | 4, 1280×720 each, 49–64 KiB |
| `LICENSE` first line | `SPDX-License-Identifier: MIT` | verified by reading the file |

`/output` contains `game/` (14 files), `screenshots/` (4 files) and
`dossier.json` (schema `makefun/dossier/v1`, cover image 0).

## Bugs found by testing, and fixed

| # | Symptom | Cause | Fix | Re-test |
| --- | --- | --- | --- | --- |
| 1 | First screenshot run: every frame was blank sky, `pageerror: Cannot read properties of null (reading '1')`, `__shotReady` never set | Terrain colours come back from `shadeHex` as `rgb(…)` strings; the renderer's shade pass fed them back into `shadeHex`, which only understood `#rrggbb`, so it produced `rgb(NaN,NaN,NaN)` and the regex match failed on the first triangle | `shadeHex` now accepts hex and `rgb(…)`; the renderer's colour split has a fallback instead of indexing a possibly-null match | All 4 shots render, `ERRORS: none` |
| 2 | 7 of 8 rings buried in mountains (seed 1: as low as −356 m below the ground) | `makeRingCourse` rolled heights 150–330 m without looking at the terrain | Ring heights are clamped to terrain + 60 m in `createMissionRunner` | All 8 rings 60 m clear of the ground |
| 3 | Landing shot showed no runway; strip projected off-screen | `finalApproach` and `createFlight` used the strip heading as the yaw, but forward is `(sin yaw, −cos yaw)` — the plane faced ~140° off the runway | Yaw is now `π − heading` in both places; the plane takes off and lands along the strip | Probe: strip centre at screen (640, 362); play-test take-off heading 160° = runway heading |
| 4 | Landing approach over Merpati crossed a ridge; the plane spawned inside a hill and was ejected ~150 m up | Terrain rises steeply behind Merpati on both approach ends | The landing shot uses Karang beach strip, whose final comes in over open sea (clearance verified) | Strip corners project to a clear trapezoid; runway reads in the shot |
| 5 | Dark rectangle overlapping the left end of the compass tape in every shot | The tape (420 wide, centred) overlapped the heading box; two translucent panels double-darkened | Tape narrowed to 380 and shifted right, clear of both neighbours | No overlap in any shot |
| 6 | Cockpit shot dominated by a huge dark prop disc | The disc radius is `1.15·focal/depth`; from the pilot's seat the prop is ~2 m away | In cockpit mode the disc is drawn at 0.45× radius and 0.10 alpha, blades at 0.16 | Prop is a faint blur, ring and terrain visible |
| 7 | Pale halo around the FUEL/HULL/THR bars, only in cockpit view | `bar()` called `strokeRect` without setting `lineWidth`; the renderer leaves the prop-blade width (≈7.5) behind, so each bar got a thick white stroke | `bar()` sets `lineWidth = 1` before stroking | Halo gone in the cockpit bars crop |
| 8 | Keys `1`/`2`/`3` did nothing on the title screen (and the "or click a mission" line was a dead promise) | `handleActions` called `takeActions()` first, which clears the pressed set `menuKey()` reads from | `menuKey()` is read before `takeActions()`; mouse presses are now recorded in canvas pixels and the title screen picks the mission row they land on | Click picks Parcel Run; `1` picks Ring Run (play-test) |
| 9 | Take-off stuttered: the plane never cleanly rotated and kicked up a dust storm every frame | Ground contact fired whenever `wheelY <= groundY`, including the exact wheel-height moment of rotation | Contact now needs the plane to be sinking or actually below the ground | Clean take-off, no dust, plane visible (play-test) |
| 10 | After a survivable crash the cockpit view filled with a dark box (the plane's own nose) | The crash left the plane at its impact pitch/roll | A crash levels pitch and roll to 0 | Crash screen renders cleanly, `SORTIE OVER` panel visible |
| 11 | Flying into a mountainside filled the screen with dust | Every touchdown spawned 14 large puffs with no cap | 8 smaller puffs per touchdown, at most 48 alive | One modest puff cluster instead of a sandstorm |
| 12 | **Parcel Run could never complete** — landing on a strip gave no credit, no refuel, and the beacon landing never counted | `EVENT_LANDED` was defined but never set anywhere; the runner only credits `EVENT_LANDED` | `plane.js` now sets `EVENT_LANDED` (with `EVENT_TOUCHDOWN`) when a safe touchdown is on a strip (`stripUnder` helper) | Parcel sim: `EVENT_LANDED` at t=9.88 s, +500, `stripsDone=["merpati"]` |
| 13 | A parked plane drifted with the wind, and a take-off roll covered twice the ground it should | The air move (forward × speed + wind) ran even on the ground, on top of the ground-roll move | The air move is skipped while `onGround` | Take-off still works (play-test); parked plane stays put |

## Not verified

- **Audio:** the engine/wind/beeps are synthesised WebAudio (no audio
  files); it was checked that `audio.js` runs without errors, but nobody
  listened to it with ears.
- **Full interactive mission completions:** the three missions were
  verified by Node simulation with the real modules (above) and by the
  scripted browser play-test for take-off, flight, pause, camera, and
  crash — not by a human flying all 8 rings or all 3 landings end to
  end in the browser.
- **Determinism across machines:** screenshots are deterministic for
  `seed=1` on this machine (re-shoots are byte-identical in size and
  visually identical); no cross-machine check was done.

## Files

- `game/` — the game (14 files, one clear job per file).
- `main.ts` — handover to `/output` (rewritten in the builder's own
  wording; behaviour identical to the kit's starter).
- `serve.ts` — local static server for `game/`.
- `shots.json` — the 4 screenshot scenes.
- `screenshots/` — the 4 renders above.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `README.md`, `LICENSE` (MIT, SPDX first line).
