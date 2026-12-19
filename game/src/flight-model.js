// flight-model.js — arcade-but-honest flight physics: throttle/turn discipline,
// adverse yaw and spin entry/recovery, stall buffet, flaps and gear drag,
// ground effect, wind gusts, fuel burn, oil pressure + engine temperature
// management, carburettor icing, zoned damage (wing / engine / gear) and
// graded landings.

import { terrainHeight, groundHeight, isOnRunway, RUNWAY } from './world.js';

export const STALL_SPEED = 23;       // m/s, clean wing
export const MAX_SPEED = 96;

export function createAircraft() {
  return {
    x: RUNWAY.x, y: RUNWAY.elevation + 2.2, z: RUNWAY.z - 380,
    heading: 0, pitch: 0, bank: 0, speed: 0, throttle: 0,
    vy: 0, fuel: 100, damage: 0, rpm: 0, engineTemp: 40,
    // Engine management: oil pressure (psi) and oil temperature follow
    // throttle, cooling airflow and engine-zone damage.
    oilPressure: 68, oilTemp: 78, overheatTime: 0,
    // Zoned damage, each 0..100. `damage` is the weighted total.
    damageZones: { wing: 0, engine: 0, gear: 0 },
    carbIce: 0, icingConditions: false,   // set by storm missions
    yawSlip: 0,                            // adverse-yaw slip, -1..1
    spin: 0,                               // signed spin rate, 0 = not spinning
    gearDown: true, flaps: 0, braking: false, onGround: true,
    stalled: false, buffet: 0, agl: 0, groundSpeed: 0,
    windX: 0, windZ: 0, lastTouchdown: null, crashed: false,
  };
}

export function placeAircraft(plane, x, y, z, heading, speed, throttle) {
  Object.assign(plane, {
    x, y, z, heading, speed, throttle,
    pitch: 0, bank: 0, vy: 0, onGround: false, crashed: false,
    fuel: 100, damage: 0, lastTouchdown: null,
    oilPressure: 68, oilTemp: 82, engineTemp: 74, overheatTime: 0,
    carbIce: 0, yawSlip: 0, spin: 0, stalled: false, buffet: 0,
  });
  plane.damageZones = { wing: 0, engine: 0, gear: 0 };
}

export function syncDamage(plane) {
  const z = plane.damageZones;
  plane.damage = Math.min(100, Math.round(z.wing * 0.38 + z.engine * 0.38 + z.gear * 0.24));
  return plane.damage;
}

export function stallSpeedFor(plane) {
  return STALL_SPEED - plane.flaps * 4.5 + plane.damageZones.wing * 0.055;
}

// One physics step. `ctl` carries pilot inputs in [-1, 1] plus toggles.
export function stepFlightModel(plane, ctl, wind, dt, time) {
  const gust = 1 + 0.35 * Math.sin(time * 0.9) * Math.sin(time * 0.37 + 2.1);
  plane.windX = wind.x * gust;
  plane.windZ = wind.z * gust;
  const zones = plane.damageZones;

  // --- Engine: throttle, temperature, oil, carb ice -------------------------
  plane.throttle = clamp(plane.throttle + ctl.throttle * 0.55 * dt, 0, 1);
  // Carb ice builds in storm moisture at part throttle (cold carb throat);
  // full throttle or a climb at high power melts it off. Ice strangles RPM.
  if (plane.icingConditions && !plane.onGround) {
    if (plane.throttle > 0.12 && plane.throttle < 0.78) {
      plane.carbIce = clamp(plane.carbIce + dt * 0.018, 0, 1);
    } else if (plane.throttle >= 0.85) {
      plane.carbIce = clamp(plane.carbIce - dt * 0.10, 0, 1);
    }
  } else {
    plane.carbIce = clamp(plane.carbIce - dt * 0.05, 0, 1);
  }
  const iceLoss = plane.carbIce * 0.45;
  const engineHealth = 1 - zones.engine / 130;              // damaged engine sags
  const rpmTarget = (plane.throttle * 2550 + 620) * (1 - iceLoss) * engineHealth;
  plane.rpm += (rpmTarget - plane.rpm) * Math.min(1, dt * 2.4);

  // Temperature: full throttle sustained — especially slow, where cooling
  // airflow is poor — drives the head temperature into the red. Ease off or
  // push the nose down for speed and she cools. Time in the red cooks the
  // engine zone and thins the oil.
  const cooling = clamp(plane.speed / 60, 0.38, 1.2);
  const tempTarget = Math.min(150,
    38 + (plane.throttle * plane.throttle * 92) / cooling + zones.engine * 0.22);
  plane.engineTemp += (tempTarget - plane.engineTemp) * dt * 0.045;
  plane.oilTemp += ((plane.engineTemp * 0.92 + 8) - plane.oilTemp) * dt * 0.03;
  if (plane.engineTemp > 112) {
    plane.overheatTime += dt;
    zones.engine = clamp(zones.engine + dt * (plane.engineTemp - 112) * 0.045, 0, 100);
    syncDamage(plane);
  } else {
    plane.overheatTime = Math.max(0, plane.overheatTime - dt * 0.5);
  }
  // Oil pressure: rises with RPM, falls as oil thins with heat and as the
  // engine zone takes damage. Below ~28 psi the bearings are starving.
  const oilTarget = clamp(
    18 + (plane.rpm / 3170) * 58 - Math.max(0, plane.oilTemp - 100) * 0.9
      - zones.engine * 0.42,
    4, 82);
  plane.oilPressure += (oilTarget - plane.oilPressure) * Math.min(1, dt * 1.6);
  if (plane.oilPressure < 26 && plane.throttle > 0.5 && !plane.onGround) {
    zones.engine = clamp(zones.engine + dt * 0.55, 0, 100);   // starved bearings
    syncDamage(plane);
  }
  if (plane.fuel > 0) plane.fuel = Math.max(0, plane.fuel - dt * (0.05 + plane.throttle * plane.throttle * 0.42));
  const hotDerate = plane.engineTemp > 118 ? 0.72 : 1;
  const thrust = plane.fuel > 0
    ? plane.throttle * (1 - iceLoss * 0.8) * engineHealth * hotDerate : 0;

  // --- Attitude: pitch/roll authority, adverse yaw, wing-damage trim --------
  const authority = clamp(plane.speed / 34, 0.25, 1);
  plane.pitch = clamp(plane.pitch + ctl.pitch * 0.85 * authority * dt, -0.68, 0.58);
  if (ctl.pitch === 0) plane.pitch += (trimPitch(plane) - plane.pitch) * dt * 0.35;
  plane.bank = clamp(plane.bank + ctl.roll * 1.9 * authority * dt, -1.18, 1.18);
  if (ctl.roll === 0) plane.bank += (0 - plane.bank) * dt * 0.55;
  // A bent wing pulls: constant roll trim toward the damaged side.
  if (zones.wing > 18 && !plane.onGround) {
    plane.bank = clamp(plane.bank + dt * zones.wing * 0.0016, -1.18, 1.18);
  }
  // Adverse yaw: rolling drags the nose away from the turn. Coordinate with
  // rudder (Q/E) or the slip ball swings out and drag builds.
  const yawTarget = clamp(-ctl.roll * 0.85 + ctl.rudder * 0.9, -1, 1);
  plane.yawSlip += (yawTarget - plane.yawSlip) * Math.min(1, dt * 3.2);
  plane.heading = wrapAngle(plane.heading +
    (9.81 * Math.tan(plane.bank) / Math.max(plane.speed, 19)) * dt * 0.92 +
    ctl.rudder * 0.16 * dt +
    plane.yawSlip * 0.045 * dt);

  // Energy: thrust, parasite drag, flap/gear/slip drag, gravity on flight path.
  const drag = 0.0029 * plane.speed * plane.speed +
               plane.flaps * 1.15 + (plane.gearDown ? 0.55 : 0) +
               Math.abs(plane.yawSlip) * 1.5;
  const accel = thrust * 15.5 - drag - 9.81 * Math.sin(plane.pitch) * 0.72;
  plane.speed = clamp(plane.speed + accel * dt, 0, MAX_SPEED);

  // --- Stall and spin ---------------------------------------------------------
  const stall = stallSpeedFor(plane);
  plane.stalled = !plane.onGround && plane.speed < stall && plane.pitch > -0.05;
  plane.buffet = plane.stalled ? Math.min(1, plane.buffet + dt * 3) : Math.max(0, plane.buffet - dt * 2.4);
  if (plane.stalled) plane.pitch = Math.max(-0.42, plane.pitch - dt * 0.55);
  // Spin entry: stalled with bank or rudder held in — one wing lets go first.
  if (plane.stalled && plane.spin === 0 &&
      (Math.abs(plane.bank) > 0.52 || Math.abs(ctl.rudder) > 0.6)) {
    plane.spin = (plane.bank !== 0 ? Math.sign(plane.bank) : Math.sign(ctl.rudder)) * 0.6;
  }
  if (plane.spin !== 0) {
    const recovering = ctl.pitch < -0.25 && Math.sign(ctl.rudder) === -Math.sign(plane.spin);
    if (recovering) {
      plane.spin += -Math.sign(plane.spin) * dt * 0.85;      // opposite rudder + nose down
      if (Math.abs(plane.spin) < 0.12) plane.spin = 0;
    } else {
      plane.spin = clamp(plane.spin + Math.sign(plane.spin) * dt * 0.5, -1.6, 1.6);
    }
    plane.heading = wrapAngle(plane.heading + plane.spin * dt * 1.35);
    plane.bank = clamp(plane.bank + (Math.sign(plane.spin) * 0.85 - plane.bank) * dt * 2.2, -1.18, 1.18);
    plane.pitch = Math.max(-0.55, plane.pitch - dt * 0.4);
    plane.speed = clamp(plane.speed + dt * 6, 0, 58);        // dive builds speed for recovery
    plane.buffet = 1;
  }

  let sink = plane.speed < 34 ? (34 - plane.speed) * 0.30 : 0;
  if (plane.stalled) sink += 7.5;
  if (plane.spin !== 0) sink += 13 + Math.abs(plane.spin) * 7;
  sink -= plane.flaps * 1.1;
  const ground = groundHeight(plane.x, plane.z);
  plane.agl = plane.y - ground;
  if (plane.agl < 13 && !plane.onGround) sink *= 0.55;          // ground effect cushion
  plane.vy = plane.speed * Math.sin(plane.pitch) * 0.94 - Math.max(0, sink);

  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  plane.x += (fx * plane.speed * Math.cos(plane.pitch) + plane.windX) * dt;
  plane.z += (fz * plane.speed * Math.cos(plane.pitch) + plane.windZ) * dt;
  plane.y += plane.vy * dt;
  plane.groundSpeed = Math.hypot(fx * plane.speed + plane.windX, fz * plane.speed + plane.windZ);

  handleGroundContact(plane, ctl, dt);
  return plane;
}

function trimPitch(plane) {
  return clamp((plane.throttle - 0.52) * 0.16, -0.06, 0.09);
}

function handleGroundContact(plane, ctl, dt) {
  const terrain = terrainHeight(plane.x, plane.z);
  const surface = Math.max(0, terrain);
  const gearHeight = plane.gearDown ? 2.2 : 1.1;
  if (plane.y > surface + gearHeight) {
    plane.onGround = false;
    return;
  }
  const wasAirborne = !plane.onGround;
  const sinkRate = -plane.vy;
  plane.y = surface + gearHeight;
  plane.onGround = true;
  plane.spin = 0;
  if (wasAirborne && plane.speed > 4) {
    plane.lastTouchdown = gradeLanding(plane, sinkRate, terrain);
    applyTouchdownDamage(plane, plane.lastTouchdown);
    if (plane.lastTouchdown.crashed) plane.crashed = true;
  }
  if (plane.pitch < 0.02) plane.pitch += (0.015 - plane.pitch) * Math.min(1, dt * 5);
  plane.bank += (0 - plane.bank) * Math.min(1, dt * 4);
  const rolling = ctl.brake ? 9.5 : 1.6;
  if (plane.throttle < 0.25) plane.speed = Math.max(0, plane.speed - rolling * dt);
  if (terrain < 0.4 && plane.speed > 26) {           // ditching fast in the sea
    plane.damageZones.engine = clamp(plane.damageZones.engine + dt * 30, 0, 100);
    plane.damageZones.wing = clamp(plane.damageZones.wing + dt * 22, 0, 100);
    syncDamage(plane);
    if (plane.damage >= 96) plane.crashed = true;
  }
}

// Touchdown damage lands in the zone that took the hit: banked arrivals bend
// a wing, heavy sink collapses gear, gear-up / nose-low strikes the engine.
export function applyTouchdownDamage(plane, td) {
  const z = plane.damageZones;
  if (td.crashed) {
    z.wing = 100; z.engine = 100; z.gear = 100;
  } else if (td.damage > 0) {
    const bankShare = clamp(Math.abs(plane.bank) * 1.5, 0.08, 0.62);
    const sinkShare = clamp((td.sinkRate - 1.4) * 0.16, 0.10, 0.55);
    const engineShare = plane.gearDown ? 0.10 : 0.52;
    const total = td.damage * 1.7;
    z.wing = clamp(z.wing + total * bankShare, 0, 100);
    z.gear = clamp(z.gear + total * sinkShare, 0, 100);
    z.engine = clamp(z.engine + total * engineShare, 0, 100);
    // Already-bent gear folds under a firm arrival.
    if (z.gear > 72 && td.sinkRate > 2.6) {
      z.gear = 100;
      z.engine = clamp(z.engine + 26, 0, 100);
      td.gearCollapsed = true;
    }
  }
  syncDamage(plane);
}

// Landing grade from sink rate, bank, centreline and surface: S/A/B/C or crash.
export function gradeLanding(plane, sinkRate, terrain) {
  const onRunway = isOnRunway(plane.x, plane.z);
  const centreline = Math.abs(plane.x - RUNWAY.x);
  const headingError = Math.abs(wrapAngle(plane.heading - RUNWAY.heading));
  let score = 100;
  score -= Math.max(0, sinkRate - 1.2) * 16;
  score -= Math.abs(plane.bank) * 55;
  if (onRunway) score -= centreline * 0.55 + headingError * 60;
  if (!plane.gearDown) score -= 46;
  if (terrain < 0.4) score -= 58;                     // water landing
  if (!onRunway && terrain >= 0.4) score -= 30;       // rough field
  const crashed = sinkRate > 8.5 || Math.abs(plane.bank) > 0.62 || score < 12;
  const damage = crashed ? 100 : Math.max(0, Math.round((52 - score) * 0.9));
  const grade = crashed ? 'CRASH' : score >= 90 ? 'S' : score >= 76 ? 'A' : score >= 58 ? 'B' : 'C';
  return {
    score: Math.max(0, Math.round(score)), grade, crashed, damage,
    sinkRate, onRunway, centreline, at: { x: plane.x, z: plane.z },
  };
}

export function flightWarnings(plane) {
  const warnings = [];
  if (plane.spin !== 0) warnings.push({ text: 'SPIN — OPPOSITE RUDDER, NOSE DOWN', level: 'danger' });
  else if (plane.stalled) warnings.push({ text: 'STALL', level: 'danger' });
  if (!plane.gearDown && plane.agl < 130 && plane.vy < -0.5) warnings.push({ text: 'GEAR UP', level: 'danger' });
  if (plane.oilPressure < 26 && plane.rpm > 900) warnings.push({ text: 'OIL PRESS LOW', level: 'danger' });
  if (plane.engineTemp > 112) warnings.push({ text: 'ENGINE OVERHEAT — EASE THROTTLE', level: 'danger' });
  else if (plane.engineTemp > 104) warnings.push({ text: 'ENGINE HOT', level: 'warn' });
  if (plane.carbIce > 0.45) warnings.push({ text: 'CARB ICE — FULL THROTTLE TO CLEAR', level: 'warn' });
  if (plane.fuel < 14) warnings.push({ text: 'LOW FUEL', level: 'warn' });
  if (plane.damageZones.wing > 45) warnings.push({ text: 'WING DAMAGE — ROLL TRIM PULL', level: 'warn' });
  if (plane.damageZones.gear > 65) warnings.push({ text: 'GEAR DAMAGED — LAND GENTLY', level: 'warn' });
  if (plane.agl < 55 && plane.vy < -6 && !plane.onGround) warnings.push({ text: 'SINK RATE', level: 'danger' });
  return warnings;
}

export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function headingDegrees(plane) {
  return ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
}
