// Sky Courier — data: routes, liveries, palettes, seeded noise, terrain.
// Plain script (no modules) so the game also runs from file:// offline.
'use strict';
const SC = window.SC = {};

// ---------- small math / colour helpers ----------
SC.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
SC.lerp = (a, b, t) => a + (b - a) * t;
SC.smooth = (a, b, v) => { const t = SC.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
SC.hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
SC.mix = (c1, c2, t) => [SC.lerp(c1[0], c2[0], t), SC.lerp(c1[1], c2[1], t), SC.lerp(c1[2], c2[2], t)];
SC.shade = (c, f) => [SC.clamp(c[0] * f, 0, 255), SC.clamp(c[1] * f, 0, 255), SC.clamp(c[2] * f, 0, 255)];
SC.css = (c, a) => a === undefined
  ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
  : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// Deterministic RNG (mulberry32) so every route layout is stable.
SC.rng = (seed) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Value noise with smooth interpolation + 3-octave fbm, seeded per route.
function hash2(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
SC.noise = (x, z, seed) => {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return SC.lerp(SC.lerp(a, b, sx), SC.lerp(c, d, sx), sz);
};
SC.fbm = (x, z, seed) => {
  let v = 0, amp = 0.55, f = 1;
  for (let i = 0; i < 3; i++) { v += amp * SC.noise(x * f, z * f, seed + i * 101); amp *= 0.5; f *= 2.13; }
  return v; // ~0..1.03
};

// ---------- liveries (unlock by total stars) ----------
SC.LIVERIES = [
  { name: 'Courier Red',   stars: 0,  body: '#e8452c', wing: '#f4f1e8', stripe: '#ffd23e', accent: '#26324a', canopy: '#9fd8ef' },
  { name: 'Harbor Teal',   stars: 3,  body: '#0e8f8a', wing: '#eaf6f2', stripe: '#ffb03a', accent: '#173a4d', canopy: '#bfe9f7' },
  { name: 'Sunbeam',       stars: 8,  body: '#f6b81e', wing: '#fff6dd', stripe: '#e8452c', accent: '#5a3a12', canopy: '#a5dcf2' },
  { name: 'Violet Dusk',   stars: 14, body: '#6c3fb5', wing: '#e9e2fb', stripe: '#ff7ac2', accent: '#241239', canopy: '#c9b8ff' },
  { name: 'Arctic Mint',   stars: 21, body: '#39c2a5', wing: '#ffffff', stripe: '#2b6cb0', accent: '#12403a', canopy: '#d8f4ff' },
  { name: 'Midnight Gold', stars: 28, body: '#1d2438', wing: '#2c3550', stripe: '#f2c14e', accent: '#f2c14e', canopy: '#7fb2d9' },
];

// Weather presentation + base crosswind (units/s) that drifts dropped crates.
SC.WEATHER = {
  clear: { icon: '☀', label: 'Clear', wind: 3 },
  dusk: { icon: '◑', label: 'Dusk', wind: 4 },
  night: { icon: '☾', label: 'Night', wind: 3 },
  rain: { icon: '☂', label: 'Rain', wind: 7 },
  snow: { icon: '❄', label: 'Snow', wind: 6 },
  ash: { icon: '▲', label: 'Ash fall', wind: 5 },
  storm: { icon: '⚡', label: 'Storm', wind: 11 },
};

// ---------- the 12 routes ----------
// sky: [top, mid, horizon]; ground: [height, colour] stops low->high.
function route(o) {
  o.sky = o.sky.map(SC.hex); o.fog = SC.hex(o.fog);
  o.waterColor = o.waterColor ? SC.hex(o.waterColor) : null;
  o.ground = o.ground.map(([h, c]) => [h, SC.hex(c)]);
  o.rock = SC.hex(o.rock); o.treeColors = o.treeColors.map(SC.hex);
  o.sunColor = SC.hex(o.sunColor); o.cloudColor = SC.hex(o.cloudColor);
  o.ridgeFar = SC.hex(o.ridgeFar); o.ridgeNear = SC.hex(o.ridgeNear);
  return o;
}
SC.ROUTES = [
  route({ name: 'Canyon Run', sub: 'Red rock & river bends', type: 'canyon', seed: 11, diff: 1,
    length: 3000, rings: 10, drops: 2, time: 44, ringTime: 4, weather: 'clear', balloons: 5, birds: 3, storms: 0,
    sky: ['#2e7fd9', '#79b8ec', '#f6d9a8'], fog: '#cfe0ea', fogDist: 620, water: 1.1, waterColor: '#2fa8a0',
    ground: [[0, '#cbb06a'], [2.6, '#a89a55'], [7, '#c97e45'], [26, '#b45f36'], [55, '#96502f'], [90, '#7d4630']],
    rock: '#8a4a2e', treeColors: ['#3f7a3a', '#55883e', '#2f6534'], treeDensity: 0.62, treeType: 'pine',
    sun: [0.72, 0.16], sunColor: '#fff3c4', cloudColor: '#ffffff', ridgeFar: '#a86a4e', ridgeNear: '#8a5238',
    curve: 58, light: 1.0, desc: 'Thread the gorge, follow the river.' }),
  route({ name: 'Island Hopper', sub: 'Lagoon isles & palms', type: 'islands', seed: 23, diff: 1,
    length: 3200, rings: 11, drops: 2, time: 46, ringTime: 4, weather: 'clear', balloons: 6, birds: 4, storms: 0,
    sky: ['#1f8fd0', '#6fc7e8', '#d8f4e4'], fog: '#cdeef2', fogDist: 680, water: 0, waterColor: '#1595b8',
    ground: [[-4, '#e8d9a0'], [1.5, '#eed9a4'], [7, '#69b45e'], [20, '#3f8f4c'], [42, '#2f6e42']],
    rock: '#7a7f72', treeColors: ['#2e9e5b', '#57b84a', '#1f7a4d'], treeDensity: 0.8, treeType: 'palm',
    sun: [0.25, 0.14], sunColor: '#fff8d0', cloudColor: '#ffffff', ridgeFar: '#7fb8a8', ridgeNear: '#4e8f7a',
    curve: 46, light: 1.05, desc: 'Skim the lagoon from isle to isle.' }),
  route({ name: 'Snowpeak Pass', sub: 'Thin air over the ridge', type: 'snow', seed: 37, diff: 2,
    length: 3400, rings: 11, drops: 2, time: 46, ringTime: 4, weather: 'snow', balloons: 3, birds: 2, storms: 0,
    sky: ['#4a7fc4', '#9dbfdd', '#eef2f2'], fog: '#dde8ee', fogDist: 520, water: null,
    ground: [[0, '#cfe0ea'], [10, '#e8f0f4'], [34, '#aebfd0'], [62, '#8ba2b8'], [95, '#f4f8fa']],
    rock: '#71879c', treeColors: ['#2c5a4a', '#3a6e58', '#24483e'], treeDensity: 0.7, treeType: 'pine',
    sun: [0.8, 0.2], sunColor: '#fff6da', cloudColor: '#f2f6f8', ridgeFar: '#93aec6', ridgeNear: '#6e8aa6',
    curve: 42, light: 0.95, desc: 'Climb through falling snow.' }),
  route({ name: 'Dune Mail', sub: 'Mesas & desert thermals', type: 'desert', seed: 41, diff: 2,
    length: 3400, rings: 12, drops: 3, time: 45, ringTime: 4, weather: 'clear', balloons: 7, birds: 2, storms: 0,
    sky: ['#3a90d8', '#8ec8ee', '#fbe3ae'], fog: '#f0dfbc', fogDist: 640, water: null,
    ground: [[0, '#eec27a'], [8, '#e2ac58'], [20, '#cf8f45'], [40, '#b06a38']],
    rock: '#a55f33', treeColors: ['#4a8a4e', '#5da05a', '#3a7442'], treeDensity: 0.22, treeType: 'cactus',
    sun: [0.6, 0.12], sunColor: '#fff2bc', cloudColor: '#fffaf0', ridgeFar: '#c99a68', ridgeNear: '#a87848',
    curve: 50, light: 1.08, desc: 'Hot air, flat-topped mesas, long shadows.' }),
  route({ name: 'Dusk Coast', sub: 'Cliffs at golden hour', type: 'coast', seed: 53, diff: 2,
    length: 3600, rings: 12, drops: 3, time: 46, ringTime: 4, weather: 'dusk', balloons: 5, birds: 5, storms: 0,
    sky: ['#3c4a8a', '#c96a7a', '#ffb36b'], fog: '#e8a888', fogDist: 600, water: 0, waterColor: '#2a5f8a',
    ground: [[-3, '#c9a06a'], [2, '#d9b078'], [14, '#7a9a58'], [34, '#5d7d4c'], [60, '#6a6a58']],
    rock: '#7d6250', treeColors: ['#3d6e42', '#54824c', '#2f5a38'], treeDensity: 0.6, treeType: 'pine',
    sun: [0.18, 0.34], sunColor: '#ffcf8a', cloudColor: '#f7c8b0', ridgeFar: '#8a5f74', ridgeNear: '#5f4660',
    curve: 44, light: 0.9, desc: 'Ride the sunset along the shore.' }),
  route({ name: 'Neon Night City', sub: 'Rooftops & lit windows', type: 'city', seed: 67, diff: 3,
    length: 3600, rings: 12, drops: 3, time: 46, ringTime: 4, weather: 'night', balloons: 4, birds: 1, storms: 0,
    sky: ['#060d24', '#12244a', '#2c3d63'], fog: '#1c2c4a', fogDist: 560, water: null,
    ground: [[0, '#232c3e'], [2, '#2a3448']],
    rock: '#39445c', treeColors: ['#2c5a4a'], treeDensity: 0.06, treeType: 'pine',
    sun: [0.65, 0.13], sunColor: '#f2ecd8', cloudColor: '#33456b', ridgeFar: '#16233f', ridgeNear: '#101a30',
    curve: 26, light: 0.62, moon: true, desc: 'Deliver by moonlight between towers.' }),
  route({ name: 'Rain Valley', sub: 'Green hills, grey skies', type: 'rainvalley', seed: 71, diff: 3,
    length: 3800, rings: 13, drops: 3, time: 48, ringTime: 4, weather: 'rain', balloons: 3, birds: 2, storms: 1,
    sky: ['#3d5a72', '#6d8aa0', '#b8c8c4'], fog: '#9db4b4', fogDist: 430, water: 1.4, waterColor: '#3d7d8a',
    ground: [[0, '#7fae62'], [8, '#5d9a52'], [26, '#3f7d46'], [52, '#2f5f3e']],
    rock: '#5d6e5a', treeColors: ['#2f6e3e', '#41824a', '#265a34'], treeDensity: 0.95, treeType: 'round',
    sun: [0.7, 0.18], sunColor: '#e8ecd8', cloudColor: '#8fa5b2', ridgeFar: '#5f7d7a', ridgeNear: '#41604f',
    curve: 52, light: 0.8, desc: 'Rain-slick river, low cloud, one storm cell.' }),
  route({ name: 'Autumn Forest', sub: 'Ember maples & mist', type: 'autumn', seed: 83, diff: 3,
    length: 3800, rings: 13, drops: 3, time: 48, ringTime: 4, weather: 'dusk', balloons: 6, birds: 4, storms: 0,
    sky: ['#5a6fb0', '#c98a6a', '#ffd9a0'], fog: '#e0b490', fogDist: 560, water: 0.8, waterColor: '#4a7d8f',
    ground: [[0, '#a8733e'], [10, '#8f7a3a'], [26, '#6e6e42'], [48, '#55523e']],
    rock: '#6e5a48', treeColors: ['#d95f2e', '#e88a2e', '#c23e2e', '#e8b23e'], treeDensity: 1.15, treeType: 'round',
    sun: [0.3, 0.26], sunColor: '#ffd9a0', cloudColor: '#f2cdb2', ridgeFar: '#9a6a5e', ridgeNear: '#6e4a44',
    curve: 54, light: 0.92, desc: 'A sea of red and gold treetops.' }),
  route({ name: 'Volcano Post', sub: 'Lava river & ash fall', type: 'volcanic', seed: 97, diff: 4,
    length: 4000, rings: 14, drops: 3, time: 50, ringTime: 4, weather: 'ash', balloons: 2, birds: 1, storms: 1,
    sky: ['#2a2030', '#6e3a3a', '#c96a3a'], fog: '#7a4a3e', fogDist: 500, water: 1.0, waterColor: '#e85a1a',
    ground: [[0, '#3a3236'], [10, '#463a3c'], [30, '#54403e'], [58, '#3c2f33']],
    rock: '#2e262a', treeColors: ['#3a3a32'], treeDensity: 0.1, treeType: 'pine',
    sun: [0.68, 0.3], sunColor: '#ffb36b', cloudColor: '#5a4444', ridgeFar: '#4a3438', ridgeNear: '#33262a',
    curve: 48, light: 0.85, lava: true, desc: 'Follow the lava. Do not touch it.' }),
  route({ name: 'Arctic Dawn', sub: 'Icebergs in pink light', type: 'arctic', seed: 103, diff: 4,
    length: 4000, rings: 14, drops: 3, time: 50, ringTime: 4, weather: 'snow', balloons: 4, birds: 3, storms: 0,
    sky: ['#5a7fc0', '#c98ab0', '#ffd9c4'], fog: '#e3cdd4', fogDist: 600, water: 0.4, waterColor: '#7fb8cc',
    ground: [[-2, '#cfe4ec'], [2, '#eaf4f6'], [12, '#c4dce8'], [30, '#a8c8dc']],
    rock: '#8fb2c4', treeColors: ['#2c5a5e'], treeDensity: 0.15, treeType: 'pine',
    sun: [0.22, 0.3], sunColor: '#ffd9b0', cloudColor: '#f4dde4', ridgeFar: '#a8b8d4', ridgeNear: '#7e94b8',
    curve: 46, light: 0.95, desc: 'First light over the frozen strait.' }),
  route({ name: 'Storm Strait', sub: 'Lightning between spires', type: 'storm', seed: 113, diff: 5,
    length: 4300, rings: 15, drops: 3, time: 54, ringTime: 4, weather: 'storm', balloons: 2, birds: 1, storms: 3,
    sky: ['#1c2733', '#33424f', '#5d6e72'], fog: '#4a5a60', fogDist: 400, water: 0, waterColor: '#1e4048',
    ground: [[-4, '#3d4a4a'], [4, '#4a5a58'], [26, '#3a4648'], [58, '#2c3638']],
    rock: '#26302f', treeColors: ['#2c4a3e'], treeDensity: 0.25, treeType: 'pine',
    sun: [0.75, 0.14], sunColor: '#cfd8d2', cloudColor: '#2e3a42', ridgeFar: '#33424a', ridgeNear: '#222e33',
    curve: 56, light: 0.72, desc: 'Three storm cells. Hold on tight.' }),
  route({ name: 'The Grand Tour', sub: 'Every sky in one flight', type: 'tour', seed: 127, diff: 5,
    length: 5200, rings: 18, drops: 3, time: 60, ringTime: 4, weather: 'dusk', balloons: 8, birds: 6, storms: 2,
    sky: ['#2c4a8f', '#b06a8a', '#ffbe78'], fog: '#d9a888', fogDist: 620, water: 0.6, waterColor: '#2a7d9e',
    ground: [[-3, '#e0c088'], [3, '#c99a58'], [16, '#7fae62'], [38, '#a55f3d'], [72, '#7d4a38']],
    rock: '#7d5040', treeColors: ['#3f7a3a', '#d95f2e', '#2e9e5b', '#e8b23e'], treeDensity: 0.8, treeType: 'round',
    sun: [0.5, 0.3], sunColor: '#ffd9a0', cloudColor: '#f7cdb2', ridgeFar: '#8a5f6e', ridgeNear: '#5f4250',
    curve: 62, light: 0.95, desc: 'Canyon, coast and isles — the full circuit.' }),
];

SC.TOTAL_DROPS = SC.ROUTES.reduce((s, r) => s + r.drops, 0); // 33 drop zones

// Centre line the route (and its rings) weave along.
SC.centerX = (route, z) =>
  Math.sin(z * 0.0016 + route.seed) * route.curve + Math.sin(z * 0.00053 + route.seed * 2.7) * route.curve * 0.45;

// Terrain height at world (x, z) for a route. Analytic + fbm, deterministic.
SC.terrainH = (route, x, z) => {
  const cx = SC.centerX(route, z);
  const d = Math.abs(x - cx);
  const n = SC.fbm(x * 0.011, z * 0.011, route.seed);
  const n2 = SC.fbm(x * 0.0045 + 40, z * 0.0045, route.seed + 7);
  switch (route.type) {
    case 'canyon': {
      const wall = SC.smooth(36, 150, d);
      const riverbed = SC.smooth(30, 2, d) * 3.1; // dip below water level at the centre
      return 1.9 + n * 2.2 - riverbed + wall * wall * 78 + wall * n2 * 30;
    }
    case 'islands': {
      const n3 = SC.fbm(x * 0.0085 + 80, z * 0.0085, route.seed + 21);
      const b = Math.max(0, n3 - 0.4) / 0.6;
      return -7 + Math.pow(b, 1.6) * 58 + n * 3 - SC.smooth(80, 0, d) * 6;
    }
    case 'snow': {
      const ridge = 1 - Math.abs(2 * n2 - 1);
      return 2 + n * 5 + Math.pow(ridge, 2.1) * 92 * SC.smooth(24, 145, d);
    }
    case 'desert': {
      const mesa = SC.smooth(0.6, 0.68, n2) * 40 * SC.smooth(42, 115, d);
      return 1 + Math.sin(x * 0.045 + n * 7) * 2.6 + n * 7 + mesa;
    }
    case 'coast': {
      const shore = cx + Math.sin(z * 0.002 + route.seed) * 34;
      const dd = x - shore;
      return dd < 0 ? -4 + dd * 0.03 + n * 1.5 : 0.5 + SC.smooth(0, 125, dd) * 52 + n * 13;
    }
    case 'city':
      return 0;
    case 'rainvalley':
      return 0.4 + n * 2 + Math.pow(n2, 1.5) * 66 * SC.smooth(28, 150, d);
    case 'autumn':
      return 1 + n * 4 + Math.pow(n2, 1.4) * 46 * (0.35 + 0.65 * SC.smooth(18, 125, d));
    case 'volcanic': {
      const cone = Math.pow(Math.max(0, n2 - 0.35) / 0.65, 2) * 74;
      return 0.2 + n * 2 + cone * SC.smooth(24, 120, d) + SC.smooth(60, 170, d) * 18;
    }
    case 'arctic': {
      const berg = SC.smooth(0.58, 0.72, n2) * 26 * SC.smooth(38, 110, d);
      return 0.8 + n * 3.5 + berg;
    }
    case 'storm': {
      const ridge = 1 - Math.abs(2 * n2 - 1);
      return -5 + n * 2 + Math.pow(ridge, 2.6) * 86 * SC.smooth(34, 125, d);
    }
    case 'tour': {
      const wall = SC.smooth(40, 155, d);
      const b = Math.max(0, n2 - 0.45) / 0.55;
      const seg = SC.smooth(0.35, 0.6, z / route.length);
      const canyonH = 0.3 + n * 1.6 + wall * wall * 66 + wall * n2 * 24;
      const isleH = -6 + Math.pow(b, 1.7) * 54 + n * 3;
      return SC.lerp(canyonH, isleH, seg);
    }
    default:
      return n * 10;
  }
};

// Ground colour by height stops, steep slopes turn to rock, snow caps high.
SC.groundColor = (route, h, slope) => {
  const stops = route.ground;
  let c = stops[stops.length - 1][1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (h <= stops[i + 1][0]) {
      const t = SC.clamp((h - stops[i][0]) / Math.max(0.001, stops[i + 1][0] - stops[i][0]), 0, 1);
      c = SC.mix(stops[i][1], stops[i + 1][1], t);
      break;
    }
  }
  if (h < stops[0][0]) c = stops[0][1];
  const rockiness = SC.smooth(0.55, 1.05, slope);
  if (rockiness > 0) c = SC.mix(c, route.rock, rockiness * 0.85);
  return c;
};
