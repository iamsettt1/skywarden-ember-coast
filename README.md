# skywarden-ember-coast

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/iamsettt1/skywarden-ember-coast/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/iamsettt1/skywarden-ember-coast/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**SKYWARDEN — Ember Coast Rescue**: a complete flight game in plain JavaScript + Canvas 2D, no libraries, no network. Fly a cream-and-ember bush plane over a living archipelago — heightfield islands with snow caps, pine forests, a lit harbour town, a lighthouse with a sweeping beam, and a runway with threshold markings, edge lights and PAPI glidepath lights.

Four sorties, each with its own goal, scoring and medal debrief:

- **Ring Run** — thread 8 glowing checkpoint rings around Ember Island against par, golden hour.
- **Rescue Drop** — carry a supply crate to Gullrock village at dusk and drop it (Space) onto the flare ring; the parachute drifts with the wind, so aim upwind.
- **Storm Landing** — night storm approach in rain and lightning: land on runway 36 in a 22 kt crosswind.
- **Free Flight** — the whole archipelago, no clock.

Real flight discipline: throttle/turn energy management, stall buffet and nose-drop, flaps and gear drag, ground effect, wind gusts, fuel burn, engine temperature, airframe damage, and graded landings (sink rate, bank, centreline → S/A/B/C). Chase camera and a full cockpit view (C) with artificial horizon, airspeed, altimeter, heading compass, vertical speed, fuel/RPM/temperature/damage gauges and warning lamps. HUD with compass ribbon, minimap, objective tracker and warnings; all sound synthesised in code with WebAudio (engine by RPM, slipstream, ring chime, stall beep, touchdown thump).

Controls: arrows/WASD pitch & bank, Shift/Ctrl throttle, Q/E rudder, F flaps, G gear, B brake, Space drop crate, C camera, mouse-hold steering, P pause, M mute, H handbook.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=9j3w1sg2&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
