// Tide and weather: both are pure functions of the clock, so forecasts are always true.
import { rng, lerp, smooth, clamp } from './util.js';
// Two calendars. Games begun before the Held Harbour was added keep the first one, so nothing they were told stops being true.
const PLANS = {
  1: { king: 7, linger: 1, low: [0, -3.4, -5, -6.6, -8.4, -10.4, -12.4, -14.8], high: [1.0, 1.2, 1.7, 2.4, 3.2, 4.2, 5.6, 12.6] },
  2: { king: 10, linger: 1.4, low: [0, -3.4, -5, -6.6, -7.8, -8.6, -9.5, -10.5, -11.6, -12.8, -14.8], high: [1.0, 1.2, 1.7, 2.3, 2.8, 3.3, 3.8, 4.3, 5, 6, 12.6] },
}; let P = PLANS[2];
export const usePlan = v => { P = PLANS[v] || PLANS[1]; };
const LOW2 = [-10, -8, -11, -14.8], HIGH2 = [3.2, 2.6, 4.4, 12.6];   // the four days after each big tide
export const kingFirst = () => P.king;
export const isKing = d => d === P.king || (d > P.king && (d - P.king) % 4 === 0);
export const nextKing = d => { while (!isKing(d)) d++; return d; };
export const lowOf = d => (d <= P.king ? P.low[Math.max(1, d)] : LOW2[(d - P.king - 1) % 4]);
export const highOf = d => (d <= P.king ? P.high[Math.max(0, d)] : HIGH2[(d - P.king - 1) % 4]);   // the night that follows day d, 01:00
export const growth = d => d <= P.king ? Math.max(0, d - 1) / (P.king - 1) : ((d - P.king - 1) % 4 + 1) / 4; // 0 to 1, how near the next big tide is
export const dayOf = t => Math.floor(t / 24) + 1;
export const clockOf = t => ((t % 24) + 24) % 24;
export function moonTide(t) {
  const u = (t - 1) / 24, d = Math.floor(u) + 1, f = (u - Math.floor(u)) * 2; // d: day whose 01:00 high we are past
  const a = highOf(d - 1), b = lowOf(d), c = highOf(d), k = v => .5 - .5 * Math.cos(Math.PI * v);
  return f < 1 ? lerp(a, b, k(1 - (1 - f) ** P.linger)) : lerp(b, c, k((f - 1) ** P.linger)); // linger above 1: out sooner, slack for longer at low water, home faster
}
// A rung tide bell holds the sea still for n hours. The held water then comes back fast, and a metre higher that night.
export function heldTide(holds, t) {
  let v = moonTide(t); for (const h of holds) { const q = t - h.t; if (q < 0 || q > 30) continue; const end = dayOf(h.t) * 24 + 7, m = Math.min(v, h.lv), surge = smooth(h.t + h.n, h.t + h.n + 5, t) * (1 - smooth(end - 4, end, t)); v = q < h.n ? m : lerp(m, v + surge, smooth(h.n, h.n + 3, q)); }
  return v;
}
const TYPES = ['clear', 'rain', 'fog', 'heat', 'storm'];
const cache = new Map();
export function weatherPlan(seed, d) { // spans of weather that start on day d, hours from that day's midnight
  const key = P.king + ':' + seed + ':' + d; if (cache.has(key)) return cache.get(key);
  const r = rng(seed * 7919 + d * 104729); r(); r(); let out;
  if (d === 1) out = [];
  else if (d === 2) out = [{ type: 'rain', a: 15, b: 21 }];
  else if (d === 3) out = r() < .5 ? [{ type: 'fog', a: 7, b: 12 }] : [{ type: 'heat', a: 9, b: 17 }];
  else if (d === 4) out = [{ type: 'storm', a: 16.5, b: 24.5 }];
  else if (isKing(d)) out = [];
  else { const q = r(); out = q < .3 ? [] : q < .5 ? [{ type: 'rain', a: 8 + r() * 8, b: 0 }] : q < .68 ? [{ type: 'fog', a: 6 + r() * 3, b: 0 }] : q < .83 ? [{ type: 'heat', a: 9, b: 17 }] : [{ type: 'storm', a: 14 + r() * 4, b: 0 }];
    for (const s of out) if (!s.b) s.b = s.a + 4 + r() * 5; }
  cache.set(key, out); return out;
}
export function weatherAt(seed, t) {
  const d = dayOf(t); let best = { type: 'clear', k: 0 };
  for (const q of [d - 1, d]) if (q > 0) for (const s of weatherPlan(seed, q)) { const a = (q - 1) * 24 + s.a, b = (q - 1) * 24 + s.b, k = smooth(a, a + .9, t) * (1 - smooth(b - .9, b, t)); if (k > best.k) best = { type: s.type, k }; }
  return best;
}
export const seaAt = (seed, t) => { const w = weatherAt(seed, t); return moonTide(t) + (w.type === 'storm' ? 1.1 * w.k : 0); };
// Highest sea in the next n hours (used to tell the player whether a spot stays dry)
export function peakSea(seed, t, n = 24) { let m = -99; for (let q = 0; q <= n; q += .5) m = Math.max(m, seaAt(seed, t + q)); return m; }
export function daylight(t) { const h = clockOf(t); return clamp(smooth(5, 7, h) * (1 - smooth(18.8, 20.6, h))); }
export const isNight = t => { const h = clockOf(t); return h >= 20 || h < 5.5; };
export { TYPES };
