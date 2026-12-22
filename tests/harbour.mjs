// Nobody may be trapped by the Held Harbour: float a swimmer all over it, let the tide go out, then walk home. Also from its floor once it is empty. node tests/harbour.mjs
import { Game, heightAt, PEN, SLIP } from '../src/sim/game.js'; import { penAt } from '../src/sim/terrain.js'; import { path } from './bot.mjs'; let bad = 0, n = 0; const still = { mx: 0, mz: 0, yaw: 0 };
const spots = []; for (let d = 1; d < 36; d += d > 20 && d < 31 ? .45 : 3) for (let i = 0; i < 24; i++) spots.push(penAt(i / 24 * 6.2832, d)); for (let x = -128; x < -121; x += .3) for (let z = -242; z < -234; z += .5) spots.push([x, z]);
for (const st of ['shut', 'free', 'open']) for (const [x, z] of spots) {
  const g = new Game({ seed: 4 }), p = g.s.p, T = 3 * 24; g.god = 1; g.s.pen = { st, lv: st === 'open' ? PEN.dry : PEN.lv, crabs: 1, left: 1 }; g.s.t = T + 6.6; g.penT = g.s.t; Object.assign(p, { x, z, y: st === 'open' ? g.groundAt(x, z) : g.sea - 1.2, vx: 0, vz: 0, vy: 0 }); const keep = () => { Object.assign(p, { health: 100, food: 90, water: 90, warmth: 90, breath: 100 }); g.crabs = []; };
  for (let k = 0; k < 40 * 30; k++) { g.s.t += .0022; g.step(1 / 30, still); g.drain(); keep(); } // the tide falls from under them
  g.s.t = T + 12; let P = path(g, p.x, p.z, SLIP.x - 20, SLIP.z - 60); let i = 0, last = 0, bd = 1e9; const lim = 30 * 60; n++;
  // walk: follow the path, or if the player is on ground the planner will not start from, try every direction for ten seconds
  const go = (tx, tz) => { const l = Math.hypot(tx - p.x, tz - p.z) || 1; g.step(1 / 30, { mx: (tx - p.x) / l, mz: (tz - p.z) / l, yaw: 0, sprint: 0 }); g.drain(); keep(); };
  const home = () => { g.s.t = T + 12; const R = path(g, p.x, p.z, SLIP.x - 20, SLIP.z - 60); if (!R) return false; for (const q of R.path || R) { for (let k = 0; k < 90 && Math.hypot(q[0] - p.x, q[1] - p.z) > .9; k++) go(q[0], q[1]); if (Math.hypot(p.x - PEN.x, p.z - PEN.z) > 50) return true; } return Math.hypot(p.x - PEN.x, p.z - PEN.z) > 50; };
  let ok = home(); const s = { x: p.x, y: p.y, z: p.z }; for (let a = 0; a < 16 && !ok; a++) { Object.assign(p, s); for (let k = 0; k < 300; k++) { const A = a / 16 * 6.2832; go(p.x + Math.cos(A), p.z + Math.sin(A)); } ok = home(); }
  if (!ok) { bad++; if (bad < 25) console.log('TRAPPED', st, 'from', x.toFixed(1), z.toFixed(1), 'at', s.x.toFixed(1), s.z.toFixed(1), s.y.toFixed(1)); }
}
console.log(bad ? bad + ' of ' + n + ' trapped' : `ALL PASSED, ${n} spots`); process.exitCode = bad ? 1 : 0;
