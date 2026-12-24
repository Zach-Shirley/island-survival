// The ground, the sea, and the grass and weed that cover them.
import * as THREE from '../../vendor/three.module.js';
import { heights, N, CELL, HALF, PEN } from '../sim/terrain.js';
import { rng } from '../sim/util.js';
import { U, GLSL, mat } from './env.js'; import { tiles } from './cull.js';

// Under the harbour wall the ground is drawn low: the wall you see is laid stone (view/pen.js).
const penCut = (h, x, z) => { const X = x - PEN.x, Z = z - PEN.z, d = Math.hypot(X, Z); if (d < 23.6 || d > 30.6 || h < -6) return h; const a = Math.atan2(Z, X), on = (s, m) => a > s[0] - m && a < s[1] + m; return on(PEN.ramp, .14) && d > 28.4 || on(PEN.stair, .14) && d < 25.6 ? h : -7.6; };
export function makeGround() {
  const h = heights(), pos = new Float32Array(N * N * 3), nor = new Float32Array(N * N * 3), idx = new Uint32Array((N - 1) * (N - 1) * 6); let k = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i; pos[q * 3] = i * CELL - HALF; pos[q * 3 + 1] = penCut(h[q], i * CELL - HALF, j * CELL - HALF); pos[q * 3 + 2] = j * CELL - HALF; const a = h[j * N + Math.max(0, i - 1)], b = h[j * N + Math.min(N - 1, i + 1)], c = h[Math.max(0, j - 1) * N + i], d = h[Math.min(N - 1, j + 1) * N + i]; const x = a - b, z = c - d, l = Math.hypot(x, 4, z); nor[q * 3] = x / l; nor[q * 3 + 1] = 4 / l; nor[q * 3 + 2] = z / l; }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; idx[k++] = a; idx[k++] = a + N; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = a + N; idx[k++] = a + N + 1; }
  const grp = new THREE.Group(); // tiles, so the camera only draws what it faces
  const T = 5, per = (N - 1) / T; const P = new THREE.BufferAttribute(pos, 3), Q = new THREE.BufferAttribute(nor, 3); const m = groundMat();
  for (let tj = 0; tj < T; tj++) for (let ti = 0; ti < T; ti++) { const out = new Uint32Array(per * per * 6); let o = 0; for (let j = tj * per; j < (tj + 1) * per; j++) { const s = (j * (N - 1) + ti * per) * 6; out.set(idx.subarray(s, s + per * 6), o); o += per * 6; } const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', Q); g.setIndex(new THREE.BufferAttribute(out, 1)); const cx = (ti + .5) * per * CELL - HALF, cz = (tj + .5) * per * CELL - HALF; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 0, cz), per * CELL * .75 + 20); const e = new THREE.Mesh(g, m); e.receiveShadow = true; e.renderOrder = 1; grp.add(e); } // after the things standing on it, so hidden ground is never shaded
  return grp;
}
function groundMat() {
  return mat({ std: 1, color: '#fff' }, {
    key: 'ground', decl: 'float gVar, gWet, gGrass, gPud, ledge; vec3 gN;',
    color: `
    { vec3 p=vWP; float h=p.y; vec4 n1=nz(p.xz*.013), n2=nz(p.xz*.061), n3=nz(p.xz*.31); float cd=distance(p,cameraPosition), cl=1.-smoothstep(3.,14.,cd); vec4 n4=vec4(.5); if(cl>0.) n4=textureLod(uN,p.xz*1.7+n3.rg*.05,max(0.,log2(cd*1.3))); /* fine grit is only looked up near to */ vec3 wn=(vec4(vNormal,0.)*viewMatrix).xyz; float dx=-2.8*wn.x/max(.15,wn.y), dz=-2.8*wn.z/max(.15,wn.y); /* the slope, as the mesh carries it */ float sl=length(vec2(dx,dz))/2.8;
      float hh=h+(n2.r-.5)*1.6+(n1.r-.5)*1.4;
      vec3 sand=mix(vec3(.70,.55,.36),vec3(.80,.66,.46),n2.g)*(.9+.2*n3.b); vec3 mud=mix(vec3(.205,.150,.105),vec3(.33,.25,.17),n2.r)*(.75+.5*n3.g); vec3 silt=mix(vec3(.105,.125,.125),vec3(.225,.205,.175),n2.g)*(.75+.5*n3.g); vec3 weed=mix(vec3(.13,.17,.07),vec3(.22,.21,.08),n3.r); vec3 rust=vec3(.20,.055,.045);
      vec3 grass=mix(vec3(.17,.215,.06),vec3(.37,.34,.12),n1.g*.6+n2.r*.5)*(.8+.4*n3.g); vec3 dirt=mix(vec3(.27,.20,.13),vec3(.36,.28,.19),n3.r); vec3 rock=mix(vec3(.25,.225,.215),vec3(.46,.42,.39),n3.g*.6+n2.b*.5); float strat=clamp(.5+.22*sin(p.y*1.7+n2.r*5.)+.16*sin(p.y*4.3+n2.g*4.)+(n3.b-.5)*.3,0.,1.); gVar=n2.b; rock*=.72+.56*strat;
      vec3 c=mix(silt,mud,smoothstep(-10.5,-6.,hh)); c=mix(c,sand*.92,smoothstep(-3.4,-.6,hh)); float wd=smoothstep(.52,.68,n1.r*.55+n2.r*.5)*(1.-smoothstep(-2.6,-1.2,hh)); c=mix(c,weed,wd*.8); c=mix(c,rust*1.2,smoothstep(.70,.86,n2.a*.62+n3.g*.22+n1.g*.24)*(1.-smoothstep(-4.,-2.,hh))*.42);
      // low shelves of rock that the sand has not covered: cracked, dark, with weed along the edges
      float lg=n1.a*.46+n2.g*.40+n3.r*.16, sea_=1.-smoothstep(-2.4,-1.2,hh); ledge=smoothstep(.585,.625,lg)*sea_; float lip=smoothstep(.555,.59,lg)*(1.-smoothstep(.62,.68,lg))*sea_; vec3 shelf=mix(vec3(.115,.112,.105),vec3(.33,.30,.26),n3.g*.55+n4.b*.5)*(1.-.55*smoothstep(.90,.985,n3.a)); shelf=mix(shelf,vec3(.115,.125,.035)*(.6+.9*n4.g),smoothstep(.50,.62,n3.r*.6+n2.b*.4)*.75); c=mix(c,shelf,ledge); c=mix(c,vec3(.085,.075,.030)*(.6+.9*n4.b),lip*smoothstep(.35,.6,n3.b)*.85);
      // broken shell and grit, seen only near to
      float sh_=smoothstep(.70,.78,n4.g*.55+n4.a*.35+n3.b*.12)*(1.-ledge)*cl*(1.-smoothstep(1.5,3.,h)); c=mix(c,vec3(.58,.52,.43),sh_*.38); c*=mix(1.,.72+.56*n4.b,cl);
      gGrass=smoothstep(2.4,3.7,hh)*(1.-smoothstep(.75,1.05,sl))*(1.-smoothstep(25.,30.,hh)*.75); float path=smoothstep(.60,.72,n1.b*.3+n2.g*.75); c=mix(c,mix(grass,dirt,path*.75),gGrass);
      float rk=smoothstep(.62,.98,sl+(n3.g-.5)*.35); c=mix(c,rock,max(rk,smoothstep(26.,31.,hh)*.55)); float lime=smoothstep(.0,.6,.6-abs(h-12.4-(n2.r-.5)*.7)); c=mix(c,vec3(.72,.70,.64),lime*rk*.6);
      float tl=smoothstep(.22,.0,abs(h-uWetLine+.2+(n2.g-.5)*.5)); c=mix(c,vec3(.15,.12,.07),tl*.35*step(uWetLine,20.)*smoothstep(-20.,-1.,h));
      gWet=smoothstep(uWetLine+.05,uWetLine-.35,h+(n3.g-.5)*.3)*(1.-gGrass*.5)*(1.-rk*.35); float low_=1.-smoothstep(-2.6,-1.2,h); gWet=max(gWet,low_*.55); gPud=max(gWet*.9,low_)*smoothstep(.455,.415,n1.g*.42+n2.r*.45+n3.g*.14)*(1.-smoothstep(.06,.2,sl)); c*=mix(1.,.56,gWet); c=mix(c,c*.6,gPud);
      vec2 rp=p.xz+vec2(n1.r,n1.g)*26.; gPud*=1.-ledge*.85; float rr=(1.-gGrass)*(1.-rk)*(1.-gPud)*(1.-ledge)*(1.-smoothstep(28.,70.,cd)); float ph=dot(rp,vec2(.35,.94))*4.6+n2.r*7.; float rip=cos(ph)*.24*rr*(1.-smoothstep(4.,7.,h));
      float dn=1.-smoothstep(10.,55.,cd); vec2 bmp=(n3.rb-.5)*.62*(1.-gPud)*dn*mix(.5,1.5,max(rk,ledge)); bmp+=(n4.rb-.5)*cl*(1.-gPud)*.75; gN=normalize(vec3(-dx/2.8*1.-rip*.35-bmp.x,1.,-dz/2.8-rip*.94-bmp.y)); if(gPud>.4) gN=normalize(mix(gN,vec3((nz(p.xz*.2+uT*.02).gb-.5)*.03*(1.+uWind*3.),1.).xzy,.92));
      diffuseColor.rgb=c; }`,
    rough: 'roughnessFactor=mix(.97,.42,gWet); roughnessFactor=mix(roughnessFactor,.12,gPud);',
    norm: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);',
    end: `{ vec3 v=normalize(vWP-cameraPosition); vec3 r=reflect(v,gN); r.y=abs(r.y); float fr=pow(1.-max(dot(-v,gN),0.),4.); gl_FragColor.rgb+=skyCol(normalize(r))*(gWet*(.012+.15*fr)*(.6+.8*gVar)+gPud*(.09+.62*fr))*step(uSea,vWP.y); }`,
  });
}

// The harbour's own level: the sea's shader on a disc, at a height of its own.
export function makePenWater(P, R) { const g = new THREE.RingGeometry(0, R, 64, 14).rotateX(-1.5708), w = makeWater(), m = w.material; m.defines = { PEN: 1 }; m.vertexShader = 'varying vec3 vWP; varying float vB, vS;' + GLSL + 'void main(){ vS=0.; vec3 p=(modelMatrix*vec4(position,1.)).xyz; vB=hAt(p.xz); p.y=uPen.w+(sin(p.x*.5+uT*.8)+sin(p.z*.6-uT*.9))*.018; vWP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }'; w.geometry.dispose(); w.geometry = g; w.frustumCulled = true; return w; }
export function makeWater() {
  const R = 100, S = 96, pos = [0, 0, 0], idx = []; for (let i = 1; i <= R; i++) { const r = .8 * i + Math.pow(i / R, 4) * 900; for (let j = 0; j < S; j++) { const a = j / S * 6.28318; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
  const id = (i, j) => i === 0 ? 0 : 1 + (i - 1) * S + (j % S); for (let j = 0; j < S; j++) { idx.push(0, id(1, j + 1), id(1, j)); for (let i = 1; i < R; i++) idx.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uPts: { value: new THREE.Vector4(0, 0, 0, 0) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec3 vWP; varying float vB, vS;' + GLSL + `
    void main(){ vec3 p=(modelMatrix*vec4(position,1.)).xyz; float bed=max(abs(p.x),abs(p.z))<378.?hAt(p.xz):-18.; vB=bed; float d=clamp((uSea-bed)*.22,0.,1.); float w=(.10+.34*uWind)*d; p.y=uSea+w*(sin(p.x*.16+uT*.9)*.5+sin(p.z*.21-uT*1.1+p.x*.05)*.5+sin((p.x+p.z)*.41+uT*1.9)*.18)+uSwl.y*exp(-pow((p.z-uSwl.x)/(p.z<uSwl.x?4.5:9.),2.))*d*(1.-smoothstep(40.,90.,abs(p.x-uSwl.z))); 
      { // waves running up the sand: a breath when the sea is still or leaving, long white surges when it is coming in
        vS=0.; float e0=uSea-bed; if(e0>-.6&&e0<3.2){ float sl=length(vec2(hAt(p.xz+vec2(3.,0.))-hAt(p.xz-vec2(3.,0.)),hAt(p.xz+vec2(0.,3.))-hAt(p.xz-vec2(0.,3.))))/6.; float ph=e0*2.3+uT*mix(.62,.95,uRise)+nz(p.xz*.006).r*9.; float w_=pow(.5+.5*sin(ph),mix(2.,3.5,uRise)); vS=w_*smoothstep(3.2,.5,e0)*smoothstep(-.6,-.05,e0); p.y+=vS*(.045+.27*uRise)*mix(.25,1.,smoothstep(.008,.05,sl)); } }
      vWP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: 'varying vec3 vWP; varying float vB, vS;' + GLSL + `uniform vec4 uPts;
    void main(){ vec3 p=vWP; float bed=max(abs(p.x),abs(p.z))<378.?hAt(p.xz):-18.; float dep=p.y-bed; if(dep<-.02) discard;
#ifndef PEN
 if(uPen.w>uSea&&distance(p.xz,uPen.xy)<uPen.z) discard;
#endif
 vec3 v=normalize(p-cameraPosition); float ds=distance(p,cameraPosition);
      vec2 q=p.xz; vec2 n=(nz(q*.022+uT*.006).rg+nz(q*.051-uT*.010).gr+nz(q*.17+uT*.021).gb*.8+nz(q*.43-uT*.034).bg*.45*(1.-smoothstep(20.,80.,ds))-1.62)*(.32+.42*uWind); n*=mix(.35,1.,clamp(dep*.5,0.,1.)); n*=1.-.72*smoothstep(60.,420.,ds); vec3 N=normalize(vec3(n.x,1.,n.y));
      if(uUnder>.5){ float fr=smoothstep(.42,.72,abs(v.y)+n.x*.3); vec3 c=mix(uUnderCol*.9,skyCol(vec3(v.x*.5,abs(v.y),v.z*.5))*vec3(.6,.95,1.),fr); c+=uSunCol*pow(max(dot(normalize(v+vec3(n.x,0.,n.y)*.8),uSunDir),0.),30.)*.8; gl_FragColor=vec4(mix(c,uUnderCol,1.-exp(-ds*.045)),.96); return; }
      float fr=.025+.975*pow(1.-max(dot(-v,N),0.),5.); vec3 r=reflect(v,N); r.y=abs(r.y)+.01; vec3 sky=skyCol(normalize(r)); float lum=dot(uHor,vec3(.33))*.75+.05+.12*uDay;
      vec3 deep=mix(vec3(.010,.055,.085),vec3(.014,.085,.105),nz(q*.008).r)*(.3+lum*1.7), shal=vec3(.10,.42,.42)*lum*1.35; float dd=1.-exp(-dep*.30); vec3 c=mix(shal,deep,dd); 
#ifdef PEN
 float a=1.-exp(-dep*.13-.10);
#else
 float a=1.-exp(-dep*.62-.10);
#endif
 a=mix(a,1.,smoothstep(90.,300.,ds)*.6);
      c=mix(c,sky,fr); a=max(a,fr); vec3 hv=normalize(-v+uSunDir); float gl=pow(max(dot(N,hv),0.),380.)*3.4+pow(max(dot(N,hv),0.),60.)*.10; c+=uSunCol*gl*uDay; vec3 hm=normalize(-v+uMoonDir); c+=uMoonCol*(pow(max(dot(N,hm),0.),170.)*1.5+pow(max(dot(N,hm),0.),26.)*.06)*(1.-uDay)*(1.-uCloud*.6);
      float fn=nz(q*.12+uT*.012).g*.6+nz(q*.37-uT*.02).b*.4; float sw=sin(dep*5.5-uT*1.25+nz(q*.03).r*7.)*.5+.5; float foam=smoothstep(.55,.0,dep)*smoothstep(.44,.66,fn+.18)+smoothstep(1.7,.25,dep)*pow(sw,6.)*smoothstep(.48,.66,fn)*.7; /* surf needs a slope: level pans stay clear */ if(dep<1.8){ float sl=length(vec2(hAt(q+vec2(2.,0.))-bed,hAt(q+vec2(0.,2.))-bed))*.5; foam*=mix(.10,1.,smoothstep(.025,.09,sl)); } foam+=smoothstep(.66,.80,nz(q*.018+uT*.005).r*.55+nz(q*.07-uT*.011).g*.5)*uWind*.75*smoothstep(1.,4.,dep); foam+=smoothstep(.35,.95,vS)*smoothstep(.36,.60,fn+.10*uRise)*(.25+.75*uRise); foam=clamp(foam,0.,1.);
#ifdef PEN
 foam*=.12;
#endif
 vec3 fc=(uHor*.55+uSunCol*.32+.05); { float cr=uSwl.y*exp(-pow((q.y-uSwl.x+1.)/1.6,2.))*(1.-smoothstep(30.,70.,abs(q.x-uSwl.z)))*smoothstep(.30,.62,fn); foam=clamp(foam+cr*.8,0.,1.); } c=mix(c,fc,foam*.85); { float pd=distance(q,uPl.xz); float st=smoothstep(3.4,.6,pd)*step(uPl.y-uSea,2.2)*(.35+.65*sin(pd*7.-uT*6.)*sin(pd*7.-uT*6.)); float sp=smoothstep(.70,.80,nz(q*.55+uT*.03).r*.6+nz(q*1.3-uT*.05).g*.4)*smoothstep(3.,.3,dep); c+=vec3(.03,.42,.50)*uBio*(foam*.85+st*smoothstep(.40,.75,fn)*.45+sp*.5)*exp(-ds*.012); } a=max(a*smoothstep(-.02,.10,dep),foam*.85); a*=smoothstep(0.,.05,vWP.y-bed-(1.-fn)*.07);
      if(uRain>.05){ vec2 rc=fract(q*1.1+floor(uT*3.)*.37)-.5; float rr=length(rc)-fract(uT*3.)*.4; c+=fc*smoothstep(.05,.0,abs(rr))*.35*uRain*(1.-fract(uT*3.))*(1.-smoothstep(8.,30.,ds)); }
      float f=1.-exp(-pow(ds*uFog,1.35)); vec3 fd=v; fd.y=.015; c=mix(c,skyCol(normalize(fd)),f); gl_FragColor=vec4(c,mix(a,1.,f)); }` });
  const w = new THREE.Mesh(g, m); w.frustumCulled = false; w.renderOrder = 5; return w;
}

function tuft(blades, w, h, seg, seed, lean = .35) { const r = rng(seed), P = [], N2 = [], T = [], I = []; for (let b = 0; b < blades; b++) { const a = r() * 6.283, ox = (r() - .5) * .5, oz = (r() - .5) * .5, hh = h * (.6 + r() * .6), ln = lean * (.4 + r()), ca = Math.cos(a), sa = Math.sin(a), base = P.length / 3; for (let i = 0; i <= seg; i++) { const t = i / seg, ww = w * (1 - t * t * .92), y = hh * t * (1 - .15 * t), fx = ln * t * t; for (const s of [-1, 1]) { P.push(ox + ca * fx - sa * ww * s, y, oz + sa * fx + ca * ww * s); N2.push(ca * .25, .9, sa * .25); T.push(s * .5 + .5, t); } if (i < seg) { const q = base + i * 2; I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N2, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g; }
// A carpet of instances that wraps around the camera; the vertex shader sets each on the ground or hides it.
function carpet(geo, n, span, hooks, params, tall, want) {
  const m = mat({ side: THREE.DoubleSide, ...params }, { norm: params ? '' : 'normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);', ...hooks, vert: `
    vec2 cell_=vec2(instanceMatrix[3][0],instanceMatrix[3][2]); vec2 wpos=cell_+floor((uPl.xz-cell_)/${span.toFixed(1)}+.5)*${span.toFixed(1)}; float gh=hAt(wpos); vec4 r1=nz(wpos*.013), r2=nz(wpos*.061); float rd=fract(sin(dot(cell_,vec2(12.98,78.2)))*4375.5); float dist=distance(wpos,uPl.xz); vec2 e_=vec2(1.2,0.); float sl_=length(vec2(hAt(wpos+e_.xy)-hAt(wpos-e_.xy),hAt(wpos+e_.yx)-hAt(wpos-e_.yx)))/2.4; float keep=0.; ${hooks.keep}
    keep*=1.-smoothstep(${(span * .36).toFixed(1)},${(span * .49).toFixed(1)},dist+rd*4.); float ca_=cos(rd*40.), sa_=sin(rd*40.); transformed.xz=mat2(ca_,sa_,-sa_,ca_)*transformed.xz; transformed*=keep*(.7+rd*.6); ${hooks.move || ''} transformed+=vec3(wpos.x-cell_.x,gh-.03,wpos.y-cell_.y); vK=vec3(uv.y,rd,r1.g*.6+r2.r*.5);`, vdecl: 'varying vec3 vK;', decl: 'varying vec3 vK;' });
  const r = rng(n), P = []; for (let i = 0; i < n; i++) { const x = (r() - .5) * span; P.push([x, (r() - .5) * span]); } return tiles(...(geo.length ? geo : [geo, geo]), m, P, span, tall, want);
}
export function makeGrass(q) {
  const wind = `float sw_=(sin(uT*1.7+wpos.x*.35+wpos.y*.2)+sin(uT*2.9+wpos.y*.6)*.4)*(.10+.30*uWind)*uv.y*uv.y; transformed.x+=sw_*.8+uv.y*uv.y*.16; transformed.z+=sw_*.4; vec2 aw=wpos-uPl.xz; float nr=1.-smoothstep(.3,1.1,length(aw)); transformed.xz+=normalize(aw+.001)*nr*uv.y*.35; transformed.y*=1.-nr*.5;`;
  const grass = carpet([tuft(8, .026, .5, 3, 5), tuft(8, .026, .5, 2, 5)], q > 1 ? 15000 : q ? 8000 : 3000, 76, { key: 'grass', keep: 'float hh_=gh+(r2.r-.5)*1.6+(r1.r-.5)*1.4; keep=smoothstep(2.7,3.8,hh_)*(1.-smoothstep(.62,.85,sl_))*(1.-smoothstep(25.,28.,gh)); float pt_=smoothstep(.60,.70,r1.b*.3+r2.g*.75); keep*=(1.-pt_*.9)*(.55+.75*r1.r); keep*=step(uSea-.2,gh)*step(4.6,distance(wpos,vec2(14.,52.)));', move: wind, color: 'diffuseColor.rgb=mix(mix(vec3(.12,.14,.04),vec3(.20,.20,.07),vK.z),mix(vec3(.30,.34,.09),vec3(.60,.47,.17),vK.z*.8+vK.y*.25),vK.x);' }, undefined, 1.2, (lo, hi, sea) => hi > 1.1 && lo < 28 && hi > sea - .3);
  const weed = carpet([tuft(9, .022, .55, 4, 9, .7), tuft(9, .022, .55, 2, 9, .7)], q > 1 ? 7000 : q ? 4000 : 1500, 84, { key: 'weed', keep: 'float wd_=smoothstep(.50,.66,r1.r*.55+r2.r*.5); keep=wd_*(1.-smoothstep(-2.4,-1.2,gh))*(1.-smoothstep(.7,1.,sl_));', move: 'float wt_=smoothstep(0.,.8,seaAt(wpos)-gh); transformed.y*=mix(.16,1.25,wt_); transformed.xz*=mix(1.6,.8,wt_); transformed.x+=sin(uT*1.1+wpos.y*.5+uv.y*2.)*.22*uv.y*wt_;', color: 'diffuseColor.rgb=mix(vec3(.03,.035,.015),mix(vec3(.13,.13,.035),vec3(.20,.05,.04),step(.7,vK.y)),vK.x);' }, undefined, 1.4, lo => lo < -1.1);
  const peb = new THREE.IcosahedronGeometry(.16, 0); { const p = peb.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * .55); peb.computeVertexNormals(); }
  const stones = carpet(peb, q ? 2600 : 900, 70, { key: 'peb', keep: 'keep=step(.52,r2.a)*(1.-smoothstep(-1.6,-.6,gh))*(.25+rd*.9)*.55;', color: 'diffuseColor.rgb=mix(vec3(.30,.26,.22),vec3(.50,.42,.33),fract(vK.y*7.))*mix(1.,.6,step(vWP.y,uWetLine));' }, {}, .4, lo => lo < -.5);
  return [grass, weed, stones];
}
