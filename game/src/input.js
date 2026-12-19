// input.js — keyboard and mouse pilot controls: arrows/WASD pitch and roll,
// Shift/Ctrl throttle, Q/E rudder, F flaps, G gear, B brake, Space drop,
// C camera, M mute, P pause, H help. Hold the mouse button to steer by mouse.

export function createInput(canvas) {
  const input = {
    keys: new Set(), pressed: new Set(),
    mouseX: 0, mouseY: 0, mouseDown: false, mouseSteer: false,
    clickX: -1, clickY: -1,
  };
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!input.keys.has(k)) input.pressed.add(k);
    input.keys.add(k);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => input.keys.clear());
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
    input.mouseY = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  canvas.addEventListener('pointerdown', (e) => {
    input.mouseDown = true;
    const r = canvas.getBoundingClientRect();
    input.clickX = (e.clientX - r.left) / r.width;
    input.clickY = (e.clientY - r.top) / r.height;
  });
  window.addEventListener('pointerup', () => { input.mouseDown = false; });
  return input;
}

export function wasPressed(input, key) {
  return input.pressed.has(key);
}

export function endInputFrame(input) {
  input.pressed.clear();
  input.clickX = -1;
  input.clickY = -1;
}

// Translate held keys (and optional mouse steering) into flight controls.
export function readControls(input) {
  const k = input.keys;
  const ctl = { pitch: 0, roll: 0, rudder: 0, throttle: 0, brake: false };
  if (k.has('arrowup') || k.has('w')) ctl.pitch -= 1;      // push: nose down
  if (k.has('arrowdown') || k.has('s')) ctl.pitch += 1;    // pull: nose up
  if (k.has('arrowleft') || k.has('a')) ctl.roll -= 1;
  if (k.has('arrowright') || k.has('d')) ctl.roll += 1;
  if (k.has('q')) ctl.rudder -= 1;
  if (k.has('e')) ctl.rudder += 1;
  if (k.has('shift')) ctl.throttle += 1;
  if (k.has('control')) ctl.throttle -= 1;
  if (k.has('b')) ctl.brake = true;
  if (input.mouseDown && input.mouseSteer) {
    ctl.roll += clampUnit(input.mouseX * 1.6);
    ctl.pitch += clampUnit(-input.mouseY * 1.4);
  }
  ctl.pitch = clampUnit(ctl.pitch);
  ctl.roll = clampUnit(ctl.roll);
  return ctl;
}

function clampUnit(v) { return Math.min(1, Math.max(-1, v)); }

export const CONTROL_HELP = [
  ['↑ / ↓  or  W / S', 'pitch (pull to climb)'],
  ['← / →  or  A / D', 'bank and turn'],
  ['Shift / Ctrl', 'throttle up / down'],
  ['Q / E', 'rudder (coordinate the turn, recover spins)'],
  ['F', 'flaps (slower stall, more drag)'],
  ['G', 'landing gear'],
  ['B', 'wheel brake'],
  ['Space', 'drop the rescue crate'],
  ['P', 'take photo (Photo Recon) / pause elsewhere'],
  ['O', 'pause'],
  ['C', 'chase / cockpit camera'],
  ['Mouse hold', 'steer by mouse'],
  ['M', 'mute'], ['H', 'help'], ['R', 'restart sortie'],
  ['1–6', 'launch sortie from the board'],
];
