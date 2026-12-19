// missions.js — six sorties over the Ember Coast: Ring Run checkpoint race,
// Rescue Drop supply delivery, Storm Landing crosswind approach, Photo Recon
// low-level landmark photography, Escort formation flying beside a cargo
// plane, and Free Flight. Each owns objectives, scoring, medals, debrief and
// a persistent best score (localStorage) shown on the campaign sortie board.

import { RUNWAY, VILLAGE, TOWN, LIGHTHOUSE, terrainHeight, runwayThreshold } from './world.js';
import { placeAircraft, clamp, wrapAngle } from './flight-model.js';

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
    detail: 'Gear down, flaps set, crab into wind, flare over the numbers. Carb ice lurks at part throttle.',
    wind: { x: 11.5, z: -3.5 }, par: 180,
  },
  {
    id: 'photo', name: 'PHOTO RECON', palette: 'day',
    brief: 'Photograph 4 landmarks low and centred. Press P to shoot.',
    detail: 'Framing scores: centred, 350–900 m out, below 450 m AGL. 10 frames of film.',
    wind: { x: 2.0, z: 1.0 }, par: 300,
  },
  {
    id: 'escort', name: 'ESCORT', palette: 'golden',
    brief: 'Hold formation beside the cargo plane on her coastal circuit.',
    detail: 'Stay in the green slot off her left wing. Separation meter scores every second.',
    wind: { x: 3.0, z: -1.0 }, par: 190,
  },
  {
    id: 'free', name: 'FREE FLIGHT', palette: 'day',
    brief: 'The whole archipelago is yours. No clock, no orders.',
    detail: 'Buzz the lighthouse, climb to Frostspire, land anywhere.',
    wind: { x: 1.5, z: 1.0 }, par: 0,
  },
];

// Photo Recon landmarks: fly low over each, centre it in the viewfinder, P.
export const LANDMARKS = [
  { id: 'lighthouse', name: 'LIGHTHOUSE', x: LIGHTHOUSE.x, z: LIGHTHOUSE.z },
  { id: 'town', name: 'HARBOUR TOWN', x: TOWN.x, z: TOWN.z },
  { id: 'runway', name: 'RUNWAY 36', x: RUNWAY.x, z: RUNWAY.z },
  { id: 'village', name: 'GULLROCK VILLAGE', x: VILLAGE.x, z: VILLAGE.z },
];

// ---- Persistent campaign record (best score + medal per sortie) -----------
const BEST_KEY = 'skywarden-best-v2';
export function loadBestScores() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}
export function saveBestScore(id, total, medal) {
  const best = loadBestScores();
  const prev = best[id];
  const isNewBest = !prev || total > prev.total;
  if (isNewBest) {
    best[id] = { total, medal };
    try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch { /* private mode */ }
  }
  return { isNewBest, best: best[id] };
}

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
    // Photo Recon state
    photos: def.id === 'photo'
      ? LANDMARKS.map((lm) => ({ ...lm, y: Math.max(8, terrainHeight(lm.x, lm.z)) + 26, best: 0 }))
      : [],
    photoIndex: 0, film: 10, lastShot: null,
    // Escort state: cargo plane on a slow coastal circuit
    cargo: def.id === 'escort'
      ? { x: -1900, y: 430, z: -2600, heading: 0.5, speed: 37, bank: 0, leg: 0 }
      : null,
    formationTime: 0, separation: 9999, inSlot: false,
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
  } else if (def.id === 'photo') {
    placeAircraft(plane, -2450, 330, -2150, 0.72, 54, 0.70);
    plane.gearDown = false; plane.flaps = 0;
    m.banner = 'PHOTO RECON — LIGHTHOUSE FIRST, LOW AND CENTRED, P TO SHOOT';
  } else if (def.id === 'escort') {
    placeAircraft(plane, -2050, 445, -2750, 0.5, 52, 0.68);
    plane.gearDown = false; plane.flaps = 0;
    m.banner = 'ESCORT — FORM UP OFF HER LEFT WING, HOLD THE GREEN SLOT';
  } else {
    placeAircraft(plane, -600, 480, -2900, 0.35, 60, 0.76);
    plane.gearDown = false; plane.flaps = 0;
    m.banner = 'FREE FLIGHT — EMBER COAST IS YOURS';
  }
  plane.icingConditions = def.id === 'storm';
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
  if (m.id === 'photo' && m.photoIndex < m.photos.length) {
    const lm = m.photos[m.photoIndex];
    return { x: lm.x, y: lm.y, z: lm.z, label: lm.name };
  }
  if (m.id === 'escort' && m.cargo) {
    const slot = formationSlot(m.cargo);
    return { x: slot.x, y: slot.y, z: slot.z, label: 'FORMATION SLOT' };
  }
  return null;
}

// Ideal escort position: 95 m off the cargo plane's left wing, 25 m back,
// 6 m above — close enough to read her rivets, clear of her wake.
export function formationSlot(cargo) {
  const fx = Math.sin(cargo.heading), fz = Math.cos(cargo.heading);
  const rx = Math.cos(cargo.heading), rz = -Math.sin(cargo.heading);
  return {
    x: cargo.x - rx * 95 - fx * 25,
    y: cargo.y + 6,
    z: cargo.z - rz * 95 - fz * 25,
  };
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
  if (m.id === 'photo') {
    if (m.photoIndex >= m.photos.length) return 'ALL LANDMARKS PHOTOGRAPHED';
    const lm = m.photos[m.photoIndex];
    return `PHOTOGRAPH ${lm.name} ${m.photoIndex + 1}/4 · FILM ${m.film} · P TO SHOOT`;
  }
  if (m.id === 'escort') {
    return m.inSlot
      ? `IN FORMATION — HOLD IT · ${formatTime(m.formationTime)} IN SLOT`
      : `FORM UP — SLOT ${Math.round(m.separation)} m AWAY`;
  }
  return 'EXPLORE THE EMBER COAST';
}

// Live framing quality for the current photo target, 0..1 (HUD viewfinder).
export function photoFraming(game) {
  const m = game.mission;
  if (!m || m.id !== 'photo' || m.photoIndex >= m.photos.length) return null;
  const plane = game.plane;
  const lm = m.photos[m.photoIndex];
  const dx = lm.x - plane.x, dz = lm.z - plane.z;
  const dist = Math.hypot(dx, dz);
  const bearing = Math.atan2(dx, dz);
  const offAxis = Math.abs(wrapAngle(bearing - plane.heading));
  const centre = clamp(1 - offAxis / 0.42, 0, 1);
  const range = dist < 350 ? clamp(dist / 350, 0, 1)
    : dist > 900 ? clamp(1 - (dist - 900) / 1400, 0, 1) : 1;
  const low = plane.agl < 120 ? 0.55 : plane.agl > 450 ? clamp(1 - (plane.agl - 450) / 500, 0, 1) : 1;
  return { quality: centre * range * low, centre, range, low, dist, offAxis };
}

// Shutter: score the frame, keep the best per landmark, advance when a
// usable frame (>= 300) is in the can or the film runs out.
export function takePhoto(game) {
  const m = game.mission;
  if (!m || m.id !== 'photo' || m.finished || m.photoIndex >= m.photos.length) return null;
  if (m.film <= 0) return null;
  m.film--;
  const frame = photoFraming(game);
  const lm = m.photos[m.photoIndex];
  const score = Math.round(frame.quality * 1000);
  const improved = score > lm.best;
  if (improved) {
    m.score += score - lm.best;
    lm.best = score;
  }
  m.lastShot = { landmark: lm.name, score, at: game.t };
  const verdict = score >= 800 ? 'COVER SHOT' : score >= 550 ? 'SHARP FRAME'
    : score >= 300 ? 'USABLE FRAME' : 'BLURRED — GET LOW, CENTRE IT';
  m.banner = `${lm.name} — ${score}/1000 · ${verdict}`;
  m.bannerUntil = game.t + 2.6;
  if (lm.best >= 300) m.photoIndex++;
  if (m.photoIndex >= m.photos.length) {
    finishMission(game, 'Four landmarks in the can. The coast, mapped from 400 feet.');
  } else if (m.film <= 0) {
    finishMission(game, 'Film exhausted. The editor will make do with what you brought home.');
  }
  return m.lastShot;
}

// Per-frame mission logic: rings, crate, photo bookkeeping, escort circuit,
// landing verdicts.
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
  if (m.id === 'escort' && m.cargo) updateEscort(game, dt, events);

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

// Cargo plane flies a rectangular coastal circuit at a stately 72 knots;
// the player scores for every second held inside the formation slot.
const ESCORT_WAYPOINTS = [
  [-900, 440, -800], [1500, 460, 600], [900, 430, 2400],
  [-1600, 470, 1500], [-2100, 445, -1200],
];
function updateEscort(game, dt, events) {
  const m = game.mission;
  const cargo = m.cargo;
  const plane = game.plane;
  const wp = ESCORT_WAYPOINTS[cargo.leg % ESCORT_WAYPOINTS.length];
  const desired = Math.atan2(wp[0] - cargo.x, wp[2] - cargo.z);
  const turn = clamp(wrapAngle(desired - cargo.heading), -0.16 * dt, 0.16 * dt);
  cargo.heading = wrapAngle(cargo.heading + turn);
  cargo.bank += (clamp(turn / Math.max(dt, 0.001) * 2.4, -0.42, 0.42) - cargo.bank) * Math.min(1, dt * 2);
  cargo.y += (wp[1] - cargo.y) * dt * 0.08;
  cargo.x += Math.sin(cargo.heading) * cargo.speed * dt;
  cargo.z += Math.cos(cargo.heading) * cargo.speed * dt;
  if (Math.hypot(wp[0] - cargo.x, wp[2] - cargo.z) < 260) {
    cargo.leg++;
    if (cargo.leg >= ESCORT_WAYPOINTS.length) {
      finishMission(game, `Circuit complete — ${formatTime(m.formationTime)} in formation beside her.`);
      events.push({ type: 'escortDone' });
      return;
    }
    m.banner = `ESCORT — SHE'S TURNING, STAY WITH HER (${cargo.leg}/${ESCORT_WAYPOINTS.length})`;
    m.bannerUntil = game.t + 2.4;
  }
  const slot = formationSlot(cargo);
  m.separation = Math.hypot(plane.x - slot.x, plane.y - slot.y, plane.z - slot.z);
  m.inSlot = m.separation < 130;
  if (m.inSlot) {
    m.formationTime += dt;
    // Closer to the slot centre pays faster: 26 pts/s dead-on, 8 at the edge.
    m.score += dt * (8 + 18 * clamp(1 - m.separation / 130, 0, 1));
  }
  // Wake turbulence if you park right behind her.
  const behind = Math.hypot(plane.x - (cargo.x - Math.sin(cargo.heading) * 70),
    plane.z - (cargo.z - Math.cos(cargo.heading) * 70));
  plane.buffet = behind < 55 && Math.abs(plane.y - cargo.y) < 18
    ? Math.min(1, plane.buffet + dt * 2.5) : plane.buffet;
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
  const total = Math.max(0, Math.round(m.score) + timeBonus + fuelBonus - damagePenalty);
  const medal = medalFor(m.id, total, plane.crashed);
  const { isNewBest, best } = plane.crashed
    ? { isNewBest: false, best: loadBestScores()[m.id] || null }
    : saveBestScore(m.id, total, medal);
  m.debrief = {
    summary, score: Math.round(m.score), timeBonus, fuelBonus, damagePenalty, total,
    time: m.time, medal,
    grade: plane.lastTouchdown ? plane.lastTouchdown.grade : null,
    zones: { ...plane.damageZones },
    oilPressure: Math.round(plane.oilPressure),
    engineTemp: Math.round(plane.engineTemp),
    isNewBest, bestTotal: best ? best.total : total,
    photos: m.id === 'photo' ? m.photos.map((p) => ({ name: p.name, best: p.best })) : null,
    formationTime: m.id === 'escort' ? m.formationTime : null,
  };
  game.mode = 'debrief';
}

function medalFor(id, total, crashed) {
  if (crashed) return '—';
  if (id === 'rings') return total > 5200 ? 'GOLD' : total > 3900 ? 'SILVER' : total > 2400 ? 'BRONZE' : 'FINISHED';
  if (id === 'rescue') return total > 2400 ? 'GOLD' : total > 1600 ? 'SILVER' : total > 800 ? 'BRONZE' : 'FINISHED';
  if (id === 'storm') return total > 1500 ? 'GOLD' : total > 1050 ? 'SILVER' : total > 600 ? 'BRONZE' : 'FINISHED';
  if (id === 'photo') return total > 3400 ? 'GOLD' : total > 2600 ? 'SILVER' : total > 1600 ? 'BRONZE' : 'FINISHED';
  if (id === 'escort') return total > 2600 ? 'GOLD' : total > 1800 ? 'SILVER' : total > 900 ? 'BRONZE' : 'FINISHED';
  return 'FREE';
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
