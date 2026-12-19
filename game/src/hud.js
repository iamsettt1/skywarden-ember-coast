// hud.js — heads-up display and screens: big altitude/speed/heading readouts,
// compass ribbon with target diamond, minimap, throttle/fuel/damage bars,
// objective banner, warnings, start menu with mission cards, help and debrief.

import { clamp, headingDegrees, flightWarnings, wrapAngle } from './flight-model.js';
import { missionTarget, objectiveLine, formatTime, MISSIONS } from './missions.js';
import { RUNWAY, TOWN, VILLAGE, terrainHeight } from './world.js';
import { roundRect } from './aircraft.js';
import { CONTROL_HELP } from './input.js';

const INK = '#f2f7fb';
const AMBER = '#ffb84d';
const CYAN = '#7fd4ff';

export function drawHud(game) {
  drawCompassRibbon(game);
  drawObjectivePanel(game);
  drawMinimap(game);
  if (game.view !== 'cockpit') {
    drawSpeedAndAltitude(game);
    drawSystemsPanel(game);
  }
  drawFlightPathMarker(game);
  drawWarnings(game);
  drawBanner(game);
  drawTargetMarker(game);
}

function panel(game, x, y, w, h, alpha = 0.52) {
  const ctx = game.ctx;
  ctx.fillStyle = `rgba(10,18,28,${alpha})`;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,205,240,0.34)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

export function drawCompassRibbon(game) {
  const { ctx, W } = game;
  const w = Math.min(520, W * 0.42), x = W / 2 - w / 2, y = 14;
  panel(game, x, y, w, 46, 0.46);
  const hdg = headingDegrees(game.plane);
  ctx.save();
  roundRect(ctx, x + 4, y + 3, w - 8, 40, 8);
  ctx.clip();
  ctx.textAlign = 'center';
  for (let deg = Math.floor((hdg - 70) / 10) * 10; deg <= hdg + 70; deg += 10) {
    const rel = ((deg - hdg + 540) % 360) - 180;
    const sx = W / 2 + rel * (w / 130);
    const norm = ((deg % 360) + 360) % 360;
    const label = norm === 0 ? 'N' : norm === 90 ? 'E' : norm === 180 ? 'S' : norm === 270 ? 'W'
      : norm % 30 === 0 ? String(norm / 10) : '';
    ctx.strokeStyle = 'rgba(242,247,251,0.85)';
    ctx.lineWidth = label ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(sx, y + 30);
    ctx.lineTo(sx, y + (label ? 20 : 25));
    ctx.stroke();
    if (label) {
      ctx.fillStyle = norm % 90 === 0 ? AMBER : INK;
      ctx.font = `bold ${norm % 90 === 0 ? 17 : 13}px system-ui, sans-serif`;
      ctx.fillText(label, sx, y + 17);
    }
  }
  const target = missionTarget(game);
  if (target) {
    const bearing = Math.atan2(target.x - game.plane.x, target.z - game.plane.z) * 180 / Math.PI;
    const rel = ((bearing - hdg + 540) % 360) - 180;
    const sx = W / 2 + clamp(rel, -62, 62) * (w / 130);
    ctx.fillStyle = AMBER;
    ctx.save();
    ctx.translate(sx, y + 36);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, y + 46);
  ctx.lineTo(W / 2 + 7, y + 46);
  ctx.lineTo(W / 2, y + 56);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(hdg) % 360).padStart(3, '0')}°`, W / 2, y + 74);
}

export function drawObjectivePanel(game) {
  const { ctx } = game;
  const m = game.mission;
  panel(game, 16, 14, 318, 92);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(m ? m.def.name : 'SKYWARDEN', 30, 42);
  ctx.fillStyle = INK;
  ctx.font = '600 14.5px system-ui, sans-serif';
  wrapText(ctx, objectiveLine(game), 30, 64, 292, 18);
  if (m) {
    ctx.fillStyle = CYAN;
    ctx.font = 'bold 14px system-ui, sans-serif';
    const target = missionTarget(game);
    let line = `TIME ${formatTime(m.time)}   SCORE ${m.score}`;
    if (target) {
      const d = Math.hypot(target.x - game.plane.x, target.z - game.plane.z);
      line += `   ${target.label} ${(d / 1000).toFixed(1)} km`;
    }
    ctx.fillText(line, 30, 96);
  }
}

export function drawMinimap(game) {
  const { ctx, W } = game;
  const size = 168, x = W - size - 16, y = 14;
  panel(game, x, y, size, size, 0.56);
  ctx.save();
  roundRect(ctx, x + 3, y + 3, size - 6, size - 6, 8);
  ctx.clip();
  ctx.fillStyle = 'rgba(16,52,84,0.9)';
  ctx.fillRect(x, y, size, size);
  const scale = size / 15000;
  const toMap = (wx, wz) => [x + size / 2 + wx * scale, y + size / 2 - wz * scale];
  // Island silhouettes sampled once from the real heightfield, then cached.
  if (!game.minimapLayer) {
    const layer = document.createElement('canvas');
    layer.width = size;
    layer.height = size;
    const lctx = layer.getContext('2d');
    lctx.fillStyle = 'rgba(96,156,92,0.95)';
    const cell = 4;
    for (let i = 0; i < size / cell; i++) {
      for (let j = 0; j < size / cell; j++) {
        const wx = (i * cell - size / 2) / scale;
        const wz = -(j * cell - size / 2) / scale;
        const h = terrainHeight(wx, wz);
        if (h > 2) {
          lctx.fillStyle = h > 335 ? 'rgba(232,240,246,0.95)' : h > 120
            ? 'rgba(74,128,76,0.95)' : 'rgba(104,166,94,0.95)';
          lctx.fillRect(i * cell, j * cell, cell + 0.5, cell + 0.5);
        }
      }
    }
    game.minimapLayer = layer;
  }
  ctx.drawImage(game.minimapLayer, x, y);
  const [rx, ry] = toMap(RUNWAY.x, RUNWAY.z);
  ctx.strokeStyle = '#f2f7fb';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(rx, ry + 7);
  ctx.lineTo(rx, ry - 7);
  ctx.stroke();
  for (const [place, color] of [[TOWN, '#ffd9a0'], [VILLAGE, '#ffb84d']]) {
    const [px, py] = toMap(place.x, place.z);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();
  }
  if (game.mission) {
    game.mission.rings.forEach((ring, i) => {
      const [px, py] = toMap(ring.x, ring.z);
      ctx.strokeStyle = ring.passed ? 'rgba(90,230,150,0.8)'
        : i === game.mission.ringIndex ? AMBER : 'rgba(72,220,225,0.8)';
      ctx.lineWidth = i === game.mission.ringIndex ? 2.6 : 1.6;
      ctx.beginPath(); ctx.arc(px, py, 4.4, 0, Math.PI * 2); ctx.stroke();
    });
  }
  const target = missionTarget(game);
  if (target) {
    const [px, py] = toMap(target.x, target.z);
    ctx.fillStyle = AMBER;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4.5, -4.5, 9, 9);
    ctx.restore();
  }
  const [px, py] = toMap(game.plane.x, game.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(game.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#d84e22';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3.5);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = 'rgba(242,247,251,0.85)';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER COAST', x + 10, y + size - 9);
  ctx.fillStyle = AMBER;
  ctx.textAlign = 'right';
  ctx.fillText('N ↑', x + size - 10, y + 18);
}

export function drawSpeedAndAltitude(game) {
  const { ctx, W, H, plane } = game;
  const knots = Math.round(plane.speed * 1.944);
  const feet = Math.max(0, Math.round(plane.y * 3.281));
  const aglFt = Math.max(0, Math.round(plane.agl * 3.281));
  // Left: airspeed. Right: altitude. Big enough to read at thumbnail size.
  panel(game, 16, H * 0.40, 138, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = CYAN;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('AIRSPEED', 30, H * 0.40 + 26);
  ctx.fillStyle = INK;
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(String(knots), 28, H * 0.40 + 70);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = CYAN;
  ctx.fillText('KNOTS', 30, H * 0.40 + 92);
  const stallKt = Math.round((23 - plane.flaps * 4.5) * 1.944);
  if (knots < stallKt + 12 && !plane.onGround) {
    ctx.fillStyle = '#ff6a55';
    ctx.fillText(`STALL ${stallKt}`, 84, H * 0.40 + 92);
  }

  panel(game, W - 154, H * 0.40, 138, 104);
  ctx.fillStyle = CYAN;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('ALTITUDE', W - 140, H * 0.40 + 26);
  ctx.fillStyle = INK;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(feet.toLocaleString('en-US'), W - 142, H * 0.40 + 68);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = CYAN;
  ctx.fillText(`FT · AGL ${aglFt}`, W - 140, H * 0.40 + 92);

  // Vertical speed arrow beside altitude.
  const vs = plane.vy;
  ctx.fillStyle = vs > 0.4 ? '#7fe8a8' : vs < -2.5 ? '#ff6a55' : 'rgba(242,247,251,0.7)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`${vs >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(vs * 197))} fpm`, W - 140, H * 0.40 + 126);
}

export function drawSystemsPanel(game) {
  const { ctx, H, plane } = game;
  const y = H - 118;
  panel(game, 16, y, 252, 102);
  bar(game, 30, y + 16, 150, 'THROTTLE', plane.throttle, AMBER);
  bar(game, 30, y + 44, 150, 'FUEL', plane.fuel / 100, plane.fuel < 14 ? '#ff5a48' : CYAN);
  bar(game, 30, y + 72, 150, 'DAMAGE', plane.damage / 100, plane.damage > 45 ? '#ff5a48' : '#c9b8ff');
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = plane.gearDown ? '#7fe8a8' : 'rgba(242,247,251,0.55)';
  ctx.fillText(plane.gearDown ? 'GEAR ▼' : 'GEAR ▲', 196, y + 28);
  ctx.fillStyle = plane.flaps > 0 ? AMBER : 'rgba(242,247,251,0.55)';
  ctx.fillText(`FLAPS ${plane.flaps}`, 196, y + 56);
  const windKt = Math.round(Math.hypot(plane.windX, plane.windZ) * 1.944);
  ctx.fillStyle = INK;
  ctx.fillText(`WIND ${windKt}kt`, 196, y + 84);
}

function bar(game, x, y, w, label, frac, color) {
  const ctx = game.ctx;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(242,247,251,0.85)';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(label, x, y - 3);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y + 2, w, 9, 4);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) {
    roundRect(ctx, x, y + 2, Math.max(8, w * clamp(frac, 0, 1)), 9, 4);
    ctx.fill();
  }
}

export function drawFlightPathMarker(game) {
  const { ctx, W, H, plane } = game;
  if (game.view === 'cockpit') return;
  const x = W / 2, y = H * 0.46;
  ctx.strokeStyle = 'rgba(127,212,255,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.moveTo(x - 30, y); ctx.lineTo(x - 13, y);
  ctx.moveTo(x + 13, y); ctx.lineTo(x + 30, y);
  ctx.moveTo(x, y - 13); ctx.lineTo(x, y - 24);
  ctx.stroke();
  void plane;
}

export function drawWarnings(game) {
  const warnings = flightWarnings(game.plane);
  if (!warnings.length) return;
  const { ctx, W, H } = game;
  const blink = Math.sin(game.t * 7) > -0.25;
  warnings.forEach((warning, i) => {
    if (warning.level === 'danger' && !blink) return;
    const y = H * 0.235 + i * 40;
    ctx.font = 'bold 25px system-ui, sans-serif';
    const w = ctx.measureText(warning.text).width + 44;
    ctx.fillStyle = warning.level === 'danger' ? 'rgba(160,26,16,0.82)' : 'rgba(150,96,10,0.82)';
    roundRect(ctx, W / 2 - w / 2, y - 28, w, 38, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(warning.text, W / 2, y);
  });
}

export function drawBanner(game) {
  const m = game.mission;
  if (!m || game.t > m.bannerUntil || !m.banner) return;
  const { ctx, W, H } = game;
  const fade = clamp((m.bannerUntil - game.t) / 0.7, 0, 1);
  ctx.globalAlpha = fade;
  ctx.font = 'bold 30px system-ui, sans-serif';
  const w = ctx.measureText(m.banner).width + 56;
  panel(game, W / 2 - w / 2, H * 0.145, w, 52, 0.58);
  ctx.fillStyle = AMBER;
  ctx.textAlign = 'center';
  ctx.fillText(m.banner, W / 2, H * 0.145 + 36);
  ctx.globalAlpha = 1;
}

export function drawTargetMarker(game) {
  const target = missionTarget(game);
  if (!target || !game.project) return;
  const p = game.project(target.x, target.y, target.z);
  const { ctx, W, H } = game;
  let x, y, onScreen = false;
  if (p && p.x > 30 && p.x < W - 30 && p.y > 30 && p.y < H - 30) {
    x = p.x; y = p.y; onScreen = true;
  } else {
    const bearing = Math.atan2(target.x - game.plane.x, target.z - game.plane.z);
    const rel = wrapAngle(bearing - game.plane.heading);
    x = W / 2 + clamp(rel, -1.25, 1.25) * W * 0.36;
    y = H * 0.30;
  }
  const dist = Math.hypot(target.x - game.plane.x, target.z - game.plane.z);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3;
  ctx.strokeRect(-11, -11, 22, 22);
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${target.label} ${(dist / 1000).toFixed(1)}km`, x, y + (onScreen ? 34 : -20));
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, ly);
      line = word;
      ly += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, ly);
}

// ---- Screens ---------------------------------------------------------------

export function drawStartMenu(game) {
  const { ctx, W, H } = game;
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(8,16,28,0.42)');
  shade.addColorStop(0.55, 'rgba(8,16,28,0.18)');
  shade.addColorStop(1, 'rgba(8,16,28,0.62)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = `bold ${Math.round(H * 0.028)}px system-ui, sans-serif`;
  ctx.fillText('E M B E R   C O A S T   R E S C U E', W / 2, H * 0.135);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(H * 0.105)}px system-ui, sans-serif`;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.fillText('SKYWARDEN', W / 2, H * 0.235);
  ctx.shadowBlur = 0;
  ctx.font = `600 ${Math.round(H * 0.024)}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(242,247,251,0.92)';
  ctx.fillText('Ring runs · rescue drops · storm landings over a living archipelago', W / 2, H * 0.285);

  const cardW = Math.min(272, W * 0.215), cardH = H * 0.30;
  const gap = 18;
  const totalW = cardW * 4 + gap * 3;
  const startX = W / 2 - totalW / 2, cardY = H * 0.36;
  game.menuCards = MISSIONS.map((mission, i) => {
    const x = startX + i * (cardW + gap);
    const hover = game.input.mouseX > (x / W) * 2 - 1 && game.input.mouseX < ((x + cardW) / W) * 2 - 1 &&
      game.input.mouseY > (cardY / H) * 2 - 1 && game.input.mouseY < ((cardY + cardH) / H) * 2 - 1;
    panel(game, x, cardY, cardW, cardH, hover ? 0.78 : 0.62);
    ctx.strokeStyle = hover ? AMBER : 'rgba(255,184,77,0.45)';
    ctx.lineWidth = hover ? 2.6 : 1.4;
    roundRect(ctx, x, cardY, cardW, cardH, 10);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = AMBER;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`SORTIE ${i + 1} · KEY ${i + 1}`, x + 18, cardY + 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(cardW * 0.105)}px system-ui, sans-serif`;
    wrapText(ctx, mission.name, x + 18, cardY + 66, cardW - 36, cardW * 0.115);
    ctx.font = '600 14.5px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(242,247,251,0.94)';
    wrapText(ctx, mission.brief, x + 18, cardY + 118, cardW - 36, 20);
    ctx.font = '13.5px system-ui, sans-serif';
    ctx.fillStyle = CYAN;
    wrapText(ctx, mission.detail, x + 18, cardY + cardH - 58, cardW - 36, 18);
    return { x: x / W, y: cardY / H, w: cardW / W, h: cardH / H, id: mission.id };
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(242,247,251,0.9)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Click a sortie or press 1–4 · Arrows fly · Shift throttle · C cockpit · H help', W / 2, H * 0.745);
}

export function drawHelpOverlay(game) {
  const { ctx, W, H } = game;
  ctx.fillStyle = 'rgba(6,12,20,0.72)';
  ctx.fillRect(0, 0, W, H);
  const w = 560, h = 470, x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(game, x, y, w, h, 0.92);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('PILOT HANDBOOK', x + 34, y + 48);
  ctx.font = '600 16px system-ui, sans-serif';
  CONTROL_HELP.forEach(([keys, what], i) => {
    const ly = y + 92 + i * 27;
    ctx.fillStyle = CYAN;
    ctx.fillText(keys, x + 34, ly);
    ctx.fillStyle = INK;
    ctx.fillText(what, x + 238, ly);
  });
  ctx.fillStyle = 'rgba(242,247,251,0.75)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Watch airspeed: below stall the wing buffets and drops. Land gently,', x + 34, y + h - 48);
  ctx.fillText('on the centreline, gear down — the grade remembers everything.', x + 34, y + h - 26);
}

export function drawDebrief(game) {
  const m = game.mission;
  if (!m || !m.debrief) return;
  const { ctx, W, H } = game;
  const d = m.debrief;
  ctx.fillStyle = 'rgba(6,12,20,0.45)';
  ctx.fillRect(0, 0, W, H);
  const w = 520, h = 400, x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(game, x, y, w, h, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`${m.def.name} — DEBRIEF`, W / 2, y + 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText(d.medal === '—' ? 'AIRCRAFT DOWN' : `${d.medal} MEDAL`, W / 2, y + 104);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(242,247,251,0.94)';
  wrapTextCentered(ctx, d.summary, W / 2, y + 138, w - 80, 23);
  const rows = [
    ['Mission score', d.score],
    ['Time bonus', `+${d.timeBonus}`],
    ['Fuel remaining bonus', `+${d.fuelBonus}`],
    ['Damage penalty', `-${d.damagePenalty}`],
    ['Sortie time', formatTime(d.time)],
    ...(d.grade ? [['Touchdown grade', d.grade]] : []),
  ];
  ctx.font = '600 16px system-ui, sans-serif';
  rows.forEach(([label, value], i) => {
    const ly = y + 196 + i * 27;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(242,247,251,0.82)';
    ctx.fillText(label, x + 64, ly);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.fillText(String(value), x + w - 64, ly);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(`TOTAL ${d.total}`, W / 2, y + h - 62);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(242,247,251,0.9)';
  ctx.fillText('Enter — fly again · Esc — mission board', W / 2, y + h - 28);
}

function wrapTextCentered(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, cx, ly);
      line = word;
      ly += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, cx, ly);
}

export function drawPaused(game) {
  const { ctx, W, H } = game;
  ctx.fillStyle = 'rgba(6,12,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText('PAUSED', W / 2, H * 0.47);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(242,247,251,0.9)';
  ctx.fillText('P — resume · R — restart sortie · Esc — mission board', W / 2, H * 0.535);
}
