// aircraft.js — the SKYWARDEN bush plane in true chase view: camera behind
// and above, tail nearest and largest, fuselage foreshortening away to a
// smaller nose and prop disc ahead. Cream-and-ember livery, glass canopy
// with pilot, high wing with deflecting ailerons, struts, tail feathers,
// spinning prop blur, navigation lights, wingtip trails — and, when she is
// hurt, an oil-smoke trail, scorch streaks and a drooping damaged wing.

import { clamp } from './flight-model.js';

export function drawChaseAircraft(game) {
  const { ctx, W, H, plane, t } = game;
  const cx = W / 2 + Math.sin(plane.bank) * -12 + (game.aircraftOffsetX || 0);
  const cy = H * 0.625 + plane.pitch * H * 0.085 + Math.sin(t * 2.1) * 1.6;
  const s = Math.min(W, H) / 720;               // design scale at 1280x720
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank * 0.46);               // camera already rolled 52%
  ctx.scale(s, s);

  drawWingtipTrails(game, plane);
  drawWing(ctx, plane);
  drawFuselage(ctx, plane, t);
  drawCanopyAndPilot(ctx, plane);
  drawPropellerBlur(ctx, plane, t);
  drawTailplane(ctx, plane);
  drawLandingGear(ctx, plane);
  drawDamageSmoke(ctx, plane, t);   // plume streams over/past the tail
  drawNavigationLights(ctx, plane, t);
  ctx.restore();
}

// Dark oil smoke from a hurt engine: puffs born at the cowling, streaming
// back past the tail toward camera-left with the slipstream, growing and
// thinning. Deterministic in t so screenshot scenes compose identically.
function drawDamageSmoke(ctx, plane, t) {
  const engine = plane.damageZones ? plane.damageZones.engine : 0;
  const severity = clamp((engine - 16) / 70, 0, 1);
  if (severity <= 0.02 || plane.onGround) return;
  const driftX = -88 - plane.yawSlip * 46;
  for (let i = 0; i < 30; i++) {
    const phase = (t * 0.5 + i / 30) % 1;
    const x = 18 + driftX * phase + Math.sin(phase * 9 + i) * 12 * phase;
    const y = -62 + phase * 235;
    const r = 6 + phase * 58 * (0.6 + severity * 0.75);
    const alpha = severity * 0.52 * (1 - phase * 0.82) * Math.min(1, phase * 7);
    // Pale outer puff so the plume reads against dark storm terrain,
    // dark oily core inside it.
    ctx.fillStyle = `rgba(196,198,204,${(alpha * 0.55).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.18, r * 0.82, phase * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(34,32,36,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, phase * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Flickering flame licks at the cowling when the engine is truly cooked.
  if (engine > 62) {
    for (let i = 0; i < 5; i++) {
      const flick = 0.5 + 0.5 * Math.sin(t * 23 + i * 2.4);
      ctx.fillStyle = `rgba(255,${110 + Math.round(flick * 80)},30,${0.35 + flick * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(14 + i * 3, -58 + flick * 10, 4 + flick * 5, 9 + flick * 13, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawWingtipTrails(game, plane) {
  const ctx = game.ctx;
  const strength = clamp(Math.abs(plane.bank) * 1.1 + (plane.agl < 60 ? 0.25 : 0), 0, 0.85);
  if (strength < 0.08 || plane.onGround) return;
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(side * 218, -52, side * 272, 60);
    grad.addColorStop(0, `rgba(255,255,255,${0.5 * strength})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 218, -54);
    ctx.quadraticCurveTo(side * 244, -4, side * 266, 72);
    ctx.stroke();
  }
}

function drawWing(ctx, plane) {
  const aileron = clamp(plane.bank * 1.4, -1, 1) * 11;
  const wingDamage = plane.damageZones ? plane.damageZones.wing : 0;
  for (const side of [-1, 1]) {
    // Damaged (right) wing droops and trails torn fabric.
    const droop = side > 0 ? wingDamage * 0.16 : 0;
    const grad = ctx.createLinearGradient(0, -72, 0, -34);
    grad.addColorStop(0, '#fdf6e3');
    grad.addColorStop(0.55, '#f3e3bd');
    grad.addColorStop(1, '#d9b978');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 22, -64);
    ctx.lineTo(side * 214, -76 + droop);
    ctx.quadraticCurveTo(side * 228, -74 + droop, side * 226, -62 + droop);
    ctx.lineTo(side * 220, -48 + droop);
    ctx.lineTo(side * 28, -40);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(122,84,40,0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Ember wingtip band.
    ctx.fillStyle = '#d84e22';
    ctx.beginPath();
    ctx.moveTo(side * 186, -74 + droop * 0.9);
    ctx.lineTo(side * 214, -76 + droop);
    ctx.quadraticCurveTo(side * 228, -74 + droop, side * 226, -62 + droop);
    ctx.lineTo(side * 220, -48 + droop);
    ctx.lineTo(side * 188, -50 + droop * 0.9);
    ctx.closePath();
    ctx.fill();
    // Aileron at the trailing edge, deflects with roll.
    const defl = side * aileron;
    ctx.fillStyle = '#e8d5a8';
    ctx.beginPath();
    ctx.moveTo(side * 128, -45);
    ctx.lineTo(side * 208, -50 + droop);
    ctx.lineTo(side * 208, -40 + droop + defl * 0.5);
    ctx.lineTo(side * 128, -35 - defl * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(122,84,40,0.5)';
    ctx.stroke();
    // Scorch + torn strips on the hurt wing.
    if (side > 0 && wingDamage > 22) {
      ctx.fillStyle = `rgba(40,34,30,${clamp(wingDamage / 160, 0, 0.55)})`;
      ctx.beginPath();
      ctx.ellipse(150, -56 + droop * 0.7, 46, 10, 0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(240,228,200,0.85)';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(168 + i * 16, -46 + droop);
        ctx.quadraticCurveTo(172 + i * 16, -30 + droop, 164 + i * 18, -18 + droop);
        ctx.stroke();
      }
    }
    // Wing strut down to the fuselage.
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 112, -50 + droop * 0.5);
    ctx.lineTo(side * 26, 26);
    ctx.stroke();
    // Flap inboard, droops when flaps are set.
    if (plane.flaps > 0) {
      ctx.fillStyle = '#e0c48e';
      ctx.beginPath();
      ctx.moveTo(side * 34, -41);
      ctx.lineTo(side * 122, -46);
      ctx.lineTo(side * 122, -38 + plane.flaps * 6);
      ctx.lineTo(side * 34, -33 + plane.flaps * 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

function drawTailplane(ctx, plane) {
  // Horizontal stabiliser nearest the camera: wide, low, foreshortened.
  const grad = ctx.createLinearGradient(0, 66, 0, 100);
  grad.addColorStop(0, '#f7ead0');
  grad.addColorStop(1, '#cfa95e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-112, 82);
  ctx.lineTo(-30, 68);
  ctx.lineTo(30, 68);
  ctx.lineTo(112, 82);
  ctx.lineTo(104, 99);
  ctx.lineTo(-104, 99);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,84,40,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#d84e22';
  ctx.fillRect(-112, 82, 24, 15);
  ctx.fillRect(88, 82, 24, 15);
  // Vertical fin rising toward the camera, ember with registration.
  const fin = ctx.createLinearGradient(0, 6, 0, 92);
  fin.addColorStop(0, '#e8641e');
  fin.addColorStop(1, '#a83a14');
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-8, 94);
  ctx.quadraticCurveTo(-11, 44, -5, 14);
  ctx.quadraticCurveTo(1, 2, 11, 10);
  ctx.quadraticCurveTo(19, 44, 15, 94);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,16,0.6)';
  ctx.stroke();
  ctx.save();
  ctx.translate(4, 56);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = 'rgba(255,246,226,0.95)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SKY-1', 0, 5);
  ctx.restore();
  void plane;
}

function drawFuselage(ctx, plane, t) {
  // Tapered body: broad tail cone near camera (low) narrowing to the nose.
  const body = ctx.createLinearGradient(-44, 0, 44, 0);
  body.addColorStop(0, '#c8a468');
  body.addColorStop(0.28, '#f7ead0');
  body.addColorStop(0.52, '#fffaf0');
  body.addColorStop(0.78, '#ecd9ae');
  body.addColorStop(1, '#b98f52');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-16, 96);
  ctx.quadraticCurveTo(-42, 56, -44, 8);
  ctx.quadraticCurveTo(-42, -36, -24, -62);
  ctx.quadraticCurveTo(-12, -80, 0, -82);
  ctx.quadraticCurveTo(12, -80, 24, -62);
  ctx.quadraticCurveTo(42, -36, 44, 8);
  ctx.quadraticCurveTo(42, 56, 16, 96);
  ctx.quadraticCurveTo(0, 105, -16, 96);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,84,40,0.6)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Ember cheatline sweeping along the flank.
  ctx.strokeStyle = '#d84e22';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 17, 92);
    ctx.quadraticCurveTo(side * 42, 42, side * 38, -14);
    ctx.quadraticCurveTo(side * 33, -44, side * 18, -64);
    ctx.stroke();
  }
  // Oil streaks down the flank when the engine is hurt.
  const engine = plane.damageZones ? plane.damageZones.engine : 0;
  if (engine > 20) {
    ctx.strokeStyle = `rgba(34,30,28,${clamp(engine / 130, 0, 0.7)})`;
    ctx.lineWidth = 5;
    for (const off of [0, 9, -8]) {
      ctx.beginPath();
      ctx.moveTo(20 + off, -56);
      ctx.quadraticCurveTo(36 + off, -6, 30 + off, 58);
      ctx.stroke();
    }
  }
  // Cabin windows behind the canopy.
  for (const side of [-1, 1]) {
    ctx.fillStyle = 'rgba(38,66,96,0.92)';
    roundRect(ctx, side > 0 ? 23 : -39, -4, 16, 21, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,225,250,0.55)';
    roundRect(ctx, side > 0 ? 26 : -36, -1, 6, 15, 3);
    ctx.fill();
  }
  // Exhaust puffs at high throttle (clean engine only — smoke tells its tale).
  if (plane.throttle > 0.35 && !plane.onGround && engine <= 20) {
    for (let i = 0; i < 3; i++) {
      const phase = (t * 2.6 + i / 3) % 1;
      ctx.fillStyle = `rgba(230,230,235,${0.18 * (1 - phase)})`;
      ctx.beginPath();
      ctx.arc(28 + phase * 14, 26 + phase * 46, 4 + phase * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#8a6a42';
  ctx.beginPath();
  ctx.ellipse(0, 100, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCanopyAndPilot(ctx, plane) {
  const glass = ctx.createLinearGradient(-28, -72, 28, -14);
  glass.addColorStop(0, 'rgba(196,232,252,0.96)');
  glass.addColorStop(0.45, 'rgba(96,156,204,0.94)');
  glass.addColorStop(1, 'rgba(38,76,120,0.96)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-25, -12);
  ctx.quadraticCurveTo(-28, -52, -12, -68);
  ctx.quadraticCurveTo(0, -75, 12, -68);
  ctx.quadraticCurveTo(28, -52, 25, -12);
  ctx.quadraticCurveTo(0, -3, -25, -12);
  ctx.closePath();
  ctx.fill();
  const look = clamp(plane.bank, -1, 1) * 6;
  ctx.fillStyle = '#26313e';
  ctx.beginPath();
  ctx.ellipse(look, -20, 16, 11, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath();
  ctx.arc(look, -37, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#31435c';
  ctx.beginPath();
  ctx.arc(look, -41, 10, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  ctx.fillRect(look - 11.5, -41, 5, 11);
  ctx.fillRect(look + 6.5, -41, 5, 11);
  ctx.strokeStyle = 'rgba(70,52,30,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-25, -12);
  ctx.quadraticCurveTo(-28, -52, -12, -68);
  ctx.quadraticCurveTo(0, -75, 12, -68);
  ctx.quadraticCurveTo(28, -52, 25, -12);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -73);
  ctx.lineTo(0, -9);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-16, -59);
  ctx.quadraticCurveTo(-7, -68, 4, -70);
  ctx.stroke();
}

function drawPropellerBlur(ctx, plane, t) {
  const rpmFrac = plane.rpm / 3170;
  if (rpmFrac < 0.08) return;
  ctx.save();
  ctx.translate(0, -84);
  ctx.scale(1, 0.24);
  const disc = ctx.createRadialGradient(0, 0, 8, 0, 0, 76);
  disc.addColorStop(0, 'rgba(40,40,48,0)');
  disc.addColorStop(0.72, `rgba(50,52,62,${0.10 + rpmFrac * 0.10})`);
  disc.addColorStop(0.96, `rgba(30,30,38,${0.20 + rpmFrac * 0.16})`);
  disc.addColorStop(1, 'rgba(30,30,38,0)');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(0, 0, 76, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(t * (14 + rpmFrac * 46));
  ctx.fillStyle = `rgba(36,36,44,${0.30 + rpmFrac * 0.25})`;
  for (const a of [0, Math.PI]) {
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(42, 0, 36, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(245,200,80,0.85)';
    ctx.beginPath();
    ctx.ellipse(70, 0, 7.5, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = '#d84e22';
  ctx.beginPath();
  ctx.ellipse(0, -84, 8.5, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawLandingGear(ctx, plane) {
  if (!plane.gearDown) return;
  const gearDamage = plane.damageZones ? plane.damageZones.gear : 0;
  ctx.strokeStyle = '#4c4438';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const sag = side > 0 ? gearDamage * 0.10 : 0;   // bent leg sits lower
    ctx.beginPath();
    ctx.moveTo(side * 25, 24);
    ctx.lineTo(side * (50 + sag * 0.4), 76 + sag);
    ctx.stroke();
    ctx.fillStyle = '#20242a';
    ctx.beginPath();
    ctx.ellipse(side * (54 + sag * 0.4), 89 + sag, 13, 17, side * sag * 0.01, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9ccd2';
    ctx.beginPath();
    ctx.ellipse(side * (54 + sag * 0.4), 89 + sag, 5.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(216,78,34,0.92)';
    ctx.beginPath();
    ctx.ellipse(side * (54 + sag * 0.4), 79 + sag, 14, 9, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.strokeStyle = '#4c4438';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 96);
  ctx.lineTo(0, 112);
  ctx.stroke();
  ctx.fillStyle = '#20242a';
  ctx.beginPath();
  ctx.ellipse(0, 116, 6, 8, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawNavigationLights(ctx, plane, t) {
  const strobe = (t % 1.15) < 0.07;
  const wingDamage = plane.damageZones ? plane.damageZones.wing : 0;
  const lights = [
    [-222, -62, '255,60,50'], [222, -62 + wingDamage * 0.16, '60,255,130'], [0, 102, '255,255,255'],
  ];
  for (const [x, y, color] of lights) {
    ctx.fillStyle = `rgba(${color},0.95)`;
    ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${color},${strobe ? 0.55 : 0.20})`;
    ctx.beginPath(); ctx.arc(x, y, strobe ? 17 : 10, 0, Math.PI * 2); ctx.fill();
  }
  const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
  ctx.fillStyle = `rgba(255,70,50,${0.45 + pulse * 0.55})`;
  ctx.beginPath(); ctx.arc(4, 4, 4.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255,70,50,${pulse * 0.30})`;
  ctx.beginPath(); ctx.arc(4, 4, 13, 0, Math.PI * 2); ctx.fill();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
