// Light, sky, fog and shared shader code. Every material is made through mat() so they all share one atmosphere.
import * as THREE from '../../vendor/three.module.js';
import { clamp, lerp, smooth, fbm, noise } from '../sim/util.js';
import { heights, N, SIZE } from '../sim/terrain.js';
import { clockOf, daylight, isKing, dayOf, growth } from '../sim/tide.js';

const C = h => new THREE.Color(h), V = (x, y, z) => new THREE.Vector3(x, y, z);
export const U = {
  uT: { value: 0 }, uSea: { value: 0 }, uWetLine: { value: 0 }, uSunDir: { value: V(0, 1, 0) }, uMoonDir: { value: V(0, 1, 0) }, uSunCol: { value: C('#fff') }, uHor: { value: C('#fff') }, uZen: { value: C('#fff') }, uGlow: { value: C('#000') }, uMoonCol: { value: C('#fff') },
  uFog: { value: .003 }, uUnder: { value: 0 }, uUnderCol: { value: C('#0b3a42') }, uDay: { value: 1 }, uCloud: { value: .3 }, uMoonR: { value: .05 }, uRain: { value: 0 }, uWind: { value: .3 }, uPl: { value: V(0, 0, 0) }, uH: { value: null }, uN: { value: null }, uFlash: { value: 0 }, uBio: { value: 0 }, uRise: { value: 0 }, uSwl: { value: V(0, 0, 0) }, uPen: { value: new THREE.Vector4(0, 0, 0, -99) },
};
export const GLSL = `
uniform float uRise,uT,uSea,uWetLine,uFog,uUnder,uDay,uCloud,uMoonR,uRain,uWind,uFlash,uBio; uniform vec3 uSwl,uSunDir,uMoonDir,uSunCol,uHor,uZen,uGlow,uMoonCol,uUnderCol,uPl; uniform sampler2D uH,uN; uniform vec4 uPen;
float seaAt(vec2 p){ return distance(p,uPen.xy)<uPen.z?max(uSea,uPen.w):uSea; }
vec3 skyCol(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uHor,uZen,1.-exp(-y*3.4)); float s=max(dot(d,uSunDir),0.); c+=uGlow*(pow(s,5.)*.4*exp(-y*3.)+pow(s,48.)*.55); float m=max(dot(d,uMoonDir),0.); c+=uMoonCol*pow(m,24.)*.16; return c+uFlash*vec3(.5,.55,.7); }
float hAt(vec2 p){ return texture2D(uH,(p+${(SIZE / 2).toFixed(1)}+1.)/${(N * 2).toFixed(1)}).r; }
vec4 nz(vec2 p){ return texture2D(uN,p); }
float caus(vec2 p){ float a=nz(p*.055+uT*.011).g, b=nz(p*.06-uT*.013+.4).g; return pow(1.-abs(a-b)*3.2,5.); }`;
const FRAG_END = `
{ float dep=seaAt(vWP.xz)-vWP.y; if(dep>0.){ float l=clamp(dep*.11,0.,1.); vec3 g=gl_FragColor.rgb; g*=mix(vec3(1.),vec3(.22,.55,.62),l); g+=g*max(0.,caus(vWP.xz+vWP.y*.4))*1.1*uDay*(1.-l)*smoothstep(0.,.5,dep); gl_FragColor.rgb=g; }
 vec3 vd=vWP-cameraPosition; float ds=length(vd); vec3 fd=vd/max(ds,.001); if(uUnder>.5){ float f=1.-exp(-ds*.05); gl_FragColor.rgb=mix(gl_FragColor.rgb*vec3(.55,.9,.95),uUnderCol*(1.+.5*fd.y),f);} else { float f=1.-exp(-pow(ds*uFog,1.35)); fd.y=max(fd.y,.015); gl_FragColor.rgb=mix(gl_FragColor.rgb,skyCol(normalize(fd)),f);} }`;
// hooks: vert (after begin_vertex, may move 'transformed'), color (after color_fragment), rough (after roughnessmap_fragment), norm (after normal_fragment_maps), end
export function mat(params = {}, hooks = {}) {
  const { std, ...p } = params, m = std ? new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, ...p }) : new THREE.MeshLambertMaterial(p);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, hooks.uniforms || {});
    const ex = hooks.decl || ''; if (!hooks.norm && p.side === THREE.DoubleSide && p.vertexColors) hooks.norm = 'if(!gl_FrontFacing) normal=-normal;';
    sh.vertexShader = 'varying vec3 vWP;\n' + GLSL + (hooks.vdecl || '') + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (hooks.vert || '')).replace('#include <project_vertex>', `#include <project_vertex>\n vec4 wp_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n wp_=instanceMatrix*wp_;\n#endif\n vWP=(modelMatrix*wp_).xyz;`);
    if (hooks.normal) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + hooks.normal);
    let f = 'varying vec3 vWP;\n' + GLSL + ex + '\n' + sh.fragmentShader; const add = (k, c) => { if (c) f = f.replace(`#include <${k}>`, `#include <${k}>\n${c}`); };
    add('color_fragment', hooks.color); add('roughnessmap_fragment', hooks.rough); add('normal_fragment_maps', hooks.norm); add('emissivemap_fragment', hooks.emit);
    f = f.replace('#include <dithering_fragment>', (hooks.end || '') + FRAG_END + '\n#include <dithering_fragment>'); sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (hooks.key || '') + JSON.stringify([hooks.vert, hooks.color, hooks.end, hooks.norm, hooks.rough, hooks.emit, hooks.normal]).length + (hooks.vert || '').slice(0, 60);
  return m;
}

export function makeTextures() {
  const h = heights(), hf = new Uint16Array(N * N); for (let i = 0; i < h.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(h[i]);
  const t = new THREE.DataTexture(hf, N, N, THREE.RedFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.uH.value = t;
  const S = 256, d = new Uint8Array(S * S * 4); // tiling noise: r coarse, g medium, b fine, a cellular-ish
  const tile = (x, y, f, o, s) => { let v = 0, a = .5; for (let i = 0; i < o; i++) { const q = f * 2 ** i, u = x / S * q, w = y / S * q; const n = (i1, j1) => noise(i1, j1, s + i); const fx = x / S, fy = y / S; v += a * ((n(u, w) * (1 - fx) + n(u - q, w) * fx) * (1 - fy) + (n(u, w - q) * (1 - fx) + n(u - q, w - q) * fx) * fy); a *= .5; } return v; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = (y * S + x) * 4; d[k] = clamp(.5 + tile(x, y, 4, 4, 3) * .9) * 255; d[k + 1] = clamp(.5 + tile(x, y, 9, 3, 23) * .95) * 255; d[k + 2] = clamp(.5 + tile(x, y, 36, 2, 43) * 1.1) * 255; d[k + 3] = clamp(1 - Math.abs(tile(x, y, 7, 3, 63)) * 2.4) * 255; }
  const n = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.magFilter = THREE.LinearFilter; n.minFilter = THREE.LinearMipmapLinearFilter; n.generateMipmaps = true; n.anisotropy = 2; n.needsUpdate = true; U.uN.value = n;
}

const PAL = { // zenith, horizon, sun glow, light colour, light strength, ambient sky, ambient ground, ambient strength
  night: ['#0a1430', '#1d3150', '#0a1a30', '#8fb0e8', .75, '#3a5688', '#1c2433', 1.15],
  king: ['#1a0710', '#5a1a1c', '#40100c', '#ff8a6a', .95, '#7a3440', '#2a1418', 1.2],
  dawn: ['#3b5078', '#eda27a', '#ff8a50', '#ffb488', 2.3, '#8d98b8', '#6a5548', 1.2],
  day: ['#2f7cba', '#c5dfe2', '#ffe9b8', '#ffe9c4', 4.1, '#9cc4e6', '#7a6248', 1.12],
  dusk: ['#3c2650', '#e2603a', '#ff5a26', '#ff8a55', 2.8, '#93708c', '#5c3f3a', 1.15],
}; for (const k in PAL) PAL[k] = PAL[k].map(v => typeof v === 'string' ? C(v) : v);
const cur = PAL.day.map(v => v.isColor ? v.clone() : v), tmp = C('#000'), GREY = C('#7f8b92'), STORM = C('#3d454d'), HEAT = C('#f3d9a0');
const mixP = (out, a, b, t) => { for (let i = 0; i < 8; i++) if (a[i].isColor) out[i].copy(a[i]).lerp(b[i], t); else out[i] = lerp(a[i], b[i], t); };

export class Env {
  constructor(scene) {
    makeTextures(); this.scene = scene; this.sun = new THREE.DirectionalLight('#fff', 2); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(2048, 2048); s.camera.near = 1; s.camera.far = 320; const R = 58; Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R }); s.bias = -.0006; s.normalBias = .09; scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1); scene.add(this.hemi); this.pts = [0, 1, 2].map(() => { const p = new THREE.PointLight('#ff9a4a', 0, 26, 1.6); scene.add(p); return p; });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: 'varying vec3 vD;' + GLSL + `
      float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){ vec3 d=normalize(vD); vec3 c=skyCol(d); if(uUnder>.5){ gl_FragColor=vec4(uUnderCol*(1.+.6*d.y),1.); return; }
        float night=1.-uDay; vec2 cp=d.xz/(d.y+.13);
        vec2 sp=d.xz/(1.+d.y)*90.; vec2 ip=floor(sp); float st=h21(ip); vec2 o=vec2(h21(ip+3.),h21(ip+7.))*.6+.2; float tw=.7+.3*sin(uT*2.+st*90.); c+=vec3(.8,.88,1.)*step(.955,st)*smoothstep(.09,.0,length(fract(sp)-o))*night*smoothstep(.02,.3,d.y)*tw*(1.-uCloud)*1.3;
        float md=acos(clamp(dot(d,uMoonDir),-1.,1.)); float disc=smoothstep(uMoonR,uMoonR*.965,md); if(disc>0.){ vec3 t=normalize(cross(uMoonDir,vec3(0.,1.,0.))), b=cross(t,uMoonDir); vec2 q=vec2(dot(d,t),dot(d,b))/uMoonR; float cr=nz(q*.16+.3).r*.65+nz(q*.4+.1).g*.35; float lim=sqrt(max(0.,1.-dot(q,q))); c=mix(c,uMoonCol*(.42+cr*1.15)*(.62+.38*lim)*1.25,disc*smoothstep(-.03,.05,d.y)*(night*.9+.1)*(1.-.9*smoothstep(.5,1.,uCloud))); }
        float sd=dot(d,uSunDir); c+=uSunCol*smoothstep(.99955,.9998,sd)*3.*uDay*(1.-uCloud*.7);
        if(d.y>0.){ float n=nz(cp*.045+uT*.0011).r*.62+nz(cp*.13+uT*.002).g*.28+nz(cp*.5).b*.1; float cv=smoothstep(.70-uCloud*.42,.93-uCloud*.36,n); float lit=clamp(n-nz(cp*.045+uT*.0011+uSunDir.xz*.02).r*.7,0.,1.); vec3 cc=mix(uHor,vec3(1.)*dot(uHor,vec3(.34)),.3)*(.82+lit*.8)+uGlow*pow(max(sd,0.),8.)*.6; c=mix(c,cc,cv*smoothstep(0.,.22,d.y)*.88); }
        gl_FragColor=vec4(c,1.); }` })); sky.frustumCulled = false; sky.renderOrder = 2; /* last of the solid things: only where nothing covers it */ this.sky = sky; scene.add(sky); this.wetTop = 0;
  }
  update(g, cam, dt) {
    const s = g.s, t = s.t, h = clockOf(t), w = g.weather, sea = g.sea, d = dayOf(t - 8), king = isKing(d) ? smooth(17, 20, (t - 8) % 24 + 8) * (1 - smooth(28, 30, (t - 8) % 24 + 8)) : 0;
    const N2 = king > .5 ? PAL.king : PAL.night; let a = N2, b = N2, k = 0;
    if (h < 5) { a = b = N2; } else if (h < 6.6) { a = N2; b = PAL.dawn; k = smooth(4.8, 6.6, h); } else if (h < 9) { a = PAL.dawn; b = PAL.day; k = smooth(6.6, 9, h); } else if (h < 16.8) { a = b = PAL.day; } else if (h < 19) { a = PAL.day; b = PAL.dusk; k = smooth(16.4, 19, h); } else { a = PAL.dusk; b = N2; k = smooth(19.1, 20.9, h); }
    mixP(cur, a, b, k); const day = daylight(t), wk = w.k; let fog = .00235, cloud = .28, dim = 1, wind = .3;
    if (w.type === 'rain') { cloud = lerp(cloud, .95, wk); fog = lerp(fog, .006, wk); dim = lerp(1, .45, wk); wind = lerp(.3, .6, wk); } if (w.type === 'storm') { cloud = lerp(cloud, 1, wk); fog = lerp(fog, .0085, wk); dim = lerp(1, .28, wk); wind = lerp(.3, 1.3, wk); } if (w.type === 'fog') { fog = lerp(fog, .021, wk); dim = lerp(1, .55, wk); cloud = lerp(cloud, .7, wk); } if (w.type === 'heat') { cloud = lerp(cloud, .05, wk); fog = lerp(fog, .0032, wk); }
    const g2 = tmp.copy(w.type === 'storm' ? STORM : w.type === 'heat' ? HEAT : GREY).multiplyScalar(w.type === 'heat' ? 1 : lerp(.16, 1, day)); const gm = w.type === 'clear' ? 0 : w.type === 'heat' ? .3 * wk * day : .78 * wk;
    U.uHor.value.copy(cur[1]).lerp(g2, gm); U.uZen.value.copy(cur[0]).lerp(g2, gm * .85); U.uGlow.value.copy(cur[2]).multiplyScalar(lerp(1, .12, w.type === 'clear' || w.type === 'heat' ? 0 : wk));
    const sa = (h - 6) / 13.6 * Math.PI; U.uSunDir.value.set(Math.cos(sa) * .92, Math.sin(sa) * .86 + .02, .42 - .1 * Math.sin(sa)).normalize(); const nh = ((h + 5.2) % 24) / 11.4, ma = nh * Math.PI; U.uMoonDir.value.set(.3 - Math.cos(ma) * -.45, Math.max(-.2, Math.sin(ma) * .5 + .02), .85).normalize();
    const nightLight = h < 5.9 || h > 19.7; this.sun.color.copy(cur[3]); const edge = Math.min(Math.abs(h - 5.9), Math.abs(h - 19.7)); this.sun.intensity = cur[4] * dim * smooth(0, .5, edge); const L = nightLight ? U.uMoonDir.value : U.uSunDir.value; U.uSunCol.value.copy(cur[3]).multiplyScalar(this.sun.intensity * .33);
    const px = Math.round(cam.position.x / 3) * 3, pz = Math.round(cam.position.z / 3) * 3; this.sun.target.position.set(px, s.p.y, pz); this.sun.position.set(px + L.x * 150, s.p.y + Math.max(.22, L.y) * 150, pz + L.z * 150);
    this.hemi.color.copy(cur[5]); this.hemi.groundColor.copy(cur[6]); this.hemi.intensity = cur[7] * lerp(1, .72, 1 - dim) + (this.flash || 0) * 3;
    fog += .0042 * smooth(4.4, 5.8, h) * (1 - smooth(7.2, 9.4, h)) * (w.type === 'clear' ? 1 : .3); /* dawn mist */ U.uBio.value = (1 - day) * (.45 + .09 * 6 * growth(d)) * (w.type === 'storm' ? .5 : 1); U.uFog.value = fog; U.uCloud.value = cloud; U.uDay.value = day; U.uWind.value = wind; U.uRain.value = (w.type === 'rain' ? .6 : w.type === 'storm' ? 1 : 0) * wk; U.uSea.value = sea; U.uT.value += dt * (1); this.flash = Math.max(0, (this.flash || 0) - dt * 3); U.uFlash.value = this.flash * (.6 + .4 * Math.sin(this.flash * 60));
    U.uMoonCol.value.set(king > .3 ? '#ff5a3c' : '#e9e4d4'); U.uMoonR.value = king > .3 ? .15 : .035 + .007 * 6 * growth(d);
    this.wetTop = Math.max(sea + .25, this.wetTop - dt * .045 * (g.sit ? 24 : 1)); if (this.wetTop > sea + 5) this.wetTop = sea + 5; U.uWetLine.value = Math.max(this.wetTop, U.uRain.value > .2 ? 60 * Math.min(1, U.uRain.value * 1.5) : -99); U.uUnder.value = cam.position.y < (g.waterAt ? g.waterAt(cam.position.x, cam.position.z) : sea) ? 1 : 0; U.uUnderCol.value.set('#0e5058').multiplyScalar(lerp(.12, 1, day) * dim); U.uPl.value.copy(cam.position); this.king = king; this.wind = wind;
  }
  static far = 900;
}
