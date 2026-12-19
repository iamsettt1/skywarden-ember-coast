// cockpit.js — pilot's-eye instrument panel: artificial horizon, airspeed,
// altimeter, heading compass, vertical speed, fuel, RPM and temperature
// gauges with lit needles, warning lamps, yoke and window pillars.

import { clamp, headingDegrees } from './flight-model.js';
import { roundRect } from './aircraft.js';

export function drawCockpit(game) {
  const { ctx, W, H } = game;
  drawWindowFrame(game);
  const panelY = H * 0.665;
  drawPanel(game, panelY);
  drawYoke(game, panelY);
  const s = Math.min(W, H) / 720;
  const cy = panelY + 96 * s;
  const gauges = [
    ['ASI', W * 0.205, (x, y, r) => drawAirspeedGauge(game, x, y, r)],
    ['ATTITUDE', W * 0.335, (x, y, r) => drawAttitudeIndicator(game, x, y, r)],
    ['ALT', W * 0.465, (x, y, r) => drawAltimeter(game, x, y, r)],
    ['HDG', W * 0.595, (x, y, r) => drawHeadingCompass(game, x, y, r)],
    ['VSI', W * 0.715, (x, y, r) => drawVerticalSpeed(game, x, y, r)],
  ];
  for (const [, gx, draw] of gauges) draw(gx, cy, 57 * s);
  drawEngineCluster(game, W * 0.845, cy, s);
  drawWarningLamps(game, panelY, s);
}

function drawWindowFrame(game) {
  const { ctx, W, H } = game;
  ctx.fillStyle = '#1d232e';
  // Side pillars and header, leaving a wide windscreen.
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W * 0.085, 0); ctx.lineTo(W * 0.028, H * 0.70); ctx.lineTo(0, H * 0.70);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W * 0.915, 0); ctx.lineTo(W * 0.972, H * 0.70); ctx.lineTo(W, H * 0.70);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, H * 0.028);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(W * 0.06, 0, 3, H * 0.68);
  ctx.fillRect(W * 0.935, 0, 3, H * 0.68);
}

function drawPanel(game, panelY) {
  const { ctx, W, H } = game;
  const grad = ctx.createLinearGradient(0, panelY, 0, H);
  grad.addColorStop(0, '#39424f');
  grad.addColorStop(0.12, '#272f3a');
  grad.addColorStop(1, '#161c25');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(W * 0.5, panelY - 34, W, panelY + 26);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  // Glare shield lip with warm instrument backlight spill.
  ctx.strokeStyle = 'rgba(255,190,110,0.35)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, panelY + 26);
  ctx.quadraticCurveTo(W * 0.5, panelY - 34, W, panelY + 26);
  ctx.stroke();
  ctx.fillStyle = '#e8eef4';
  ctx.font = `bold ${Math.max(13, H * 0.021)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('SKYWARDEN', W * 0.045, panelY + 44);
  ctx.fillStyle = 'rgba(255,196,110,0.9)';
  ctx.font = `${Math.max(10, H * 0.015)}px system-ui, sans-serif`;
  ctx.fillText('EMBER COAST RESCUE', W * 0.045, panelY + 64);
}

function gaugeFace(game, x, y, r, label) {
  const ctx = game.ctx;
  const face = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.15, x, y, r);
  face.addColorStop(0, '#2e3745');
  face.addColorStop(1, '#11161f');
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#59657a';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,196,110,0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(x, y, r - 4, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(232,238,244,0.85)';
  ctx.font = `bold ${r * 0.175}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.84);
}

function gaugeTicks(game, x, y, r, count, startAngle, sweep, labelEvery, labelFn) {
  const ctx = game.ctx;
  ctx.fillStyle = '#e8eef4';
  ctx.strokeStyle = '#e8eef4';
  ctx.font = `bold ${r * 0.20}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= count; i++) {
    const a = startAngle + (i / count) * sweep;
    const major = i % labelEvery === 0;
    ctx.lineWidth = major ? 2.6 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.80, y + Math.sin(a) * r * 0.80);
    ctx.lineTo(x + Math.cos(a) * r * (major ? 0.68 : 0.73), y + Math.sin(a) * r * (major ? 0.68 : 0.73));
    ctx.stroke();
    if (major && labelFn) {
      ctx.fillText(labelFn(i), x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52);
    }
  }
  ctx.textBaseline = 'alphabetic';
}

function gaugeNeedle(game, x, y, r, angle, color = '#ffb84d') {
  const ctx = game.ctx;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.4, r * 0.055);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(angle) * r * 0.18, y - Math.sin(angle) * r * 0.18);
  ctx.lineTo(x + Math.cos(angle) * r * 0.74, y + Math.sin(angle) * r * 0.74);
  ctx.stroke();
  ctx.fillStyle = '#e8eef4';
  ctx.beginPath(); ctx.arc(x, y, r * 0.10, 0, Math.PI * 2); ctx.fill();
}

const A0 = Math.PI * 0.75;          // gauge sweep start (lower-left)
const SWEEP = Math.PI * 1.5;        // 270 degrees

export function drawAirspeedGauge(game, x, y, r) {
  gaugeFace(game, x, y, r, 'KNOTS');
  // Green/yellow/red arcs.
  const ctx = game.ctx;
  for (const [from, to, color] of [[45, 140, '#3fae5a'], [140, 165, '#e8b93c'], [165, 180, '#d8402e']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = r * 0.09;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.86, A0 + (from / 180) * SWEEP, A0 + (to / 180) * SWEEP);
    ctx.stroke();
  }
  gaugeTicks(game, x, y, r, 18, A0, SWEEP, 3, (i) => String(i * 10));
  const knots = game.plane.speed * 1.944;
  gaugeNeedle(game, x, y, r, A0 + clamp(knots / 180, 0, 1) * SWEEP);
}

export function drawAltimeter(game, x, y, r) {
  gaugeFace(game, x, y, r, 'ALT FT');
  gaugeTicks(game, x, y, r, 10, -Math.PI / 2, Math.PI * 2, 1, (i) => String(i % 10));
  const feet = Math.max(0, game.plane.y * 3.281);
  gaugeNeedle(game, x, y, r, -Math.PI / 2 + ((feet % 1000) / 1000) * Math.PI * 2);
  // Short thousands needle.
  const ctx = game.ctx;
  const a = -Math.PI / 2 + ((feet % 10000) / 10000) * Math.PI * 2;
  ctx.strokeStyle = '#e8eef4';
  ctx.lineWidth = r * 0.09;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * r * 0.44, y + Math.sin(a) * r * 0.44);
  ctx.stroke();
}

export function drawAttitudeIndicator(game, x, y, r) {
  const ctx = game.ctx;
  const plane = game.plane;
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.bank);
  const pitchPx = clamp(plane.pitch, -0.6, 0.6) * r * 1.5;
  const sky = ctx.createLinearGradient(0, -r, 0, pitchPx);
  sky.addColorStop(0, '#3f7fc4');
  sky.addColorStop(1, '#9fc8ea');
  ctx.fillStyle = sky;
  ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 1.6 + pitchPx);
  const gnd = ctx.createLinearGradient(0, pitchPx, 0, r);
  gnd.addColorStop(0, '#8a6a44');
  gnd.addColorStop(1, '#5c452a');
  ctx.fillStyle = gnd;
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 1.6, pitchPx - 1.4, r * 3.2, 2.8);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const deg of [-20, -10, 10, 20]) {
    const ly = pitchPx - deg * r * 0.026;
    const w = Math.abs(deg) === 10 ? r * 0.34 : r * 0.22;
    ctx.fillRect(-w / 2, ly - 1, w, 2);
  }
  ctx.restore();
  ctx.strokeStyle = '#59657a';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffb84d';
  ctx.lineWidth = Math.max(3, r * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y);
  ctx.lineTo(x - r * 0.18, y);
  ctx.lineTo(x - r * 0.18, y + r * 0.14);
  ctx.moveTo(x + r * 0.62, y);
  ctx.lineTo(x + r * 0.18, y);
  ctx.lineTo(x + r * 0.18, y + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffb84d';
  ctx.beginPath(); ctx.arc(x, y, r * 0.06, 0, Math.PI * 2); ctx.fill();
}

export function drawHeadingCompass(game, x, y, r) {
  gaugeFace(game, x, y, r, 'HEADING');
  const ctx = game.ctx;
  const hdg = headingDegrees(game.plane);
  const cardinals = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
  ctx.font = `bold ${r * 0.24}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + (i * 30 - hdg) * Math.PI / 180;
    ctx.fillStyle = i % 3 === 0 ? '#ffb84d' : '#e8eef4';
    ctx.fillText(cardinals[i], x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66);
  }
  ctx.textBaseline = 'alphabetic';
  // Lubber line + fixed plane glyph.
  ctx.fillStyle = '#ffb84d';
  ctx.beginPath();
  ctx.moveTo(x - 6, y - r * 0.96);
  ctx.lineTo(x + 6, y - r * 0.96);
  ctx.lineTo(x, y - r * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e8eef4';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.34); ctx.lineTo(x, y + r * 0.30);
  ctx.moveTo(x - r * 0.34, y - r * 0.05); ctx.lineTo(x + r * 0.34, y - r * 0.05);
  ctx.moveTo(x - r * 0.18, y + r * 0.30); ctx.lineTo(x + r * 0.18, y + r * 0.30);
  ctx.stroke();
}

export function drawVerticalSpeed(game, x, y, r) {
  gaugeFace(game, x, y, r, 'FT/MIN');
  gaugeTicks(game, x, y, r, 8, A0, SWEEP, 2,
    (i) => String((i - 4) * 5));
  const fpm = clamp(game.plane.vy * 196.85, -2000, 2000);
  gaugeNeedle(game, x, y, r, A0 + ((fpm + 2000) / 4000) * SWEEP, '#7fd4ff');
}

function drawEngineCluster(game, x, cy, s) {
  const plane = game.plane;
  drawSmallGauge(game, x - 52 * s, cy - 42 * s, 34 * s, 'RPM', plane.rpm / 3200, '#ffb84d');
  drawSmallGauge(game, x + 52 * s, cy - 42 * s, 34 * s, 'FUEL', plane.fuel / 100,
    plane.fuel < 14 ? '#ff5a48' : '#7fd4ff');
  drawSmallGauge(game, x - 52 * s, cy + 44 * s, 34 * s, 'TEMP', clamp(plane.engineTemp / 130, 0, 1),
    plane.engineTemp > 104 ? '#ff5a48' : '#9fe8a8');
  drawSmallGauge(game, x + 52 * s, cy + 44 * s, 34 * s, 'OIL', clamp(plane.oilPressure / 82, 0, 1),
    plane.oilPressure < 26 ? '#ff5a48' : plane.oilPressure < 38 ? '#ffb84d' : '#7fe8a8');
}

function drawSmallGauge(game, x, y, r, label, frac, color) {
  gaugeFace(game, x, y, r, label);
  gaugeTicks(game, x, y, r, 4, A0, SWEEP, 4, null);
  gaugeNeedle(game, x, y, r, A0 + clamp(frac, 0, 1) * SWEEP, color);
}

function drawWarningLamps(game, panelY, s) {
  const ctx = game.ctx;
  const plane = game.plane;
  const lamps = [
    ['STALL', plane.stalled || plane.spin !== 0, '#ff4030'],
    ['GEAR', plane.gearDown, '#3fae5a'],
    ['FLAPS', plane.flaps > 0, '#e8b93c'],
    ['FUEL', plane.fuel < 14, '#ff4030'],
    ['OIL', plane.oilPressure < 26, '#ff4030'],
    ['ICE', plane.carbIce > 0.45, '#7fd4ff'],
  ];
  lamps.forEach(([label, on, color], i) => {
    const x = game.W * 0.045 + (i % 2) * 72 * s;
    const y = panelY + 92 * s + Math.floor(i / 2) * 32 * s;
    ctx.fillStyle = on ? color : 'rgba(60,70,84,0.7)';
    roundRect(ctx, x, y, 64 * s, 24 * s, 5 * s);
    ctx.fill();
    if (on) {
      ctx.fillStyle = color.replace(')', ',0.30)').replace('#', 'rgba(');
    }
    ctx.fillStyle = on ? '#10141c' : 'rgba(200,210,222,0.55)';
    ctx.font = `bold ${13 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + 32 * s, y + 17 * s);
  });
}

function drawYoke(game, panelY) {
  const ctx = game.ctx;
  const { W, H } = game;
  const x = W * 0.335, y = H * 0.995;
  const s = Math.min(W, H) / 720;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-game.plane.bank * 0.55);
  ctx.strokeStyle = '#141a23';
  ctx.lineWidth = 15 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-92 * s, -26 * s);
  ctx.quadraticCurveTo(-96 * s, 22 * s, -38 * s, 30 * s);
  ctx.lineTo(38 * s, 30 * s);
  ctx.quadraticCurveTo(96 * s, 22 * s, 92 * s, -26 * s);
  ctx.stroke();
  ctx.strokeStyle = '#2c3646';
  ctx.lineWidth = 8 * s;
  ctx.beginPath();
  ctx.moveTo(-92 * s, -26 * s);
  ctx.quadraticCurveTo(-96 * s, 22 * s, -38 * s, 30 * s);
  ctx.lineTo(38 * s, 30 * s);
  ctx.quadraticCurveTo(96 * s, 22 * s, 92 * s, -26 * s);
  ctx.stroke();
  ctx.fillStyle = '#232c39';
  roundRect(ctx, -34 * s, 6 * s, 68 * s, 40 * s, 9 * s);
  ctx.fill();
  ctx.fillStyle = '#ffb84d';
  ctx.font = `bold ${15 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SKY', 0, 32 * s);
  ctx.restore();
  void panelY;
}
