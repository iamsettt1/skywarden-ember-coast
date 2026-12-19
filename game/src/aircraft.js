// aircraft.js — the SKYWARDEN bush plane drawn in chase view: cream-and-ember
// livery, glass canopy with pilot silhouette, high wing with deflecting
// ailerons, struts, tail feathers, spinning prop blur, navigation lights,
// condensation trails and exhaust puffs. Bank/pitch follow the flight model.

import { clamp } from './flight-model.js';

export function drawChaseAircraft(game) {
  const { ctx, W, H, plane, t } = game;
  const cx = W / 2 + Math.sin(plane.bank) * -14 + (game.aircraftOffsetX || 0);
  const cy = H * 0.565 + plane.pitch * H * 0.10 + Math.sin(t * 2.1) * 1.6;
  const s = Math.min(W, H) / 720;               // design scale at 1280x720
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank * 0.46);               // camera already rolled 52%
  ctx.scale(s, s);

  drawWingtipTrails(game, plane);
  drawTailplane(ctx, plane);
  drawWing(ctx, plane, t);
  drawFuselage(ctx, plane, t);
  drawCanopyAndPilot(ctx, plane);
  drawPropellerBlur(ctx, plane, t);
  drawLandingGear(ctx, plane);
  drawNavigationLights(ctx, plane, t);
  ctx.restore();
}

function drawWingtipTrails(game, plane) {
  const ctx = game.ctx;
  const strength = clamp(Math.abs(plane.bank) * 1.1 + (plane.agl < 60 ? 0.25 : 0), 0, 0.85);
  if (strength < 0.08 || plane.onGround) return;
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(side * 238, -34, side * 300, 96);
    grad.addColorStop(0, `rgba(255,255,255,${0.5 * strength})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 238, -36);
    ctx.quadraticCurveTo(side * 268, 22, side * 292, 104);
    ctx.stroke();
  }
}

function drawWing(ctx, plane, t) {
  const aileron = clamp(game_rollInput(plane), -1, 1) * 13;
  for (const side of [-1, 1]) {
    // Main wing panel with dihedral, ember tip and cream upper surface.
    const grad = ctx.createLinearGradient(0, -58, 0, -18);
    grad.addColorStop(0, '#fdf6e3');
    grad.addColorStop(0.55, '#f3e3bd');
    grad.addColorStop(1, '#d9b978');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 26, -52);
    ctx.lineTo(side * 246, -66);
    ctx.quadraticCurveTo(side * 258, -64, side * 256, -52);
    ctx.lineTo(side * 250, -38);
    ctx.lineTo(side * 34, -26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(122,84,40,0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Ember wingtip band.
    ctx.fillStyle = '#d84e22';
    ctx.beginPath();
    ctx.moveTo(side * 216, -63);
    ctx.lineTo(side * 246, -66);
    ctx.quadraticCurveTo(side * 258, -64, side * 256, -52);
    ctx.lineTo(side * 250, -38);
    ctx.lineTo(side * 218, -41);
    ctx.closePath();
    ctx.fill();
    // Aileron at the trailing edge, deflects with roll input.
    const defl = side * aileron;
    ctx.fillStyle = '#e8d5a8';
    ctx.beginPath();
    ctx.moveTo(side * 150, -33);
    ctx.lineTo(side * 238, -40);
    ctx.lineTo(side * 238, -40 + 11 + defl * 0.55);
    ctx.lineTo(side * 150, -33 + 11 - defl * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(122,84,40,0.5)';
    ctx.stroke();
    // Wing strut down to the fuselage.
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 128, -38);
    ctx.lineTo(side * 30, 34);
    ctx.stroke();
    // Flap inboard, droops when flaps are set.
    if (plane.flaps > 0) {
      ctx.fillStyle = '#e0c48e';
      ctx.beginPath();
      ctx.moveTo(side * 40, -27);
      ctx.lineTo(side * 142, -33);
      ctx.lineTo(side * 142, -33 + 8 + plane.flaps * 7);
      ctx.lineTo(side * 40, -27 + 8 + plane.flaps * 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    void t;
  }
}

function game_rollInput(plane) {
  return clamp(plane.bank * 1.4, -1, 1);
}

function drawTailplane(ctx, plane) {
  // Horizontal stabiliser + elevator, seen from behind-above.
  const grad = ctx.createLinearGradient(0, 62, 0, 92);
  grad.addColorStop(0, '#f7ead0');
  grad.addColorStop(1, '#d9b978');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-104, 74);
  ctx.lineTo(-30, 62);
  ctx.lineTo(30, 62);
  ctx.lineTo(104, 74);
  ctx.lineTo(98, 88);
  ctx.lineTo(-98, 88);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,84,40,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#d84e22';
  ctx.fillRect(-104, 74, 22, 13);
  ctx.fillRect(82, 74, 22, 13);
  // Vertical fin with ember flash and registration.
  const fin = ctx.createLinearGradient(0, -6, 0, 78);
  fin.addColorStop(0, '#e8641e');
  fin.addColorStop(1, '#b23c16');
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-7, 80);
  ctx.quadraticCurveTo(-10, 26, -4, -2);
  ctx.quadraticCurveTo(2, -12, 12, -4);
  ctx.quadraticCurveTo(20, 30, 15, 80);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,16,0.6)';
  ctx.stroke();
  ctx.save();
  ctx.translate(4, 44);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = 'rgba(255,246,226,0.95)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SKY-1', 0, 5);
  ctx.restore();
  void plane;
}

function drawFuselage(ctx, plane, t) {
  // Tapered body from tail (near camera, low) to nose (far, high).
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, '#c8a468');
  body.addColorStop(0.28, '#f7ead0');
  body.addColorStop(0.52, '#fffaf0');
  body.addColorStop(0.78, '#ecd9ae');
  body.addColorStop(1, '#b98f52');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-13, 86);
  ctx.quadraticCurveTo(-40, 48, -44, 6);
  ctx.quadraticCurveTo(-42, -38, -26, -66);
  ctx.quadraticCurveTo(-14, -88, 0, -90);
  ctx.quadraticCurveTo(14, -88, 26, -66);
  ctx.quadraticCurveTo(42, -38, 44, 6);
  ctx.quadraticCurveTo(40, 48, 13, 86);
  ctx.quadraticCurveTo(0, 94, -13, 86);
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
    ctx.moveTo(side * 15, 82);
    ctx.quadraticCurveTo(side * 42, 34, side * 38, -16);
    ctx.quadraticCurveTo(side * 34, -48, side * 20, -70);
    ctx.stroke();
  }
  // Cabin windows behind the canopy.
  for (const side of [-1, 1]) {
    ctx.fillStyle = 'rgba(38,66,96,0.92)';
    roundRect(ctx, side > 0 ? 24 : -40, -6, 16, 21, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,225,250,0.55)';
    roundRect(ctx, side > 0 ? 27 : -37, -3, 6, 15, 3);
    ctx.fill();
  }
  // Exhaust stub with heat shimmer puffs at high throttle.
  if (plane.throttle > 0.35 && !plane.onGround) {
    for (let i = 0; i < 3; i++) {
      const phase = (t * 2.6 + i / 3) % 1;
      ctx.fillStyle = `rgba(230,230,235,${0.20 * (1 - phase)})`;
      ctx.beginPath();
      ctx.arc(30 + phase * 16, 30 + phase * 44, 4 + phase * 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Tail cone + tie-down ring detail.
  ctx.fillStyle = '#8a6a42';
  ctx.beginPath();
  ctx.ellipse(0, 90, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCanopyAndPilot(ctx, plane) {
  // Glasshouse canopy: layered gradients, frame pillars, pilot silhouette.
  const glass = ctx.createLinearGradient(-30, -78, 30, -18);
  glass.addColorStop(0, 'rgba(196,232,252,0.96)');
  glass.addColorStop(0.45, 'rgba(96,156,204,0.94)');
  glass.addColorStop(1, 'rgba(38,76,120,0.96)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-27, -16);
  ctx.quadraticCurveTo(-30, -58, -13, -76);
  ctx.quadraticCurveTo(0, -84, 13, -76);
  ctx.quadraticCurveTo(30, -58, 27, -16);
  ctx.quadraticCurveTo(0, -6, -27, -16);
  ctx.closePath();
  ctx.fill();
  // Pilot: helmet, headset, shoulders — head turns slightly into the bank.
  const look = clamp(plane.bank, -1, 1) * 6;
  ctx.fillStyle = '#26313e';
  ctx.beginPath();
  ctx.ellipse(look, -24, 17, 12, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath();
  ctx.arc(look, -42, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#31435c';
  ctx.beginPath();
  ctx.arc(look, -46, 10.5, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  ctx.fillRect(look - 12, -46, 5, 11);
  ctx.fillRect(look + 7, -46, 5, 11);
  // Canopy frame + sun glint.
  ctx.strokeStyle = 'rgba(70,52,30,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-27, -16);
  ctx.quadraticCurveTo(-30, -58, -13, -76);
  ctx.quadraticCurveTo(0, -84, 13, -76);
  ctx.quadraticCurveTo(30, -58, 27, -16);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -82);
  ctx.lineTo(0, -12);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-18, -66);
  ctx.quadraticCurveTo(-8, -76, 4, -78);
  ctx.stroke();
}

function drawPropellerBlur(ctx, plane, t) {
  // Translucent prop disc ahead of the nose with two blade ghosts.
  const rpmFrac = plane.rpm / 3170;
  if (rpmFrac < 0.08) return;
  ctx.save();
  ctx.translate(0, -92);
  ctx.scale(1, 0.26);
  const disc = ctx.createRadialGradient(0, 0, 8, 0, 0, 84);
  disc.addColorStop(0, 'rgba(40,40,48,0)');
  disc.addColorStop(0.72, `rgba(50,52,62,${0.10 + rpmFrac * 0.10})`);
  disc.addColorStop(0.96, `rgba(30,30,38,${0.20 + rpmFrac * 0.16})`);
  disc.addColorStop(1, 'rgba(30,30,38,0)');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(0, 0, 84, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(t * (14 + rpmFrac * 46));
  ctx.fillStyle = `rgba(36,36,44,${0.30 + rpmFrac * 0.25})`;
  for (const a of [0, Math.PI]) {
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(46, 0, 40, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(245,200,80,0.85)';
    ctx.beginPath();
    ctx.ellipse(78, 0, 8, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // Spinner.
  ctx.fillStyle = '#d84e22';
  ctx.beginPath();
  ctx.ellipse(0, -92, 9, 7, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawLandingGear(ctx, plane) {
  if (!plane.gearDown) return;
  ctx.strokeStyle = '#4c4438';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 26, 26);
    ctx.lineTo(side * 52, 78);
    ctx.stroke();
    ctx.fillStyle = '#20242a';
    ctx.beginPath();
    ctx.ellipse(side * 56, 90, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9ccd2';
    ctx.beginPath();
    ctx.ellipse(side * 56, 90, 5.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheel spat in ember.
    ctx.fillStyle = 'rgba(216,78,34,0.92)';
    ctx.beginPath();
    ctx.ellipse(side * 56, 80, 14, 9, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.strokeStyle = '#4c4438';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 88);
  ctx.lineTo(0, 104);
  ctx.stroke();
  ctx.fillStyle = '#20242a';
  ctx.beginPath();
  ctx.ellipse(0, 108, 6, 8, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawNavigationLights(ctx, plane, t) {
  const strobe = (t % 1.15) < 0.07;
  const lights = [
    [-254, -52, '255,60,50'], [254, -52, '60,255,130'], [0, 92, '255,255,255'],
  ];
  for (const [x, y, color] of lights) {
    ctx.fillStyle = `rgba(${color},0.95)`;
    ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${color},${strobe ? 0.55 : 0.20})`;
    ctx.beginPath(); ctx.arc(x, y, strobe ? 17 : 10, 0, Math.PI * 2); ctx.fill();
  }
  // Red anti-collision beacon on the fin, pulsing.
  const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
  ctx.fillStyle = `rgba(255,70,50,${0.45 + pulse * 0.55})`;
  ctx.beginPath(); ctx.arc(4, -8, 4.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255,70,50,${pulse * 0.30})`;
  ctx.beginPath(); ctx.arc(4, -8, 13, 0, Math.PI * 2); ctx.fill();
  void plane;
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
