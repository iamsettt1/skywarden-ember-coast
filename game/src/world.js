// world.js — the Ember Coast archipelago: analytic heightfield terrain, island
// layout, runway/town/village placement, seeded forests and time-of-day palettes.
// Everything is a pure function of position, so the world is identical every run.

export const RUNWAY = { x: 350, z: -1500, heading: 0, length: 940, width: 62, elevation: 14 };
export const TOWN = { x: 1020, z: -880, radius: 430 };
export const VILLAGE = { x: 4380, z: 2620, radius: 300 };
export const LIGHTHOUSE = { x: -1620, z: -1380 };
export const WORLD_RADIUS = 9800;

// Island massifs: [centreX, centreZ, amplitude, radius]. Height is the sum of
// gaussians over a sea floor, plus ridged noise where land rises.
const MASSIFS = [
  [-650, 750, 315, 1750],   // Ember Island main peak
  [650, -350, 150, 1250],   // Ember Island south shoulder (town + runway coast)
  [-1500, -1150, 120, 800], // lighthouse point
  [4350, 2700, 205, 1080],  // Gullrock Isle (rescue village)
  [-4550, 3450, 560, 1520], // Frostspire, the snow island
  [2600, -2600, 95, 620],   // south-east islet
  [-2900, -600, 80, 520],   // west islet
  [1500, 4300, 130, 760],   // north islet
  [6200, 600, 110, 700],    // far east islet
  [-1800, 5600, 150, 850],  // far north-west islet
];

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function ridgeNoise(x, z) {
  return Math.sin(x * 0.0035 + 1.7 * Math.sin(z * 0.0028)) *
         Math.cos(z * 0.0031 + 1.3 * Math.sin(x * 0.0024)) +
         0.45 * Math.sin(x * 0.0091 + z * 0.0063) * Math.cos(z * 0.0082 - x * 0.0051);
}

// Terrain height in metres at world (x east, z north). Sea level is 0.
export function terrainHeight(x, z) {
  let g = 0;
  for (const [cx, cz, amp, r] of MASSIFS) {
    const dx = x - cx, dz = z - cz;
    g += amp * Math.exp(-(dx * dx + dz * dz) / (r * r));
  }
  let h = -30 + g + 34 * ridgeNoise(x, z) * smoothstep(25, 150, g);
  h += 5 * Math.sin(x * 0.021) * Math.sin(z * 0.017) * smoothstep(10, 60, g);
  // Flatten pads: runway strip, town shelf and village shelf.
  h = flattenPad(h, x, z, RUNWAY.x, RUNWAY.z, RUNWAY.width * 1.9, RUNWAY.length * 0.62, RUNWAY.elevation);
  h = flattenPad(h, x, z, TOWN.x, TOWN.z, TOWN.radius, TOWN.radius, 16);
  h = flattenPad(h, x, z, VILLAGE.x, VILLAGE.z, VILLAGE.radius, VILLAGE.radius, 15);
  return h;
}

function flattenPad(h, x, z, cx, cz, halfW, halfL, elevation) {
  const dx = Math.abs(x - cx) / halfW;
  const dz = Math.abs(z - cz) / halfL;
  const d = Math.max(dx, dz);
  if (d >= 1.6) return h;
  const t = smoothstep(1.6, 0.85, d);
  return h * (1 - t) + elevation * t;
}

export function groundHeight(x, z) {
  return Math.max(0, terrainHeight(x, z));
}

export function isOnRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 &&
         Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2;
}

export function runwayThreshold() {
  return { x: RUNWAY.x, z: RUNWAY.z - RUNWAY.length / 2, y: RUNWAY.elevation };
}

// Deterministic seeded RNG so forests/towns/clouds are placed identically.
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function scatterForest() {
  const rnd = seededRandom(20261219);
  const trees = [];
  for (let i = 0; i < 7000 && trees.length < 2000; i++) {
    const x = (rnd() * 2 - 1) * 7200;
    const z = (rnd() * 2 - 1) * 7200;
    const h = terrainHeight(x, z);
    if (h < 7 || h > 165) continue;
    if (Math.abs(x - RUNWAY.x) < 190 && Math.abs(z - RUNWAY.z) < 760) continue;
    if (Math.hypot(x - TOWN.x, z - TOWN.z) < 360) continue;
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 260) continue;
    const slope = Math.abs(terrainHeight(x + 26, z) - h) + Math.abs(terrainHeight(x, z + 26) - h);
    if (slope > 17) continue;
    trees.push({ x, z, y: h, size: 17 + rnd() * 19, tone: rnd() });
  }
  return trees;
}

export function scatterTown(centre, count, seed, spread) {
  const rnd = seededRandom(seed);
  const houses = [];
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * spread;
    const x = centre.x + Math.cos(a) * r;
    const z = centre.z + Math.sin(a) * r * 0.82;
    const h = terrainHeight(x, z);
    if (h < 3) continue;
    houses.push({
      x, z, y: h, w: 17 + rnd() * 20, d: 15 + rnd() * 16,
      tall: 11 + rnd() * 17, roof: rnd(), lit: rnd(),
    });
  }
  return houses;
}

export function scatterClouds() {
  const rnd = seededRandom(777001);
  const clouds = [];
  for (let i = 0; i < 110; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 900 + rnd() * 8200;
    clouds.push({
      x: Math.cos(a) * r, z: Math.sin(a) * r,
      y: 720 + rnd() * 680, size: 190 + rnd() * 430, puffs: 4 + Math.floor(rnd() * 4),
      seed: rnd() * 100,
    });
  }
  return clouds;
}

export function scatterBirdFlocks() {
  const rnd = seededRandom(4242);
  const flocks = [];
  for (let i = 0; i < 7; i++) {
    flocks.push({
      cx: (rnd() * 2 - 1) * 3400, cz: (rnd() * 2 - 1) * 3400,
      cy: 190 + rnd() * 260, radius: 320 + rnd() * 420,
      speed: 0.014 + rnd() * 0.012, phase: rnd() * 9, count: 5 + Math.floor(rnd() * 5),
    });
  }
  return flocks;
}

// Time-of-day palettes: sky stops, fog, sun, terrain tint, water, light level.
export const PALETTES = {
  golden: {
    skyTop: '#2e5f9e', skyMid: '#7fb0d8', skyLow: '#f7c873', horizon: '#ffd9a0',
    fog: [247, 199, 140], sunAzimuth: -0.08, sunElevation: 0.17, sunColor: '#fff3c4',
    water: [24, 96, 128], waterDeep: [13, 58, 92], glitter: [255, 214, 140],
    ambient: 1.0, cloudTint: '255,240,220', cloudShade: '214,170,150', stars: 0,
    windowGlow: 0.55, name: 'golden hour',
  },
  day: {
    skyTop: '#2b6cb8', skyMid: '#79b4e6', skyLow: '#cfe8f7', horizon: '#e8f4fb',
    fog: [205, 228, 244], sunAzimuth: -0.7, sunElevation: 0.95, sunColor: '#ffffff',
    water: [26, 112, 150], waterDeep: [15, 70, 108], glitter: [230, 245, 255],
    ambient: 1.08, cloudTint: '255,255,255', cloudShade: '196,214,232', stars: 0,
    windowGlow: 0.12, name: 'midday',
  },
  dusk: {
    skyTop: '#1d2a5e', skyMid: '#5a4a8a', skyLow: '#e2703a', horizon: '#ff9e57',
    fog: [196, 116, 92], sunAzimuth: -0.55, sunElevation: 0.10, sunColor: '#ffb37a',
    water: [30, 62, 102], waterDeep: [16, 36, 68], glitter: [255, 150, 90],
    ambient: 0.78, cloudTint: '255,190,160', cloudShade: '110,90,140', stars: 0.55,
    windowGlow: 1.0, name: 'dusk',
  },
  storm: {
    skyTop: '#101a2c', skyMid: '#24344c', skyLow: '#3d526e', horizon: '#5a718c',
    fog: [74, 94, 118], sunAzimuth: -2.4, sunElevation: 0.16, sunColor: '#c8d6e8',
    water: [18, 48, 72], waterDeep: [10, 30, 50], glitter: [170, 195, 220],
    ambient: 0.62, cloudTint: '150,165,190', cloudShade: '52,64,86', stars: 0,
    windowGlow: 1.0, name: 'storm night',
  },
};

export function mixColor(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

export function cssColor(c, alpha = 1) {
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}

// Biome colour for a terrain cell before fog: sand, meadow, forest, rock and
// snow stops blended smoothly by height so slopes read as one landform.
const BIOME_STOPS = [
  [0, [224, 198, 150]],     // wet sand
  [7, [198, 180, 120]],     // dry grass shore
  [26, [118, 164, 86]],     // coastal meadow
  [80, [76, 138, 70]],      // meadow
  [150, [56, 112, 62]],     // forest green
  [225, [92, 106, 82]],     // high moor
  [300, [124, 118, 112]],   // rock
  [360, [238, 244, 250]],   // snow cap
];

export function biomeColor(h, slope, x, z, palette) {
  let c = BIOME_STOPS[BIOME_STOPS.length - 1][1];
  for (let i = 1; i < BIOME_STOPS.length; i++) {
    if (h <= BIOME_STOPS[i][0]) {
      const [h0, c0] = BIOME_STOPS[i - 1];
      const [h1, c1] = BIOME_STOPS[i];
      c = mixColor(c0, c1, (h - h0) / (h1 - h0));
      break;
    }
  }
  if (slope > 0.55 && h > 12) c = mixColor(c, [128, 112, 98], Math.min(0.7, slope - 0.4));
  const patch = 0.98 + 0.035 * Math.sin(x * 0.004 + Math.sin(z * 0.003) * 3.1);
  const a = palette.ambient * patch;
  return [Math.min(255, c[0] * a), Math.min(255, c[1] * a), Math.min(255, c[2] * a)];
}
