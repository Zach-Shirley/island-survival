// Lays out everything standing on the island: things to gather, rocks, houses, wrecks.
import { rng, hyp } from './util.js';
import { heightAt, slopeAt, baseHeightAt, baseSlopeAt, PEN, penD, penAt, WINCH, place, SLIP, POND, SPAWN, CLIMBS, EDGE } from './terrain.js';
import { NODES } from './data.js';

// Tall sea stacks. They stay above water even on a king tide, and shape the way out.
export const STACKS = [[-46, 236, 7, 19], [58, 214, 6, 17], [6, 268, 8, 21], [-22, 312, 6, 16], [66, 296, 9, 22], [112, 250, 7, 18], [-84, 288, 8, 18], [150, 156, 7, 20], [-150, 128, 7, 17], [-228, 118, 8, 20], [-262, -30, 9, 22], [-120, -196, 7, 18], [-52, -238, 6, 16], [104, -232, 8, 20], [180, -120, 9, 23], [262, 92, 8, 19], [250, -52, 7, 17], [-196, 206, 6, 16], [36, 330, 6, 17]].map(([x, z, r, top]) => ({ x, z, r, top }));
export const HOUSES = [[200, 14, .2, 9, 7], [221, 9, -.1, 8, 7], [237, 24, .5, 8, 8], [196, 36, .1, 8, 6], [219, 34, 1.5, 9, 7], [236, 48, -.3, 9, 7], [205, 55, .9, 8, 7]].map(([x, z, rot, w, d], i) => ({ x, z, rot, w, d, i }));
export const HULLS = [[-128, 206, .5, 34, 9], [-104, 232, -1.0, 26, 8], [-158, 226, 1.5, 28, 8], [-140, 184, -.3, 20, 6], [-96, 200, 2.2, 18, 6]].map(([x, z, rot, len, wid]) => ({ x, z, rot, len, wid }));

// Four small bells on the sea bed. id doubles as the name of the place each one serves.
export const BELLS = [['flats', 34, 176, .3], ['coral', -192, 22, 1.2], ['village', 222, 68, -.4], ['wrecks', -124, 246, .1]].map(([id, x, z, rot]) => ({ id, x, z, rot }));
export const RIBS = { x: 172, z: 214, rot: .5, n: 9 }; // a whale: ribs along local x, skull at the +x end
export const LAMP = { x: 176, z: -196, rot: -.35, len: 26, r: 3.4 }; // a lighthouse on its side, open at the foot (-x), lamp room at +x
// The safe water out through the stacks on a big tide, as x for a given z.
const CHAN = [[56, 14], [160, 15], [222, 24], [262, 33], [284, 34], [318, 8], [352, 6]];
export const chanX = z => { for (let i = 1; i < CHAN.length; i++) if (z < CHAN[i][0]) { const [a, p] = CHAN[i - 1], [b, q] = CHAN[i], t = Math.max(0, (z - a) / (b - a)), k = t * t * (3 - 2 * t); return p + (q - p) * k; } return 6; };

export function makeWorld(seed) {
  const H0 = baseHeightAt, S0 = baseSlopeAt, r = rng(seed * 2654435761 + 11), nodes = [], cols = [];
  const col = (x1, z1, x2, z2, rad, top) => cols.push({ x1, z1, x2, z2, r: rad, top });
  for (const s of STACKS) col(s.x, s.z, s.x, s.z, s.r, s.top);
  const rot2 = (h, lx, lz) => [h.x + lx * Math.cos(h.rot) + lz * Math.sin(h.rot), h.z - lx * Math.sin(h.rot) + lz * Math.cos(h.rot)];
  const wall = (h, ax, az, bx, bz, rad, ht) => { const a = rot2(h, ax, az), b = rot2(h, bx, bz); col(a[0], a[1], b[0], b[1], rad, H0(h.x, h.z) + ht); };
  for (const h of HOUSES) { const w = h.w / 2, d = h.d / 2; wall(h, -w, -d, w, -d, .3, 2.6); wall(h, -w, -d, -w, d, .3, 2.6); wall(h, w, -d, w, d, .3, 2.6); wall(h, -w, d, -1.7, d, .3, 2.6); wall(h, 1.7, d, w, d, .3, 2.6); }
  for (const h of HULLS) { const L = h.len / 2, W = h.wid / 2; for (const s of [-1, 1]) { wall(h, -L * .72, s * W * .78, -L * .1, s * W, .5, 4); wall(h, L * .22, s * W * .96, L * .72, s * W * .62, .5, 4); } }
  col(SLIP.x - 1.6, SLIP.z - 1.8, SLIP.x + 1.6, SLIP.z - 1.8, .01, -99); // placeholder keeps ids steady
  const put = (type, x, z, extra) => { const n = { id: nodes.length, type, x, z, y: H0(x, z), rot: r() * 6.283, s: r.range(.85, 1.2), ...extra }; nodes.push(n); if (type === 'tree') col(x, z, x, z, .38, n.y + 9); if (type === 'palm') col(x, z, x, z, .3, n.y + 9); return n; };
  const free = (x, z, gap) => nodes.every(n => hyp(n.x - x, n.z - z) > gap) && cols.every(c => segDist(c, x, z) > c.r + .8) && CLIMBS.every(c => hyp(c.foot[0] - x, c.foot[1] - z) > 5 && hyp(47 - x, -48 - z) > 4) /* where the rope first ended: moving this would renumber old saves */;
  // scatter n of a type in a disc, inside a height band
  const scatter = (type, n, cx, cz, rad, lo, hi, gap = 2.2, extra) => { let left = n; for (let t = 0; t < n * 60 && left; t++) { const a = r() * 6.283, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, h = H0(x, z); if (h < lo || h > hi || S0(x, z) > .8 || hyp(x, z) > EDGE - 6 || hyp(x - SLIP.x, z - SLIP.z) < 9 || hyp(x - POND.x, z - POND.z) < POND.r + 1) continue; if (!free(x, z, gap)) continue; put(type, x, z, extra); left--; } };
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
  HOUSES.forEach((h, i) => { const d = h.d / 2; for (const s of i < 3 ? [-2.3, 2.3] : [2.3]) put('bronze', ...rot2(h, s, d + .75)); if (i % 2 === 0) put('crate', ...rot2(h, -h.w / 2 + 1.4, -d + 1.4)); });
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
  // added after everything else, so saves from the first version keep their numbering
  for (const b of BELLS) for (const s of [-1.3, 1.3]) { const a = rot2(b, s, 0), y = H0(b.x, b.z); col(a[0], a[1], a[0], a[1], .16, y + 3.4); }
  for (let i = 0; i < RIBS.n; i++) for (const s of [-1, 1]) { const a = rot2(RIBS, -11 + i * 2.7, s * (2.5 + 1.5 * Math.sin((i + 1) / (RIBS.n + 1) * 3.14))); if ((i * 7 + (s > 0 ? 3 : 0)) % 8 === 2) { put('bone', a[0], a[1]); continue; } col(a[0], a[1], a[0], a[1], .3, H0(a[0], a[1]) + 3); }
  for (const lx of [14.5, 17.5]) { const a = rot2(RIBS, lx, 0); col(a[0], a[1], a[0], a[1], 1.7, H0(a[0], a[1]) + 2.4); }
  for (const [x, z] of [[-14.5, 3], [-13, -3.4]]) put('bone', ...rot2(RIBS, x, z));
  { const L = LAMP.len / 2, R = LAMP.r; for (const s of [-1, 1]) { wall(LAMP, -L, s * R * .86, -1.6, s * R * .8, .5, 5); wall(LAMP, 1.6, s * R * .8, L, s * R * .74, .5, 5); } wall(LAMP, L + 4.4, -2, L + 4.4, 2, .4, 4); }
  put('lens', ...rot2(LAMP, LAMP.len / 2 + 2, 0)); put('crate', ...rot2(LAMP, 4.6, 1)); put('crate', ...rot2(LAMP, -6, -1.1)); put('jelly', ...rot2(LAMP, 8, -1.2)); put('jelly', ...rot2(LAMP, -2.6, 1.3)); put('jelly', ...rot2(LAMP, 10.5, 1.1));
  scatter('fish', 4, 172, 214, 30, -11, -8, 7); scatter('jelly', 4, 172, 214, 30, -11, -8, 7); scatter('crate', 1, 160, 200, 14, -11, -8, 4); scatter('scrap', 5, 176, -196, 32, -9.5, -6, 6); scatter('sponge', 4, 176, -196, 32, -9.5, -6, 6); scatter('mussel', 5, 176, -196, 32, -9.5, -6, 6);
  [[36.5, 178], rot2(RIBS, 11, 2.4), rot2(LAMP, -LAMP.len / 2 - 2.5, 2.6)].forEach(([x, z], i) => put('page', x, z, { page: 8 + i }));
  // the Held Harbour came last of all: what lay where it stands is moved or gone, and its own finds are numbered after the rest
  for (const n of nodes) { const d = penD(n.x, n.z); if (d < 74) n.y = heightAt(n.x, n.z); if (d < 35 || d < 66 && n.x < PEN.x && Math.abs(n.z - PEN.z) < 6) n.gone = 1; }
  { const a = penAt(PEN.gate, 27); cols.push({ x1: a[0], z1: a[1] - 3, x2: a[0], z2: a[1] + 3, r: .45, top: PEN.top + 1, gate: 1 }); col(WINCH[0] - .9, WINCH[1], WINCH[0] - .9, WINCH[1], .5, PEN.top + 1.4); }
  const inside = (type, a, d, extra) => { const [x, z] = penAt(a, d); put(type, x, z, { pen: 1, ...extra }).y = heightAt(x, z); };
  inside('keel', -.35, 17.5); inside('cloth', .5, 19.5); for (const q of [.95, -1, 1.75]) inside('crate', q, 20.5); inside('hulk', -.1, 21); inside('hulk', -.62, 20); for (const q of [.2, 1.3, -.8]) inside('scrap', q, 15); inside('bronze', 3.5, 21.5); inside('bronze', 2.86, 18.5); for (const q of [0, 2.2, 4.1]) inside('sponge', q, 12.5);
  put('crank', ...rot2(RIBS, 11.6, -.6));
  { const [x, z] = penAt(PEN.ramp[1] + .12, 27.6); put('page', x, z, { page: 11 }).y = heightAt(x, z); }
  // standing things nobody gathers. Placed after everything else and clear of it, so saves keep their numbering and nothing gets boxed in
  const props = [], stand = (kind, spots, rad, top, rot = 0) => { for (const [x, z] of spots) { if (nodes.some(n => !n.gone && hyp(n.x - x, n.z - z) < rad + 1.1) || props.some(q => hyp(q.x - x, q.z - z) < rad + 2) || cols.some(c => c.top > -90 && segDist(c, x, z) < c.r + rad + 1)) continue; const y = heightAt(x, z); props.push({ kind, x, z, y, rot }); col(x, z, x, z, rad, y + top); return; } }, near = (x, z, R) => { const o = [[x, z]]; for (let i = 0; i < 24; i++) o.push([x + Math.cos(i * 2.4) * R * (i + 1) / 24, z + Math.sin(i * 2.4) * R * (i + 1) / 24]); return o; };
  stand('well', near(208, 27, 5), 1.05, 1.4, .4); stand('cart', near(226, 58, 6), .75, 1, 1.1); [[205, 21.5], [213, 21], [229, 17], [202, 44], [213, 45], [227, 42], [229, 30]].forEach(([x, z], i) => stand('post', near(x, z, 3), .12, 3, i * 1.3));
  stand('dinghy', near(-113, 219, 7), 1.0, .8, .7); stand('dinghy', near(-150, 196, 7), 1.0, .8, 2.2); stand('dinghy', near(188, 60, 6), 1.0, .8, -.5); stand('dinghy', [[PEN.x + 15, PEN.z - 9], [PEN.x + 12, PEN.z + 14]], 1.0, .8, 1.2);
  const pk = { nodes, props, cols: cols.filter(c => c.top > -90), seed }; index(pk); return pk;
}
// What one night's high water left: finds strung along the contour it reached, most of them on the camp side.
export function strandLine(w, seed, d, y) {
  const r = rng(seed * 9176 + d * 7331 + 5), out = []; r(); r(); const n = y > 8 ? 10 : 7, k = (id, a, b) => [id, a, b], lots = [[k('wood', 2, 3)], [k('raw', 2, 3)], [k('kelp', 1, 2), k('shell', 1, 2)], [k('wood', 1, 2), k('cord', 1, 2)], [k('coconut', 1, 2)], [k('timber', 1, 2)]], good = [[k('iron', 1, 1), k('wood', 1, 1)], [k('timber', 2, 2), k('resin', 1, 2)], [k('iron', 1, 2)], [k('sponge', 1, 1), k('cord', 1, 2)]];
  for (let t = 0; t < 500 && out.length < n; t++) { const a = r() < .75 ? .1 + r() * 2.9 : r() * 6.283, c = Math.cos(a), s = Math.sin(a); let R = 172; while (R > 6 && heightAt(c * R, s * R) < y) R -= 1; if (R < 8 || R > 168) continue; const x = c * R, z = s * R, h = heightAt(x, z); if (Math.abs(h - y) > 1 || slopeAt(x, z) > .8 || hyp(x - SLIP.x, z - SLIP.z) < 6 || hyp(x - POND.x, z - POND.z) < POND.r || out.some(q => hyp(q.x - x, q.z - z) < 11) || colsNear(w, x, z).some(q => segDist(q, x, z) < q.r + .8) || nodesNear(w, x, z).some(q => hyp(q.x - x, q.z - z) < 1.8)) continue;
    const i = out.length, L = i < Math.min(5, 1 + Math.max(0, y) * .8) ? good : lots; out.push({ id: `s${d}-${i}`, type: 'wrack', x, z, y: h, rot: r() * 6.283, s: r.range(.9, 1.2), ys: L[Math.floor(r() * L.length)] }); }
  return out;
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
