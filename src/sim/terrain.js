// The island and the sea floor around it, as one height field. Metres; 0 is mean sea level.
// x is east, z is south. The same shape every game: places are hand-laid, only loot and weather vary.
import { clamp, lerp, smooth, fbm, ridged, noise } from './util.js';

export const SIZE = 760, HALF = SIZE / 2, CELL = 2, N = SIZE / CELL + 1;
export const EDGE = 352; // the player is turned back past this radius

export const PLACES = [
  { id: 'cove', name: 'Wreckage Cove', x: 18, z: 122, r: 34, blurb: 'Where the sea left you.' },
  { id: 'slip', name: 'The High Slipway', x: 14, z: 52, r: 20, blurb: 'A boat, stranded far above the sea.' },
  { id: 'basin', name: 'The Basin', x: -38, z: 14, r: 22, blurb: 'Rain gathers here. It is safe to drink.' },
  { id: 'wood', name: 'Leanwood', x: -82, z: -14, r: 38, blurb: 'The trees all bend one way.' },
  { id: 'marsh', name: 'Reed Marsh', x: 104, z: 18, r: 32, blurb: 'Reeds, clay and soft ground.' },
  { id: 'crown', name: 'The Crown', x: 34, z: -62, r: 26, blurb: 'The one place the sea has never reached.' },
  { id: 'gannet', name: 'Gannet Rock', x: -176, z: -112, r: 30, blurb: 'An island until the sandbar dries.' },
  { id: 'flats', name: 'Kelp Flats', x: 10, z: 186, r: 42, blurb: 'The first ground the tide gives up.' },
  { id: 'coral', name: 'Coral Garden', x: -206, z: 44, r: 42, blurb: 'It glows a little, even by day.' },
  { id: 'village', name: 'Drowned Village', x: 214, z: 30, r: 42, blurb: 'Someone lived here before the sea did.' },
  { id: 'wrecks', name: 'Ship Graveyard', x: -128, z: 214, r: 46, blurb: 'Every one of them came in on a high tide.' },
  { id: 'ribs', name: 'The Ribs', x: 172, z: 214, r: 32, blurb: 'It swam here once, over all of this.' },
  { id: 'lamp', name: 'The Fallen Light', x: 176, z: -196, r: 32, blurb: 'A lighthouse, lying down.' },
  { id: 'pen', name: 'The Held Harbour', x: -98, z: -238, r: 36, blurb: 'The sea went out. This piece of it stayed.' },
  { id: 'deep', name: 'The Bell Deep', x: 26, z: -284, r: 42, blurb: 'The bell that rings when the tide turns.' },
];
export const place = id => PLACES.find(p => p.id === id);
export const SLIP = { x: 14, z: 52, y: 9.4 };
export const POND = { x: -38, z: 14, r: 13, y: 8.6 };
export const SPAWN = { x: 18, z: 117 };
// Rope points: the foot and head of the two climbs that need a climbing rope.
export const CLIMBS = [{ id: 'crown', foot: [58, -36], head: [44.5, -51.5] }];

const g = (x, z, cx, cz, r) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
const pad = (h, x, z, cx, cz, r, y, soft = 0.55) => lerp(h, y, 1 - smooth(r * soft, r, Math.hypot(x - cx, z - cz)));

function shape(x, z) {
  const a = Math.atan2(z, x), wob = 15 * noise(Math.cos(a) * 1.7 + 4, Math.sin(a) * 1.7, 31) + 8 * noise(Math.cos(a) * 4, Math.sin(a) * 4 + 9, 32);
  const r = Math.hypot(x, z) + wob + 7 * fbm(x / 40, z / 40, 3, 5);
  // cross-section: hill, slope, beach, flats, outer floor, drop-off
  let h;
  if (r < 100) h = lerp(13, 4.6, smooth(20, 100, r));
  else if (r < 145) h = lerp(4.6, -2.2, smooth(96, 150, r) * 1.02);
  else if (r < 220) h = lerp(-2.25, -6.6, (r - 145) / 75);
  else if (r < 300) h = lerp(-6.6, -12.2, (r - 220) / 80);
  else h = lerp(-12.2, -17, smooth(300, 360, r)) - Math.max(0, r - 350) * 0.4;
  const land = smooth(-1, 6, h), out = 1 - smooth(-6, 0, h);
  h += fbm(x / 34, z / 34, 4, 3) * (1.0 + 3.6 * land + 1.0 * out);
  h += out * Math.max(0, ridged(x / 46, z / 46, 3, 77) - 0.45) * 5.5; // reefs
  // sand ripples and drained channels on the floor
  h -= out * 1.0 * smooth(0.82, 1, 1 - Math.abs(noise(x / 60 + 3, z / 60, 91)));

  h += 6 * g(x, z, -8, -22, 34);
  // Leanwood shelf, basin
  h = pad(h, x, z, -82, -14, 40, 6.6 + fbm(x / 18, z / 18, 3, 41) * 2.2, 0.35);
  h += 3.2 * g(x, z, -38, 14, 25); h = pad(h, x, z, -38, 14, 23, 9.5, 0.62); h -= 2.6 * (1 - smooth(5, 14, Math.hypot(x + 38, z - 14)));
  // marsh: low and flat
  h = pad(h, x, z, 104, 18, 38, 1.5 + noise(x / 7, z / 7, 55) * 0.45, 0.6);
  // slipway terrace and the ramp down to the cove
  h = pad(h, x, z, SLIP.x, SLIP.z, 20, SLIP.y, 0.6);
  const rampT = clamp((z - 62) / 50), rampX = lerp(14, 18, rampT);
  h = lerp(h, lerp(9.2, 2.0, rampT), (1 - smooth(5, 12, Math.abs(x - rampX))) * smooth(58, 64, z) * (1 - smooth(108, 118, z)));
  // the Crown: shoulder, then a cliff ring, then a sloping top
  const cd = Math.hypot(x - 34, z + 62) + 2.6 * noise(x / 9, z / 9, 61);
  h += 7 * (1 - smooth(24, 58, cd));
  const crownTop = 31 + 5 * g(x, z, 32, -66, 13) + 0.8 * noise(x / 6, z / 6, 62);
  h = lerp(h, crownTop, 1 - smooth(18.5, 23.5, cd));
  // a flat foot for the climb
  h = pad(h, x, z, 60, -34, 9, 11, 0.4);
  // Gannet Rock and the sandbar that joins it at low water
  const bx = -176 + 112, t = clamp(((x - bx) * -112 + (z + 44) * -68) / (112 * 112 + 68 * 68)), sx = bx - 112 * t, sz = -44 - 68 * t;
  const bd = Math.hypot(x - sx, z - sz) + 3 * noise(x / 12, z / 12, 71);
  h = Math.max(h, lerp(-2.7, h - 3, smooth(6, 20, bd)));
  const gd = Math.hypot(x + 176, z + 112) + 4 * noise(x / 13, z / 13, 72);
  h = Math.max(h, lerp(9.6 + 1.2 * noise(x / 8, z / 8, 73), -7.5, smooth(9, 38, gd)) - Math.max(0, gd - 38) * 0.5);
  // drowned village: levelled ground and a causeway street
  h = pad(h, x, z, 214, 30, 44, -8.4 + noise(x / 9, z / 9, 81) * 0.25, 0.7);
  // coral garden bowl
  h = pad(h, x, z, -206, 44, 40, -6.0 + 1.1 * noise(x / 8, z / 8, 82), 0.5);
  // ship graveyard
  h = pad(h, x, z, -128, 214, 46, -10.2 + 0.6 * noise(x / 12, z / 12, 83), 0.6);
  // the Ribs and the Fallen Light: two levelled shelves in the empty corners
  h = pad(h, x, z, 172, 214, 34, -9.4 + 0.5 * noise(x / 9, z / 9, 85), 0.6);
  h = pad(h, x, z, 176, -196, 34, -7.4 + 0.4 * noise(x / 9, z / 9, 86), 0.6);
  // the Bell Deep: a bowl with a low island in it
  const dd = Math.hypot(x - 26, z + 284);
  h = lerp(h, lerp(-13.9, -11, smooth(20, 46, dd)), 1 - smooth(36, 56, dd)); h += 0.5 * noise(x / 6, z / 6, 84) * (1 - smooth(30, 50, dd));
  h += 1.1 * (1 - smooth(4, 10, dd));
  return h;
}

// The Held Harbour: a ring wall on the sea bed that keeps its water when the sea leaves. Angles are atan2(z, x).
export const PEN = { x: -98, z: -238, wall: 27, top: -3.1, lv: -3.75, floor: -7.4, dry: -7.8, gate: 3.14, ramp: [1.0, 1.5], stair: [2.0, 2.8] };
export const penD = (x, z) => Math.hypot(x - PEN.x, z - PEN.z);
export const penAt = (a, d) => [PEN.x + Math.cos(a) * d, PEN.z + Math.sin(a) * d];
export const netY = d => PEN.lv + .2 - .25 * (1 - Math.min(1, d / 24) ** 2);
export const WINCH = penAt(PEN.gate - .2, 27);
function pen(h, x, z) {
  const d = penD(x, z); if (d > 74) return h; let a = Math.atan2(z - PEN.z, x - PEN.x); if (a < -1.2) a += 6.2832; const n = .2 * noise(x / 6, z / 6, 87), T = PEN.top;
  h = lerp(h, -6.3 + n * 2, 1 - smooth(34, 52, d));
  if (d < 26) h = lerp(PEN.floor + n, -12.8, 1 - smooth(5, 11, d));
  const along = ([p, q], lo, hi) => a > p - .1 && a < q + .06 && d > lo && d < hi ? clamp((a - p) / (q - p)) : -1;
  if (Math.abs(d - PEN.wall) < 2.9) h = T; else { const o = along(PEN.ramp, 29, 34.2), i = along(PEN.stair, 18.4, 25); if (o >= 0) h = lerp(-6.2, T, o); if (i >= 0) h = lerp(T, PEN.floor, i); }
  // the gate gap, and the cut the water leaves by
  const gx = x - PEN.x, gz = Math.abs(z - PEN.z); if (gx < -20 && gz < 7) { const b = lerp(PEN.floor, -10.6, clamp((d - 28) / 34)); if (d < 31) { if (gz < 3) h = b; } else h = Math.min(h, lerp(b, h, smooth(3, 7, gz) + smooth(60, 74, d))); }
  return h;
}
let grid = null, base0 = null;
export function heights() {
  if (grid) return grid;
  grid = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) grid[j * N + i] = shape(i * CELL - HALF, j * CELL - HALF);
  base0 = grid.slice(); // the ground before the harbour: old saves count things laid out on it
  const i0 = Math.floor((PEN.x - 76 + HALF) / CELL), j0 = Math.floor((PEN.z - 76 + HALF) / CELL); for (let j = j0; j < j0 + 77; j++) for (let i = i0; i < i0 + 77; i++) grid[j * N + i] = pen(grid[j * N + i], i * CELL - HALF, j * CELL - HALF);
  return grid;
}
export const heightAt = (x, z) => sample(grid || heights(), x, z);
export const baseHeightAt = (x, z) => { heights(); return sample(base0, x, z); };
function sample(G, x, z) {
  let u = (x + HALF) / CELL, v = (z + HALF) / CELL;
  u = clamp(u, 0, N - 1.001); v = clamp(v, 0, N - 1.001); const i = u | 0, j = v | 0, fx = u - i, fz = v - j, k = j * N + i;
  // same diagonal split as the drawn mesh, so feet sit on the ground you see
  return fx + fz <= 1 ? G[k] + (G[k + 1] - G[k]) * fx + (G[k + N] - G[k]) * fz
    : G[k + N + 1] + (G[k + N] - G[k + N + 1]) * (1 - fx) + (G[k + 1] - G[k + N + 1]) * (1 - fz);
}
const slope = f => (x, z) => { const e = 1.2; return Math.hypot(f(x + e, z) - f(x - e, z), f(x, z + e) - f(x, z - e)) / (2 * e); };
export const slopeAt = slope(heightAt), baseSlopeAt = slope(baseHeightAt);
export function placeAt(x, z) { let b = null, bd = 1; for (const p of PLACES) { const d = Math.hypot(x - p.x, z - p.z) / p.r; if (d < bd) { bd = d; b = p; } } return b; }
