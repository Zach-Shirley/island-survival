// Draw only what can be seen. Things that come in crowds are packed down each frame to the ones in view (or near enough to throw a shadow into it).
import * as THREE from '../../vendor/three.module.js';
import { heightAt } from '../sim/terrain.js';
const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), SP = new THREE.Sphere(), BX = new THREE.Box3(); export const EYE_AT = new THREE.Vector3();
// Below this level nothing shows through the water, seen from above it.
export const murk = sea => EYE_AT.y > sea ? sea - 8 : -1e9;
export function hideDeep(list, deep) { for (const e of list) { if (e.isInstancedMesh || !e.geometry) continue; e.topY ??= (e.geometry.boundingBox || (e.geometry.computeBoundingBox(), e.geometry.boundingBox)).max.y * e.scale.y + e.position.y + .5; const v = e.topY > deep; if (e.wet && v) { e.visible = true; e.wet = 0; } else if (!v && e.visible) { e.visible = false; e.wet = 1; } } }
export function aim(cam) { cam.updateMatrixWorld(); FR.setFromProjectionMatrix(PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); EYE_AT.setFromMatrixPosition(cam.matrixWorld); }
// An instanced mesh that remembers every place and draws the visible ones. near: metres within which it is kept even when behind you, for its shadow.
export function crowd(geo, mat, n, near = 0, far = null, FROM = 34, TINY = .0014) {
  const e = new THREE.InstancedMesh(geo, mat, n), all = new Float32Array(n * 16), R = new Float32Array(n * 4), M = e.instanceMatrix.array; let last = '', dirty = true; geo.boundingSphere || geo.computeBoundingSphere(); const bs = geo.boundingSphere, c = new THREE.Vector3(), m = new THREE.Matrix4(); const lo = far && new THREE.InstancedMesh(far, mat, n), LM = lo ? lo.instanceMatrix.array : null; if (lo) { lo.frustumCulled = false; lo.count = 0; lo.receiveShadow = true; e.add(lo); e.lo = lo; } e.count = 0; e.frustumCulled = false; e.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  e.setMatrixAt = (i, q) => { q.toArray(all, i * 16); c.copy(bs.center).applyMatrix4(q); const a = q.elements; R.set([c.x, c.y, c.z, bs.radius * Math.hypot(a[0], a[1], a[2])], i * 4); dirty = true; };
  e.cull = (deep = -1e9) => { let k = 0, l = 0, sum = 0; const pick = e.pick ||= new Uint16Array(n); for (let i = 0; i < n; i++) { const r = R[i * 4 + 3]; if (!(r > 0)) continue; const x = R[i * 4], y = R[i * 4 + 1], z = R[i * 4 + 2], d = Math.hypot(x - EYE_AT.x, y - EYE_AT.y, z - EYE_AT.z); if (r < d * TINY || y + r < deep) continue; if (d > near + r) { SP.center.set(x, y, z); SP.radius = r * 1.15 + .4; if (!FR.intersectsSphere(SP)) continue; } const away = lo && d > FROM; if (away) pick[n - ++l] = i; else pick[k++] = i; sum = (sum * 31 + i * 2 + 1 + (away ? 1 : 0)) | 0; }
    const key = k + ':' + sum; e.count = k; e.visible = k + l > 0; if (lo) lo.count = l; if (key === last && !dirty) return; last = key; dirty = false; for (let j = 0; j < k; j++) { const a = pick[j] * 16; for (let q = 0; q < 16; q++) M[j * 16 + q] = all[a + q]; } e.instanceMatrix.needsUpdate = true; if (lo) { lo.castShadow = e.castShadow; for (let j = 0; j < l; j++) { const a = pick[n - 1 - j] * 16; for (let q = 0; q < 16; q++) LM[j * 16 + q] = all[a + q]; } lo.instanceMatrix.needsUpdate = true; } };
  return e;
}
// Whole buildings: swap to the plain version once they are well away.
// Up close, inside walls and hulls, the depth is laid down first so nothing hidden is ever coloured in.
const DEPTH = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
export function plain(e, far, from) { e.near = e.geometry; e.far = far; e.from = from; const d = e.pre = new THREE.Mesh(e.near, DEPTH); d.renderOrder = -5; d.visible = false; e.add(d); return e; }
export function step(list) { for (const e of list) if (e.far) { const d = Math.hypot((e.at ? e.at[0] : e.position.x) - EYE_AT.x, (e.at ? e.at[1] : e.position.z) - EYE_AT.z), g = d > e.from + (e.geometry === e.far ? -3 : 3) ? e.far : e.near; if (g !== e.geometry) e.geometry = g; e.pre.visible = d < 26; } }
// A carpet laid in square tiles that wrap round the camera with it. want(lowest, highest ground): is there anything to show on this tile?
export function tiles(geo, far, mat, pts, span, tall, want) {
  const g = new THREE.Group(), T = 8, w = span / T, M = new THREE.Matrix4(), by = Array.from({ length: T * T }, () => []); for (const p of pts) by[Math.min(T - 1, (p[0] / span + .5) * T | 0) * T + Math.min(T - 1, (p[1] / span + .5) * T | 0)].push(p);
  by.forEach((L, i) => { if (!L.length) return; const e = new THREE.InstancedMesh(geo, mat, L.length); L.forEach((p, j) => { M.makeTranslation(p[0], 0, p[1]); e.setMatrixAt(j, M); }); e.frustumCulled = false; e.receiveShadow = true; e.cx = ((i / T | 0) + .5) * w - span / 2; e.cz = (i % T + .5) * w - span / 2; g.add(e); });
  g.cull = (sea, deep = -1e9) => { for (const e of g.children) { const x = e.cx + Math.floor((EYE_AT.x - e.cx) / span + .5) * span, z = e.cz + Math.floor((EYE_AT.z - e.cz) / span + .5) * span; if (x !== e.x || z !== e.z) { e.x = x; e.z = z; e.lo = 1e9; e.hi = -1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const h = heightAt(x + i * w / 4, z + j * w / 4); if (h < e.lo) e.lo = h; if (h > e.hi) e.hi = h; } }
    const dx = Math.max(0, Math.abs(x - EYE_AT.x) - w / 2), dz = Math.max(0, Math.abs(z - EYE_AT.z) - w / 2); e.visible = dx * dx + dz * dz < (span * .49) ** 2 && e.hi + tall > deep && want(e.lo, e.hi, sea); if (e.visible) { e.geometry = dx * dx + dz * dz > 256 ? far : geo; BX.min.set(x - w / 2 - 1, e.lo - .8, z - w / 2 - 1); BX.max.set(x + w / 2 + 1, e.hi + tall, z + w / 2 + 1); e.visible = FR.intersectsBox(BX); } } };
  return g;
}
