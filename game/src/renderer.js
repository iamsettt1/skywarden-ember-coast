// renderer.js — pseudo-3D software rendering on Canvas 2D: perspective
// heightfield terrain mesh with biome shading and fog, gradient sky with sun
// and stars, runway with PAPI lights, checkpoint rings, forest cones, lit
// town houses, lighthouse beam, clouds, birds, rain and particles.

import {
  terrainHeight, biomeColor, mixColor, cssColor, scatterForest, scatterTown,
  scatterClouds, scatterBirdFlocks, RUNWAY, TOWN, VILLAGE, LIGHTHOUSE, runwayThreshold,
} from './world.js';
import { clamp, wrapAngle } from './flight-model.js';
import { formationSlot } from './missions.js';

export function createRenderer() {
  return {
    trees: scatterForest(),
    townHouses: scatterTown(TOWN, 64, 9911, 400),
    villageHouses: scatterTown(VILLAGE, 26, 5517, 270),
    clouds: scatterClouds(),
    flocks: scatterBirdFlocks(),
    particles: [],
  };
}

// Chase camera sits behind/above the aircraft; cockpit camera at the pilot's
// eyes. Both roll less than the aircraft so the horizon never fights you.
export function updateCamera(game, dt, snap) {
  const p = game.plane;
  const cam = game.cam;
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  let tx, ty, tz, tHeading, tPitch, tRoll;
  if (game.view === 'cockpit') {
    tx = p.x + fx * 1.5; ty = p.y + 1.35; tz = p.z + fz * 1.5;
    tHeading = p.heading; tPitch = p.pitch - 0.035; tRoll = p.bank;
  } else {
    const back = 27, up = 8.5;
    tx = p.x - fx * back; ty = p.y + up - p.pitch * 9; tz = p.z - fz * back;
    const ground = Math.max(0, terrainHeight(tx, tz));
    ty = Math.max(ty, ground + 4.5);
    tHeading = p.heading; tPitch = p.pitch * 0.52 - 0.075; tRoll = p.bank * 0.52;
  }
  if (snap || dt === 0) {
    cam.x = tx; cam.y = ty; cam.z = tz;
    cam.heading = tHeading; cam.pitch = tPitch; cam.roll = tRoll;
  } else {
    const k = Math.min(1, dt * (game.view === 'cockpit' ? 30 : 5.2));
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.z += (tz - cam.z) * k;
    cam.heading += wrapAngle(tHeading - cam.heading) * Math.min(1, dt * 4.2);
    cam.pitch += (tPitch - cam.pitch) * Math.min(1, dt * 4.6);
    cam.roll += (tRoll - cam.roll) * Math.min(1, dt * 4.6);
  }
  const buffetShake = p.buffet * 0.012;
  cam.pitch += Math.sin(game.t * 47) * buffetShake;
  cam.roll += Math.cos(game.t * 39) * buffetShake;
  buildProjection(game);
}

export function buildProjection(game) {
  const cam = game.cam;
  const cosP = Math.cos(cam.pitch), sinP = Math.sin(cam.pitch);
  const F = [Math.sin(cam.heading) * cosP, sinP, Math.cos(cam.heading) * cosP];
  const R0 = [Math.cos(cam.heading), 0, -Math.sin(cam.heading)];
  const U0 = [F[1] * R0[2] - F[2] * R0[1], F[2] * R0[0] - F[0] * R0[2], F[0] * R0[1] - F[1] * R0[0]];
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  const R = [R0[0] * cr + U0[0] * sr, R0[1] * cr + U0[1] * sr, R0[2] * cr + U0[2] * sr];
  const U = [-R0[0] * sr + U0[0] * cr, -R0[1] * sr + U0[1] * cr, -R0[2] * sr + U0[2] * cr];
  game.proj = { F, R, U, focal: game.H * 1.12, cx: game.W / 2, cy: game.H / 2 };
}

export function projectPoint(game, x, y, z) {
  const { F, R, U, focal, cx, cy } = game.proj;
  const dx = x - game.cam.x, dy = y - game.cam.y, dz = z - game.cam.z;
  const cz = dx * F[0] + dy * F[1] + dz * F[2];
  if (cz < 6) return null;
  const px = dx * R[0] + dy * R[1] + dz * R[2];
  const py = dx * U[0] + dy * U[1] + dz * U[2];
  return { x: cx + (px / cz) * focal, y: cy - (py / cz) * focal, dist: cz, scale: focal / cz };
}

export function renderWorld(game) {
  const ctx = game.ctx;
  drawSky(game);
  drawTerrainMesh(game);
  drawRunway(game);
  if (game.mission && game.mission.id === 'rescue') drawDropZone(game);
  drawSceneObjects(game);
  drawParticles(game);
  drawAircraftShadow(game);
  if (game.paletteName === 'storm') drawRainAndLightning(game);
}

export function drawSky(game) {
  const { ctx, W, H, palette } = game;
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.78);
  grad.addColorStop(0, palette.skyTop);
  grad.addColorStop(0.45, palette.skyMid);
  grad.addColorStop(0.78, palette.skyLow);
  grad.addColorStop(1, palette.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (palette.stars > 0) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 130; i++) {
      const hx = hash2(i, 7), hy = hash2(i, 13);
      const sx = ((hx * W * 1.6 - game.cam.heading * 260) % W + W) % W;
      const sy = hy * H * 0.42;
      ctx.globalAlpha = palette.stars * (0.25 + 0.75 * hash2(i, 29)) * (1 - sy / (H * 0.5));
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  }

  // Sun disc with halo, placed by palette azimuth/elevation.
  const sunDir = [
    Math.sin(palette.sunAzimuth) * Math.cos(palette.sunElevation),
    Math.sin(palette.sunElevation),
    Math.cos(palette.sunAzimuth) * Math.cos(palette.sunElevation),
  ];
  const sp = projectPoint(game,
    game.cam.x + sunDir[0] * 8000, game.cam.y + sunDir[1] * 8000, game.cam.z + sunDir[2] * 8000);
  if (sp && sp.x > -300 && sp.x < W + 300 && sp.y > -300 && sp.y < H) {
    const halo = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 260);
    halo.addColorStop(0, 'rgba(255,244,200,0.85)');
    halo.addColorStop(0.25, 'rgba(255,214,140,0.38)');
    halo.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sp.x - 270, sp.y - 270, 540, 540);
    ctx.fillStyle = palette.sunColor;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 26, 0, Math.PI * 2); ctx.fill();
  }
}

// Smooth value noise (two octaves of warped sines) so quad colours vary by
// landform, not by grid cell — no checkerboard on land or water.
function landNoise(x, z) {
  return 0.5 + 0.28 * Math.sin(x * 0.0016 + 2.2 * Math.sin(z * 0.0011))
    + 0.22 * Math.cos(z * 0.0021 + 1.8 * Math.sin(x * 0.0013))
    + 0.14 * Math.sin((x + z) * 0.0052) * Math.cos((x - z) * 0.0041);
}

// Heightfield mesh in camera-forward rows: exponential distances to the
// horizon, biome colours, sun-slope shading, distance fog, ocean glitter.
export function drawTerrainMesh(game) {
  const { ctx, palette } = game;
  const cam = game.cam;
  const gf = [Math.sin(cam.heading), Math.cos(cam.heading)];
  const gr = [Math.cos(cam.heading), -Math.sin(cam.heading)];
  const rows = [];
  for (let d = 18; d < 12500; d *= 1.09) rows.push(d);
  const cols = 128;
  const grid = rows.map((d) => {
    const halfW = d * 1.5 + 70;
    const pts = [];
    for (let i = 0; i <= cols; i++) {
      const lat = -halfW + (2 * halfW * i) / cols;
      const wx = cam.x + gf[0] * d + gr[0] * lat;
      const wz = cam.z + gf[1] * d + gr[1] * lat;
      const h = terrainHeight(wx, wz);
      const y = Math.max(h, 0);
      const sp = projectPoint(game, wx, y, wz);
      pts.push({ sp, h, wx, wz, d });
    }
    return pts;
  });

  const fogRange = game.paletteName === 'storm' ? 2600 : game.paletteName === 'dusk' ? 4200 : 4400;
  const sunH = [Math.sin(palette.sunAzimuth), Math.cos(palette.sunAzimuth)];
  const sunEl = Math.sin(palette.sunElevation);

  for (let r = rows.length - 2; r >= 0; r--) {
    const near = grid[r], far = grid[r + 1];
    const rowSpacing = rows[r + 1] - rows[r];
    const colSpacing = (rows[r] * 3 + 140) / cols;
    for (let i = 0; i < cols; i++) {
      const a = near[i], b = near[i + 1], c = far[i + 1], dpt = far[i];
      if (!a.sp || !b.sp || !c.sp || !dpt.sp) continue;
      if (a.sp.y < -80 && b.sp.y < -80 && c.sp.y < -80 && dpt.sp.y < -80) continue;
      const hAvg = (a.h + b.h + c.h + dpt.h) / 4;
      const cxw = (a.wx + c.wx) / 2, czw = (a.wz + c.wz) / 2;
      const noise = landNoise(cxw, czw);
      let color;
      if (hAvg < 0.7) {
        // Ocean: depth gradient + slow swell bands + a sun-glitter path where
        // the view direction lines up with the sun azimuth. Foam lace where
        // the swell meets the shore (h just below zero), breathing with time.
        const depth = clamp(-hAvg / 30, 0, 1);
        color = mixColor(palette.water, palette.waterDeep, depth * 0.55);
        // Long, lazy swell shading only — high-frequency terms alias into a
        // checkerboard on the quad grid, so every term here is low-frequency.
        const swell = 0.975 + 0.035 * Math.sin(cxw * 0.0015 + czw * 0.0011 + game.t * 0.3)
          + 0.016 * (noise - 0.5);
        color = color.map((v) => v * swell * (0.82 + 0.30 * palette.ambient));
        if (hAvg > -7) {                                  // shallow turquoise shelf
          color = mixColor(color, [72, 178, 178], clamp(1 + hAvg / 7, 0, 1) * 0.34 * palette.ambient);
        }
        if (hAvg > -2.6) {                                // breaking foam edge
          const foam = clamp(1 + hAvg / 2.6, 0, 1)
            * (0.6 + 0.4 * Math.sin(game.t * 1.4 + cxw * 0.004 + czw * 0.003));
          color = mixColor(color, [246, 250, 248], foam * 0.45);
        }
        const toQuad = Math.atan2(cxw - cam.x, czw - cam.z);
        const sunAlign = Math.max(0, Math.cos(wrapAngle(toQuad - palette.sunAzimuth)));
        const glitterPath = Math.pow(sunAlign, 14) * clamp(1 - a.d / 7000, 0, 1);
        if (glitterPath > 0.02) {
          const sparkle = 0.6 + 0.4 * Math.sin(cxw * 0.021 + czw * 0.017 + game.t * 2.0)
            * Math.sin(cxw * 0.009 - game.t * 1.2);
          color = mixColor(color, palette.glitter, glitterPath * sparkle * 0.5);
        }
      } else {
        const gradRight = (b.h - a.h) / colSpacing;
        const gradFwd = (dpt.h - a.h) / rowSpacing;
        const gx = gr[0] * gradRight + gf[0] * gradFwd;
        const gz = gr[1] * gradRight + gf[1] * gradFwd;
        const slope = Math.hypot(gx, gz);
        const diffuse = (-gx * sunH[0] + sunEl * 1.9 - gz * sunH[1]) / Math.sqrt(1 + slope * slope);
        const shade = clamp(0.78 + diffuse * 0.23, 0.60, 1.09);
        color = biomeColor(hAvg, slope, cxw, czw, palette)
          .map((v) => v * shade * (0.95 + noise * 0.11));
        if (hAvg < 4.5) {                                 // wet-sand / foam fringe
          const fringe = clamp(1 - hAvg / 4.5, 0, 1);
          color = mixColor(color, [240, 228, 196], fringe * 0.45);
          if (hAvg < 1.4) color = mixColor(color, [248, 251, 249], (1 - hAvg / 1.4) * 0.5);
        }
        if (hAvg > 285) {                                 // snow glints on the cap
          color = mixColor(color, [255, 252, 246], clamp((hAvg - 285) / 70, 0, 1) * 0.5);
        }
      }
      const fogT = 1 - Math.exp(-a.d / fogRange);
      color = mixColor(color, palette.fog, fogT * 0.97);
      ctx.fillStyle = cssColor(color);
      ctx.beginPath();
      ctx.moveTo(a.sp.x, a.sp.y);
      ctx.lineTo(b.sp.x, b.sp.y);
      ctx.lineTo(c.sp.x, c.sp.y);
      ctx.lineTo(dpt.sp.x, dpt.sp.y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function groundQuad(game, x1, z1, x2, z2, y) {
  const pts = [
    projectPoint(game, x1, y, z1), projectPoint(game, x2, y, z1),
    projectPoint(game, x2, y, z2), projectPoint(game, x1, y, z2),
  ];
  if (pts.some((p) => !p)) return null;
  return pts;
}

function fillQuad(game, pts, style) {
  const ctx = game.ctx;
  ctx.fillStyle = style;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fill();
}

// Asphalt strip with threshold piano keys, centreline dashes, edge lights,
// approach barrettes and a 4-box PAPI beside the threshold.
export function drawRunway(game) {
  const { ctx, palette } = game;
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2;
  const y = RUNWAY.elevation + 0.35;
  const shoulder = groundQuad(game, RUNWAY.x - hw - 10, RUNWAY.z - hl - 16, RUNWAY.x + hw + 10, RUNWAY.z + hl + 16, y - 0.12);
  if (shoulder) { ctx.globalAlpha = 0.5; fillQuad(game, shoulder, '#8a7a5c'); ctx.globalAlpha = 1; }
  const strip = groundQuad(game, RUNWAY.x - hw, RUNWAY.z - hl, RUNWAY.x + hw, RUNWAY.z + hl, y);
  if (!strip) return;
  fillQuad(game, strip, game.paletteName === 'storm' ? '#1f2630' : '#2e333b');

  ctx.fillStyle = 'rgba(245,248,250,0.92)';
  for (let i = 0; i < 8; i++) {                       // threshold piano keys
    const kx = RUNWAY.x - hw + 6 + i * ((RUNWAY.width - 12) / 8);
    const key = groundQuad(game, kx, RUNWAY.z - hl + 8, kx + 3.4, RUNWAY.z - hl + 52, y + 0.06);
    if (key) fillQuad(game, key, 'rgba(245,248,250,0.92)');
  }
  for (let z = RUNWAY.z - hl + 110; z < RUNWAY.z + hl - 60; z += 92) {
    const dash = groundQuad(game, RUNWAY.x - 1.1, z, RUNWAY.x + 1.1, z + 44, y + 0.06);
    if (dash) fillQuad(game, dash, 'rgba(245,248,250,0.88)');
  }
  for (const side of [-1, 1]) {                       // edge lines
    const line = groundQuad(game, RUNWAY.x + side * (hw - 2.4), RUNWAY.z - hl,
      RUNWAY.x + side * (hw - 1.2), RUNWAY.z + hl, y + 0.05);
    if (line) fillQuad(game, line, 'rgba(240,244,246,0.75)');
  }

  const glow = palette.windowGlow;
  for (let z = RUNWAY.z - hl; z <= RUNWAY.z + hl; z += 78) {
    for (const side of [-1, 1]) {
      const p = projectPoint(game, RUNWAY.x + side * (hw + 3), y + 1.1, z);
      if (p) drawGlowDot(game, p, 2.6, `rgba(255,205,120,${0.35 + glow * 0.65})`);
    }
  }
  for (let i = 1; i <= 6; i++) {                      // approach barrettes
    const p = projectPoint(game, RUNWAY.x, y + 1.4, RUNWAY.z - hl - i * 62);
    if (p) drawGlowDot(game, p, 2.4, `rgba(235,245,255,${0.4 + glow * 0.6})`);
  }
  drawPapiLights(game);
}

function drawPapiLights(game) {
  const th = runwayThreshold();
  const plane = game.plane;
  const dist = Math.max(60, Math.hypot(plane.x - th.x, plane.z - th.z));
  const angle = Math.atan2(plane.y - th.y, dist);
  const whites = clamp(Math.round((angle - 0.028) / 0.013), 0, 4);
  for (let i = 0; i < 4; i++) {
    const p = projectPoint(game, th.x - RUNWAY.width / 2 - 16 - i * 7, th.y + 1.6, th.z + 130);
    if (!p) continue;
    const white = i < whites;
    drawGlowDot(game, p, 12, white ? 'rgba(250,252,255,0.98)' : 'rgba(255,64,48,0.98)');
  }
}

function drawGlowDot(game, p, radius, style) {
  const ctx = game.ctx;
  const r = clamp(radius * p.scale * 0.20, 1.2, 6.5);
  ctx.fillStyle = style;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.28;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

export function drawDropZone(game) {
  const ctx = game.ctx;
  const cx = game.mission && game.mission.crate && game.mission.crate.state === 'landed'
    ? game.mission.crate.x : null;
  const gy = Math.max(0, terrainHeight(VILLAGE.x, VILLAGE.z)) + 0.6;
  const pulse = 1 + 0.06 * Math.sin(game.t * 3.2);
  ctx.strokeStyle = 'rgba(255,140,40,0.95)';
  for (const [radius, width, alpha] of [[92 * pulse, 5, 0.95], [58, 3, 0.7]]) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i <= 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      const p = projectPoint(game, VILLAGE.x + Math.cos(a) * radius, gy, VILLAGE.z + Math.sin(a) * radius);
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Orange smoke column so the zone reads from miles out.
  for (let i = 0; i < 9; i++) {
    const rise = ((game.t * 14 + i * 17) % 150);
    const p = projectPoint(game, VILLAGE.x + rise * 0.22, gy + rise, VILLAGE.z + rise * 0.1);
    if (!p) continue;
    ctx.fillStyle = `rgba(255,${120 + i * 8},50,${0.34 - rise / 520})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2, (9 + rise * 0.16) * p.scale * 0.16), 0, Math.PI * 2);
    ctx.fill();
  }
  void cx;
}

// All billboard scenery, painter-sorted far to near.
export function drawSceneObjects(game) {
  const r = game.renderer;
  const cam = game.cam;
  const items = [];
  const add = (x, y, z, maxDist, draw) => {
    const dx = x - cam.x, dz = z - cam.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxDist) return;
    const p = projectPoint(game, x, y, z);
    if (!p || p.x < -420 || p.x > game.W + 420 || p.y < -360 || p.y > game.H + 260) return;
    items.push({ dist: p.dist, p, draw });
  };
  for (const tree of r.trees) add(tree.x, tree.y, tree.z, 3000, (p) => drawPineTree(game, tree, p));
  for (const house of r.townHouses) add(house.x, house.y, house.z, 5200, (p) => drawHouse(game, house, p));
  for (const house of r.villageHouses) add(house.x, house.y, house.z, 5200, (p) => drawHouse(game, house, p));
  for (const cloud of r.clouds) add(cloud.x, cloud.y, cloud.z, 10200, (p) => drawCloud(game, cloud, p));
  add(LIGHTHOUSE.x, terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z), LIGHTHOUSE.z, 7000,
    (p) => drawLighthouse(game, p));
  if (game.mission) {
    game.mission.rings.forEach((ring, i) => {
      add(ring.x, ring.y, ring.z, 9000, () => drawCheckpointRing(game, ring, i));
    });
    const crate = game.mission.crate;
    if (crate && crate.state === 'falling') {
      add(crate.x, crate.y, crate.z, 6000, (p) => drawSupplyCrate(game, crate, p));
    }
    if (game.mission.cargo) {
      const cargo = game.mission.cargo;
      add(cargo.x, cargo.y, cargo.z, 9000, () => drawCargoPlane(game, cargo));
      add(cargo.x, cargo.y, cargo.z, 9000, () => drawFormationSlot(game));
    }
    if (game.mission.photos) {
      game.mission.photos.forEach((lm, i) => {
        add(lm.x, lm.y + 60, lm.z, 9000, (p) => drawPhotoMarker(game, lm, i, p));
      });
    }
  }
  items.sort((a, b) => b.dist - a.dist);
  for (const item of items) item.draw(item.p);
  drawBirdFlocks(game);
}

export function drawPineTree(game, tree, base) {
  const ctx = game.ctx;
  const hPx = tree.size * base.scale;
  if (hPx < 2.2) return;
  const wPx = hPx * 0.34;
  const tone = 0.75 + tree.tone * 0.5;
  const amb = game.palette.ambient;
  ctx.fillStyle = `rgba(${Math.round(46 * tone * amb)},${Math.round(96 * tone * amb)},${Math.round(52 * tone * amb)},0.96)`;
  for (let layer = 0; layer < 3; layer++) {
    const ly = base.y - hPx * (0.22 + layer * 0.27);
    const lw = wPx * (1 - layer * 0.26);
    ctx.beginPath();
    ctx.moveTo(base.x - lw, ly);
    ctx.lineTo(base.x, ly - hPx * 0.42);
    ctx.lineTo(base.x + lw, ly);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(84,58,38,0.9)';
  ctx.fillRect(base.x - Math.max(0.7, wPx * 0.07), base.y - hPx * 0.24, Math.max(1.4, wPx * 0.14), hPx * 0.24);
}

export function drawHouse(game, house, base) {
  const ctx = game.ctx;
  const wPx = house.w * base.scale;
  if (wPx < 2.5) return;
  const hPx = house.tall * base.scale;
  const amb = game.palette.ambient;
  const walls = ['#e8dcc4', '#d9c6a8', '#c9d4dc', '#e3c9b8', '#d5dec8'][Math.floor(house.roof * 5) % 5];
  ctx.fillStyle = shadeHex(walls, amb);
  ctx.fillRect(base.x - wPx / 2, base.y - hPx, wPx, hPx);
  ctx.fillStyle = shadeHex(house.roof > 0.5 ? '#9c4a34' : '#5c6672', amb);
  ctx.beginPath();
  ctx.moveTo(base.x - wPx * 0.58, base.y - hPx);
  ctx.lineTo(base.x, base.y - hPx - wPx * 0.34);
  ctx.lineTo(base.x + wPx * 0.58, base.y - hPx);
  ctx.closePath();
  ctx.fill();
  const glow = game.palette.windowGlow;
  if (wPx > 9) {
    const cols = Math.max(2, Math.floor(wPx / 13));
    const rows = Math.max(1, Math.floor(hPx / 15));
    for (let cx = 0; cx < cols; cx++) {
      for (let cy = 0; cy < rows; cy++) {
        const lit = hash2(Math.floor(house.x) + cx * 7, Math.floor(house.z) + cy * 11) < 0.35 + glow * 0.55;
        ctx.fillStyle = lit ? `rgba(255,205,110,${0.25 + glow * 0.75})` : 'rgba(40,54,72,0.8)';
        const ww = Math.max(1.6, wPx / cols * 0.42);
        ctx.fillRect(base.x - wPx / 2 + (cx + 0.3) * (wPx / cols),
          base.y - hPx + (cy + 0.35) * (hPx / rows), ww, ww * 1.25);
      }
    }
  }
}

export function drawLighthouse(game, base) {
  const ctx = game.ctx;
  const hPx = 58 * base.scale;
  if (hPx < 4) return;
  const wPx = 11 * base.scale;
  for (let i = 0; i < 5; i++) {
    const t0 = i / 5, t1 = (i + 1) / 5;
    const w0 = wPx * (1 - t0 * 0.42), w1 = wPx * (1 - t1 * 0.42);
    ctx.fillStyle = i % 2 ? '#c8402e' : '#f2ede2';
    ctx.beginPath();
    ctx.moveTo(base.x - w0 / 2, base.y - hPx * t0);
    ctx.lineTo(base.x + w0 / 2, base.y - hPx * t0);
    ctx.lineTo(base.x + w1 / 2, base.y - hPx * t1);
    ctx.lineTo(base.x - w1 / 2, base.y - hPx * t1);
    ctx.closePath();
    ctx.fill();
  }
  const lampY = base.y - hPx;
  ctx.fillStyle = '#2c3440';
  ctx.fillRect(base.x - wPx * 0.34, lampY - hPx * 0.10, wPx * 0.68, hPx * 0.10);
  const beamAlpha = 0.10 + game.palette.windowGlow * 0.30;
  const sweep = Math.sin(game.t * 0.55) * 0.9;
  ctx.fillStyle = `rgba(255,236,170,${beamAlpha})`;
  ctx.beginPath();
  ctx.moveTo(base.x, lampY - hPx * 0.05);
  ctx.lineTo(base.x + Math.cos(sweep) * hPx * 7.5, lampY - hPx * 0.05 + Math.sin(sweep) * hPx * 1.5 - hPx * 0.8);
  ctx.lineTo(base.x + Math.cos(sweep) * hPx * 7.5, lampY - hPx * 0.05 + Math.sin(sweep) * hPx * 1.5 + hPx * 0.8);
  ctx.closePath();
  ctx.fill();
  drawGlowDot(game, { x: base.x, y: lampY - hPx * 0.05, scale: base.scale }, 6, 'rgba(255,240,190,0.98)');
}

export function drawCloud(game, cloud, centre) {
  const ctx = game.ctx;
  const wPx = Math.min(980, cloud.size * centre.scale);
  if (wPx < 14) return;
  const drift = Math.sin(game.t * 0.01 + cloud.seed) * 6;
  // Flat shadowed base first (the cloud's dark underside), then lit puffs
  // stacked above it with a warm sunlit rim — clouds with a shadow side.
  ctx.fillStyle = `rgba(${game.palette.cloudShade},0.42)`;
  ellipse(ctx, centre.x + drift, centre.y + wPx * 0.055, wPx * 0.52, wPx * 0.115);
  for (let i = 0; i < cloud.puffs; i++) {
    const fx = (hash2(cloud.seed, i * 3) - 0.5) * wPx * 0.85;
    const fy = (hash2(cloud.seed, i * 7) - 0.5) * wPx * 0.16;
    const rx = wPx * (0.20 + hash2(cloud.seed, i * 11) * 0.17);
    const ry = rx * 0.52;
    ctx.fillStyle = `rgba(${game.palette.cloudShade},0.34)`;
    ellipse(ctx, centre.x + fx + drift, centre.y + fy + ry * 0.55, rx, ry);
    ctx.fillStyle = `rgba(${game.palette.cloudTint},0.58)`;
    ellipse(ctx, centre.x + fx + drift, centre.y + fy, rx, ry);
    ctx.fillStyle = 'rgba(255,255,255,0.30)';
    ellipse(ctx, centre.x + fx + drift - rx * 0.22, centre.y + fy - ry * 0.42, rx * 0.55, ry * 0.5);
  }
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawCheckpointRing(game, ring, index) {
  const ctx = game.ctx;
  const m = game.mission;
  const isNext = index === m.ringIndex;
  const pts = [];
  const right = [Math.cos(ring.heading), -Math.sin(ring.heading)];
  for (let i = 0; i <= 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const x = ring.x + right[0] * Math.cos(a) * ring.radius;
    const z = ring.z + right[1] * Math.cos(a) * ring.radius;
    const y = ring.y + Math.sin(a) * ring.radius;
    const p = projectPoint(game, x, y, z);
    if (!p) return;
    pts.push(p);
  }
  const centre = projectPoint(game, ring.x, ring.y, ring.z);
  const dist = centre ? centre.dist : 1000;
  const baseWidth = clamp(3400 / dist, 2.2, 15);
  const pulse = isNext ? 1 + 0.10 * Math.sin(game.t * 4.4) : 1;
  const color = ring.passed ? '90,230,150' : isNext ? '255,196,64' : '72,220,225';
  const alpha = ring.passed ? 0.34 : isNext ? 0.98 : 0.62;
  ctx.lineJoin = 'round';
  for (const [width, a] of [[baseWidth * 3.1 * pulse, alpha * 0.20], [baseWidth * 1.7, alpha * 0.45], [baseWidth, alpha]]) {
    ctx.strokeStyle = `rgba(${color},${a})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  }
  if (centre && isNext) {
    ctx.fillStyle = `rgba(${color},0.10)`;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
    // Orbiting sparkles make the active ring unmissable at thumbnail size.
    for (let i = 0; i < 6; i++) {
      const a = game.t * 1.7 + (i * Math.PI) / 3;
      const idx = Math.floor(((a % (Math.PI * 2)) / (Math.PI * 2)) * 42);
      const p = pts[Math.abs(idx) % 42];
      ctx.fillStyle = 'rgba(255,240,200,0.95)';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, baseWidth * 0.34), 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function drawSupplyCrate(game, crate, p) {
  const ctx = game.ctx;
  const s = clamp(9 * p.scale, 7, 130);
  const sway = Math.sin(game.t * 1.6) * s * 0.10;
  // Parachute canopy in orange/white gores.
  for (let i = 0; i < 5; i++) {
    const a0 = Math.PI + (i / 5) * Math.PI;
    const a1 = Math.PI + ((i + 1) / 5) * Math.PI;
    ctx.fillStyle = i % 2 ? '#f4efe4' : '#e8641e';
    ctx.beginPath();
    ctx.moveTo(p.x + sway, p.y - s * 1.55);
    ctx.arc(p.x + sway, p.y - s * 1.55, s * 1.25, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(240,240,240,0.85)';
  ctx.lineWidth = Math.max(1, s * 0.045);
  for (const fx of [-1.15, -0.55, 0.55, 1.15]) {
    ctx.beginPath();
    ctx.moveTo(p.x + sway + fx * s, p.y - s * 1.62);
    ctx.lineTo(p.x, p.y - s * 0.28);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(p.x - s * 0.42, p.y - s * 0.30, s * 0.84, s * 0.72);
  ctx.strokeStyle = '#543e22';
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.strokeRect(p.x - s * 0.42, p.y - s * 0.30, s * 0.84, s * 0.72);
  ctx.beginPath();
  ctx.moveTo(p.x - s * 0.42, p.y - s * 0.30); ctx.lineTo(p.x + s * 0.42, p.y + s * 0.42);
  ctx.moveTo(p.x + s * 0.42, p.y - s * 0.30); ctx.lineTo(p.x - s * 0.42, p.y + s * 0.42);
  ctx.stroke();
  ctx.fillStyle = '#d8402e';
  ctx.fillRect(p.x - s * 0.10, p.y - s * 0.16, s * 0.20, s * 0.44);
  ctx.fillRect(p.x - s * 0.24, p.y - s * 0.02, s * 0.48, s * 0.16);
}

export function drawBirdFlocks(game) {
  const ctx = game.ctx;
  ctx.strokeStyle = 'rgba(28,38,52,0.85)';
  ctx.lineWidth = 1.8;
  for (const flock of game.renderer.flocks) {
    for (let i = 0; i < flock.count; i++) {
      const a = game.t * flock.speed * Math.PI * 2 + flock.phase + i * 0.16;
      const x = flock.cx + Math.cos(a) * flock.radius + (i % 3) * 26;
      const z = flock.cz + Math.sin(a) * flock.radius + Math.floor(i / 3) * 30;
      const p = projectPoint(game, x, flock.cy + Math.sin(game.t + i) * 6, z);
      if (!p || p.dist > 2600) continue;
      const w = clamp(2.6 * p.scale, 2, 15);
      const flap = Math.sin(game.t * 9 + i * 1.7) * w * 0.45;
      ctx.beginPath();
      ctx.moveTo(p.x - w, p.y + flap);
      ctx.quadraticCurveTo(p.x - w * 0.3, p.y - w * 0.25, p.x, p.y);
      ctx.quadraticCurveTo(p.x + w * 0.3, p.y - w * 0.25, p.x + w, p.y + flap);
      ctx.stroke();
    }
  }
}

// Project a point in an aircraft's local frame (right, up, forward metres).
function localPoint(game, craft, right, up, fwd) {
  const fx = Math.sin(craft.heading), fz = Math.cos(craft.heading);
  const rx = Math.cos(craft.heading), rz = -Math.sin(craft.heading);
  const bank = craft.bank || 0;
  const r2 = right * Math.cos(bank) - up * Math.sin(bank);
  const u2 = right * Math.sin(bank) + up * Math.cos(bank);
  return projectPoint(game,
    craft.x + rx * r2 + fx * fwd, craft.y + u2, craft.z + rz * r2 + fz * fwd);
}

function poly(game, pts, style) {
  if (pts.some((p) => !p)) return;
  const ctx = game.ctx;
  ctx.fillStyle = style;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fill();
}

// The escort cargo plane: twin-engine hauler drawn as projected 3D polygons
// (fuselage, high wing, twin nacelles with prop discs, T-tail), slate-and-
// cream livery so she reads against the coast at formation distance.
export function drawCargoPlane(game, cargo) {
  const ctx = game.ctx;
  const L = (r, u, f) => localPoint(game, cargo, r, u, f);
  // Wing (behind fuselage top) and tailplane.
  poly(game, [L(-34, 3.4, 2), L(34, 3.4, 2), L(34, 3.4, -3.4), L(-34, 3.4, -3.4)], '#d8cdb2');
  poly(game, [L(-34, 3.4, 2), L(-27, 3.4, 2), L(-27, 3.4, -3.4), L(-34, 3.4, -3.4)], '#b23c16');
  poly(game, [L(27, 3.4, 2), L(34, 3.4, 2), L(34, 3.4, -3.4), L(27, 3.4, -3.4)], '#b23c16');
  poly(game, [L(-13, 5.6, -24), L(13, 5.6, -24), L(13, 5.6, -28.5), L(-13, 5.6, -28.5)], '#c9bb9c');
  // Fuselage: top, sides, belly.
  poly(game, [L(-3.6, 3.2, 17), L(3.6, 3.2, 17), L(3.0, 4.6, -22), L(-3.0, 4.6, -22)], '#efe6d0');
  poly(game, [L(-4.4, -1.8, 15), L(-3.6, 3.2, 17), L(-3.0, 4.6, -22), L(-3.4, 0.4, -26)], '#cfc0a0');
  poly(game, [L(3.6, 3.2, 17), L(4.4, -1.8, 15), L(3.4, 0.4, -26), L(3.0, 4.6, -22)], '#bfae8c');
  poly(game, [L(-4.4, -1.8, 15), L(4.4, -1.8, 15), L(3.4, 0.4, -26), L(-3.4, 0.4, -26)], '#8f8168');
  // Nose + cockpit glass.
  poly(game, [L(-3.6, 3.2, 17), L(3.6, 3.2, 17), L(2.2, 0.6, 22), L(-2.2, 0.6, 22)], '#e2d6ba');
  poly(game, [L(-2.6, 3.1, 16.6), L(2.6, 3.1, 16.6), L(1.9, 1.7, 20.4), L(-1.9, 1.7, 20.4)], '#2c4a66');
  // Fin.
  poly(game, [L(0, 4.4, -19), L(0, 11.5, -25), L(0, 11.5, -28.5), L(0, 4.6, -27)], '#b23c16');
  // Engine nacelles + prop discs.
  for (const side of [-1, 1]) {
    poly(game, [L(side * 13 - 1.9, 1.2, 9), L(side * 13 + 1.9, 1.2, 9),
      L(side * 13 + 1.7, 3.6, -4), L(side * 13 - 1.7, 3.6, -4)], '#a99a7c');
    const hub = L(side * 13, 2.3, 10.2);
    if (hub) {
      const r = clamp(5.6 * hub.scale, 2, 90);
      ctx.fillStyle = 'rgba(36,38,46,0.34)';
      ctx.beginPath(); ctx.ellipse(hub.x, hub.y, r, r * 0.96, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a3f4a';
      ctx.beginPath(); ctx.arc(hub.x, hub.y, Math.max(1.4, r * 0.14), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Nav lights.
  const lt = L(-34, 3.4, 0), rt = L(34, 3.4, 0);
  if (lt) drawGlowDot(game, lt, 3.4, 'rgba(255,70,55,0.95)');
  if (rt) drawGlowDot(game, rt, 3.4, 'rgba(70,255,140,0.95)');
}

// Green formation slot ring off her left wing; fills as you settle into it.
export function drawFormationSlot(game) {
  const m = game.mission;
  if (!m || !m.cargo) return;
  const slot = formationSlot(m.cargo);
  const centre = projectPoint(game, slot.x, slot.y, slot.z);
  if (!centre) return;
  const ctx = game.ctx;
  const r = clamp(40 * centre.scale, 10, 150);
  const quality = clamp(1 - m.separation / 260, 0, 1);
  ctx.strokeStyle = m.inSlot ? 'rgba(90,255,160,0.95)' : 'rgba(255,196,64,0.9)';
  ctx.lineWidth = clamp(2600 / centre.dist, 2, 7);
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -game.t * 26;
  ctx.beginPath(); ctx.arc(centre.x, centre.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  if (m.inSlot) {
    ctx.fillStyle = `rgba(90,255,160,${0.10 + quality * 0.16})`;
    ctx.beginPath(); ctx.arc(centre.x, centre.y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = m.inSlot ? '#5affa0' : '#ffc440';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(m.inSlot ? 'IN SLOT' : `SLOT ${Math.round(m.separation)}m`, centre.x, centre.y - r - 10);
}

// Photo Recon landmark bracket: corner ticks + name, green once captured.
export function drawPhotoMarker(game, lm, index, p) {
  const ctx = game.ctx;
  const m = game.mission;
  const active = index === m.photoIndex;
  const done = lm.best >= 300;
  const s = clamp(52 * p.scale, 16, 120);
  ctx.strokeStyle = done ? 'rgba(90,255,160,0.9)' : active ? 'rgba(255,196,64,0.98)' : 'rgba(127,212,255,0.65)';
  ctx.lineWidth = active ? 3.4 : 2.2;
  const c = s * 0.34;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    ctx.beginPath();
    ctx.moveTo(p.x + sx * s, p.y + sy * s - sy * c);
    ctx.lineTo(p.x + sx * s, p.y + sy * s);
    ctx.lineTo(p.x + sx * s - sx * c, p.y + sy * s);
    ctx.stroke();
  }
  ctx.fillStyle = done ? '#5affa0' : active ? '#ffc440' : 'rgba(180,220,250,0.9)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(done ? `${lm.name} ✓ ${lm.best}` : lm.name, p.x, p.y - s - 9);
}

export function spawnParticle(game, particle) {
  const list = game.renderer.particles;
  if (list.length > 420) list.splice(0, list.length - 420);
  list.push({ life: 0, ...particle });
}

export function updateParticles(game, dt) {
  const list = game.renderer.particles;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life += dt;
    if (p.life >= p.maxLife) { list.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy += (p.grav || 0) * dt;
  }
}

export function drawParticles(game) {
  const ctx = game.ctx;
  for (const p of game.renderer.particles) {
    const sp = projectPoint(game, p.x, p.y, p.z);
    if (!sp) continue;
    const fade = 1 - p.life / p.maxLife;
    ctx.fillStyle = `rgba(${p.color},${(p.alpha * fade).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, Math.max(1, p.size * sp.scale * (1 + p.life * (p.grow || 0))), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawAircraftShadow(game) {
  const plane = game.plane;
  const ground = Math.max(0, terrainHeight(plane.x, plane.z));
  const p = projectPoint(game, plane.x, ground + 0.5, plane.z);
  if (!p) return;
  const alpha = clamp(0.42 - plane.agl / 900, 0, 0.42);
  if (alpha <= 0.01) return;
  const ctx = game.ctx;
  ctx.fillStyle = `rgba(10,18,24,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, Math.max(3, 9 * p.scale), Math.max(1.5, 3.2 * p.scale), 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawRainAndLightning(game) {
  const ctx = game.ctx;
  const { W, H } = game;
  ctx.strokeStyle = 'rgba(190,214,238,0.42)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < 240; i++) {
    const speed = 1150 + hash2(i, 3) * 500;
    const x = ((hash2(i, 5) * W + game.t * 260) % (W + 120)) - 60;
    const y = ((hash2(i, 9) * H + game.t * speed) % (H + 60)) - 30;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 9, y + 26);
  }
  ctx.stroke();
  const phase = game.t % 7.3;
  if (phase < 0.14) {
    ctx.fillStyle = `rgba(210,226,255,${0.16 * (1 - phase / 0.14)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

export function hash2(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function shadeHex(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * factor);
  const g = Math.min(255, ((n >> 8) & 255) * factor);
  const b = Math.min(255, (n & 255) * factor);
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}
