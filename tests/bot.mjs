// A scripted player. It moves through the real rules with the same inputs a person has: no teleporting, no hidden information beyond the map.
import { Game, NOINPUT, ITEMS, NODES, RECIPES, STRUCTS, BOAT, SLIP, POND, CLIMBS, PEN, WINCH, heightAt, slopeAt, HOUR } from '../src/sim/game.js';
import { colsNear, segDist, STACKS, BELLS } from '../src/sim/world.js'; import { penAt, penD } from '../src/sim/terrain.js';
import { isKing, isNight } from '../src/sim/tide.js';
import { rng, hyp } from '../src/sim/util.js';
const C = 2, M = 368, O = -M * C / 2; // path grid
const cellOf = v => Math.max(0, Math.min(M - 1, Math.floor((v - O) / C))), mid = i => O + (i + .5) * C;
let base = null; const grid = w => { if (base) return base; base = { h: new Float32Array(M * M), b: new Uint8Array(M * M) }; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = mid(i), z = mid(j); base.h[j * M + i] = heightAt(x, z); } return base; };
const blockCache = new WeakMap();
const blocks = w => { let b = blockCache.get(w); if (b) return b; b = new Uint8Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = mid(i), z = mid(j); for (const c of colsNear(w, x, z)) if (!c.gate && segDist(c, x, z) < c.r + (c.r < .35 && c.top < 0 ? .72 : .55)) { b[j * M + i] = 1; break; } if (hyp((x - SLIP.x) / 1.7, (z - SLIP.z) / 3.9) < 1.2) b[j * M + i] = 1; } blockCache.set(w, b); return b; };
const G = new Float32Array(M * M), F = new Int32Array(M * M), S = new Int32Array(M * M); const HF = new Float32Array(M * M * 9), HN = new Int32Array(M * M * 9), Cl = new Int32Array(M * M); let stamp = 0;
const inPen = new Uint8Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = mid(i), z = mid(j); inPen[j * M + i] = penD(x, z) < 24.5 || penD(x, z) < 31 && x < PEN.x && Math.abs(z - PEN.z) < 4 ? 1 : 0; }
const hP = new Uint8Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) hP[j * M + i] = penD(mid(i), mid(j)) < 37 ? 1 : 0;
export function path(g, x0, z0, x1, z1, swimCost = 6) {
  const { h } = grid(), b = blocks(g.world), sea = g.sea, shut = g.s.pen && g.s.pen.st !== 'open'; stamp++; const s = cellOf(z0) * M + cellOf(x0), e = cellOf(z1) * M + cellOf(x1); if (s === e) return [[x1, z1]];
  let hn = 0; const push = (f, n) => { let i = hn++; while (i) { const p = (i - 1) >> 1; if (HF[p] <= f) break; HF[i] = HF[p]; HN[i] = HN[p]; i = p; } HF[i] = f; HN[i] = n; }, pop = () => { const t = HN[0], f = HF[--hn], n = HN[hn]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= hn) break; if (c + 1 < hn && HF[c + 1] < HF[c]) c++; if (HF[c] >= f) break; HF[i] = HF[c]; HN[i] = HN[c]; i = c; } HF[i] = f; HN[i] = n; return t; }; push(0, s);
  G[s] = 0; S[s] = stamp; F[s] = -1; const ex = e % M, ez = (e / M) | 0; let found = false;
  while (hn) { const n = pop(); if (Cl[n] === stamp) continue; Cl[n] = stamp; if (n === e) { found = true; break; } const cx = n % M, cz = (n / M) | 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= M || nz >= M) continue; const k = nz * M + nx, D = dx && dz ? 1.414 : 1; if (b[k] && k !== e || shut && inPen[k]) continue; const up = (h[k] - h[n]) / (C * D); if (sea - h[n] < 1.3 && (up > .85 || up < -1.8)) continue; if (hP[k] && hP[n]) { const m = heightAt(mid(cx) + dx, mid(cz) + dz); if ((m - h[n]) / D > .95 || (h[k] - m) / D > .95) continue; } if (dx && dz && (b[cz * M + nx] || b[nz * M + cx])) continue; const dep = sea - h[k]; const c = G[n] + D * (dep > 1.3 ? swimCost : dep > .4 ? 1.6 : 1) * (1 + Math.max(0, up)); if (S[k] !== stamp || c < G[k] - 1e-6) { S[k] = stamp; G[k] = c; F[k] = n; push(c + 1.15 * Math.hypot(nx - ex, nz - ez), k); } } }
  if (!found) return null; const out = [[x1, z1]]; for (let n = F[e]; n !== s && n >= 0; n = F[n]) out.push([mid(n % M), mid((n / M) | 0)]); out.reverse(); out.cost = G[e] * C; return out;
}
export const STYLES = {
  // slack: spare time kept for getting home. dither: share of time lost to looking around and menus. 
  careful: { slack: 1.6, eatAt: 55, drinkAt: 50, homeAt: 18.6, dither: .3, fight: 1, camp: 'mid', torch: 1, extras: ['coat', 'jar', 'salve', 'harpoon'], pen: 'free' },
  average: { slack: 1.2, eatAt: 42, drinkAt: 40, homeAt: 19.4, dither: .42, fight: 1, camp: 'mid', extras: ['jar'], pen: 'either' },
  careless: { slack: .7, eatAt: 22, drinkAt: 22, homeAt: 21.5, dither: .5, fight: 1, camp: 'low', extras: [], late: .35, pen: 'drain' },
  reckless: { slack: .35, eatAt: 10, drinkAt: 12, homeAt: 23.5, dither: .4, fight: 1, camp: 'low', extras: [], late: .8, pen: 'drain' },
  expert: { slack: 1.05, eatAt: 45, drinkAt: 42, homeAt: 20.2, dither: .06, fight: 1, camp: 'mid', torch: 1, extras: ['jar'], pen: 'either' },
  straight: { slack: 1.2, eatAt: 42, drinkAt: 40, homeAt: 19.4, dither: .42, fight: 1, camp: 'mid', extras: ['jar'] }, // average, but never goes near the Held Harbour
  hermit: { slack: 1.6, eatAt: 50, drinkAt: 50, homeAt: 18, dither: .3, fight: 0, camp: 'crown', extras: ['coat', 'jar'], stayHigh: 1 }, // lives on the island, never goes below -3 m
  fighter: { slack: 1.0, eatAt: 40, drinkAt: 40, homeAt: 26, dither: .3, fight: 2, camp: 'low', extras: ['harpoon', 'salve'], nosleep: 1, pen: 'drain' },
  ringer: { slack: 1.2, eatAt: 42, drinkAt: 40, homeAt: 19.4, dither: .42, fight: 1, camp: 'mid', extras: ['jar'], rings: 2, pen: 'either' }, // average, but rings a bell whenever one is near
  timely: { slack: 1.05, eatAt: 45, drinkAt: 42, homeAt: 20.2, dither: .06, fight: 1, camp: 'mid', torch: 1, extras: ['jar'], rings: 5, pen: 'either' }, // expert, rings on the deep days
  complete: { slack: 1.2, eatAt: 50, drinkAt: 48, homeAt: 19.8, dither: .12, fight: 1, camp: 'mid', torch: 1, extras: ['jar', 'rope', 'coat', 'salve'], all: 1, pen: 'either' }, // stays until every bell, the brace and the lens are done, then sails
  idle: { idle: 1 },
};
const noSit = false;
export class Bot {
  constructor(g, style, seed = 1) { this.g = g; this.o = { ...STYLES[style] }; if (this.o.pen === 'either') this.o.pen = seed % 2 ? 'free' : 'drain'; this.style = style; this.r = rng(seed * 77 + 3); this.inp = NOINPUT(); this.job = null; this.dith = 0; this.skipN = {}; this.log = []; this.stuck = 0; this.milestones = {}; this.lastP = [0, 0]; this.stT = 0; this.stucks = 0; this.spells = { night: 0 }; this.waited = { night: 0, tide: 0, storm: 0, boat: 0, sitting: 0, resting: 0 }; }
  mark(k) { if (!this.milestones[k]) this.milestones[k] = { day: this.g.day, clock: +this.g.clock.toFixed(1), min: +(this.g.s.stats.play / 60).toFixed(1) }; }
  get campPos() { return this.o.camp === 'low' ? [24, 98] : this.o.camp === 'crown' ? [30, -58] : [-2, 40]; }
  get complete() { const s = this.g.s; if (s.pen.st === 'shut' || s.pen.st === 'open' && !s.boat.keel) return false; return s.bells.length === 4 && s.boat.brace && s.lens; }
  go(x, z, r, then, o = {}) { const up = this.g.s.p.y > 24, tu = heightAt(x, z) > 24; if (up !== tu && !o.raw) { if (tu && !this.g.has('rope')) return false; const c = up ? CLIMBS[0].head : [59, -35]; return this.go(c[0], c[1], 1.8, () => this.useNow('climb'), { ...o, raw: 1 }); } const p = path(this.g, this.g.s.p.x, this.g.s.p.z, x, z, o.swim || 6); if (!p) { return false; } this.job = { x, z, r, then, path: p, i: 0, t: 0, ...o }; return true; }
  // hours until the sea covers a height
  floodIn(h) { const g = this.g; if (!this.ft || Math.abs(this.ft.t - g.s.t) > .1) { this.ft = { t: g.s.t, a: [] }; for (let q = 0; q < 120; q++) this.ft.a.push(g.seaIn(g.s.t + q / 10)); } const a = this.ft.a; let q = 0; if (!g.rising) while (q < 60 && a[q] > h + .5) q++; if (q >= 60) q = 0; for (; q < 120; q++) if (a[q] > h + .5) return q / 10; return 12; }
  wants() {
    const g = this.g, s = g.s, w = [], R = (k, id) => w.push({ k: 'craft', id, cost: RECIPES[id].cost, fire: RECIPES[id].fire }), B = (id) => w.push({ k: 'build', id, cost: STRUCTS[id].cost }), P = id => w.push({ k: 'boat', id, cost: g.boatNeed(id) });
    const own = id => g.owned(id), has = k => s.structs.some(q => q.kind === k); const camp = this.campPos;
    if (!own('axe')) R('craft', 'axe'); if (!has('fire')) B('fire'); if (!own('flask')) R('craft', 'flask'); if (!has('leanto') && !has('hut')) B('leanto'); if (!own('spear')) R('craft', 'spear');
    if (!own('basket')) R('craft', 'basket'); if (!own('pry')) R('craft', 'pry'); if (!own('shoes')) R('craft', 'shoes'); if (!has('rack')) B('rack'); if (!own('ironaxe')) R('craft', 'ironaxe');
    for (const e of this.o.extras) if (e === 'salve' ? !g.has('salve') && g.s.seen.sponge : !own(e)) R('craft', e);
    if (this.o.camp === 'crown' && !own('rope')) R('craft', 'rope');
    if (!s.boat.planks) P('planks'); if (!s.boat.pins) P('pins'); if (!s.boat.sail) P('sail'); if (!s.boat.mast) P('mast'); if (!s.boat.stores) P('stores'); if (!s.boat.compass) P('compass'); if (this.o.all) w.push({ k: 'none', id: 'light', cost: { timber: 2, resin: 1 } });
    return w;
  }
  shortages() { // items still missing, with how early they are wanted. Breaks cord down to fibre.
    const g = this.g, left = { ...g.s.inv }, out = {}; let i = 0; for (const w of this.wants()) { i++; for (let [k, n] of Object.entries(w.cost)) { let have = Math.min(left[k] || 0, n); left[k] = (left[k] || 0) - have; n -= have; if (!n) continue; if (k === 'cord') { k = 'fibre'; n *= 3; have = Math.min(left[k] || 0, n); left[k] = (left[k] || 0) - have; n -= have; if (n <= 0) continue; } if (k === 'dried') { k = 'raw'; for (const q of g.s.structs) if (q.kind === 'rack') n -= q.raw + q.done; if (n <= 0) continue; } if (!out[k]) out[k] = { n: 0, pr: i }; out[k].n += n; } } return out;
  }
  doCraft() { const g = this.g; for (let q = 0; q < 6; q++) { let did = 0; const ws = this.wants(); for (const w of ws) { if (w.cost.cord && !g.has('cord', w.cost.cord) && g.has('fibre', 3)) { while (!g.has('cord', w.cost.cord) && g.craft('cord')) did = 1; } if (w.k === 'craft' && !g.craftCheck(w.id)) { g.craft(w.id); this.mark(w.id); did = 1; } } if (!did) break; } }
  think() {
    const g = this.g, s = g.s, p = s.p, o = this.o, sea = g.sea, clk = g.clock, day = g.day; this.doCraft();
    if (s.phase !== 'play') return; const home = this.homeSpot(), fire = s.structs.find(q => q.kind === 'fire' && hyp(q.x - home[0], q.z - home[1]) < 14), bed = s.structs.find(q => (q.kind === 'leanto' || q.kind === 'hut') && hyp(q.x - home[0], q.z - home[1]) < 14);
    // eat and drink from the pack
    if (p.health < 50 && g.has('salve')) g.eat('salve');
    if (p.food < o.eatAt || (p.food < 60 && p.health < 60)) for (const f of ['cooked', 'egg', 'berry', 'coconut']) if (g.has(f)) { g.eat(f); break; } if (p.food < 12) for (const f of ['dried', 'raw']) if (g.has(f) && (f !== 'raw' || p.water > 25)) { g.eat(f); break; }
    if (p.water < o.drinkAt + 15 && s.sips > 0) g.sip(); if (p.water < 20 && g.has('coconut')) g.eat('coconut');
    const night = isNight(s.t), eve = clk >= o.homeAt || clk < 5.6, kingNight = isKing(day) && clk > 13 || (isKing(day - 1) && clk < 5);
    if (!this.job && o.pen === 'free' && s.pen?.st !== 'open' && !this.act && (hyp(p.x - WINCH[0], p.z - WINCH[1]) < 6 || s.pen.st === 'free' && penD(p.x, p.z) < 45) && this.penQuest()) return;
    // the way home
    const y = p.y; if (y < 1 && !this.job?.home) { const f = this.floodIn(y), D = hyp(p.x - SLIP.x, p.z - SLIP.z - 14) * 1.2; const hrs = D / 3.6 / HOUR; if (f < hrs * o.slack * .75 && g.rising) { this.go(SLIP.x + 6, SLIP.z + 14, 6, null, { home: 1, run: 1 }); return; } }
    if (this.job) return;
    if (o.all && s.boat.compass && g.boatReady && !g.has('timber', 2)) this.stock = 1;
    if (o.all && g.has('lens') && g.has('rope') && clk > 6 && clk < 17) { if (hyp(p.x - 38, p.z + 66) > 3) { if (this.go(38, -63.6, 1.4, () => this.useNow('beacon'))) return; } else { this.useNow('beacon'); return; } }
    if (o.all && g.boatReady && isKing(day) && this.complete && clk > 16 && s.beacon < s.t && g.has('timber', 2) && g.has('resin', 1)) { if (this.go(38, -63.6, 1.4, () => this.useNow('beacon'), { run: 1 })) return; }
    if (g.boatReady && kingNight && (!o.all || this.complete)) { this.mark('ready'); if (g.afloat) { if (hyp(p.x - SLIP.x, p.z - SLIP.z) < 4.8) g.castOff(); else this.go(SLIP.x + 3.4, SLIP.z, 1.5, () => g.castOff(), { run: 1, swim: 1 }); return; } if (clk > 17 || clk < 5) { if (hyp(p.x - SLIP.x, p.z - SLIP.z) > 9) this.go(SLIP.x + 5, SLIP.z - 2, 3); else this.idle(2, 'boat'); return; } }
    if (kingNight && (!g.boatReady || o.all && !this.complete) && (clk > 18 || clk < 4)) { const hi = g.has('rope') ? [34, -60] : [-8, -24]; if (hyp(p.x - hi[0], p.z - hi[1]) > 10) { if (g.has('rope') && p.y < 26) this.toCrown(); else this.go(hi[0], hi[1], 6, null, { run: 1 }); } else this.idle(3, 'storm'); return; }
    // a tide bell in reach on a good day buys three hours on the sea bed
    if (o.rings && !g.sleep && clk > (o.rings > 1 ? 9 : 12.3) && clk < 15.5 && day >= o.rings) for (const b of BELLS) { const D = hyp(b.x - p.x, b.z - p.z); if (D < (o.rings > 2 ? 60 : 150) && !g.bellCheck(b) && this.floodIn(heightAt(b.x, b.z)) > D / 3 / HOUR && !(this.skipN['b' + b.id] > s.t)) { this.skipN['b' + b.id] = s.t + 5; if (this.go(b.x, b.z + 1.2, 2, () => this.useNow('bell', b), { run: 1 })) return; } }
    if (this.penQuest()) return;
    // drink
    if (p.water < o.drinkAt && s.sips <= 0) { const a = Math.atan2(p.z - POND.z, p.x - POND.x); if (this.go(POND.x + Math.cos(a) * 9, POND.z + Math.sin(a) * 9, 3, () => this.useNow('pond'))) return; }
    if (p.food < o.eatAt && g.has('raw') && fire && fire.fuel > 0) { this.go(fire.x + 1.6, fire.z, 2.2, () => g.cookAll()); return; }
    // boat parts in hand
    for (const k in BOAT) if (!s.boat[k] && !g.fitCheck(k) && (g.canPay(g.boatNeed(k)) || g.load > g.cap * .7 || g.has('spar') || g.has('keel')) && !(k === 'planks' && !g.owned('ironaxe') && Object.keys(g.boatNeed(k)).every(i => i === 'iron' || !g.has(i)))) { this.go(SLIP.x + 3.6, SLIP.z, 1.5, () => { for (const q in BOAT) { if (q === 'planks' && !g.owned('ironaxe') && g.has('iron')) { const n = g.count('iron'); delete s.inv.iron; g.fit(q); s.inv.iron = n; } else g.fit(q); if (s.boat[q]) this.mark('boat-' + q); } }); return; }
    if (eve && !o.nosleep) { if (hyp(p.x - home[0], p.z - home[1]) > 9) { if (o.camp === 'crown' && g.has('rope') && p.y < 26) return this.toCrown(); if (this.go(home[0], home[1], 5, null, { run: night })) return; } }
    const atHome = hyp(p.x - home[0], p.z - home[1]) < 14;
    // camp work
    if (atHome || !s.structs.length) for (const [k, ox, oz] of [['fire', 0, 0], ['leanto', 3.2, 0], ['rack', -3.5, 1]]) { if (s.structs.some(q => q.kind === k && hyp(q.x - home[0], q.z - home[1]) < 16) || (k === 'leanto' && bed)) continue; if (!g.canPay(STRUCTS[k].cost)) continue; for (let t = 0; t < 24; t++) { const x = home[0] + ox + (this.r() - .5) * t * .7, z = home[1] + oz + (this.r() - .5) * t * .7; if (hyp(x - p.x, z - p.z) > 5.5) continue; if (g.build(k, x, z)) { this.mark(k); return; } } if (hyp(p.x - home[0], p.z - home[1]) > 3) { this.go(home[0], home[1] + 2, 1.2); return; } }
    else if (['fire', 'leanto', 'rack'].some(k => !s.structs.some(q => q.kind === k) && g.canPay(STRUCTS[k].cost)) && !(k => k)(0)) { if (this.go(home[0], home[1] + 2, 3)) return; }
    { const rk = s.structs.find(q => q.kind === 'rack'); if (rk && !s.boat.stores && atHome && !(this.skipN.rack > s.t) && g.has('raw', 6) && !rk.done && rk.raw < 6 && g.count('dried') + rk.raw < 6) { this.skipN.rack = s.t + 1; this.go(rk.x + 1.5, rk.z, 2, () => this.useNow('struct', rk)); return; } }
    if (fire && (eve || (g.has('raw', 3) && atHome))) { if (fire.fuel < 6 && g.has('wood')) { if (hyp(fire.x - p.x, fire.z - p.z) < 5) { while (fire.fuel < 9 && g.feed(fire)); } } const keep = s.boat.stores ? 0 : 0; if (fire.fuel > 0 && g.count('raw') > keep) { const rack = s.structs.find(q => q.kind === 'rack'), nd = g.count('dried') + (rack ? rack.raw + rack.done : 9); if (rack && nd < 6 && !s.boat.stores && g.count('cooked') >= 2 && rack.raw < 8 && !(this.skipN.rack > s.t)) { this.skipN.rack = s.t + 1; this.go(rack.x + 1.5, rack.z, 2, () => this.useNow('struct', rack)); return; } if (this.go(fire.x + 1.6, fire.z, 2.4, () => g.cookAll())) return; } }
    { const rack = s.structs.find(q => q.kind === 'rack' && q.done > 0); if (rack && atHome && !(this.skipN.rack2 > s.t)) { this.skipN.rack2 = s.t + 1; if (this.go(rack.x + 1.4, rack.z, 2, () => this.useNow('struct', rack))) return; } }
    if (eve && !o.nosleep) { if (bed && atHome && !g.sleep) { if (hyp(bed.x - p.x, bed.z - p.z) > 4) { this.go(bed.x + 1.8, bed.z, 2); return; } if (clk > 19.5 || clk < 5) { if (g.startRest('dawn')) { this.mark('sleep'); return; } } this.idle(4, 'night'); return; } if (night) { this.idle(3, 'night'); return; } }
    // progress: nearest useful thing
    const sh = this.shortages(), full = g.load > g.cap - 2.5; if (full) { for (const j of ['timber', 'stone', 'wood', 'clay', 'shell', 'raw', 'kelp', 'coconut', 'fibre', 'berry', 'cooked']) { const n = g.count(j) - (sh[j] ? 12 : 3); if (n > 0) g.drop(j, n); } }
    for (const k in sh) if (!ITEMS[k].key && g.count(k) > 24) delete sh[k];
    if (g.count('cooked') + g.count('raw') < 4) { sh.raw = sh.raw || { n: 4, pr: 3 }; sh.berry = { n: 4, pr: 4 }; }
    let best = null, bs = 1e9; const t = s.t;
    const quest = o.all ? BELLS.filter(b => !s.bells.includes(b.id) && !(this.skipN['b' + b.id] > t) && !(s.holds.length && Math.floor(s.holds.at(-1).t / 24) === Math.floor(t / 24))).map(b => ({ id: 'b' + b.id, type: 'mussel', bell: b, x: b.x, z: b.z + 1.2, y: heightAt(b.x, b.z) })) : [];
    for (const n of [...g.world.nodes, ...(g.strand || []), ...quest]) { if (n.bell ? clk < 6 || clk > 16.5 : g.isTaken(n) || (this.skipN[n.id] || 0) > t) continue; const N = NODES[n.type]; if (N.need && !g.need(N.need)) continue; let v = 0; if (N.loot) v = sh.iron ? 5 / sh.iron.pr : 0; else if (n.type === 'page') v = hyp(n.x - p.x, n.z - p.z) < 20 ? 1 : 0; else if (n.type === 'almanac') v = o.camp === 'crown' ? .1 : 0; else if (n.bell) v = 14; else if (o.all && n.type === 'lens') v = s.lens || g.has('lens') ? 0 : 14; else if (o.all && n.type === 'bone') v = s.boat.brace || g.count('bone') > 2 ? 0 : 14; else for (const [id] of n.ys || N.yields) if (sh[id]) v = Math.max(v, 5 / (sh[id].pr + 1)); if (n.type === 'chest' && sh.iron) v *= 2; if (v && ['bronze', 'cloth', 'spar', 'compass'].includes(n.type)) v = n.type === 'compass' ? 45 : 12; if (n.type === 'crank') v = o.pen && s.flags.pen && s.pen.st === 'shut' ? 16 : 0; if (n.type === 'keel' && !s.boat.keel && !g.has('keel')) v = 14; if (!v) continue;
      const d = hyp(n.x - p.x, n.z - p.z); if (n.y > 24 && p.y < 24) continue; if (o.stayHigh && n.y < -3 && !['bronze', 'cloth', 'spar', 'compass'].includes(n.type)) continue; if (n.y < 1) { const dep = sea - n.y - (g.rising ? 0 : Math.min(4, d / 3.8 / 30 * 1.6)); if (dep > .9 && !(dep < 3 && ['compass', 'cloth', 'spar', 'bronze'].includes(n.type) || dep < 1.2 && n.type === 'crank')) continue; const back = hyp(n.x - SLIP.x, n.z - SLIP.z - 20) / 3.8 / HOUR, f = this.floodIn(n.y); if (d / 3.8 / HOUR * 1.3 + back * (n.type === 'compass' ? .3 : n.y < -9 ? .55 : 1) * o.slack * (g.rising || clk > 11 ? 1 : .5) > f) continue; } else if (o.homeAt - clk < d / 3.8 / HOUR && clk < o.homeAt) continue;
      const sc = (d + 14) / v * (.8 + this.r() * .4); if (sc < bs) { bs = sc; best = n; } }
    if (best?.bell) { const n = best; if (!this.go(n.x, n.z, 2, () => this.useNow('bell', n.bell), { run: p.stamina > 60 })) this.skipN[n.id] = t + 6; else this.skipN[n.id] = t + 2; return; }
    if (best) { const n = best; const cap = { compass: 1, cloth: 1 }; if (!this.go(n.x, n.z, 1.9, () => this.useNow('node', n), { run: p.stamina > 60 && (n.y < -3 || hyp(n.x - p.x, n.z - p.z) > 60) })) this.skipN[n.id] = t + 6; return; }
    // nothing open yet: wait for the tide near shelter, resting
    this.waits = (this.waits || 0) + 1; if (bed && atHome && clk < 17) { if (hyp(bed.x - p.x, bed.z - p.z) > 4) { this.go(bed.x + 1.8, bed.z, 2); return; } if (g.startRest(1)) return; } if (!atHome) { if (this.go(home[0], home[1] + 2, 5)) return; } this.idle(4, 'tide');
  }
  // The Held Harbour. Drainers go at low water; those who want the calf out go late, wait on the wall for the sea to come level, and swim home.
  penQuest() {
    const g = this.g, s = g.s, p = s.p, h = s.pen, clk = g.clock, o = this.o; if (!o.pen || !h || g.day < 4 || isKing(g.day) && g.boatReady) return false; const on = hyp(p.x - WINCH[0], p.z - WINCH[1]) < 6;
    if (h.st === 'open' && h.lv > PEN.floor + .4 && penD(p.x, p.z) < 40 && g.sea < PEN.floor + .3 && s.t - this.penT < 3) { const a = penAt(2.05, 27); if (hyp(a[0] - p.x, a[1] - p.z) > 4 && this.go(a[0], a[1], 2)) return true; this.idle(2, 'tide'); this.sitAt = 0; return true; }
    if (h.st === 'free' && penD(p.x, p.z) < 45 && !this.job) return this.go(SLIP.x - 20, SLIP.z - 60, 6, null, { home: 1, run: 1, swim: 1.2 });
    if (h.st !== 'shut' || this.skipN.pen > s.t) return false; const lowAt = g.lowAt(g.day), wall = -6.4, D = hyp(p.x - WINCH[0], p.z - WINCH[1]);
    if (!s.flags.pen) { const a = penAt(1.55, 27); return lowAt < wall - .6 && clk > 7.5 && clk < 14 && g.sea < wall + .8 && p.food > 35 && p.water > 35 && this.go(a[0], a[1], 1.5, null, { run: p.stamina > 60 }); } if (!g.has('crank')) return false;
    if (o.pen === 'drain') { if (lowAt < wall - .6 && (on || clk > 9.5 && clk < 13 && g.sea < wall + 1.2)) { if (on && !g.penLevel) { this.penT = s.t; this.useNow('winch'); this.skipN.pen = s.t + .3; return true; } if (!on && p.food > 35 && p.water > 35 && this.go(WINCH[0] + .8, WINCH[1] - .4, 1.4, () => { this.penT = s.t; this.useNow('winch'); }, { run: p.stamina > 60 })) return true; } return false; }
    if (on) { if (g.penLevel) { this.useNow('winch'); this.skipN.pen = s.t + .3; return true; } if (p.food < 20 || p.water < 20) { this.skipN.pen = s.t + 12; return false; } this.idle(1, 'tide'); if (this.sitAt) { let q = 0; while (q < 8 && g.seaIn(s.t + q) < PEN.top - 1.7) q += .1; this.sitAt = s.t + q; } return true; }
    if (lowAt < wall - .6 && clk > 13.8 && clk < 16.2 && g.sea < wall + .6 && p.food > 40 && p.water > 40 && p.warmth > 50 && g.weather.type !== 'storm' && !(s.seed && 0) && this.go(WINCH[0] + .8, WINCH[1] - .4, 1.4, null, { run: p.stamina > 60, home: 1 })) return true; return false;
  }
  toCrown() { this.go(34, -60, 5); }
  homeSpot() { const g = this.g; if (this.o.camp === 'crown') return g.s.structs.some(q => q.kind === 'leanto' && q.y > 24) || g.has('rope') ? this.campPos : [-2, 40]; if (this.o.camp === 'low' && g.highAt(g.day) > 3.4 && this.style !== 'reckless') return [-2, 40]; return this.campPos; }
  idle(t, why) { this.dith = t; this.why = why; if (!why || noSit || !this.g.waitCheck) return; const g = this.g, c = g.clock, at = why === 'boat' ? g.waitChoices().find(q => /boat/.test(q.label))?.at || g.s.t + 1 : why === 'tide' ? g.s.t + 1 : why === 'storm' ? g.s.t + ((28 - c) % 24 || 1) : c > 15 && c < 19.5 ? g.s.t + 19.6 - c : g.s.t + ((30 - c) % 24 || 1); if (!g.waitCheck()) { this.dith = 1.5; this.sitAt = at; } } // standing about with nothing to do; `waited` adds up the real seconds
  useNow(kind, ref) { this.act = { kind, ref, t: 0 }; }
  step(dt) {
    const g = this.g, s = g.s, p = s.p, inp = this.inp; inp.mx = inp.mz = 0; inp.use = inp.attack = inp.sprint = inp.jump = inp.dive = false;
    if (this.o.idle) { g.step(dt, inp); return; }
    if (s.phase === 'sail') { this.sail(); g.step(dt, inp); return; }
    if (g.sleep) { this.waited.resting += dt; g.step(dt, inp); this.job = null; return; }
    if (g.sit) { this.waited.sitting += dt; g.step(dt, inp); this.job = null; return; }
    if (this.dead !== s.stats.deaths) { this.dead = s.stats.deaths; this.job = null; this.act = null; }
    // danger
    let cr = null, cd = 1e9; for (const c of g.crabs) { const d = hyp(c.x - p.x, c.z - p.z); if (d < cd) { cd = d; cr = c; } }
    const K = g.claw; if (s.claw > 0) { const d = hyp(K.x - p.x, K.z - p.z); if (K.st === 'hunt' && d < 14 && d < cd) { const a = Math.atan2(p.x - K.x, p.z - K.z); if (!this.act || d < 6) { inp.mx = Math.sin(a + .7); inp.mz = Math.cos(a + .7); inp.sprint = true; g.step(dt, inp); this.job = null; return; } } }
    if (cr && cd < 9 && cr.st === 'hunt' && !g.isSwim) {
      const w = g.bestWeapon(); if (w && s.held !== w && s.held !== 'torch') g.hold_(w); inp.yaw = Math.atan2(-(cr.x - p.x), -(cr.z - p.z)); this.rt = (this.rt || 0) - dt;
      if (this.o.fight && w && p.health > (this.o.fight > 1 ? 15 : 35)) { if (cr.wind > 0 && cr.wind < .4 && this.r() < .5 && cd < 2.6) { inp.mx = -(cr.x - p.x) / cd; inp.mz = -(cr.z - p.z) / cd; } else if (cd > 2.7) { inp.mx = (cr.x - p.x) / cd * .6; inp.mz = (cr.z - p.z) / cd * .6; } else if (this.rt <= 0) { inp.attack = true; this.rt = .3 + this.r() * .5; } }
      else { inp.mx = -(cr.x - p.x) / cd; inp.mz = -(cr.z - p.z) / cd - .4; const h1 = heightAt(p.x + inp.mx * 3, p.z + inp.mz * 3); if (h1 < p.y) { const a = Math.atan2(-p.x, 20 - p.z); inp.mx = Math.sin(a); inp.mz = Math.cos(a); } inp.sprint = true; }
      g.step(dt, inp); return;
    }
    if (this.dith > 0) { if (this.why) { this.waited[this.why] += dt; this.ws = (this.ws || 0) + dt; this.longWait = Math.max(this.longWait || 0, this.ws); } else this.ws = 0; this.dith -= dt; if (this.dith <= 0) { this.why = ''; if (this.sitAt) { g.startSit(this.sitAt); this.sitAt = 0; } } g.step(dt, inp); return; }
    if (this.act) { const A = this.act; A.t += dt; const T = g.target; let pos = A.kind === 'node' || A.kind === 'bell' ? [A.ref.x, A.ref.z] : A.kind === 'struct' ? [A.ref.x, A.ref.z] : A.kind === 'pond' ? [POND.x, POND.z] : A.kind === 'beacon' ? [38, -66] : A.kind === 'winch' ? WINCH : p.y > 24 || A.from ? CLIMBS[0].head : CLIMBS[0].foot; inp.yaw = Math.atan2(-(pos[0] - p.x), -(pos[1] - p.z)); const d = hyp(pos[0] - p.x, pos[1] - p.z); if ((A.kind === 'node' || (A.kind === 'climb' || A.kind === 'beacon' || A.kind === 'winch') && d > 1.8) && d > 1.2 && !(T && T.n === A.ref)) { inp.mx = (pos[0] - p.x) / d * .6; inp.mz = (pos[1] - p.z) / d * .6; } if (A.kind === 'node' && g.isSwim && p.y > A.ref.y + 1.5) inp.dive = true; if (T && (T.kind === A.kind) && (!A.ref || T.n === A.ref || T.q === A.ref || T.b === A.ref)) { inp.use = true; } const done = A.kind === 'node' ? g.isTaken(A.ref) : A.kind === 'pond' || A.kind === 'bell' || A.kind === 'beacon' ? A.t > 2 : A.kind === 'winch' ? s.pen.st !== 'shut' : A.kind === 'climb' ? (A.y0 ??= p.y, Math.abs(p.y - A.y0) > 8) : A.t > .9; if (done || A.t > 9) { if (!done && A.kind === 'node') this.skipN[A.ref.id] = s.t + 5; if (done && A.kind === 'node') this.mark('got-' + A.ref.type); this.act = null; if (this.r() < this.o.dither) { this.why = ''; this.dith = 1 + this.r() * 4; } } g.step(dt, inp); return; }
    if (!this.job) { this.think(); if (!this.job) { g.step(dt, inp); return; } }
    const J = this.job; J.t += dt; this.ws = 0; this.chk = (this.chk || 0) - dt; if (this.chk <= 0) { this.chk = 1.5; const was = this.job; this.think(); if (!this.job) this.job = was; if (this.job !== was) { g.step(dt, inp); return; } }
    if (hyp(J.x - p.x, J.z - p.z) < J.r) { this.job = null; if (J.then) J.then(); g.step(dt, inp); return; }
    while (J.i < J.path.length - 1 && hyp(J.path[J.i][0] - p.x, J.path[J.i][1] - p.z) < 2.4) J.i++; const q = J.path[J.i]; const d = hyp(q[0] - p.x, q[1] - p.z) || 1; inp.mx = (q[0] - p.x) / d; inp.mz = (q[1] - p.z) / d; inp.yaw = Math.atan2(-inp.mx, -inp.mz); inp.sprint = !!J.run && p.stamina > 8 && !(this.o.slack > 1 && g.s.claw > 0 && K.st === 'idle' && hyp(p.x - 26, p.z + 284) < 70); /* the game's own advice: walk near Old Claw */
    this.stT += dt; if (this.stT > 3) { if (hyp(p.x - this.lastP[0], p.z - this.lastP[1]) < .8) { this.stuck++; if (this.stuck > 1) { const n = path(g, p.x, p.z, J.x, J.z); this.stucks++; if (n && this.stuck < 4) { J.path = n; J.i = 0; } else { this.job = null; this.why = ''; this.dith = .5; } this.nudge = 1; this.na = this.r() * 6.28; if (this.stuck > 12) this.hard = [p.x, p.z, p.y]; } } else this.stuck = 0; this.lastP = [p.x, p.z]; this.stT = 0; }
    if (this.nudge > 0) { this.nudge -= dt; inp.mx = Math.cos(this.na); inp.mz = Math.sin(this.na); } g.step(dt, inp);
  }
  sail() { const b = this.g.s.sail, sloppy = this.style === 'careless' || this.style === 'reckless'; this.inp.mz = b.gT < 1.2 && !(sloppy && (b.t * 7 | 0) % 3) ? -1 : 1; let best = 0, bs = -1e9; for (let a = -1.3; a <= 1.3; a += .1) { let free = 60; for (let d = 4; d < 60; d += 3) { const x = b.x + Math.sin(a) * d, z = b.z + Math.cos(a) * d; if (STACKS.some(c => hyp(c.x - x, c.z - z) < c.r + 4)) { free = d; break; } } const sc = free - Math.abs(a) * (b.sT < 2 && !sloppy ? 45 : 8) - Math.abs(a - b.a) * 3; if (sc > bs) { bs = sc; best = a; } } const lag = this.style === 'careless' || this.style === 'reckless' ? this.r() * .8 - .4 : 0; this.inp.mx = Math.max(-1, Math.min(1, -(best - b.a + lag) * 3)); }
}
export function play(seed, style, { mode = 'castaway', maxDay = 24, onEvent, onStep } = {}) {
  const g = new Game({ seed, mode }), b = new Bot(g, style, seed), dt = 1 / 9, deaths = [], places = {}; let lastY = 0, bad = '';
  while (g.s.phase !== 'won' && g.s.phase !== 'dead' && (g.day <= maxDay || g.s.phase === 'sail')) { b.step(dt); onStep?.(g, b); const p = g.s.p; if (!Number.isFinite(p.x + p.y + p.z)) { bad = 'NaN'; break; } if (g.s.phase === 'play' && p.y < heightAt(p.x, p.z) - .6) bad = bad || `below ground at ${p.x.toFixed(0)},${p.z.toFixed(0)}`; for (const e of g.drain()) { if (e.type === 'dead') deaths.push({ why: e.why, day: e.day, clock: +e.clock.toFixed(1), at: e.shore, min: +(g.s.stats.play / 60).toFixed(0) }); if (e.type === 'place') places[e.q.id] = g.day; onEvent?.(e, g, b); } }
  return { seed, style, end: g.s.phase, day: g.day, min: +(g.s.stats.play / 60).toFixed(1), deaths, bad, stucks: b.stucks, hard: b.hard, places, ms: b.milestones, pen: g.s.pen?.st, penDay: g.s.pen?.day, keel: !!g.s.boat.keel, saved: g.s.sail?.saved || 0, hull: g.s.sail ? Math.round(g.s.sail.hp) : 0, sailT: g.s.sail ? Math.round(g.s.sail.t) : 0, stats: g.s.stats, boat: Object.keys(g.s.boat), inv: g.s.inv, waited: b.waited, longWait: b.longWait, g, b };
}
