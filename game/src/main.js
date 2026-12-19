// main.js — SKYWARDEN boot and game loop: wires input, flight model,
// missions, renderer, aircraft, cockpit, HUD and audio together; owns the
// menu/fly/pause/debrief state machine and the deterministic ?shot= scenes.

import { PALETTES, RUNWAY, VILLAGE, runwayThreshold } from './world.js';
import { createAircraft, stepFlightModel, placeAircraft } from './flight-model.js';
import { createInput, readControls, wasPressed, endInputFrame } from './input.js';
import {
  createAudio, startAudio, updateAudio, setMuted, playRingChime, playWarningBeep,
  playClick, playDropWhistle, playThump, playFanfare, playCrash,
} from './audio.js';
import { MISSIONS, startMission, updateMission, dropCrate } from './missions.js';
import {
  createRenderer, updateCamera, renderWorld, projectPoint,
  spawnParticle, updateParticles,
} from './renderer.js';
import { drawChaseAircraft } from './aircraft.js';
import { drawCockpit } from './cockpit.js';
import {
  drawHud, drawStartMenu, drawHelpOverlay, drawDebrief, drawPaused,
} from './hud.js';

const canvas = document.getElementById('sky');
const statusLine = document.getElementById('status');
const params = new URLSearchParams(location.search);

const game = {
  canvas,
  ctx: canvas.getContext('2d'),
  W: 1280, H: 720,
  t: 0,
  mode: 'menu',                 // menu | fly | debrief
  paused: false,
  help: false,
  frozen: false,                // deterministic screenshot scenes
  view: 'chase',                // chase | cockpit
  plane: createAircraft(),
  cam: { x: 0, y: 300, z: -3000, heading: 0, pitch: 0, roll: 0 },
  proj: null,
  mission: null,
  paletteName: 'golden',
  palette: PALETTES.golden,
  input: createInput(canvas),
  audio: createAudio(),
  renderer: createRenderer(),
  menuCards: [],
  lastTouchdownSeen: null,
  stallBeepAt: 0,
  particleAccumulator: 0,
};
game.project = (x, y, z) => projectPoint(game, x, y, z);

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  game.W = Math.round(window.innerWidth * dpr);
  game.H = Math.round(window.innerHeight * dpr);
  canvas.width = game.W;
  canvas.height = game.H;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ---- deterministic screenshot / demo scenes (?shot=1..4) -------------------
function setupShotScene(shot) {
  game.frozen = true;
  game.mode = 'fly';
  const plane = game.plane;
  if (shot === '1') {
    // Cover: golden-hour chase view banking toward the first gold ring, with
    // runway, town and coast below and the sun low ahead-left.
    game.t = 12.4;
    startMission(game, 'rings');
    game.mission.time = 9;
    game.mission.score = 0;
    game.mission.banner = 'RING RUN — THREAD THE GOLD RING';
    game.mission.bannerUntil = game.t + 999;
    placeAircraft(plane, 105, 348, -2930, 0.30, 57, 0.74);
    plane.bank = -0.30; plane.pitch = 0.035; plane.gearDown = false;
    plane.fuel = 82; plane.rpm = 2380; plane.agl = 330;
    plane.windX = 2.5; plane.windZ = -1.5;
    game.aircraftOffsetX = -78;
    game.view = 'chase';
  } else if (shot === '2') {
    game.t = 21.7;
    startMission(game, 'storm');
    game.paletteName = 'dusk';
    const th = runwayThreshold();
    placeAircraft(plane, th.x + 4, RUNWAY.elevation + 66, th.z - 980, 0.012, 38, 0.42);
    plane.pitch = -0.045; plane.bank = 0.02; plane.gearDown = true; plane.flaps = 2;
    plane.fuel = 63; plane.rpm = 1690; plane.agl = 66; plane.vy = -2.1;
    plane.windX = 11.5; plane.windZ = -3.5;
    game.mission.time = 97;
    game.mission.def = { ...game.mission.def, name: 'DUSK APPROACH' };
    game.mission.objectiveOverride = 'LAND ON RUNWAY 36 — GEAR DOWN, FLAPS SET';
    game.mission.banner = 'FINAL APPROACH — PAPI TWO WHITE, TWO RED';
    game.mission.bannerUntil = game.t + 999;
    game.view = 'cockpit';
  } else if (shot === '3') {
    game.t = 33.2;
    startMission(game, 'rescue');
    placeAircraft(plane, 3650, 472, 1750, 0.698, 52, 0.70);
    plane.bank = 0.30; plane.pitch = -0.02; plane.gearDown = false;
    plane.fuel = 71; plane.rpm = 2260; plane.agl = 410;
    plane.windX = -6.5; plane.windZ = 2.0;
    const crate = game.mission.crate;
    crate.state = 'falling';
    crate.x = 3863; crate.y = 398; crate.z = 1912;
    crate.vx = -5.8; crate.vz = 1.8; crate.vy = -7.2;
    game.mission.time = 96;
    game.mission.banner = 'CRATE AWAY — WATCH THE DRIFT';
    game.mission.bannerUntil = game.t + 999;
    game.view = 'chase';
    void VILLAGE;
  } else if (shot === '4') {
    game.t = 14.65;             // lightning phase: a soft flash over the field
    startMission(game, 'storm');
    const th = runwayThreshold();
    placeAircraft(plane, th.x - 235, RUNWAY.elevation + 152, th.z - 960, 0.13, 41, 0.50);
    plane.pitch = -0.05; plane.bank = -0.22; plane.gearDown = true; plane.flaps = 2;
    game.aircraftOffsetX = -118;
    plane.fuel = 41; plane.damage = 12; plane.rpm = 1880; plane.agl = 138; plane.vy = -2.6;
    plane.windX = 11.5; plane.windZ = -3.5;
    game.mission.time = 88;
    game.mission.banner = 'STORM LANDING — CROSSWIND 22 KT';
    game.mission.bannerUntil = game.t + 999;
    game.view = 'chase';
  }
  game.palette = PALETTES[game.paletteName];
  updateCamera(game, 0, true);
}

function setupMenuScene() {
  game.mode = 'menu';
  game.mission = null;
  game.paletteName = 'golden';
  game.palette = PALETTES.golden;
  game.view = 'chase';
  game.paused = false;
}

// Menu backdrop: the aircraft circles Ember Island on autopilot.
function updateMenuAutopilot() {
  const plane = game.plane;
  const a = game.t * 0.045 + 2.4;
  const radius = 2450;
  plane.x = Math.cos(a) * radius;
  plane.z = -150 + Math.sin(a) * radius;
  plane.y = 505 + Math.sin(game.t * 0.16) * 36;
  plane.heading = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI;
  plane.heading = Math.atan2(Math.cos(a + Math.PI / 2), Math.sin(a + Math.PI / 2));
  plane.bank = 0.36;
  plane.pitch = 0.03;
  plane.speed = 58;
  plane.throttle = 0.74;
  plane.rpm = 2380;
  plane.gearDown = false;
  plane.flaps = 0;
  plane.agl = 430;
  plane.fuel = 86;
  plane.damage = 0;
  updateCamera(game, 0, true);
}

function beginMission(missionId) {
  startAudio(game.audio);
  playClick(game.audio);
  game.mode = 'fly';
  game.paused = false;
  game.help = false;
  game.view = 'chase';
  game.aircraftOffsetX = 0;
  game.lastTouchdownSeen = null;
  startMission(game, missionId);
  game.palette = PALETTES[game.paletteName];
  updateCamera(game, 0, true);
  statusLine.textContent = `${game.mission.def.name} started. ${game.mission.def.brief}`;
}

function handleKeys() {
  const input = game.input;
  if (wasPressed(input, 'm')) setMuted(game.audio, !game.audio.muted);
  if (wasPressed(input, 'h')) game.help = !game.help;

  if (game.mode === 'menu') {
    MISSIONS.forEach((mission, i) => {
      if (wasPressed(input, String(i + 1))) beginMission(mission.id);
    });
    if (input.clickX >= 0) {
      const card = game.menuCards.find((c) =>
        input.clickX >= c.x && input.clickX <= c.x + c.w &&
        input.clickY >= c.y && input.clickY <= c.y + c.h);
      if (card) beginMission(card.id);
    }
    return;
  }

  if (wasPressed(input, 'escape')) { setupMenuScene(); return; }
  if (wasPressed(input, 'p')) game.paused = !game.paused;
  if (game.mode === 'debrief') {
    if (wasPressed(input, 'enter') || wasPressed(input, 'r')) beginMission(game.mission.id);
    return;
  }
  if (game.paused || game.help) return;

  const plane = game.plane;
  if (wasPressed(input, 'c')) {
    game.view = game.view === 'chase' ? 'cockpit' : 'chase';
    playClick(game.audio);
  }
  if (wasPressed(input, 'f')) {
    plane.flaps = (plane.flaps + 1) % 3;
    playClick(game.audio);
  }
  if (wasPressed(input, 'g') && plane.agl > 6) {
    plane.gearDown = !plane.gearDown;
    playClick(game.audio);
  }
  if (wasPressed(input, ' ') && dropCrate(game)) playDropWhistle(game.audio);
  if (wasPressed(input, 'r')) beginMission(game.mission.id);
}

function spawnFlightParticles(dt) {
  const plane = game.plane;
  game.particleAccumulator += dt;
  const interval = 0.028;
  while (game.particleAccumulator > interval) {
    game.particleAccumulator -= interval;
    const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
    const rx = Math.cos(plane.heading), rz = -Math.sin(plane.heading);
    if (plane.throttle > 0.3 && !plane.onGround) {
      spawnParticle(game, {
        x: plane.x - fx * 4 + rx * 1.2, y: plane.y - 0.6, z: plane.z - fz * 4 + rz * 1.2,
        vx: -fx * 9, vy: -0.6, vz: -fz * 9,
        maxLife: 0.85, size: 0.55, grow: 2.6, color: '235,238,242', alpha: 0.20,
      });
    }
    if (Math.abs(plane.bank) > 0.45 && plane.speed > 40) {
      for (const side of [-1, 1]) {
        spawnParticle(game, {
          x: plane.x + rx * side * 11.5, y: plane.y + 1.1, z: plane.z + rz * side * 11.5,
          vx: -fx * 4, vy: -1.4, vz: -fz * 4,
          maxLife: 1.5, size: 0.5, grow: 1.7, color: '255,255,255', alpha: 0.34,
        });
      }
    }
    if (plane.onGround && plane.speed > 16) {
      spawnParticle(game, {
        x: plane.x - fx * 3, y: plane.y - 1.8, z: plane.z - fz * 3,
        vx: -fx * 5, vy: 1.6, vz: -fz * 5,
        maxLife: 1.1, size: 0.9, grow: 2.2, color: '198,178,142', alpha: 0.36,
      });
    }
  }
}

function handleMissionEvents(events) {
  for (const event of events) {
    if (event.type === 'ring') playRingChime(game.audio, event.combo);
    if (event.type === 'crateLanded') {
      playThump(game.audio, false);
      if (event.distance < 180) playFanfare(game.audio);
    }
    if (event.type === 'crash') playCrash(game.audio);
  }
}

function checkTouchdown() {
  const plane = game.plane;
  const td = plane.lastTouchdown;
  if (!td || td === game.lastTouchdownSeen) return;
  game.lastTouchdownSeen = td;
  playThump(game.audio, td.sinkRate > 3.4);
  if (game.mission && !game.mission.finished) {
    game.mission.banner = td.crashed ? 'HEAVY IMPACT'
      : `TOUCHDOWN GRADE ${td.grade} — ${td.score} PTS`;
    game.mission.bannerUntil = game.t + 3.2;
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    spawnParticle(game, {
      x: plane.x + Math.cos(a) * 3, y: plane.y - 1.6, z: plane.z + Math.sin(a) * 3,
      vx: Math.cos(a) * 7, vy: 2.2, vz: Math.sin(a) * 7,
      maxLife: 1.2, size: 0.8, grow: 2.4, color: '205,188,150', alpha: 0.42,
    });
  }
}

function stepGame(dt) {
  const plane = game.plane;
  if (game.mode === 'menu') {
    updateMenuAutopilot();
    return;
  }
  const flying = game.mode === 'fly' && !game.paused && !game.help;
  if (flying) {
    const ctl = readControls(game.input);
    game.input.mouseSteer = true;
    stepFlightModel(plane, ctl, game.mission.def.wind, dt, game.t);
    const events = [];
    updateMission(game, dt, events);
    handleMissionEvents(events);
    checkTouchdown();
    spawnFlightParticles(dt);
    if (plane.stalled && game.t > game.stallBeepAt) {
      playWarningBeep(game.audio);
      game.stallBeepAt = game.t + 0.42;
    }
  } else if (game.mode === 'debrief' && !plane.crashed && plane.speed > 0.5) {
    plane.throttle = Math.max(0, plane.throttle - dt * 0.8);
    stepFlightModel(plane,
      { pitch: 0, roll: 0, rudder: 0, throttle: -1, brake: true },
      game.mission.def.wind, dt, game.t);
  }
  updateParticles(game, dt);
  updateCamera(game, dt, false);
  updateAudio(game.audio, plane, game.mode === 'fly');
}

function renderGame() {
  game.palette = PALETTES[game.paletteName];
  renderWorld(game);
  if (game.view === 'cockpit' && game.mode !== 'menu') drawCockpit(game);
  else drawChaseAircraft(game);
  if (game.mode === 'menu') {
    drawStartMenu(game);
  } else {
    drawHud(game);
    if (game.mode === 'debrief') drawDebrief(game);
    if (game.paused) drawPaused(game);
  }
  if (game.help) drawHelpOverlay(game);
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (game.frozen) {
    // Deterministic demo scene: the same composed frame every tick (fixed
    // clock, no physics), so screenshots are reproducible.
    renderGame();
    requestAnimationFrame(frame);
    return;
  }
  game.t += dt;
  handleKeys();
  stepGame(dt);
  renderGame();
  endInputFrame(game.input);
  requestAnimationFrame(frame);
}

window.addEventListener('pointerdown', () => startAudio(game.audio), { once: true });
window.addEventListener('keydown', () => startAudio(game.audio), { once: true });

const shot = params.get('shot');
if (shot && ['1', '2', '3', '4'].includes(shot)) {
  setupShotScene(shot);
  renderGame();               // paint the composed frame immediately
} else {
  setupMenuScene();
}
requestAnimationFrame(frame);
