// missions.js — four sorties over the Ember Coast: Ring Run checkpoint race,
// Rescue Drop supply crate delivery, Storm Landing crosswind approach, and
// Free Flight. Each mission owns its objectives, scoring, medals and debrief.

import { RUNWAY, VILLAGE, terrainHeight, runwayThreshold } from './world.js';
import { placeAircraft } from './flight-model.js';

export const MISSIONS = [
  {
    id: 'rings', name: 'RING RUN', palette: 'golden',
    brief: 'Thread 8 glowing rings around Ember Island against par.',
    detail: 'Throttle and turn discipline: bank early, keep speed in the green.',
    wind: { x: 2.5, z: -1.5 }, par: 150,
  },
  {
    id: 'rescue', name: 'RESCUE DROP', palette: 'dusk',
    brief: 'Carry a supply crate to Gullrock village. Space to drop.',
    detail: 'Wind pushes the parachute — aim upwind of the flare ring.',
    wind: { x: -6.5, z: 2.0 }, par: 240,
  },
  {
    id: 'storm', name: 'STORM LANDING', palette: 'storm',
    brief: 'Night storm approach. Land on runway 36 in a crosswind.',
    detail: 'Gear down, flaps set, crab into wind, flare over the numbers.',
    wind: { x: 11.5, z: -3.5 }, par: 180,
  },
  {
    id: 'free', name: 'FREE FLIGHT', palette: 'day',
    brief: 'The whole archipelago is yours. No clock, no orders.',
    detail: 'Buzz the lighthouse, climb to Frostspire, land anywhere.',
    wind: { x: 1.5, z: 1.0 }, par: 0,
  },
];

// Ring course: a flowing loop over coast, town, peak shoulder and harbour.
export function ringCourse() {
  const pts = [
    [350, 210, -2400], [1250, 300, -1500], [1750, 380, -250],
    [950, 470, 950], [-250, 560, 1550], [-1500, 430, 750],
    [-1850, 320, -650], [-750, 260, -1750],
  ];
  return pts.map(([x, y, z], i) => {
    const next = pts[(i + 1) % pts.length];
    return {
      x, y, z, radius: 74,
      heading: Math.atan2(next[0] - x, next[2] - z),
      passed: false,
    };
  });
}

export function startMission(game, missionId) {
  const def = MISSIONS.find((m) => m.id === missionId) || MISSIONS[0];
  const plane = game.plane;
  const m = {
    def, id: def.id, time: 0, score: 0, finished: false,
    rings: def.id === 'rings' ? ringCourse() : [],
    ringIndex: 0, combo: 0,
    crate: def.id === 'rescue' ? { state: 'aboard', x: 0, y: 0, z: 0, vy: 0, vx: 0, vz: 0 } : null,
    dropDistance: null, banner: '', bannerUntil: 0,
    debrief: null, landed: false,
  };
  game.mission = m;
  game.paletteName = def.palette;

  if (def.id === 'rings') {
    placeAircraft(plane, 350, 205, -3350, 0.06, 56, 0.72);
    plane.gearDown = false; plane.flaps = 0;
    m.banner = 'RING RUN — FOLLOW THE GOLD RING';
  } else if (def.id === 'rescue') {
    placeAircraft(plane, 1500, 520, 300, 0.95, 58, 0.74);
    plane.gearDown = false; plane.flaps = 0;
    m.banner = 'RESCUE DROP — GULLROCK VILLAGE AHEAD';
  } else if (def.id === 'storm') {
    const th = runwayThreshold();
    placeAircraft(plane, th.x - 260, RUNWAY.elevation + 330, th.z - 3300, 0.10, 44, 0.46);
    plane.gearDown = true; plane.flaps = 1;
    m.banner = 'STORM LANDING — RUNWAY 36, CROSSWIND 22 KT';
  } else {
    placeAircraft(plane, -600, 480, -2900, 0.35, 60, 0.76);
    plane.gearDown = false; plane.flaps = 0;
    m.banner = 'FREE FLIGHT — EMBER COAST IS YOURS';
  }
  m.bannerUntil = game.t + 4.2;
  return m;
}

export function missionTarget(game) {
  const m = game.mission;
  if (!m) return null;
  if (m.id === 'rings' && m.ringIndex < m.rings.length) {
    const r = m.rings[m.ringIndex];
    return { x: r.x, y: r.y, z: r.z, label: `RING ${m.ringIndex + 1}/${m.rings.length}` };
  }
  if (m.id === 'rescue') {
    return { x: VILLAGE.x, y: terrainHeight(VILLAGE.x, VILLAGE.z), z: VILLAGE.z, label: 'VILLAGE DROP ZONE' };
  }
  if (m.id === 'storm') {
    const th = runwayThreshold();
    return { x: th.x, y: th.y, z: th.z, label: 'RUNWAY 36' };
  }
  return null;
}

export function objectiveLine(game) {
  const m = game.mission;
  if (!m) return '';
  if (m.objectiveOverride) return m.objectiveOverride;
  if (m.id === 'rings') return `RING ${Math.min(m.ringIndex + 1, m.rings.length)}/${m.rings.length} · PAR ${formatTime(m.def.par)}`;
  if (m.id === 'rescue') {
    if (m.crate.state === 'aboard') return 'DROP THE SUPPLIES — SPACE OVER THE FLARE RING';
    if (m.crate.state === 'falling') return 'CRATE AWAY — WATCH THE DRIFT';
    return `DELIVERED ${Math.round(m.dropDistance)} m FROM THE RING`;
  }
  if (m.id === 'storm') return 'LAND ON RUNWAY 36 — MIND THE CROSSWIND';
  return 'EXPLORE THE EMBER COAST';
}

// Per-frame mission logic: ring threading, crate ballistics, landing verdicts.
export function updateMission(game, dt, events) {
  const m = game.mission;
  const plane = game.plane;
  if (!m || m.finished) return;
  m.time += dt;

  if (m.id === 'rings' && m.ringIndex < m.rings.length) {
    const ring = m.rings[m.ringIndex];
    const d = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
    if (d < ring.radius) {
      ring.passed = true;
      m.ringIndex++;
      m.combo++;
      const centred = Math.max(0, 1 - d / ring.radius);
      m.score += 400 + Math.round(centred * 350) + m.combo * 25;
      events.push({ type: 'ring', combo: m.combo, centred });
      m.banner = m.ringIndex >= m.rings.length ? 'COURSE COMPLETE' :
        `RING ${m.ringIndex}/${m.rings.length} — +${400 + Math.round(centred * 350)}`;
      m.bannerUntil = game.t + 2.2;
      if (m.ringIndex >= m.rings.length) finishMission(game, 'All eight rings threaded.');
    }
  }

  if (m.id === 'rescue' && m.crate) updateCrate(game, dt, events);

  if (plane.crashed) {
    finishMission(game, 'The aircraft is down. The coast keeps its secrets.');
    events.push({ type: 'crash' });
  } else if (m.id === 'storm' && plane.lastTouchdown && plane.onGround && plane.speed < 9) {
    const td = plane.lastTouchdown;
    m.score += td.onRunway ? td.score * 14 : td.score * 4;
    finishMission(game, td.onRunway ?
      `Touchdown grade ${td.grade} on runway 36.` : 'Down safely, but off the runway.');
  } else if (m.id === 'rescue' && m.crate && m.crate.state === 'landed' && !m.finished) {
    const d = m.dropDistance;
    m.score += Math.max(0, Math.round(2400 - d * 7));
    finishMission(game, d < 60 ? 'Supplies in the village square. Superb drop.' :
      d < 180 ? 'Supplies recovered by the village.' : 'A long walk for the villagers.');
  }
}

function updateCrate(game, dt, events) {
  const m = game.mission;
  const crate = m.crate;
  const plane = game.plane;
  if (crate.state === 'aboard') {
    crate.x = plane.x; crate.y = plane.y - 3; crate.z = plane.z;
    return;
  }
  if (crate.state !== 'falling') return;
  crate.vy = Math.max(crate.vy - 9.81 * dt * 0.55, -7.2);       // parachute descent
  crate.vx += (plane.windX * 0.92 - crate.vx) * dt * 0.8;       // drifts with wind
  crate.vz += (plane.windZ * 0.92 - crate.vz) * dt * 0.8;
  crate.x += crate.vx * dt;
  crate.z += crate.vz * dt;
  crate.y += crate.vy * dt;
  const ground = Math.max(0, terrainHeight(crate.x, crate.z));
  if (crate.y <= ground + 1.5) {
    crate.y = ground + 1.5;
    crate.state = 'landed';
    m.dropDistance = Math.hypot(crate.x - VILLAGE.x, crate.z - VILLAGE.z);
    events.push({ type: 'crateLanded', distance: m.dropDistance });
  }
}

export function dropCrate(game) {
  const m = game.mission;
  if (!m || m.id !== 'rescue' || !m.crate || m.crate.state !== 'aboard') return false;
  const plane = game.plane;
  m.crate.state = 'falling';
  m.crate.vx = Math.sin(plane.heading) * plane.speed * 0.82;
  m.crate.vz = Math.cos(plane.heading) * plane.speed * 0.82;
  m.crate.vy = plane.vy * 0.4;
  m.banner = 'CRATE AWAY';
  m.bannerUntil = game.t + 2;
  return true;
}

export function finishMission(game, summary) {
  const m = game.mission;
  if (m.finished) return;
  m.finished = true;
  const plane = game.plane;
  const timeBonus = m.def.par > 0 ? Math.max(0, Math.round((m.def.par - m.time) * 9)) : 0;
  const fuelBonus = Math.round(plane.fuel * 4);
  const damagePenalty = Math.round(plane.damage * 6);
  const total = Math.max(0, m.score + timeBonus + fuelBonus - damagePenalty);
  m.debrief = {
    summary, score: m.score, timeBonus, fuelBonus, damagePenalty, total,
    time: m.time, medal: medalFor(m.id, total, plane.crashed),
    grade: plane.lastTouchdown ? plane.lastTouchdown.grade : null,
  };
  game.mode = 'debrief';
}

function medalFor(id, total, crashed) {
  if (crashed) return '—';
  if (id === 'rings') return total > 5200 ? 'GOLD' : total > 3900 ? 'SILVER' : total > 2400 ? 'BRONZE' : 'FINISHED';
  if (id === 'rescue') return total > 2400 ? 'GOLD' : total > 1600 ? 'SILVER' : total > 800 ? 'BRONZE' : 'FINISHED';
  if (id === 'storm') return total > 1500 ? 'GOLD' : total > 1050 ? 'SILVER' : total > 600 ? 'BRONZE' : 'FINISHED';
  return 'FREE';
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
