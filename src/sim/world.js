// Lays out everything standing on the island: things to gather, rocks, houses, wrecks.
import { rng, hyp } from './util.js';
import { heightAt, slopeAt, place, SLIP, POND, SPAWN, CLIMBS, EDGE } from './terrain.js';
import { NODES } from './data.js';

// Tall sea stacks. They stay above water even on a king tide, and shape the way out.
export const STACKS = [[-46, 236, 7, 19], [58, 214, 6, 17], [6, 268, 8, 21], [-22, 312, 6, 16], [66, 296, 9, 22], [112, 250, 7, 18], [-84, 288, 8, 18], [150, 156, 7, 20], [-150, 128, 7, 17], [-228, 118, 8, 20], [-262, -30, 9, 22], [-120, -196, 7, 18], [-52, -238, 6, 16], [104, -232, 8, 20], [180, -120, 9, 23], [262, 92, 8, 19], [250, -52, 7, 17], [-196, 206, 6, 16], [36, 330, 6, 17]].map(([x, z, r, top]) => ({ x, z, r, top }));
export const HOUSES = [[200, 14, .2, 9, 7], [221, 9, -.1, 8, 7], [237, 24, .5, 8, 8], [196, 36, .1, 8, 6], [219, 34, 1.5, 9, 7], [236, 48, -.3, 9, 7], [205, 55, .9, 8, 7]].map(([x, z, rot, w, d], i) => ({ x, z, rot, w, d, i }));
export const HULLS = [[-128, 206, .5, 34, 9], [-104, 232, -1.0, 26, 8], [-158, 226, 1.5, 28, 8], [-140, 184, -.3, 20, 6], [-96, 200, 2.2, 18, 6]].map(([x, z, rot, len, wid]) => ({ x, z, rot, len, wid }));

export function makeWorld(seed) {
  const r = rng(seed * 2654435761 + 11), nodes = [], cols = [];
  const col = (x1, z1, x2, z2, rad, top) => cols.push({ x1, z1, x2, z2, r: rad, top });
  for (const s of STACKS) col(s.x, s.z, s.x, s.z, s.r, s.top);
  const rot2 = (h, lx, lz) => [h.x + lx * Math.cos(h.rot) + lz * Math.sin(h.rot), h.z - lx * Math.sin(h.rot) + lz * Math.cos(h.rot)];
  const wall = (h, ax, az, bx, bz, rad, ht) => { const a = rot2(h, ax, az), b = rot2(h, bx, bz); col(a[0], a[1], b[0], b[1], rad, heightAt(h.x, h.z) + ht); };
  for (const h of HOUSES) { const w = h.w / 2, d = h.d / 2; wall(h, -w, -d, w, -d, .3, 2.6); wall(h, -w, -d, -w, d, .3, 2.6); wall(h, w, -d, w, d, .3, 2.6); wall(h, -w, d, -1.1, d, .3, 2.6); wall(h, 1.1, d, w, d, .3, 2.6); }
  for (const h of HULLS) { const L = h.len / 2, W = h.wid / 2; for (const s of [-1, 1]) { wall(h, -L * .72, s * W * .78, -L * .1, s * W, .5, 4); wall(h, L * .22, s * W * .96, L * .72, s * W * .62, .5, 4); } }
  col(SLIP.x - 1.6, SLIP.z - 1.8, SLIP.x + 1.6, SLIP.z - 1.8, .01, -99); // placeholder keeps ids steady
  const put = (type, x, z, extra) => { const n = { id: nodes.length, type, x, z, y: heightAt(x, z), rot: r() * 6.283, s: r.range(.85, 1.2), ...extra }; nodes.push(n); if (type === 'tree') col(x, z, x, z, .38, n.y + 9); if (type === 'palm') col(x, z, x, z, .3, n.y + 9); return n; };
  const free = (x, z, gap) => nodes.every(n => hyp(n.x - x, n.z - z) > gap) && cols.every(c => segDist(c, x, z) > c.r + .8) && CLIMBS.every(c => hyp(c.foot[0] - x, c.foot[1] - z) > 5 && hyp(c.head[0] - x, c.head[1] - z) > 4);
  // scatter n of a type in a disc, inside a height band
  const scatter = (type, n, cx, cz, rad, lo, hi, gap = 2.2, extra) => { let left = n; for (let t = 0; t < n * 60 && left; t++) { const a = r() * 6.283, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, h = heightAt(x, z); if (h < lo || h > hi || slopeAt(x, z) > .8 || hyp(x, z) > EDGE - 6 || hyp(x - SLIP.x, z - SLIP.z) < 9 || hyp(x - POND.x, z - POND.z) < POND.r + 1) continue; if (!free(x, z, gap)) continue; put(type, x, z, extra); left--; } };
  const P = id => { const p = place(id); return [p.x, p.z]; };
  const [wx, wz] = P('wood'), [mx, mz] = P('marsh'), [gx, gz] = P('gannet'), [fx, fz] = P('flats'), [cx, cz] = P('coral'), [vx, vz] = P('village'), [sx, sz] = P('wrecks');
  // things every run is promised, near the start
  scatter('drift', 7, SPAWN.x, SPAWN.z - 2, 24, .2, 3, 3); scatter('stone', 8, SPAWN.x, SPAWN.z - 6, 28, .4, 5, 2.5);
  scatter('palm', 3, SPAWN.x + 4, SPAWN.z - 14, 26, 1.8, 5, 6); scatter('grass', 12, 16, 88, 24, 3, 9, 2.5); scatter('bush', 3, 0, 78, 26, 4, 10, 5);
  scatter('mussel', 8, 16, 134, 24, -3.3, -1.2, 3);
  // island
  scatter('tree', 34, wx, wz, 44, 4, 12, 3.6); scatter('tree', 14, -10, -30, 60, 6, 18, 5); scatter('tree', 6, 40, 40, 30, 5, 10, 5);
  scatter('grass', 34, 0, 10, 105, 3, 14, 4); scatter('bush', 12, -10, 10, 95, 4, 14, 7); scatter('palm', 10, 0, 10, 130, 1.6, 4.5, 8);
  scatter('stone', 22, 0, 0, 125, 1, 18, 5); scatter('stone', 6, 34, -30, 30, 6, 18, 3); scatter('drift', 22, 0, 0, 142, -.4, 2.6, 7);
  scatter('reed', 26, mx, mz, 32, .6, 2.6, 2.4); scatter('clay', 8, mx, mz, 32, .4, 2.6, 4);
  // sea floor
  scatter('mussel', 34, 0, 0, 185, -5, -1.2, 6); scatter('drift', 26, 0, 0, 215, -6.5, -1.5, 8);
  scatter('kelp', 26, fx, fz, 48, -7, -2.2, 3); scatter('kelp', 24, 0, 0, 210, -6, -2.4, 7);
  scatter('fish', 9, fx, fz, 50, -6.4, -2, 7); scatter('fish', 16, 0, 0, 240, -8.5, -2.4, 12);
  scatter('scrap', 7, fx, fz - 14, 56, -5.2, -1.8, 6); scatter('scrap', 9, 0, 0, 190, -5, -1.6, 14);
  scatter('jelly', 13, cx, cz, 40, -9, -4, 4); scatter('sponge', 14, cx, cz, 40, -9, -4, 4); scatter('fish', 6, cx, cz, 42, -9, -4, 6); scatter('mussel', 8, cx, cz, 44, -9, -4, 5);
  scatter('nest', 9, gx, gz, 20, 5.5, 12, 3); { const y = [gx + 3, gz + 4]; put('chest', ...y); }
  // drowned village: pins sit in the doorways, crates inside
  HOUSES.forEach((h, i) => { const d = h.d / 2; for (const s of i < 3 ? [-1.5, 1.5] : [1.5]) put('bronze', ...rot2(h, s, d - .55)); if (i % 2 === 0) put('crate', ...rot2(h, -h.w / 2 + 1.4, -d + 1.4)); });
  scatter('scrap', 5, vx, vz, 40, -10, -7, 7); scatter('mussel', 7, vx, vz, 42, -10, -7, 6); scatter('jelly', 4, vx, vz, 40, -10, -7, 8);
  // ship graveyard
  HULLS.forEach((h, i) => { put('cloth', ...rot2(h, -h.len * .18, h.wid * .12)); if (i < 3) { put('cloth', ...rot2(h, h.len * .2, -h.wid * .1)); put('spar', ...rot2(h, h.len * .02, h.wid * .02)); } put('crate', ...rot2(h, h.len * .3, h.wid * .05)); put('hulk', ...rot2(h, -h.len * .36, 0)); put('hulk', ...rot2(h, 0, h.wid * .85)); });
  scatter('scrap', 7, sx, sz, 44, -12.5, -8, 6); scatter('fish', 5, sx, sz, 44, -12.5, -8, 9);
  // the deep
  put('compass', 26, -287); scatter('jelly', 10, 26, -284, 34, -16, -10, 6); scatter('crate', 3, 26, -284, 30, -16, -10, 12);
  put('almanac', 29, -69);
  // journal pages
  const pg = [[20, 104], [SLIP.x + 5.5, SLIP.z + 3], [-28, 27], [gx - 3, gz + 5], [vx + 2, vz + 14], [-116, 214], [31, -64], [22, -281]];
  pg.forEach(([x, z], i) => put('page', x, z, { page: i }));
  const pk = { nodes, cols: cols.filter(c => c.top > -90), seed }; index(pk); return pk;
}
export function segDist(c, x, z) { const dx = c.x2 - c.x1, dz = c.z2 - c.z1, L = dx * dx + dz * dz, t = L ? Math.max(0, Math.min(1, ((x - c.x1) * dx + (z - c.z1) * dz) / L)) : 0; return Math.hypot(x - c.x1 - dx * t, z - c.z1 - dz * t); }
const B = 10, key = (i, j) => i * 1000 + j;
function index(w) {
  w.nmap = new Map(); w.cmap = new Map(); const add = (m, k, v) => { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };
  for (const n of w.nodes) add(w.nmap, key(Math.floor(n.x / B), Math.floor(n.z / B)), n);
  for (const c of w.cols) { const p = c.r + 1.2; for (let i = Math.floor((Math.min(c.x1, c.x2) - p) / B); i <= Math.floor((Math.max(c.x1, c.x2) + p) / B); i++) for (let j = Math.floor((Math.min(c.z1, c.z2) - p) / B); j <= Math.floor((Math.max(c.z1, c.z2) + p) / B); j++) add(w.cmap, key(i, j), c); }
}
const NONE = [];
export const colsNear = (w, x, z) => w.cmap.get(key(Math.floor(x / B), Math.floor(z / B))) || NONE;
export function nodesNear(w, x, z, out = []) { out.length = 0; const i = Math.floor(x / B), j = Math.floor(z / B); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = w.nmap.get(key(i + a, j + b)); if (l) for (const n of l) out.push(n); } return out; }
export { NODES };
