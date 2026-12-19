// flight-model.js — arcade-but-honest flight physics: throttle/turn discipline,
// stall buffet, flaps and gear drag, ground effect, wind gusts, fuel burn,
// engine temperature, impact damage and graded landings.

import { terrainHeight, groundHeight, isOnRunway, RUNWAY } from './world.js';

export const STALL_SPEED = 23;       // m/s, clean wing
export const MAX_SPEED = 96;

export function createAircraft() {
  return {
    x: RUNWAY.x, y: RUNWAY.elevation + 2.2, z: RUNWAY.z - 380,
    heading: 0, pitch: 0, bank: 0, speed: 0, throttle: 0,
    vy: 0, fuel: 100, damage: 0, rpm: 0, engineTemp: 40,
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
  });
}

export function stallSpeedFor(plane) {
  return STALL_SPEED - plane.flaps * 4.5 + (plane.damage > 55 ? 3 : 0);
}

// One physics step. `ctl` carries pilot inputs in [-1, 1] plus toggles.
export function stepFlightModel(plane, ctl, wind, dt, time) {
  const gust = 1 + 0.35 * Math.sin(time * 0.9) * Math.sin(time * 0.37 + 2.1);
  plane.windX = wind.x * gust;
  plane.windZ = wind.z * gust;

  plane.throttle = clamp(plane.throttle + ctl.throttle * 0.55 * dt, 0, 1);
  plane.rpm += ((plane.throttle * 2550 + 620) - plane.rpm) * Math.min(1, dt * 2.4);
  plane.engineTemp += ((42 + plane.throttle * 68) - plane.engineTemp) * dt * 0.05;
  if (plane.fuel > 0) plane.fuel = Math.max(0, plane.fuel - dt * (0.05 + plane.throttle * plane.throttle * 0.42));
  const thrust = plane.fuel > 0 ? plane.throttle : 0;

  // Pitch and roll answer at every speed, softer when slow (control authority).
  const authority = clamp(plane.speed / 34, 0.25, 1);
  plane.pitch = clamp(plane.pitch + ctl.pitch * 0.85 * authority * dt, -0.68, 0.58);
  if (ctl.pitch === 0) plane.pitch += (trimPitch(plane) - plane.pitch) * dt * 0.35;
  plane.bank = clamp(plane.bank + ctl.roll * 1.9 * authority * dt, -1.18, 1.18);
  if (ctl.roll === 0) plane.bank += (0 - plane.bank) * dt * 0.55;
  plane.heading = wrapAngle(plane.heading +
    (9.81 * Math.tan(plane.bank) / Math.max(plane.speed, 19)) * dt * 0.92 +
    ctl.rudder * 0.16 * dt);

  // Energy: thrust, parasite drag, flap/gear drag, gravity along flight path.
  const drag = 0.0029 * plane.speed * plane.speed +
               plane.flaps * 1.15 + (plane.gearDown ? 0.55 : 0);
  const accel = thrust * 15.5 - drag - 9.81 * Math.sin(plane.pitch) * 0.72;
  plane.speed = clamp(plane.speed + accel * dt, 0, MAX_SPEED);

  // Lift, stall and sink. Below stall speed the wing lets go: buffet + nose drop.
  const stall = stallSpeedFor(plane);
  plane.stalled = !plane.onGround && plane.speed < stall && plane.pitch > -0.05;
  plane.buffet = plane.stalled ? Math.min(1, plane.buffet + dt * 3) : Math.max(0, plane.buffet - dt * 2.4);
  if (plane.stalled) plane.pitch = Math.max(-0.42, plane.pitch - dt * 0.55);
  let sink = plane.speed < 34 ? (34 - plane.speed) * 0.30 : 0;
  if (plane.stalled) sink += 7.5;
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
  if (wasAirborne && plane.speed > 4) {
    plane.lastTouchdown = gradeLanding(plane, sinkRate, terrain);
    if (plane.lastTouchdown.damage > 0) {
      plane.damage = Math.min(100, plane.damage + plane.lastTouchdown.damage);
    }
    if (plane.lastTouchdown.crashed) plane.crashed = true;
  }
  if (plane.pitch < 0.02) plane.pitch += (0.015 - plane.pitch) * Math.min(1, dt * 5);
  plane.bank += (0 - plane.bank) * Math.min(1, dt * 4);
  const rolling = ctl.brake ? 9.5 : 1.6;
  if (plane.throttle < 0.25) plane.speed = Math.max(0, plane.speed - rolling * dt);
  if (terrain < 0.4 && plane.speed > 26) {           // ditching fast in the sea
    plane.damage = Math.min(100, plane.damage + dt * 26);
    if (plane.damage >= 100) plane.crashed = true;
  }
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
  if (plane.stalled) warnings.push({ text: 'STALL', level: 'danger' });
  if (!plane.gearDown && plane.agl < 130 && plane.vy < -0.5) warnings.push({ text: 'GEAR UP', level: 'danger' });
  if (plane.fuel < 14) warnings.push({ text: 'LOW FUEL', level: 'warn' });
  if (plane.damage > 45) warnings.push({ text: 'AIRFRAME DAMAGE', level: 'warn' });
  if (plane.engineTemp > 104) warnings.push({ text: 'ENGINE HOT', level: 'warn' });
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
