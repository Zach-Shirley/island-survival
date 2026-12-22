import { png } from './png.mjs'; import { heightAt, slopeAt, HALF, PLACES, CLIMBS } from '../src/sim/terrain.js';
const W = 760; png('shots/map.png', W, W, (i, j) => { const x = i - HALF, z = j - HALF, h = heightAt(x, z), s = slopeAt(x, z);
  let c = h > 20 ? [190, 185, 180] : h > 3 ? [90 + h * 3, 130 + h * 2, 70] : h > 0 ? [225, 205, 150] : [Math.max(20, 150 + h * 9), Math.max(40, 180 + h * 8), Math.max(90, 200 + h * 5)];
  if (Math.abs(((h % 2) + 2) % 2) < 0.12) c = c.map(v => v * 0.75); if (s > 1.1) c = [200, 60, 50];
  if (PLACES.some(p => Math.hypot(p.x - x, p.z - z) < 2.5)) c = [255, 0, 255]; if (CLIMBS.some(c => [c.foot, c.head].some(q => Math.hypot(q[0] - x, q[1] - z) < 1.8))) c = [255, 255, 0]; return c; });
for (const p of PLACES) console.log(p.id, heightAt(p.x, p.z).toFixed(1)); for (const c of CLIMBS) console.log(c.id, heightAt(...c.foot).toFixed(1), heightAt(...c.head).toFixed(1));
