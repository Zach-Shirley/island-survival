// The whole game, without drawing. step(dt, input) moves it on; everything else is an action the player can take.
import { clamp, lerp, smooth, hyp, rng } from './util.js';
import { heightAt, slopeAt, placeAt, SLIP, POND, SPAWN, CLIMBS, EDGE, HALF, PLACES, PEN, WINCH, penD, penAt, netY } from './terrain.js';
import { makeWorld, strandLine, colsNear, nodesNear, segDist, STACKS, BELLS, chanX } from './world.js';
import { ITEMS, NODES, RECIPES, STRUCTS, BOAT, PAGES, HOUR, BASE_LOAD, BASKET_LOAD, NEED_TEXT } from './data.js';
import { heldTide, weatherAt, dayOf, clockOf, isNight, daylight, isKing, nextKing, weatherPlan, usePlan } from './tide.js';

export const EYE = 1.62, REACH = 2.9, MAXCLIMB = 1.25;
export const NOINPUT = () => ({ mx: 0, mz: 0, sprint: false, jump: false, dive: false, use: false, attack: false, yaw: 0, pitch: 0 });
const worlds = new Map();
const worldFor = s => { if (!worlds.has(s)) { worlds.set(s, makeWorld(s)); if (worlds.size > 3) worlds.delete(worlds.keys().next().value); } return worlds.get(s); };

export class Game {
  constructor(opts = {}) {
    const seed = (opts.seed ?? Math.floor(Math.random() * 1e6)) >>> 0;
    this.s = {
      v: 1, seed, mode: opts.mode || 'castaway', t: 8, phase: 'play', rs: seed * 31 + 7,
      p: { x: SPAWN.x, z: SPAWN.z, y: 0, vx: 0, vy: 0, vz: 0, yaw: 0, health: 70, food: 60, water: 55, warmth: 62, stamina: 100, breath: 100, wet: .8 },
      inv: {}, sips: 0, held: '', torch: 0, structs: [], sid: 1, taken: {}, strand: null, packs: [], pages: [], visited: ['cove'], seen: {}, boat: {}, boatIn: {}, beacon: 0, goal: 0, claw: 160,
      stats: { play: 0, deaths: 0, crabs: 0, gathered: 0, cooked: 0, swum: 0, walked: 0, deepest: 0, slept: 0, swept: 0, rings: 0, holed: 0 }, flags: {}, bed: null, sail: null, cause: '', bells: [], holds: [], lens: 0, tv: 2, pen: { st: 'shut', lv: PEN.lv },
    };
    this.boot(); this.s.p.y = heightAt(SPAWN.x, SPAWN.z);
  }
  static load(data) { const g = Object.create(Game.prototype); const base = new Game({ seed: data.seed }).s; g.s = { ...base, ...data, tv: data.tv || 1, pen: { ...base.pen, ...data.pen }, p: { ...base.p, ...data.p }, stats: { ...base.stats, ...data.stats }, flags: { ...data.flags } }; if (g.s.sail) g.s.sail = { gT: 9, sT: 15, beat: 4, ...g.s.sail }; g.boot(); if (!Number.isFinite(g.s.p.x + g.s.p.y + g.s.p.z)) Object.assign(g.s.p, { x: SPAWN.x, z: 104, y: heightAt(SPAWN.x, 104) }); return g; }
  save() { const s = JSON.parse(JSON.stringify(this.s)); s.rs = this.r.get(); return s; }
  boot() {
    usePlan(this.s.tv); this.calf = null; this.penT = this.s.t;
    this.world = worldFor(this.s.seed); this.r = rng(1); this.r.set(this.s.rs || 1);
    this.crabs = []; this.claw = { x: 26, z: -270, yaw: 0, st: 'idle', cd: 0, wind: 0, home: 0 };
    this.events = []; this.hold = 0; this.target = null; this.cd = 0; this.spawnT = 4; this.tick = 0; this.sleep = null; this.sit = null; this.fall = 0; this.strike = null; this.strikeT = 6; this.near = []; this.lastSea = this.sea; this.warnT = 0; this.hurtT = 0; this.strand = []; this.strandD = 0; this.stepStrand();
  }
  ev(type, d = {}) { this.events.push({ type, ...d }); if (this.events.length > 80) this.events.shift(); }
  say(text, tone = '') { this.ev('say', { text, tone }); }
  drain() { const e = this.events; this.events = []; return e; }

  // --- readings -------------------------------------------------------------
  get sea() { if (this._t !== this.s.t) { this._t = this.s.t; this._w = weatherAt(this.s.seed, this._t); this._s = this.tideAt(this._t) + (this._w.type === 'storm' ? 1.1 * this._w.k : 0); } return this._s; }
  // The tide without and with storm surge, counting any bell that was rung. Forecasts read these, so they stay true.
  tideAt(t) { return heldTide(this.s.holds, t); }
  seaIn(t) { const w = weatherAt(this.s.seed, t); return this.tideAt(t) + (w.type === 'storm' ? 1.1 * w.k : 0); }
  highAt(d) { return this.tideAt(d * 24 + 1); }
  lowAt(d) { return this.tideAt((d - 1) * 24 + 13); }
  peak(n = 24) { let m = -99; for (let q = 0; q <= n; q += .5) m = Math.max(m, this.seaIn(this.s.t + q)); return m; }
  get held() { const h = this.s.holds.at(-1); return h && this.s.t < h.t + h.n ? h.t + h.n : 0; } // when the sea lets go
  // The water where you stand: the Held Harbour can be higher or lower than the sea around it.
  waterAt(x, z) { const h = this.s.pen, sea = this.sea; return h.st === 'open' && h.lv > sea && penD(x, z) < PEN.wall + 1 ? h.lv : sea; }
  get wsea() { return this.waterAt(this.s.p.x, this.s.p.z); }
  // The ground under you: while the gate is shut a net lies across the harbour, and it holds.
  groundAt(x, z) { const h = heightAt(x, z); if (this.s.pen.st === 'open') return h; const d = penD(x, z); return d < 26 ? Math.max(h, netY(d)) : d < 28 && x < PEN.x && Math.abs(z - PEN.z) < 4.5 ? Math.max(h, PEN.top) : h; } // and the shut gate leaves no gap to sink into
  get day() { return dayOf(this.s.t); }
  get clock() { return clockOf(this.s.t); }
  get weather() { this.sea; return this._w; }
  get rising() { return this.tideAt(this.s.t + .1) > this.tideAt(this.s.t) + 1e-4; }
  has(id, n = 1) { return (this.s.inv[id] || 0) >= n; }
  count(id) { return this.s.inv[id] || 0; }
  get hasAxe() { return this.has('axe') || this.has('ironaxe'); }
  need(tool) { return tool === 'axe' ? this.hasAxe : tool === 'spear' ? this.has('spear') || this.has('harpoon') : this.has(tool); }
  get load() { let w = 0; for (const k in this.s.inv) w += ITEMS[k].w * this.s.inv[k]; return w; }
  get cap() { return BASE_LOAD + (this.has('basket') ? BASKET_LOAD : 0); }
  get sipMax() { return this.has('jar') ? 9 : this.has('flask') ? 4 : 0; }
  get swimming() { const p = this.s.p; return this.wsea - p.y > 1.3 && this.wsea - this.groundAt(p.x, p.z) > 1.3; }
  get under() { return this.wsea > this.s.p.y + EYE + .05; }
  // Height above the sea that crabs will climb to tonight
  crabReach(t = this.s.t) { return 3 + .32 * Math.min(7, dayOf(t - 8)) - (this.s.beacon > this.s.t ? this.s.lens ? 2.5 : 1.5 : 0); }
  fireNear(x, z, r) { return this.s.structs.find(q => q.kind === 'fire' && q.fuel > 0 && hyp(q.x - x, q.z - z) < r); }
  shelterNear(x, z, r = 3) { let b = null; for (const q of this.s.structs) if ((q.kind === 'hut' || q.kind === 'leanto') && hyp(q.x - x, q.z - z) < r) if (!b || q.kind === 'hut') b = q; return b; }
  // How a spot will fare, for the build outline: hours until flooded
  outlook(x, z, flood = 0) { const h = heightAt(x, z) + flood; const t = this.s.t; for (let q = 0; q < 24 * 8; q += .5) if (this.seaIn(t + q) > h) return q; return Infinity; }
  outlookText(x, z, kind) {
    const f = STRUCTS[kind]?.flood || 0, h = this.outlook(x, z, Math.min(f, 5)), y = heightAt(x, z);
    if (kind === 'trap') { const pk = this.peak(); return y < pk - .4 ? (y < this.sea ? 'Already under water' : 'Good: the tide will cover this') : 'The tide will not reach here'; }
    const d = dayOf(this.s.t + h) - this.day, tm = clockOf(this.s.t + h);
    const flood = h === Infinity ? 'Stays dry for days' : h === 0 ? 'Under water now' : d === 0 || (d === 1 && tm < 8) ? 'Floods tonight' : `Dry until ${d === 1 || (d === 2 && tm < 8) ? 'tomorrow night' : 'the night of day ' + (tm < 8 ? this.day + d - 1 : this.day + d)}`;
    const nightHigh = this.highAt(this.clock < 6 ? this.day - 1 : this.day); const crab = y < nightHigh + this.crabReach(Math.max(this.s.t, (this.day - 1) * 24 + 20));
    return flood + (h > 0 && crab ? ' · crabs can reach it' : h > 0 ? ' · above the crabs' : '');
  }

  // --- inventory -----------------------------------------------------------
  /** over: may go past the weight limit. */
  give(id, n, quiet, over) {
    if (n <= 0) return 0; const it = ITEMS[id]; let k = n;
    if (!it.key && !over) k = Math.max(0, Math.min(n, Math.floor((this.cap - this.load) / it.w + 1e-6)));
    if (k > 0) { this.s.inv[id] = this.count(id) + k; if (!this.s.seen[id]) { this.s.seen[id] = 1; this.ev('seen', { id }); } if (!quiet) this.ev('got', { id, n: k }); }
    return k;
  }
  take(id, n = 1) { const c = this.count(id) - n; if (c < 0) return false; if (c) this.s.inv[id] = c; else delete this.s.inv[id]; return true; }
  canPay(cost) { return Object.entries(cost).every(([k, n]) => this.has(k, n)); }
  pay(cost) { for (const k in cost) this.take(k, cost[k]); }
  known(cost) { return Object.keys(cost).every(k => this.s.seen[k]); }
  owned(id) { return ITEMS[id]?.tool && (this.has(id) || (id === 'flask' && this.has('jar')) || (id === 'spear' && this.has('harpoon')) || (id === 'axe' && this.has('ironaxe'))); }
  craftCheck(id) { const R = RECIPES[id], p = this.s.p; if (this.owned(id)) return 'You have this'; if (!this.canPay(R.cost)) return 'Missing materials'; if (R.fire && !this.fireNear(p.x, p.z, 4.5)) return 'Stand by a lit fire'; return ''; }
  craft(id) {
    if (this.craftCheck(id)) return false; const R = RECIPES[id]; this.pay(R.cost); this.give(id, R.gives || 1, true, true); this.ev('craft', { id });
    if (id === 'jar') { this.take('flask', this.count('flask')); } if (id === 'ironaxe') this.take('axe', this.count('axe')); if (id === 'harpoon') this.take('spear', this.count('spear'));
    if (id === 'spear' || id === 'harpoon' || id === 'axe' || id === 'ironaxe') if (!this.s.held || !this.has(this.s.held)) this.s.held = id;
    return true;
  }
  drop(id, n = 1) { if (ITEMS[id].key || !this.has(id, n)) return false; this.take(id, n); let q = this.s.packs.find(k => hyp(k.x - this.s.p.x, k.z - this.s.p.z) < 2.5); if (!q) { q = { x: this.s.p.x, z: this.s.p.z, items: {} }; this.s.packs.push(q); this.trimPacks(); } q.items[id] = (q.items[id] || 0) + n; return true; }
  /** What is too heavy to carry goes on the ground, or stays in hand when a new pack would push out the oldest. */
  giveOrDrop(id, n) { const k = n - this.give(id, n), p = this.s.p; if (k <= 0) return; this.give(id, k, true, true); if (this.s.packs.length < 6 || this.s.packs.some(q => hyp(q.x - p.x, q.z - p.z) < 2.5)) this.drop(id, k); }
  trimPacks() { while (this.s.packs.length > 6) this.s.packs.shift(); }
  hold_(id) { if (id && !this.has(id)) return; if (id === 'torch' && this.s.torch <= 0) { this.s.torch = 240; } this.s.held = this.s.held === id ? '' : id; this.ev('hold', { id: this.s.held }); }
  bestWeapon() { return ['harpoon', 'spear', 'ironaxe', 'axe'].find(i => this.has(i)) || ''; }
  eat(id) {
    const it = ITEMS[id], p = this.s.p; if (!this.has(id) || !(it.food || it.heal)) return false;
    if (it.heal) { if (p.health > 97) { this.say('You are not hurt.'); return false; } p.health = Math.min(100, p.health + it.heal); }
    if (it.food) { if (p.food > 97) { this.say('You are full.'); return false; } p.food = Math.min(100, p.food + it.food); p.water = clamp(p.water + (it.drink || 0), 0, 100); p.warmth = Math.min(100, p.warmth + (it.warm || 0)); }
    this.take(id); this.ev('eat', { id }); return true;
  }
  sip() { const p = this.s.p; if (this.s.sips <= 0) { this.say(this.sipMax ? 'Your flask is empty. Fill it at the Basin or a rain catcher.' : 'You have nothing to carry water in.'); return false; } if (p.water > 95) return false; this.s.sips--; p.water = Math.min(100, p.water + 24); this.ev('drink'); return true; }
  cookAll(n = 99) { const p = this.s.p; if (!this.fireNear(p.x, p.z, 4.5)) return 0; const k = Math.min(n, this.count('raw')); if (!k) return 0; this.take('raw', k); this.give('cooked', k, false, true); this.s.stats.cooked += k; this.ev('cook', { n: k }); return k; }
  feed(fire, id = 'wood') { if (!this.has(id) || fire.fuel > 13) return false; this.take(id); fire.fuel = Math.min(15, Math.max(0, fire.fuel) + (id === 'timber' ? 3.5 : 1.6)); this.ev('feed'); return true; }

  // --- building ------------------------------------------------------------
  buildCheck(kind, x, z) {
    const S = STRUCTS[kind], p = this.s.p, y = heightAt(x, z); if (!this.canPay(S.cost)) return 'Missing materials';
    if (hyp(x - p.x, z - p.z) > 6) return 'Too far away'; if (this.sea > y + (kind === 'trap' ? .5 : -.05)) return 'Under water'; if (slopeAt(x, z) > (kind === 'hut' ? .75 : .6)) return 'Too steep';
    if (hyp(x - SLIP.x, z - SLIP.z) < 4.5 + S.r) return 'Too close to the boat'; if (hyp(x - POND.x, z - POND.z) < POND.r - 3 && y < POND.y) return 'In the water';
    for (const q of this.s.structs) if (hyp(q.x - x, q.z - z) < STRUCTS[q.kind].r + S.r) return 'No room'; for (const c of colsNear(this.world, x, z)) if (segDist(c, x, z) < c.r + S.r * .8) return 'No room';
    for (const c of CLIMBS) if (hyp(c.foot[0] - x, c.foot[1] - z) < 3 || hyp(c.head[0] - x, c.head[1] - z) < 3) return 'Keep the climb clear';
    return '';
  }
  build(kind, x, z, yaw = 0) {
    if (this.buildCheck(kind, x, z)) return null; this.pay(STRUCTS[kind].cost);
    const q = { id: this.s.sid++, kind, x, z, y: heightAt(x, z), yaw }; if (kind === 'fire') q.fuel = 5; if (kind === 'catcher') q.water = 1; if (kind === 'rack') { q.raw = 0; q.done = 0; q.prog = 0; } if (kind === 'trap') { q.soak = 0; } if (kind === 'store') q.items = {}; if (kind === 'stakes') q.hp = 60;
    this.s.structs.push(q); this.ev('build', { kind, x, z }); if (kind === 'leanto' || kind === 'hut') this.s.bed = q.id; return q;
  }
  demolish(id) { const i = this.s.structs.findIndex(q => q.id === id); if (i < 0) return; const q = this.s.structs[i]; if (q.kind === 'store' && Object.keys(q.items).length) { this.say('Empty it first.'); return; } this.s.structs.splice(i, 1); for (const [k, n] of Object.entries(STRUCTS[q.kind].cost)) this.giveOrDrop(k, Math.floor(n / 2)); if (q.kind === 'rack') { this.giveOrDrop('raw', q.raw); this.giveOrDrop('dried', q.done); } this.ev('demolish'); }
  store(q, id, n) { if (n > 0) { n = Math.min(n, this.count(id)); if (n <= 0 || ITEMS[id].tool) return; this.take(id, n); q.items[id] = (q.items[id] || 0) + n; } else { n = Math.min(-n, q.items[id] || 0); let k = ITEMS[id].key ? n : Math.min(n, Math.floor((this.cap - this.load) / ITEMS[id].w + 1e-6)); if (k <= 0) { if (n) this.say('Too heavy to carry.', 'warn'); return; } this.give(id, k, true); q.items[id] -= k; if (!q.items[id]) delete q.items[id]; } this.ev('store'); }

  // --- what is in reach ----------------------------------------------------
  isTaken(n) { if (n.gone || n.pen && this.s.pen.st !== 'open') return true; const t = this.s.taken[n.id]; return t !== undefined && (t === -1 || t > this.s.t); }
  findTarget() {
    const p = this.s.p, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), sea = this.wsea; let best = null, bs = 1e9;
    const consider = (x, y, z, r, mk) => { const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); if (d > REACH + r || Math.abs(y - p.y) > 3.2) return; const dot = d < .5 ? 1 : (dx * fx + dz * fz) / d; if (dot < .35 && d > .9) return; const sc = d - r - dot * 1.7; if (sc < bs) { const c = mk(); if (c) { bs = sc; best = c; } } };
    for (const n of nodesNear(this.world, p.x, p.z, this.near)) if (!this.isTaken(n)) consider(n.x, n.y, n.z, n.type === 'tree' ? .4 : 0, () => {
      const N = NODES[n.type]; const ok = !N.need || this.need(N.need); let time = N.time; if (N.need === 'axe' && this.has('ironaxe')) time *= .5; if (sea > n.y + 1.3) time *= 1.4;
      return { kind: 'node', n, label: N.name, verb: N.verb, time, ok, why: ok ? '' : NEED_TEXT[N.need] };
    });
    for (const n of this.strand) if (!this.isTaken(n) && sea < n.y + .5) consider(n.x, n.y, n.z, .2, () => ({ kind: 'node', n, label: NODES.wrack.name, verb: NODES.wrack.verb, time: NODES.wrack.time, ok: true, why: '' }));
    for (const q of this.s.structs) consider(q.x, q.y, q.z, STRUCTS[q.kind].r * .6, () => {
      const S = STRUCTS[q.kind], o = { kind: 'struct', q, label: S.name, time: .15, ok: true, why: '' };
      if (q.kind === 'fire') { o.verb = q.fuel > 0 ? 'Cook and craft' : 'Relight'; o.sub = q.fuel > 0 ? `${Math.max(1, Math.round(q.fuel))} h of fuel${!this.shelterNear(q.x, q.z, 4.5) && this.weather.k > .3 && /rain|storm/.test(this.weather.type) ? `. The ${this.weather.type} is eating it: it needs a shelter beside it` : ''}` : 'Out. Needs driftwood'; }
      else if (q.kind === 'leanto' || q.kind === 'hut') o.verb = 'Rest';
      else if (q.kind === 'catcher') { o.verb = 'Drink and fill'; o.sub = `${Math.floor(q.water)} drinks`; o.ok = q.water >= 1; o.why = o.ok ? '' : 'Still empty'; }
      else if (q.kind === 'rack') { const c = this.count('raw'); if (q.done) { o.verb = 'Take dried food'; o.sub = `${q.done} ready` + (q.raw ? `, ${q.raw} drying` : ''); } else if (q.raw < 8 && c) { o.verb = 'Hang raw seafood'; o.sub = `${q.raw}/8 hung`; } else { o.verb = 'Drying'; o.ok = false; o.why = q.raw ? `${q.raw} drying, ${Math.max(1, Math.round((1 - q.prog) * 9))} h left` : 'Bring raw seafood'; } }
      else if (q.kind === 'trap') { o.verb = 'Empty'; o.ok = q.soak >= 2; o.why = o.ok ? '' : 'The tide has to cover it first'; }
      else if (q.kind === 'store') o.verb = 'Open'; else { o.verb = ''; o.ok = false; o.why = 'Stands guard'; }
      return o;
    });
    const pd = hyp(p.x - POND.x, p.z - POND.z); if (pd < POND.r - .5 && p.y < POND.y + 1.4) consider(p.x + fx * 1.4, p.y, p.z + fz * 1.4, 0, () => ({ kind: 'pond', label: 'Fresh water', verb: this.sipMax ? 'Drink and fill' : 'Drink', time: .6, ok: true, why: '' }));
    const bd = hyp(p.x - SLIP.x, p.z - SLIP.z); if (bd < 5.2) consider(SLIP.x, p.y, SLIP.z, 2.6, () => ({ kind: 'boat', label: 'The boat', verb: this.boatReady && this.afloat ? 'Cast off' : 'Work on the boat', time: .15, ok: true, why: '' }));
    for (const c of CLIMBS) for (const e of ['foot', 'head']) { const a = c[e]; consider(a[0], heightAt(...a), a[1], .5, () => ({ kind: 'climb', c, to: e === 'foot' ? 'head' : 'foot', label: e === 'foot' ? 'Cliff to the Crown' : 'Way down', verb: e === 'foot' ? 'Climb' : 'Climb down', time: 1.2, ok: e === 'head' || this.has('rope'), why: e === 'head' || this.has('rope') ? '' : 'Needs a climbing rope' })); }
    consider(38, heightAt(38, -66), -66, .8, () => { if (this.has('lens')) return { kind: 'beacon', lens: 1, label: 'The old beacon', verb: 'Set the lens', time: 1.5, ok: true, why: '' }; const [a, b] = this.beaconCost, on = this.s.beacon > this.s.t; return { kind: 'beacon', label: this.s.lens ? 'The great light' : 'The old beacon', verb: 'Light it', sub: `${a} timber, ${b} resin`, time: 1.5, ok: !on && this.has('timber', a) && this.has('resin', b), why: on ? 'Burning until morning' : `Needs ${a} timber and ${b} resin` }; });
    for (const b of BELLS) consider(b.x, heightAt(b.x, b.z), b.z, .5, () => { const why = this.bellCheck(b); return { kind: 'bell', b, label: 'Tide bell', verb: 'Ring', sub: `Holds the sea for ${this.holdFor} hours. Tonight's tide comes 1 m higher.`, time: 1.3, ok: !why, why }; });
    // a dropped pack never gets in the way of a fire or rack you are facing
    for (const k of this.s.packs) { const fits = Object.keys(k.items).some(id => ITEMS[id].key || ITEMS[id].w <= this.cap - this.load + 1e-6); if (!best || fits && best.kind !== 'struct') consider(k.x, heightAt(k.x, k.z), k.z, .4, () => ({ kind: 'pack', k, label: 'Your pack', verb: 'Take back', time: .5, ok: fits, why: fits ? '' : 'You are carrying too much' })); }
    if (this.s.pen.st === 'shut') consider(WINCH[0], PEN.top, WINCH[1], .7, () => { const out = this.penLevel, ok = this.has('crank'); return { kind: 'winch', label: 'The harbour gate', verb: out ? 'Open it and let the small whale out' : 'Open it and empty the harbour', sub: out ? 'It opens once. The sea is level with the wall: it can swim. The harbour stays full.' : 'It opens once. The water will go, and what lives in it will be left on the floor. When the sea is back up to the wall, it could swim out instead.', time: 3.5, ok, why: 'There is a square hole where the crank should be' }; });
    return best;
  }
  use(T = this.target) { // finished holding
    if (!T || !T.ok) return false; const p = this.s.p, s = this.s;
    if (T.kind === 'node') return this.gather(T.n);
    if (T.kind === 'pond') { p.water = Math.min(100, p.water + 40); s.sips = this.sipMax; this.ev('drink'); if (this.sipMax) this.ev('fill'); return true; }
    if (T.kind === 'climb') { const a = T.c[T.to]; p.x = a[0]; p.z = a[1]; p.y = heightAt(...a); p.vx = p.vy = p.vz = 0; this.ev('climb'); return true; }
    if (T.kind === 'bell') return this.ring(T.b);
    if (T.kind === 'winch') return this.openPen();
    if (T.kind === 'beacon' && T.lens) { this.take('lens'); s.lens = 1; this.ev('fit', {}); this.say('The glass settles as if it had never left. Light it, and it will throw a road across the reef.', 'good'); return true; }
    if (T.kind === 'beacon') { this.take('timber', this.beaconCost[0]); this.take('resin', this.beaconCost[1]); s.beacon = (this.clock < 7 ? this.day - 1 : this.day) * 24 + 7; this.ev('beacon'); this.say('The beacon catches. Crabs keep lower while it burns, and the reef will show its edges.'); return true; }
    if (T.kind === 'pack') { let all = true; for (const id of Object.keys(T.k.items)) { const k = this.give(id, T.k.items[id]); T.k.items[id] -= k; if (T.k.items[id] <= 0) delete T.k.items[id]; else all = false; } if (all) s.packs.splice(s.packs.indexOf(T.k), 1); else this.say('Too heavy to take it all.', 'warn'); return true; }
    if (T.kind === 'boat') { if (this.boatReady && this.afloat) return this.castOff(); this.ev('open', { panel: 'boat' }); return true; }
    if (T.kind === 'struct') {
      const q = T.q;
      if (q.kind === 'fire') { if (q.fuel <= 0) { if (!this.feed(q, 'wood')) { if (!this.feed(q, 'timber')) this.say('You need driftwood to relight it.', 'warn'); } return true; } this.ev('open', { panel: 'fire', q }); }
      else if (q.kind === 'leanto' || q.kind === 'hut') { s.bed = q.id; this.ev('open', { panel: 'rest', q }); }
      else if (q.kind === 'store') this.ev('open', { panel: 'store', q });
      else if (q.kind === 'catcher') { while (q.water >= 1 && p.water < 85) { q.water--; p.water = Math.min(100, p.water + 24); } while (q.water >= 1 && s.sips < this.sipMax) { q.water--; s.sips++; } this.ev('drink'); }
      else if (q.kind === 'rack') { if (q.done) { q.done -= this.give('dried', q.done); } else { const k = Math.min(8 - q.raw, this.count('raw')); this.take('raw', k); q.raw += k; q.prog *= q.raw > k ? .5 : 0; this.ev('hang'); } }
      else if (q.kind === 'trap') { const n = 3 + Math.floor(this.r() * 2); const got = this.give('raw', n); if (got) q.soak = 0; else this.say('Too heavy to carry.', 'warn'); }
      return true;
    }
  }
  // --- tide bells -----------------------------------------------------------
  get beaconCost() { return this.s.lens ? [2, 1] : [4, 3]; }
  get holdFor() { return this.s.bells.length >= BELLS.length ? 4 : 3; }
  bellCheck(b) { const h = this.clock, l = this.s.holds.at(-1); if (l && dayOf(l.t) === this.day) return 'The sea will not listen twice in a day'; if (h < 7 || h > 18) return 'The sea only listens by daylight'; return this.sea > heightAt(b.x, b.z) + 1.1 ? 'The water smothers it' : ''; }
  ring(b) {
    if (this.bellCheck(b)) return false; const s = this.s, first = !s.bells.includes(b.id); if (first) s.bells.push(b.id); const n = this.holdFor; s.holds = [...s.holds.filter(h => s.t - h.t < 30), { t: s.t, lv: this.tideAt(s.t), n }]; this._t = NaN; this.wasRising = false; s.flags.held = 1; s.stats.rings++; this.ev('ring', { b, first });
    if (first && s.bells.length === BELLS.length) this.say('All four have rung. Far to the north the great bell answers, and something under the sea answers that.', 'good'); else this.say(`The sea stops where it is. ${n} hours. Tonight it will come a metre higher.`, 'good'); return true;
  }
  gather(n) {
    const N = NODES[n.type], s = this.s; let got = 0, tried = 0;
    if (n.type === 'page') { s.taken[n.id] = -1; s.pages.push(n.page); this.ev('page', { i: n.page }); return true; }
    let ys = n.ys || N.yields; if (N.loot) { const q = this.r(); ys = [['iron', 2, 3], q < .35 ? ['cord', 3, 4] : q < .6 ? ['dried', 2, 3] : q < .8 ? ['salve', 1, 2] : ['resin', 3, 4]]; }
    for (const [id, a, b] of ys) { const k = this.r.int(a, b); tried += k; got += this.give(id, k); }
    if (!got && tried) { this.say('Too heavy to carry. Store or drop something.', 'warn'); return false; }
    s.taken[n.id] = N.again && !n.ys ? (this.day - 1 + N.again) * 24 + 6 : -1; s.stats.gathered++; this.ev('gather', { n }); if (n.type === 'lens') this.say('Whole, after all this. It belongs in a light. The old beacon on the Crown has an empty cradle.', 'good'); if (n.type === 'crank') this.say(s.flags.pen ? 'She laid it by the skull. It is heavier than it looks.' : 'An iron crank, laid by the skull on purpose. The end is square. It fits something.', ''); if (n.type === 'bone' && !s.flags.bone) { s.flags.bone = 1; this.say('Light, and hard as iron. Three of these would brace the boat.', 'good'); } return true;
  }

  // --- the Held Harbour -----------------------------------------------------
  // One gate, opened once. Low water outside: the harbour drains and can be searched. Level water: the young whale swims out.
  get penLevel() { return this.sea > PEN.top - 1.8; }
  openPen() {
    const h = this.s.pen; if (h.st !== 'shut') return false; if (this.penLevel) { this.take('crank'); h.st = 'free'; h.day = this.day; this.calf = { ...this.calfPos(), yaw: 0, out: 0, near: 0 }; this.calf.x = PEN.x - 8; this.ev('gate', { free: 1 }); this.say('The gate lifts. For a while nothing happens. Then something goes past you, very fast, and the chain runs out and the gate falls shut behind it.', 'good'); }
    else { this.take('crank'); h.st = 'open'; h.lv = PEN.lv; h.day = this.day; this.ev('gate', {}); this.say('The gate drags up and the harbour goes out through it, roaring. In the last deep pool something turns on its side and looks at you.', 'warn'); } return true;
  }
  // Where it is while the gate is shut: going round, just under the net.
  calfPos() { const h = this.s.pen, p = this.s.p, a = this.s.t * 30 * .13; if (h.st === 'open') return { x: PEN.x + 1, z: PEN.z, y: PEN.dry - .5, yaw: .7 }; return { x: PEN.x + Math.cos(a) * 14, z: PEN.z + Math.sin(a) * 14, y: PEN.lv - 1 - Math.sin(this.s.t * 9) * .55, yaw: -a }; }
  stepPen(dt) {
    const s = this.s, h = s.pen, p = s.p, sea = this.sea, d = penD(p.x, p.z), dh = Math.max(0, s.t - this.penT); this.penT = s.t;
    if (d < 32 && !s.flags.pen && h.st === 'shut' && p.y > PEN.top - 1 && sea < PEN.top + 1) { s.flags.pen = 1; this.say('It is still full. A net lies across it, and under the net something the size of a boat goes round, and round.', ''); this.ev('calf'); }
    if (h.st === 'open') {
      const to = Math.max(sea, PEN.dry); h.lv = h.lv > to ? Math.max(to, h.lv - 6 * dh) : to;
      if (!h.left && sea > PEN.top - 2.5) { h.left = 1; if (d < 60) this.say('Something slips out through the gate, low in the water. It does not come to you.', ''); this.ev('calf'); }
      // nothing on that floor has ever been dry, and it does not like it
      if (!h.crabs && h.lv < PEN.floor + .3 && d < 23 && p.y < PEN.floor + .9 && s.phase === 'play') { h.crabs = 1; for (const a of [-2.2, .9, 4]) { const [x, z] = penAt(a, 11.5); this.crabs.push({ id: this.tick + a, x, z, y: heightAt(x, z), yaw: 0, st: 'roam', hp: 48, big: true, pit: 1, cd: 1, wind: 0, t: 0, gx: x, gz: z, brave: 0 }); } this.ev('claw'); this.say('The floor moves. They come up out of the last of the water, and they have never seen daylight.', 'bad'); }
      if (this.rising && sea > PEN.dry - .6 && d < 25 && p.y < PEN.floor + 1 && h.warn !== this.day) { h.warn = this.day; this.say('Water is coming in through the gate. Out, or up the steps.', 'bad'); }
    }
    this.stepCalf(dt);
  }
  // Once free it comes to you whenever you swim: you go faster beside it, and its bulk keeps the worst of the cold off.
  stepCalf(dt) {
    const s = this.s, p = s.p; if (s.pen.st !== 'free' || s.phase !== 'play') { this.calfNear = false; return; } let c = this.calf; const deep = (x, z) => this.sea - this.groundAt(x, z) > 1.5;
    if (!c) { if (this.isSwim && deep(p.x, p.z)) for (let i = 0; i < 6; i++) { const a = this.r() * 6.283, x = p.x + Math.cos(a) * 24, z = p.z + Math.sin(a) * 24; if (deep(x, z)) { this.calf = { x, z, y: this.sea - 2, yaw: 0, out: 1, near: 0 }; break; } } this.calfNear = false; return; }
    let tx, tz, sp = 7.5; if (c.out < 1) { c.out += dt / 5; tx = PEN.x - 44; tz = PEN.z; } else { const a = Math.atan2(p.vx, p.vz); tx = p.x + Math.cos(a) * 3.4; tz = p.z - Math.sin(a) * 3.4; if (!this.isSwim) { const q = s.t * 4; tx = p.x + Math.cos(q) * 16; tz = p.z + Math.sin(q) * 16; } }
    if (c.out >= 1) { const a = Math.atan2(c.z - PEN.z, c.x - PEN.x), b = Math.atan2(tz - PEN.z, tx - PEN.x), w = Math.atan2(Math.sin(b - a), Math.cos(b - a)); if (penD(c.x, c.z) < 60 && Math.abs(w) > .7) [tx, tz] = penAt(a + Math.sign(w) * .6, 44); } // round the wall, not through it
    const ex = tx - c.x, ez = tz - c.z, l = hyp(ex, ez), d = hyp(c.x - p.x, c.z - p.z); if (l > .3) { const v = Math.min(sp, l * 2.2), nx = c.x + ex / l * v * dt, nz = c.z + ez / l * v * dt; if (c.out < 1 || deep(nx, nz)) { c.x = nx; c.z = nz; } const w = Math.atan2(ex, ez) - c.yaw; c.yaw += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, dt * 3); }
    c.y += (this.sea - 1.05 + Math.sin(s.t * 30 * .9) * .35 - c.y) * Math.min(1, dt * 1.5); this.calfNear = this.isSwim && d < 9; if (this.calfNear && !s.flags.calf) { s.flags.calf = 1; this.say('It has come back for you. Swim: the water is faster beside it, and not so cold.', 'good'); this.ev('calf'); }
    if (d > 90 || c.out >= 1 && !deep(c.x, c.z) && !this.isSwim) this.calf = null;
  }

  // --- boat ----------------------------------------------------------------
  get boatReady() { return Object.keys(BOAT).every(k => BOAT[k].opt || this.s.boat[k]); }
  get afloat() { return this.sea > SLIP.y + .9; }
  // Parts take materials a little at a time, so nobody has to carry a whole hull up the hill.
  boatNeed(k) { const o = {}, d = this.s.boatIn[k] || {}; for (const [i, n] of Object.entries(BOAT[k].cost)) if (n > (d[i] || 0)) o[i] = n - (d[i] || 0); return o; }
  fitCheck(k) { return this.s.boat[k] ? 'Done' : Object.keys(this.boatNeed(k)).some(i => this.has(i)) ? '' : 'Missing'; }
  fit(k) {
    if (this.fitCheck(k)) return false; const need = this.boatNeed(k), d = this.s.boatIn[k] ||= {}; for (const i in need) { const n = Math.min(need[i], this.count(i)); if (n > 0) { this.take(i, n); d[i] = (d[i] || 0) + n; } }
    const done = !Object.keys(this.boatNeed(k)).length; if (done) this.s.boat[k] = true; this.ev('fit', { k, done });
    if (done && k === 'keel') this.say('Half a ton of iron, low down. She will stand up to anything now.', 'good'); else if (done && BOAT[k].opt) this.say('She rings like a drum when you knock on her. She will take a beating now.', 'good'); else if (done && this.boatReady) this.say(isKing(this.day) ? 'She is ready. The big tide comes tonight.' : `She is ready. The next big tide is the night of day ${nextKing(this.day)}.`, 'good'); return true;
  }
  castOff() { if (!this.boatReady || !this.afloat) return false; this.s.phase = 'sail'; this.s.sail = { x: SLIP.x, z: SLIP.z + 4, a: 0, v: 1, hp: this.hullMax, t: 0, gT: 9, sT: 15, beat: 0 }; this.crabs = []; this.ev('castoff'); return true; }
  get hullMax() { return this.s.boat.brace ? 150 : 100; }
  get lit() { return !!this.s.lens && this.s.beacon > this.s.t; }        // the lens throws a road through the stacks
  get free() { return this.s.pen.st === 'free'; }                      // the young whale is out: it keeps the boat off the rocks
  get whale() { return this.s.bells.length >= BELLS.length; }            // all four bells: it waits for you, and the water behind it is calmer
  stepSail(dt, inp) {
    const b = this.s.sail, p = this.s.p; b.t += dt; const turn = clamp(inp.mx, -1, 1);
    // heading 0 is south; wind is from the north, so running south is fastest
    b.a -= turn * dt * .75; const run = .72 + .28 * Math.cos(b.a), eased = inp.mz < -.2, want = (eased ? 2 : 4.3) * run; b.v += (want - b.v) * dt * .6;
    b.x += Math.sin(b.a) * b.v * dt; b.z += Math.cos(b.a) * b.v * dt; const sea = this.sea; b.y = sea;
    const calm = (this.whale ? .5 : 1) * (this.s.boat.keel ? .6 : 1), firm = this.s.boat.keel ? .4 : 1, drift = Math.sin(b.t * .31 + this.s.seed) * .8 * calm;
    // gusts: warned, then they heel her over unless the sail is eased
    b.gT -= dt; if (b.gT < 2.4 && !b.gw) { b.gw = 1; this.ev('gustwarn'); this.say(b.gn ? 'Gust coming. {ease}.' : 'Dark water ahead: a gust. {ease} to spill the wind.', 'warn'); b.gn = 1; } const blow = b.gT < 0; if (blow) { if (!eased) { b.hp -= 5.5 * firm * dt; b.x += dt * 1.6 * Math.sign(drift || 1); } if (b.gT < -2.2) { b.gT = 11 + this.r() * 7; b.gw = 0; } } if (blow && !b.gb) this.ev('gust'); b.gb = blow; b.heel = (b.heel || 0) + ((blow ? eased ? .12 : .42 : .05) - (b.heel || 0)) * Math.min(1, dt * 2.5);
    // long swells from the south: take them on the bow
    b.sT -= dt; if (b.sT < 3.2 && !b.sw) { b.sw = 1; this.ev('swellwarn'); if (!b.sn) { b.sn = 1; this.say('A swell is coming. Point her south, straight at it.', 'warn'); } } if (b.sT < 0) { const side = Math.abs(Math.sin(b.a)); this.ev('swell', { side }); if (side > .6) { b.hp -= 14 * firm * side; b.v *= .4; this.ev('hull', { dmg: 9 }); this.say('It caught her on the side.', 'bad'); } b.sT = (14 + this.r() * 7) / calm ** .5; b.sw = 0; }
    { const L = [[84, 'The beach where you woke is twelve metres down.'], [150, this.whale ? 'Something vast turns under the keel, and goes ahead of you.' : 'The bell is still ringing, under all of this.'], [196, this.lit ? 'The great light finds the reef. Follow the bright road.' : 'The stacks. Go slowly if you have to.'], [306, 'The last of the stacks. Open water.']][b.beat || 0]; if (L && b.z > L[0]) { b.beat = (b.beat || 0) + 1; this.say(L[1], ''); this.ev('beat', { i: b.beat }); } } b.x += drift * dt;
    for (const c of colsNear(this.world, b.x, b.z)) { if (c.top < sea - .6) continue; const d = segDist(c, b.x, b.z), m = c.r + 1.7; if (this.free && d < m + 5) { b.x += Math.sign(b.x - (c.x1 + c.x2) / 2 || 1) * 1.5 * dt; } if (d < m) { const nx = b.x - (c.x1 + c.x2) / 2, nz = b.z - (c.z1 + c.z2) / 2, L = hyp(nx, nz) || 1, hit = Math.max(1, b.v); b.x += nx / L * (m - d + .3); b.z += nz / L * (m - d + .3); if (this.free && (b.saved || 0) < 3) { b.saved = (b.saved || 0) + 1; b.v *= .7; this.ev('calf', { save: 1 }); this.say(b.saved < 2 ? 'The small one gets between you and the rock, and pushes.' : 'It shoulders her off again.', 'good'); continue; } const dmg = hit * 5; b.hp -= dmg; b.v = 1; this.ev('hull', { dmg }); } }
    const gd = heightAt(b.x, b.z); if (sea - gd < .7) { b.hp -= 16 * dt; b.v *= 1 - dt * 2; if (!b.scr) { b.scr = 1; this.ev('hull', { dmg: 5 }); this.say('She is scraping the ground. Steer for deep water.', 'warn'); } } else b.scr = 0;
    p.x = b.x; p.z = b.z; p.y = sea + .5; p.vx = p.vz = p.vy = 0; p.warmth = Math.max(35, p.warmth);
    if (hyp(b.x, b.z) > 340) { this.s.phase = 'won'; this.s.stats.wonDay = this.day; this.ev('won'); return; }
    if (b.hp <= 0) { // never the end of the run: she washes back up with the hull holed
      this.s.phase = 'play'; this.s.sail = null; delete this.s.boat.planks; delete this.s.boat.stores; this.s.boatIn.planks = { timber: 8, resin: 5, iron: 4 }; this.s.boatIn.stores = { dried: 3 }; this.say('The reef holed her. The tide carries you both back up the hill. She needs patching and fresh stores.', 'bad'); this.s.stats.holed++; this.ev('wrecked'); Object.assign(p, { x: SLIP.x + 5, z: SLIP.z - 6, y: heightAt(SLIP.x + 5, SLIP.z - 6), health: Math.max(30, p.health - 20) }); this.skip(((31 - this.clock) % 24) || 24); }
  }

  // --- what the sea leaves behind ---------------------------------------------
  // Every night's high water leaves a line of wrack at its mark, gone with the next. The higher it came, the better the finds.
  stepStrand() {
    const s = this.s, d = Math.floor((s.t - 2) / 24); if (d < 1) return; if (!s.strand || s.strand.d !== d) { for (const k in s.taken) if (k[0] === 's') delete s.taken[k]; s.strand = { d, y: +(this.tideAt(d * 24 + 1) - .25).toFixed(2) }; }
    if (this.strandD === s.strand.d) return; this.strandD = s.strand.d; this.strand = strandLine(this.world, s.seed, s.strand.d, s.strand.y); this.ev('strand');
  }
  // --- sitting it out -----------------------------------------------------------
  // The same rules, only faster: hunger, thirst, cold, crabs and weather all run exactly as if you had stood there.
  waitChoices() {
    const s = this.s, h = this.clock, t = s.t, day0 = t - h, L = [], add = (label, at) => { if (at - t > .3) L.push({ label, at, h: at - t }); }, next = (c) => day0 + (h < c - .3 ? c : c + 24);
    if (this.boatReady && !this.afloat) { let q = 0; while (q < 20 && this.seaIn(t + q) <= SLIP.y + .95) q += .1; if (q < 20) add('Until the tide lifts the boat', t + q); }
    if (this.held) add('Until the sea lets go', this.held); if (h < 12.7) add('Until low water', next(13));
    if (h < 6 || h > 16) add('Until first light', next(6)); if (h > 6 && h < 18.7) add('Until dusk', next(19)); add('One hour', t + 1); return L;
  }
  waitCost(h) { const p = this.s.p; return { food: Math.min(p.food, h * 2.04), water: Math.min(p.water, h * 2.94), cold: (this.chill || 0) < -1 || isNight(this.s.t + h) && !this.fireNear(p.x, p.z, 5) }; }
  // Crabs only matter if they can get at you: not beside a lit fire, and not above the height they climb to.
  crabRisk(r) { const p = this.s.p; return !this.fireNear(p.x, p.z, 5) && p.y - this.sea <= this.crabReach() + 1.5 /* a rising sea lifts them: count the ones just below you */ && this.crabs.some(c => { const d = hyp(c.x - p.x, c.z - p.z); return d < r || c.st === 'hunt' && d < 30; }); }
  waitCheck() { const p = this.s.p; if (this.s.phase !== 'play') return 'Not now'; if (this.sea > p.y - .15) return 'Find dry ground first'; if (this.crabRisk(14)) return 'Not with crabs this close. A lit fire would keep them off'; return this.claw.st === 'hunt' && hyp(this.claw.x - p.x, this.claw.z - p.z) < 45 ? 'Not with that thing awake' : ''; }
  startSit(at) { const why = this.waitCheck(); if (why) { this.say(why + '.', 'warn'); return false; } const p = this.s.p; this.sit = { at, cold: p.warmth < 25 ? p.warmth <= 0 ? 2 : 1 : 0, food: p.food < 12, water: p.water < 12, fire: !!this.fireNear(p.x, p.z, 5), hp: p.health }; this.s.flags.waited = 1; this.ev('sit'); return true; }
  stand(why, tone = 'warn') { if (!this.sit) return; this.sit = null; this.ev('stand', { why }); if (why) this.say(why, tone); }
  stepSit(dt, inp) {
    if (hyp(inp.mx, inp.mz) > .2 || inp.jump || inp.attack || inp.use && !this.sit.used) return this.stand(''); const still = { ...NOINPUT(), yaw: inp.yaw }, play = this.s.stats.play;
    for (let i = 0; i < 24 && this.sit; i++) { const S = this.sit, p = this.s.p; this.inner(dt, still); if (this.s.phase !== 'play' || !this.sit) break;
      if (this.s.t >= S.at) { this.stand('', ''); this.ev('sat'); } else if (p.health < S.hp - 6) this.stand('Get up. Something is wrong.', 'bad'); else if (this.crabRisk(11)) this.stand('Something is moving on the stones. You get up.'); else if (this.sea > p.y - .12) this.stand('The water has reached your feet.'); else if (this.strike) this.stand('Your hair stands on end. Move!', 'bad');
      else if (S.cold < 1 && p.warmth < 25) this.stand('You are too cold to sit still.'); else if (S.cold < 2 && p.warmth <= 0) this.stand('You are freezing. Sitting here will kill you.', 'bad'); else if (!S.water && p.water < 12) this.stand('Your mouth is dry. You need water.'); else if (!S.food && p.food < 12) this.stand('Hunger gets you up.'); else if (S.fire && !this.fireNear(p.x, p.z, 5)) this.stand('Your fire has gone out.'); }
    this.s.stats.play = play; this.s.stats.sat = (this.s.stats.sat || 0) + dt;
  }

  // --- time ----------------------------------------------------------------
  // Structures, fires and floods; used live and when time jumps
  worldTick(h) {
    const s = this.s, sea = this.sea, w = this.weather;
    for (let i = s.structs.length - 1; i >= 0; i--) { const q = s.structs[i], S = STRUCTS[q.kind], dep = sea - q.y;
      if (dep > S.flood && q.kind !== 'trap') { if (q.kind === 'fire') { if (q.fuel > 0) { q.fuel = 0; this.say('The sea put out your fire.', 'bad'); } if (dep < 1.6) continue; } s.structs.splice(i, 1); s.stats.swept++; if (s.bed === q.id) s.bed = null; this.ev('swept', { kind: q.kind }); this.say(`The sea took your ${S.name.toLowerCase()}.`, 'bad'); continue; }
      if (q.kind === 'fire' && q.fuel > 0) { const cov = this.shelterNear(q.x, q.z, 4.5); let k = 1; if (!cov) { if (w.type === 'rain') k += 1.2 * w.k; if (w.type === 'storm') k += 5 * w.k; } const f0 = q.fuel; q.fuel -= h * k; if (f0 > 1.2 && q.fuel <= 1.2 && !this.sleep && hyp(q.x - this.s.p.x, q.z - this.s.p.z) < 25) this.say('Your fire is burning low.', 'warn'); if (q.fuel <= 0) { q.fuel = 0; this.ev('fireout', { q }); } }
      if (q.kind === 'catcher') q.water = Math.min(8, q.water + h * (.16 + (w.type === 'rain' ? 2.2 : w.type === 'storm' ? 3 : 0) * w.k));
      if (q.kind === 'rack' && q.raw) { q.prog += h / 9 * (w.type === 'heat' ? 1 + .9 * w.k : w.type === 'rain' || w.type === 'storm' ? 1 - w.k : 1); if (q.prog >= 1) { q.done += q.raw; q.raw = 0; q.prog = 0; this.ev('dried'); } }
      if (q.kind === 'trap' && dep > .4) q.soak += h;
    }
  }
  skip(hours) { for (let q = 0; q < hours; q += .25) { this.s.t += .25; this.worldTick(.25); } this.crabs = []; this.lastSea = this.sea; this.calf = null; this.stepPen(0); }
  startRest(mode) { // 'dawn' or a number of hours
    const p = this.s.p, sh = this.shelterNear(p.x, p.z, 4.5) || mode !== 'dawn' && this.fireNear(p.x, p.z, 4.5); if (!sh || this.swimming) return false; let h = mode === 'dawn' ? ((30 - this.clock) % 24) || 24 : mode; if (mode === 'dawn' && h > 14) return false; if (this.crabRisk(14)) { this.say('Not with crabs this close. A lit fire would keep them off.', 'warn'); return false; }
    this.sleep = { left: h, sh, dawn: mode === 'dawn' }; this.ev('sleep', { h }); return true;
  }
  wake(why) { if (!this.sleep) return; this.sleep = null; this.ev('wake', { why }); if (why) this.say(why, 'warn'); }
  stepSleep(dt) {
    const S = this.sleep, p = this.s.p, s = this.s, h = Math.min(S.left, dt / HOUR * 26); S.left -= h; s.t += h; s.stats.slept += h; this.worldTick(h); this.needs(h * HOUR, .42, true);
    const sea = this.sea; if (!s.structs.includes(S.sh)) return this.wake('The sea has reached your camp!'); if (sea > p.y + .12 && S.sh.kind !== 'hut') return this.wake('Cold water wakes you. The sea is at your feet.');
    const cold = p.warmth <= 0 ? 0 : p.warmth < 18 ? 1 : 2; if (cold < (S.cold ?? cold)) return this.wake(cold ? 'The cold wakes you. Feed your fire, or eat something hot.' : 'You wake freezing. Get to a fire.'); S.cold = cold;
    if (p.health < 25 && p.health < (S.h0 ?? p.health)) return this.wake('You wake shaking. Something is wrong.'); S.h0 = p.health;
    if (S.sh.kind !== 'hut' && isNight(s.t) && p.y - sea < this.crabReach() && !this.fireNear(p.x, p.z, 7) && this.r() < h * .3) { this.wake('Something is scraping close by.'); this.spawnCrab(9, 16); return; }
    p.health = Math.min(100, p.health + h * (p.food > 15 && p.water > 15 ? 3 : 0));
    if (S.left <= 1e-6) { this.wake(''); if (S.dawn) this.ev('dawn'); }
  }

  // --- needs ---------------------------------------------------------------
  needs(dt, k = 1, asleep = false) {
    const p = this.s.p, w = this.weather, day = daylight(this.s.t), coat = this.has('coat'), inW = this.wsea - p.y, sprint = this.sprinting ? 1.35 : 1;
    const q = 30 / HOUR; p.food = Math.max(0, p.food - dt * k * q * .068 * sprint); p.water = Math.max(0, p.water - dt * k * q * .098 * sprint * (w.type === 'heat' ? 1 + .7 * w.k : 1));
    const own = asleep && this.sleep?.sh, sh = own && own.kind !== 'fire' ? own : this.shelterNear(p.x, p.z) /* asleep, you are under the roof you chose, wherever you stood when you lay down */, cov = sh ? (sh.kind === 'hut' ? 1 : .65) : 0, fire = this.fireNear(p.x, p.z, 5);
    // wetness
    if (inW > .5) p.wet = Math.min(1, p.wet + dt * (inW > 1.2 ? .8 : .12) * (coat ? .6 : 1)); else { const rain = (w.type === 'rain' ? .02 : w.type === 'storm' ? .035 : 0) * w.k * (1 - cov) * (coat ? .3 : 1); p.wet = clamp(p.wet + dt * (rain - (fire ? .05 : .011 + .008 * day * (w.type === 'heat' ? 2 : 1)))); }
    // warmth, per real minute
    let c = -10 * (1 - day) - 11 * p.wet; if (w.type === 'rain') c -= 6 * w.k * (1 - cov); if (w.type === 'storm') c -= 11 * w.k * (1 - cov); if (w.type === 'fog') c -= 4 * w.k; if (p.y > 22) c -= 9 * (1 - day) * (1 - cov) + 2; c *= 1 - cov * .6; if (inW > 1.1) c -= 62; else if (inW > .5) c -= 10; if (coat) c *= .55; if (this.calfNear) c *= .3;
    c += 9 * day + (w.type === 'heat' ? 10 * w.k : 0) + (fire ? 75 : 0) + (sh?.kind === 'hut' ? 12 : 0) + (this.s.held === 'torch' && this.s.torch > 0 ? 5 : 0);
    p.warmth = clamp(p.warmth + c / 60 * dt * (c < 0 ? k : 1), 0, 100); this.chill = c;
    if (!asleep) { const lv = p.warmth <= 0 ? 2 : p.warmth < 25 || c < -14 && p.warmth < 45 ? 1 : p.warmth > 50 ? 0 : this.coldLv || 0; if (lv > (this.coldLv || 0)) this.say(lv > 1 ? 'You are freezing, and it is hurting you. Get to a fire.' : c < -14 && inW < .5 ? p.wet > .4 ? 'You are soaked and losing warmth fast. Get under a roof, by a fire.' : 'The cold is getting into you fast. Get to a fire, or under a roof.' : 'You are getting cold. Dry off by a fire, or eat something hot.', lv > 1 ? 'bad' : 'warn'); this.coldLv = lv; }
    let hurt = 0, why = ''; if (p.food <= 0) { hurt += .3; why = 'hunger'; } if (p.water <= 0) { hurt += .5; why = 'thirst'; } if (p.warmth <= 0) { hurt += 1.1; why = inW > 1.1 ? 'the cold sea' : 'the cold'; }
    if (this.under && !asleep) { p.breath = Math.max(0, p.breath - dt * (this.has('airskin') ? 2 : 5)); if (p.breath <= 0) { hurt += 11; why = 'drowning'; } } else p.breath = Math.min(100, p.breath + dt * 45);
    if (hurt) this.damage(hurt * dt, why, true); else if (p.health < 100 && p.food > 30 && p.water > 30 && p.warmth > 20) p.health = Math.min(100, p.health + dt * (p.food > 65 && p.water > 65 ? .22 : .08));
  }
  damage(n, why, soft) { const p = this.s.p; if (this.god || this.s.phase !== 'play') return; p.health -= n; this.s.cause = why; if (!soft) { this.hurtT = .5; this.ev('hurt', { n, why }); if (this.sleep) this.wake('You are hurt!'); } if (p.health <= 0) this.die(why); }
  die(why) {
    const s = this.s, p = s.p; p.health = 0; s.stats.deaths++; this.sleep = null; this.sit = null; const at = { why, day: this.day, clock: this.clock, sea: this.sea, y: p.y, rising: this.rising, shore: placeAt(p.x, p.z)?.name || '' };
    this.lastDeath = at;
    if (s.mode === 'onelife') { s.phase = 'dead'; this.ev('dead', at); return; }
    const items = {}; let any = 0; for (const k in s.inv) if (!ITEMS[k].key) { items[k] = s.inv[k]; any = 1; delete s.inv[k]; } if (any) { s.packs.push({ x: p.x, z: p.z, items }); this.trimPacks(); }
    s.held = s.held === 'torch' ? '' : s.held; s.torch = 0; this.ev('dead', at);
    this.skip((((31 - this.clock) % 24) + 24) % 24 || 24);
    const bed = s.structs.find(q => q.id === s.bed) || null; let x = SLIP.x + 6, z = SLIP.z - 5; if (bed) { x = bed.x; z = bed.z; }
    Object.assign(p, { x, z, y: heightAt(x, z), vx: 0, vy: 0, vz: 0, health: 60, food: Math.max(45, p.food), water: Math.max(50, p.water), warmth: 70, stamina: 100, breath: 100, wet: 0 }); s.sips = Math.max(s.sips, Math.min(2, this.sipMax));
  }

  // --- movement ------------------------------------------------------------
  move(dt, inp) {
    const p = this.s.p, sea = this.wsea, heightAt = (x, z) => this.groundAt(x, z), st = this.s.stats; let L = hyp(inp.mx, inp.mz), mx = inp.mx, mz = inp.mz; if (L > 1) { mx /= L; mz /= L; L = 1; }
    const g0 = heightAt(p.x, p.z), swim = sea - g0 > 1.3 && sea - p.y > 1.25; this.isSwim = swim; let sp;
    const wantRun = inp.sprint && L > .3; if (p.stamina <= 0) this.winded = true; if (p.stamina > 22) this.winded = false; this.sprinting = wantRun && !this.winded;
    if (swim) { sp = this.sprinting ? 3.5 : 2.5; if (this.winded) sp = 1.7; if (this.calfNear) sp *= 1.6; }
    else { const wade = clamp((sea - p.y) / 1.3); sp = (this.sprinting ? 7 : 4.4) * (1 - .45 * wade); if (g0 < -1.3 && !this.has('shoes')) sp *= .8; if (this.load > this.cap * .85) sp *= .93; if (this.has('spar') || this.has('keel')) sp *= .82; }
    const reg = p.food > 65 && p.water > 65 ? 15 : 11;
    if (this.sprinting) p.stamina = Math.max(0, p.stamina - dt * (swim ? 9 : 7.5)); else if (swim) p.stamina = Math.max(0, p.stamina - dt * 1.6); else p.stamina = Math.min(100, p.stamina + dt * reg * (p.warmth < 25 ? .5 : 1) * (L > .1 ? .75 : 1.2));
    const acc = swim ? 4 : this.onGround ? 14 : 3; p.vx += (mx * sp - p.vx) * Math.min(1, acc * dt); p.vz += (mz * sp - p.vz) * Math.min(1, acc * dt);
    // steep ground: cannot walk up it, slide off it
    let nx = p.x + p.vx * dt, nz = p.z + p.vz * dt; const steep = (x, z) => { const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); if (d < 1e-5) return false; const e = .7; const h1 = heightAt(p.x + dx / d * e, p.z + dz / d * e); return h1 - p.y > MAXCLIMB * e && h1 > p.y + .05 && heightAt(x, z) > p.y + .001; };
    if (!swim && steep(nx, nz)) { if (!steep(nx, p.z)) { nz = p.z; p.vz *= .5; } else if (!steep(p.x, nz)) { nx = p.x; p.vx *= .5; } else { nx = p.x; nz = p.z; p.vx = p.vz = 0; } }
    if (this.onGround && !swim) { const e = .8, gx = (heightAt(p.x + e, p.z) - heightAt(p.x - e, p.z)) / (2 * e), gz = (heightAt(p.x, p.z + e) - heightAt(p.x, p.z - e)) / (2 * e), sl = hyp(gx, gz); if (sl > 1.3) { nx -= gx / sl * dt * 3.2; nz -= gz / sl * dt * 3.2; } }
    // walls, trunks, rocks
    for (let it = 0; it < 2; it++) for (const c of colsNear(this.world, nx, nz)) { if (c.top < p.y + .2 || c.gate && this.s.pen.st === 'open') continue; const d = segDist(c, nx, nz), m = c.r + .36; if (d < m) { const dx = c.x2 - c.x1, dz = c.z2 - c.z1, LL = dx * dx + dz * dz, t = LL ? clamp(((nx - c.x1) * dx + (nz - c.z1) * dz) / LL) : 0; let ox = nx - c.x1 - dx * t, oz = nz - c.z1 - dz * t; const l = hyp(ox, oz); if (l < 1e-4) { ox = 1; oz = 0; } else { ox /= l; oz /= l; } nx += ox * (m - d); nz += oz * (m - d); } }
    { const bx = nx - SLIP.x, bz = nz - SLIP.z, q = hyp(bx / 1.7, bz / 3.9); if (q < 1 && p.y < SLIP.y + 2) { nx = SLIP.x + bx / (q || .01); nz = SLIP.z + bz / (q || .01); } }
    for (const q of this.s.structs) if (q.kind === 'stakes' || q.kind === 'store' || q.kind === 'catcher' || q.kind === 'fire') { const r = q.kind === 'stakes' ? .8 : .55, dx = nx - q.x, dz = nz - q.z, d = hyp(dx, dz); if (d < r + .3 && d > 1e-4) { nx = q.x + dx / d * (r + .3); nz = q.z + dz / d * (r + .3); } }
    const R = hyp(nx, nz); if (R > EDGE) { nx *= EDGE / R; nz *= EDGE / R; if (!this.edgeT) { this.edgeT = 1; this.say('The open sea. Nothing that way without a boat.', 'warn'); } } else if (R < EDGE - 12) this.edgeT = 0;
    const md = hyp(nx - p.x, nz - p.z); if (swim) st.swum += md; else st.walked += md; p.x = nx; p.z = nz;
    const g = heightAt(p.x, p.z);
    if (swim) { const rest = sea - 1.5; if (inp.dive) p.vy += (-2.3 - p.vy) * Math.min(1, 4 * dt); else if (inp.jump || p.y < rest - .05) { const up = inp.jump ? 2.4 : this.hold > 0 ? 0 : .8; p.vy += (up - p.vy) * Math.min(1, 4 * dt); } else p.vy *= 1 - Math.min(1, 6 * dt); p.y += p.vy * dt; if (p.y > rest) { p.y = rest; p.vy = Math.min(0, p.vy); } if (p.y < g) { p.y = g; p.vy = 0; } this.onGround = false; this.fall = 0; }
    else { if (this.onGround && inp.jump && p.stamina > 8) { p.vy = 5; p.stamina -= 6; this.onGround = false; this.ev('jump'); } p.vy -= 14 * dt; const drag = sea - p.y > .5; if (drag) p.vy = Math.max(p.vy, -4); p.y += p.vy * dt;
      if (p.y <= g || (this.onGround && p.vy <= 0 && p.y - g < .45)) { const v = -p.vy; if (!this.onGround && v > 11.5 && !drag) { this.damage((v - 11) * 6.5, 'a fall'); this.ev('land', { hard: 1 }); } else if (!this.onGround && v > 3) this.ev('land'); p.y = g; p.vy = 0; this.onGround = true; } else if (p.y - g > .5) this.onGround = false; }
    st.deepest = Math.min(st.deepest, g);
  }

  // --- crabs ---------------------------------------------------------------
  spawnCrab(a, b) { const p = this.s.p, sea = this.sea; for (let t = 0; t < 22; t++) { const q = this.r() * 6.283, d = this.r.range(a, b), x = p.x + Math.cos(q) * d, z = p.z + Math.sin(q) * d, h = heightAt(x, z); if (h > sea + (a < 20 ? 3 : .3) || h < sea - 1.6 || hyp(x, z) > EDGE - 5) continue; const big = this.r() < Math.min(.4, Math.max(0, this.day - 3) * .1); this.crabs.push({ id: this.tick + this.r(), x, z, y: h, yaw: 0, st: 'roam', hp: big ? 48 : 28, big, cd: 1, wind: 0, t: 0, gx: x, gz: z, brave: 0 }); return true; } return false; }
  stepCrabs(dt) {
    const p = this.s.p, sea = this.sea, w = this.weather, night = isNight(this.s.t), fog = w.type === 'fog' && w.k > .5, active = night || fog, reach = this.crabReach();
    this.spawnT -= dt; if (this.spawnT <= 0) { this.spawnT = 3.5; const d = dayOf(this.s.t - 8), king = isKing(d) && night, max = king ? 6 : fog && !night ? 2 : [0, 1, 2, 3, 3, 4, 4][Math.min(6, d)] || 4; if (active && this.crabs.length < max && p.y - sea < reach + 7 && !this.isSwim && this.r() < (d === 1 ? .35 : .6)) this.spawnCrab(26, 52); }
    const all = this.crabs; for (let i = all.length - 1; i >= 0; i--) { if (this.crabs !== all) return; /* a death cleared the shore */ const c = all[i], dx = p.x - c.x, dz = p.z - c.z, d = hyp(dx, dz); c.t -= dt; c.cd -= dt; c.flash = Math.max(0, (c.flash || 0) - dt);
      if (c.hp <= 0) { this.crabs.splice(i, 1); this.s.stats.crabs++; this.ev('crabdead', { x: c.x, z: c.z, y: c.y }); this.give('raw', c.big ? 3 : 2); this.give('shell', 1); continue; }
      if (c.pit && d < 70) { if (sea > c.y + 2.5) { this.crabs.splice(i, 1); continue; } } else if (d > 85 || (!active && d > 24) || (!active && c.y < sea - 1)) { this.crabs.splice(i, 1); continue; }
      const high = p.y - sea > reach, fire = this.fireNear(c.x, c.z, 7.5), torch = this.s.held === 'torch' && this.s.torch > 0, hut = this.shelterNear(p.x, p.z, 2.2)?.kind === 'hut';
      if (c.st === 'roam' && d < (c.big ? 17 : 14) && !high && !this.isSwim && !hut && (active || c.pit)) { c.st = 'hunt'; this.ev('crabsee', { c }); if (!this.s.flags.crab) { this.s.flags.crab = 1; this.say('A crab. They keep clear of a lit fire. Strike it with what you are holding, or get uphill.', 'warn'); } }
      if (c.st === 'hunt' && (d > 30 || high || this.isSwim || hut || !(active || c.pit) || c.pit && penD(p.x, p.z) > 27)) c.st = 'roam';
      let tx = c.x, tz = c.z, sp = 0;
      if (c.stun > 0) { c.stun -= dt; }
      else if (c.wind > 0) { c.wind -= dt; if (c.wind <= 0) { c.cd = 1.5; if (d < 2.35) { this.damage(c.big ? 17 : 11, 'crabs'); this.ev('crabhit', { c }); } } }
      else if (fire) { tx = c.x - (fire.x - c.x) * 2; tz = c.z - (fire.z - c.z) * 2; sp = 3.4; }
      else if (c.st === 'hunt') { if (torch && c.brave <= 0 && d < 5) { tx = c.x - dx; tz = c.z - dz; sp = 3; c.br = (c.br || 0) + dt; if (c.br > 5) { c.br = 0; c.brave = 1.3; } } else if (torch && c.brave <= 0 && d < 6) { sp = 0; c.br = (c.br || 0) + dt; if (c.br > 5) { c.br = 0; c.brave = 1.3; } } else if (d > 1.75) { tx = p.x; tz = p.z; sp = c.big ? 3.5 : 3.9; } else if (c.cd <= 0) { c.wind = .6; this.ev('crabwind', { c }); } c.brave -= dt; }
      else { if (c.t <= 0) { c.t = 2 + this.r() * 3; const a = high && d < 12 ? Math.atan2(-dz, -dx) + (this.r() - .5) * 1.8 /* they do not wait at the feet of someone they cannot reach */ : active ? Math.atan2(dz, dx) + (this.r() - .5) * 2.4 : this.r() * 6; c.gx = c.x + Math.cos(a) * 9; c.gz = c.z + Math.sin(a) * 9; } tx = c.gx; tz = c.gz; sp = 1.7; }
      const ex = tx - c.x, ez = tz - c.z, l = hyp(ex, ez); c.mv = 0;
      if (l > .2 && sp) { const sx = ex / l * sp * dt, sz = ez / l * sp * dt; let ux = c.x + sx, uz = c.z + sz; const h = heightAt(ux, uz); if ((h - sea > reach && h > c.y) || slopeAt(ux, uz) > 1.6 || (h < sea - 3.5 && h < c.y) || c.pit && penD(ux, uz) > 23.5) { c.t = 0; } else { for (const k of colsNear(this.world, ux, uz)) { const q = segDist(k, ux, uz); if (k.top > h + .3 && q < k.r + .5) { const vx = ux - (k.x1 + k.x2) / 2, vz = uz - (k.z1 + k.z2) / 2, m = hyp(vx, vz) || 1; ux += vx / m * (k.r + .5 - q) + -vz / m * sp * dt * .8; uz += vz / m * (k.r + .5 - q) + vx / m * sp * dt * .8; } } for (const q of this.s.structs) if (q.kind === 'stakes' && hyp(q.x - ux, q.z - uz) < 1.7) { ux = c.x - sx * 3; uz = c.z - sz * 3; if (!c.sk || c.sk <= 0) { c.hp -= 9; c.sk = 1; c.flash = .15; q.hp -= 6; this.ev('stake'); if (q.hp <= 0) { this.s.structs.splice(this.s.structs.indexOf(q), 1); this.say('A stake fence broke.', 'warn'); } } break; } c.x = ux; c.z = uz; c.mv = sp; } c.yaw = Math.atan2(ex, ez); }
      c.sk = (c.sk || 0) - dt; for (const o of this.crabs) if (o !== c) { const a = c.x - o.x, b = c.z - o.z, m = hyp(a, b); if (m < 1.3 && m > .01) { c.x += a / m * dt * 2; c.z += b / m * dt * 2; } } c.y = heightAt(c.x, c.z);
    }
    if (this.crabs !== all) return;
    // Old Claw keeps the Bell Deep
    const K = this.claw; if (this.s.claw > 0) { const dx = p.x - K.x, dz = p.z - K.z, d = hyp(dx, dz), hd = hyp(p.x - 26, p.z + 284); K.cd -= dt; K.flash = Math.max(0, (K.flash || 0) - dt); K.mv = 0; if (hd < 75) {
      if (K.st === 'idle' && d < (this.sprinting ? 20 : 11) && hd < 44 && !this.isSwim) { K.st = 'hunt'; this.ev('claw'); this.say('Old Claw has noticed you.', 'bad'); } if (K.st === 'hunt' && (hd > 50 || d > 40)) K.st = 'idle';
      let tx, tz, sp = 0; if (K.wind > 0) { K.wind -= dt; if (K.wind <= 0) { K.cd = 2; if (d < 4.2) this.damage(30, 'Old Claw'); this.ev('slam'); } } else if (K.st === 'hunt') { if (d > 3) { tx = p.x; tz = p.z; sp = 3.9; } else if (K.cd <= 0) { K.wind = .95; this.ev('crabwind', { big: 1 }); } } else { K.home += dt * .06; tx = 26 + Math.cos(K.home) * 25; tz = -284 + Math.sin(K.home) * 25; sp = 1.4; }
      if (sp) { const ex = tx - K.x, ez = tz - K.z, l = hyp(ex, ez) || 1; if (l > .3) { K.x += ex / l * sp * dt; K.z += ez / l * sp * dt; K.yaw = Math.atan2(ex, ez); K.mv = sp; } } } K.y = heightAt(K.x, K.z); }
  }
  swing() {
    const p = this.s.p; if (this.cd > 0 || this.isSwim && !this.need('spear')) return false; const it = this.s.held; this.cd = .55; p.stamina = Math.max(0, p.stamina - 5); this.ev('swing');
    const dmg = { harpoon: 24, spear: 12, ironaxe: 14, axe: 8, torch: 5 }[it] || 4, rg = it === 'spear' || it === 'harpoon' ? 3.3 : 2.5, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); let hit = false;
    const chk = (c, r) => { const dx = c.x - p.x, dz = c.z - p.z, d = hyp(dx, dz); return d < rg + r && (d < 1 || (dx * fx + dz * fz) / d > .6); };
    for (const c of this.crabs) if (chk(c, 0)) { c.hp -= dmg; c.flash = .15; c.stun = .25; c.st = 'hunt'; const d = hyp(c.x - p.x, c.z - p.z) || 1; c.x += (c.x - p.x) / d * .7; c.z += (c.z - p.z) / d * .7; if (this.r() < .5) c.wind = 0; hit = true; if (it !== 'spear' && it !== 'harpoon') break; }
    if (this.s.claw > 0 && chk(this.claw, 1.6)) { this.s.claw -= dmg; this.claw.flash = .15; this.claw.st = 'hunt'; hit = true; if (this.s.claw <= 0) { this.say('Old Claw goes still. The Deep is quiet.', 'good'); this.give('raw', 8); this.s.stats.crabs++; this.ev('crabdead', { ...this.claw, big: 1 }); } }
    if (hit) this.ev('hit'); return hit;
  }

  // --- one tick ------------------------------------------------------------
  step(dt, inp) {
    const s = this.s; this.tick++; if (s.phase === 'won' || s.phase === 'dead') return; s.stats.play += dt;
    if (s.phase === 'sail') { this.sit = null; s.t += dt / HOUR; this.stepSail(dt, inp); return; }
    if (this.sleep) { this.sit = null; this.stepSleep(dt); this.tides(); this.stepStrand(); this.stepPen(0); return; }
    if (this.sit) return this.stepSit(dt, inp); this.inner(dt, inp);
  }
  inner(dt, inp) {
    const s = this.s, p = s.p; if (this.sit) this.tick++;
    const d0 = this.day; s.t += dt / HOUR; this.worldTick(dt / HOUR); if (this.day !== d0) this.ev('midnight');
    if (Number.isFinite(inp.yaw)) p.yaw = inp.yaw; this.move(dt, inp); this.needs(dt); if (s.phase !== 'play') return; this.stepCrabs(dt); if (s.phase !== 'play') return;
    this.cd -= dt; this.hurtT -= dt; if (inp.attack) this.swing();
    if (s.torch > 0 && s.held === 'torch') { const w = this.weather; s.torch -= dt * (w.type === 'storm' ? 1 + 2 * w.k : w.type === 'rain' ? 1 + w.k : 1); if (this.isSwim) s.torch = 0; if (s.torch <= 0) { s.torch = 0; this.take('torch'); if (this.has('torch') && !this.isSwim) s.torch = 240; else s.held = this.bestWeapon(); this.ev('torchout'); this.say(this.isSwim ? 'The water killed your torch.' : s.held === 'torch' ? 'You light another torch.' : 'Your torch burned out.'); } }
    // using things
    if (this.tick % 3 === 0 || !this.target) { const T = this.findTarget(), a = this.target; if (!(a && T && a.kind === T.kind && a.n === T.n && a.q === T.q && a.k === T.k && a.to === T.to)) this.hold = 0; this.target = T; }
    if (inp.use && this.target && this.target.ok && !this.usedUp) { this.hold += dt; if (this.hold >= this.target.time) { this.hold = 0; this.usedUp = this.target.kind !== 'node'; this.use(); this.target = null; } } else if (!inp.use) { this.hold = 0; this.usedUp = false; }
    this.lightning(dt); this.tides(); this.stepPen(dt); if (this.tick % 10 === 0) { this.explore(); this.goals(); this.dusk(); this.omens(); this.stepStrand(); }
  }
  lightning(dt) { const p = this.s.p, w = this.weather; if (this.strike) { this.strike.t -= dt; if (this.strike.t <= 0) { const q = this.strike; this.strike = null; this.ev('strike', q); if (hyp(q.x - p.x, q.z - p.z) < 6) this.damage(42, 'lightning'); } return; } if (w.type !== 'storm' || w.k < .6) return; this.strikeT -= dt; if (this.strikeT <= 0) { this.strikeT = 7 + this.r() * 6; if (p.y > 22 && this.r() < .5 && !this.shelterNear(p.x, p.z)) { this.strike = { x: p.x, z: p.z, y: p.y, t: 3 }; this.say('Your hair stands on end. Move!', 'bad'); } else this.ev('flash'); } }
  tides() { // the bell, and the warning when the way home is closing
    const s = this.s, h = this.clock, p = s.p, r = this.rising; if (this.wasRising !== undefined && r !== this.wasRising && !this.sleep) { this.ev('bell', { rising: r }); if (r) this.say(s.flags.held ? 'The bell. The sea lets go, and it is coming back fast.' : 'A bell, far to the north. The tide has turned.', p.y < 0 ? 'warn' : ''); if (r) s.flags.held = 0; } this.wasRising = r;
    if (this.sleep) return; this.warnT -= 1 / 60; if (r && p.y < this.highAt(this.day) && p.y < 1 && this.warnT <= 0 && h > 13 && h < 24) { const m = this.sea - p.y; if (m < .6 && this.seaIn(this.s.t + 1.2) > p.y - .1 && hyp(p.x, p.z) > 135) { this.warnT = 40; this.say('The sea is at your heels. Get to high ground.', 'bad'); } }
  }
  // Will the sea take the roof you sleep under in the next n hours, storm and all?
  campLow(n = 14) { const S = this.s.structs, k = S.some(q => q.kind === 'leanto') ? 'leanto' : 'fire', c = S.filter(q => q.kind === k); if (!c.length || S.some(q => q.kind === 'hut')) return false; const pk = this.peak(n); return c.every(q => q.y + .12 < pk); }
  // Before the first cold night, and again some two real minutes before any storm, you are told what your camp still lacks.
  dusk() { const d = this.day, h = this.clock, f = this.s.flags; if (f.dusk === d || this.sleep) return; const w = weatherPlan(this.s.seed, d).find(q => q.type === 'storm'), first = d === 1 && h > 17.2 && h < 20; if (!first && !(w && h > w.a - 3.6 && h < w.a)) return; f.dusk = d; const S = this.s.structs, fire = S.some(q => q.kind === 'fire' && q.fuel > 0), roof = S.some(q => q.kind === 'leanto' || q.kind === 'hut');
    if (first) { if (!fire) this.say('The light is going, and the nights here are cold. You will want a fire burning before dark.', 'warn'); return; }
    this.say(this.campLow() ? 'The storm is close, and it is pushing the sea up. Your camp will be under water tonight. Take wood and grass uphill and build again there.' : roof && fire ? 'The wind is getting up. Feed your fire, and be under your roof when the storm breaks.' : roof ? 'The storm is close. You have a roof but no fire burning. Bring wood: wet and cold is what kills on a night like this.' : fire ? 'The storm is close, and your camp has no roof. In a storm an open fire eats its wood six times as fast. Build a lean-to beside it while the ground is dry.' : 'The storm is close, and you have no roof and no fire. Build a lean-to on high ground, and light a fire beside it, now.', 'warn'); }
  omens() { // the morning sky always gives fair warning
    const d = this.day, h = this.clock; if (!this.s.flags.strand && this.strand.length && h > 5.5 && h < 8) { this.s.flags.strand = 1; return this.say('The night tide has left a line of wrack along the shore. Pick through it before the next one takes it back.', ''); } if (!this.s.flags.still && d > 2 && h > 11 && h < 14 && this.sea < PEN.lv - 1.5 && this.s.pen.st === 'shut') { this.s.flags.still = 1; if (!this.s.visited.includes('pen')) return this.say('The sea has gone out, but not all of it. Far to the north-west one piece stands where it was, shining.', ''); } if (h < 8 || h > 12 || this.s.flags.omen === d || d < 2) return; this.s.flags.omen = d; if (isKing(d)) return this.say('The air is dead still. The big tide comes tonight. Nothing below the Crown will stay dry.', 'warn'); const w = weatherPlan(this.s.seed, d)[0]; if (!w || w.type === 'fog') return;
    this.say({ storm: 'Yellow sky and a long swell. A storm by evening, and it will push the sea higher than last night. ' + (this.campLow(20) ? 'Your camp will go under. Move it uphill today.' : 'You will want a roof, and a fire under it.'), rain: 'Clouds are stacking in the west. Rain later today.', heat: 'No wind at all. Today will be hot. Carry water.' }[w.type], w.type === 'storm' ? 'warn' : ''); }
  explore() { const p = this.s.p, q = placeAt(p.x, p.z); this.where = q; if (q && !this.s.visited.includes(q.id) && Math.abs(p.y - heightAt(p.x, p.z)) < 3) { this.s.visited.push(q.id); this.ev('place', { q }); } }
  goals() { const G = GOALS[this.s.goal]; if (G && G.done(this)) { this.s.goal++; this.ev('goal', { i: this.s.goal, prev: G }); } }
  unstick() { const p = this.s.p; const b = this.s.structs.find(q => q.id === this.s.bed); const x = b ? b.x : SLIP.x + 6, z = b ? b.z : SLIP.z - 5; Object.assign(p, { x, z, y: heightAt(x, z), vx: 0, vy: 0, vz: 0 }); this.s.t += 1; }
}

// The first ten minutes, one thing at a time, then the long goal.
export const GOALS = [
  { t: 'Gather driftwood and loose stones', h: 'Things you can pick up glint. Look at one and hold {use}.', done: g => (g.has('wood', 2) && g.has('stone', 2)) || g.owned('axe') },
  { t: 'Pull long grass and twist it into cord', h: 'The tall yellow tufts up the slope behind the beach. Open your pack with {pack} to craft.', done: g => g.s.seen.cord },
  { t: 'Make a stone axe', h: '2 driftwood, 2 stone, 1 cord.', done: g => g.owned('axe') },
  { t: 'Follow the sea out and collect mussels', h: 'Dark clumps on the ground the water leaves. Lowest at 13:00 each day. In your pack they are raw seafood.', c: g => [g.count('raw'), 3], done: g => g.has('raw', 3) || g.s.stats.cooked > 0 },
  { t: 'Build a campfire above tonight\'s high water', h: 'While placing, the outline tells you whether the spot floods.', done: g => g.s.structs.some(q => q.kind === 'fire') },
  { t: 'Cook your seafood', h: 'Stand by the fire and hold {use}.', done: g => g.s.stats.cooked > 0 },
  { t: 'Find fresh water', h: 'The Basin is inland, north-west of the beach. Your compass strip shows places you know.', done: g => g.s.visited.includes('basin') },
  { t: 'Build a lean-to to sleep in', h: 'High ground is safer. What lives in the sea comes ashore with it at night.', done: g => g.s.structs.some(q => q.kind === 'leanto' || q.kind === 'hut') || g.day > 2 },
  { t: 'Sleep until morning', h: 'Rest at your shelter once the light goes.', done: g => g.day > 1 && g.clock >= 5 || g.day > 2 },
  { t: 'See what stands on the hill above the beach', h: 'Up the ramp from Wreckage Cove.', done: g => g.s.visited.includes('slip') },
  { t: 'Search the ground the tide uncovers', h: 'Each day it goes out farther. You need 3 iron for a pry bar. Gannet Rock and the flats have some.', done: g => g.has('pry') },
  { t: 'See why one piece of the sea stayed behind', h: 'Out past the reef to the north-west. You can walk there around low water from day 4.', done: g => g.s.visited.includes('pen') && g.s.flags.pen || g.s.pen.st !== 'shut' || Object.keys(g.s.boat).length > 3 },
  { t: 'Rebuild the boat', h: 'Open the boat page to see what is missing.', done: g => g.boatReady },
  { t: 'Be aboard when the big tide lifts her', h: 'It comes on the night of day {king}, then every fourth night. She floats from about {float}.', done: g => g.s.phase === 'sail' },
];
export { HOUR, ITEMS, NODES, RECIPES, STRUCTS, BOAT, PAGES, SLIP, POND, SPAWN, PLACES, CLIMBS, PEN, WINCH, STACKS, BELLS, chanX, heightAt, slopeAt };
