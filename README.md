# skywarden-ember-coast

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/iamsettt1/skywarden-ember-coast/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/iamsettt1/skywarden-ember-coast/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**SKYWARDEN — Ember Coast Rescue**: a complete flight game in plain JavaScript + Canvas 2D, no libraries, no network. Fly a cream-and-ember bush plane over a living archipelago — heightfield islands with snow caps, pine forests, a lit harbour town, a lighthouse with a sweeping beam, and a runway with threshold markings, edge lights and PAPI glidepath lights.

Six sorties on a campaign sortie board, each with its own goal, scoring, medal debrief and a persistent best score (localStorage):

- **Ring Run** — thread 8 glowing checkpoint rings around Ember Island against par, golden hour.
- **Rescue Drop** — carry a supply crate to Gullrock village at dusk and drop it (Space) onto the flare ring; the parachute drifts with the wind, so aim upwind.
- **Storm Landing** — night storm approach in rain and lightning: land on runway 36 in a 22 kt crosswind, carb ice building at part throttle.
- **Photo Recon** — photograph 4 landmarks (lighthouse, harbour town, runway, Gullrock village) low and centred; press P to shoot, framing scores centring, range and height, 10 frames of film.
- **Escort** — hold formation in the green slot off a slower cargo plane's left wing around her coastal circuit; a separation meter scores every second in slot, and her wake buffets you if you park behind her.
- **Free Flight** — the whole archipelago, no clock.

Real flight discipline: throttle/turn energy management, adverse yaw with a slip ball to centre with rudder, stall buffet and nose-drop, spin entry and recovery (opposite rudder, nose down), flaps and gear drag, ground effect, wind gusts, fuel burn, oil pressure and engine temperature management (sustained full throttle overheats her, thins the oil and cooks the engine), carburettor icing in the storm, zoned damage — wing, engine and gear each fail their own way, with oil-smoke trails, a drooping bent wing and collapsing gear — and graded landings (sink rate, bank, centreline → S/A/B/C) with a debrief card that remembers everything. Chase camera and a full cockpit view (C) with artificial horizon, airspeed, altimeter, heading compass, vertical speed, fuel/RPM/temperature/oil gauges and warning lamps (STALL, GEAR, FLAPS, FUEL, OIL, ICE). HUD with compass ribbon, minimap, objective tracker, oil/temp/zone readouts and warnings; all sound synthesised in code with WebAudio (engine by RPM, slipstream, ring chime, stall beep, touchdown thump).

Controls: arrows/WASD pitch & bank, Shift/Ctrl throttle, Q/E rudder, F flaps, G gear, B brake, Space drop crate, P take photo (Photo Recon) / pause, O pause, C camera, mouse-hold steering, M mute, H handbook, 1–6 launch sortie.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=9j3w1sg2&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
