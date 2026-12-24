// What things are made of. One shader gives every shape its material: grain, stone, rust, bone, coral, rope, and the marks the sea leaves on all of them.
import { mat } from './env.js';
// Kind of material, carried by each vertex (tp.w). tp.xyz is a place on the piece itself, longest way first, so grain runs along a plank however it lies.
export const K = { plain: 0, wood: 1, stone: 2, metal: 3, bone: 4, coral: 5, cloth: 6, rope: 7, skin: 8, brain: 9, live: 10 };
const COLOR = `{
  vec3 c=diffuseColor.rgb, q=vTp.xyz; float k=KIND, ds=distance(vWP,cameraPosition), nr=1.-smoothstep(7.,30.,ds), hg=vWP.y-hAt(vWP.xz); sH=0.; sG=smoothstep(-.1,.4,hg);
  vec4 a=nz(q.xy*.23+q.z*.19), b=nz(q.xz*.87+q.y*.71); float ac=q.y+q.z*.8; /* two more looks at the noise, placed to suit the material */
  vec2 u1=k==1.?vec2(q.x*.05,ac*1.5):k==4.?vec2(q.x*.09,(q.y+q.z)*1.2):k==6.?q.xy*2.1:k==9.?q.xy*.30+q.z*.21:q.xy*.13+q.z*.23, u2=k==9.?q.xz*.55:vec2(q.x*.08+.31,ac*.55); vec4 g1=nz(u1), g2=nz(u2);
  if(k==1.){ float gr=mix(.5,g1.b,.35+.65*nr), cr=smoothstep(.41,.30,g2.g)*(.4+.6*nr); c*=.74+.86*gr; float gy=dot(c,vec3(.34,.42,.24)); c=mix(c,vec3(1.16,1.08,.98)*gy*1.25,smoothstep(.42,.72,g2.r)*.5); c*=1.-.6*cr; sH=gr*.8-cr*1.2; }
  else if(k==2.){ float s=a.r*.55+b.g*.45, cr=smoothstep(.965,.995,g1.a)*nr*.7; c*=(.72+1.05*s)*(.84+.32*b.b); c=mix(c,c*vec3(1.12,1.0,.84),smoothstep(.45,.7,a.g)*.7); c=mix(c,c*vec3(.80,.90,.96),smoothstep(.55,.75,b.r)*.6); c*=1.-.45*cr; sH=b.g*1.1+b.b*.55-cr; }
  else if(k==3.){ float s=a.g*.5+b.g*.5; vec3 ru=c.g>c.r*.95?mix(vec3(.05,.13,.11),vec3(.20,.40,.32),b.b):mix(vec3(.085,.028,.016),vec3(.34,.125,.045),b.b); c=mix(c*(.7+.5*b.b),ru,smoothstep(.40,.60,s)*.8); sH=b.g*.9+b.b*.5; }
  else if(k==4.){ float st=g1.b, pt=smoothstep(.60,.76,b.b)*nr; c*=.70+.55*st; c*=1.-.5*pt; c=mix(c,c*vec3(.78,.80,.58),smoothstep(.40,.65,a.r)*.7); sH=st*.4-pt; }
  else if(k==5.){ vec2 u=vec2(q.x+q.z*.37,q.y+q.z*.61)*17.; u.y+=.5*mod(floor(u.x),2.); float p=smoothstep(.46,.18,length(fract(u)-.5)); p=mix(.5,p,nr); c*=(.86+.24*p)*(.65+.7*a.g); sH=p*.5; }
  else if(k==6.){ float w=g1.b; c*=(.66+.45*a.r)*(.84+.32*w); c=mix(c,c*vec3(.52,.50,.40),smoothstep(.52,.72,a.g)*.75); sH=w*.35; }
  else if(k==7.){ float t=abs(fract(q.x*10.+q.y*3.)-.5)*2.; c*=mix(.85,.45+.75*t,nr); sH=t*.7; }
  else if(k==8.){ c*=.62+.5*b.g+.3*a.r; c=mix(c,c*c*1.8,smoothstep(.55,.7,b.b)*.4); sH=b.g*.5+b.b*.25; }
  else if(k==9.){ float m=abs(fract(g1.r*6.+g2.g*2.5)-.5)*2.; m=mix(.5,smoothstep(.12,.75,m),nr); c*=(.60+.46*m)*(.7+.6*a.g); sH=m*.8; }
  else if(k==10.) c*=.80+.4*b.g; else c*=.86+.28*b.g;
  if(SEA&&(k>.5&&k<4.5||k==7.)){ // the sea's mark: weed in the damp low places, barnacles in patches, silt where it stands
    float sm=smoothstep(1.4,-1.8,vWP.y), low=smoothstep(2.6,.1,hg); vec4 w=nz(vWP.xz*.15+vWP.y*.11); float wd=smoothstep(.60-.20*low,.74-.20*low,w.r*.62+b.g*.38+max(0.,vUp)*.10)*sm; vec3 wc=mix(vec3(.060,.080,.022),vec3(.205,.195,.060),b.b); wc=mix(wc,vec3(.15,.045,.030),smoothstep(.55,.68,w.g)*.6); c=mix(c,wc,wd*.84); sH+=wd*b.b*1.2;
    if(nr>.02){ // barnacles crowd together: a patch is thick in the middle and thins to a few strays
      float pc=smoothstep(.60,.80,w.g*.62+b.r*.40+.10*low)*sm; if(pc>.01){ vec2 u0=vec2(q.x+q.z*.7,q.y-q.z*.6)+(b.gb-.5)*.09; { vec2 u=u0*14., i_=floor(u); vec2 h2=fract(sin(vec2(dot(i_,vec2(127.1,311.7)),dot(i_,vec2(269.5,183.3))))*43758.5); float on=step(h2.x*.9+.12,pc), R=.14+.31*h2.y, d=length((fract(u)-.5-(h2-.5)*.42)*vec2(1.,.8+.5*h2.x)), bn=smoothstep(R,R-.10,d)*on; c=mix(c,mix(vec3(.40,.38,.33),vec3(.60,.57,.50),h2.x)*(.45+.6*smoothstep(.02,.12,d)),bn*nr*.80); sH+=bn*(1.-smoothstep(R*.5,0.,d)*.7)*1.3*nr; } } } }
  if(SEA){ c*=mix(.40,1.,smoothstep(-.05,.5,hg)); c=mix(c,vec3(.13,.105,.075),smoothstep(.16,.0,hg)*step(-.4,hg)*smoothstep(1.,-1.5,vWP.y)*.55); }
  c*=1.55; wt_=smoothstep(uWetLine+.1,uWetLine-.3,vWP.y); c*=mix(1.,.70,wt_); if(uWetLine<8.){ float band=smoothstep(.5,.0,abs(vWP.y-uWetLine)); c*=1.-.12*band; }
  diffuseColor.rgb=c; }`;
const NORM = `if(!gl_FrontFacing) normal=-normal; { float n_=1.-smoothstep(6.,34.,length(vViewPosition)); if(n_>.01){ vec3 X=dFdx(-vViewPosition), Y=dFdy(-vViewPosition), r1=cross(Y,normal), r2=cross(normal,X); float dt=dot(X,r1); n_*=smoothstep(.08,.45,abs(dot(normal,normalize(vViewPosition)))); vec2 hd=clamp(vec2(dFdx(sH),dFdy(sH)),-.6,.6)*.018*n_*n_; normal=normalize(abs(dt)*normal-sign(dt)*(hd.x*r1+hd.y*r2)); } sN=normal; }`;
// Wet things shine: a little sky at the edges and the sun where it catches.
const END = `gl_FragColor.rgb+=diffuseColor.rgb*(uHor*.16+.02)*uDay;if(wt_>.02&&uUnder<.5){ vec3 v=normalize(vWP-cameraPosition), N=normalize((vec4(sN,0.)*viewMatrix).xyz), r=reflect(v,N); r.y=abs(r.y); float fr=pow(1.-max(dot(-v,N),0.),4.); gl_FragColor.rgb+=(mix(uHor,uZen,min(1.,r.y*2.))*(.035+.30*fr)+uSunCol*pow(max(dot(r,uSunDir),0.),18.)*max(dot(N,uSunDir),0.)*.20*uDay)*wt_*sG; }`;
// only: a batch made of a single material says so, and its shader leaves all the others out.
export function surface(params = {}, hooks = {}) {
  return mat({ vertexColors: true, ...params }, { key: 'surf' + (params.side || 0) + (hooks.clean ? 'c' : '') + (hooks.only || ''), vdecl: 'attribute vec4 tp; varying vec4 vTp; varying float vUp;' + (hooks.vdecl || ''), decl: `const bool SEA=${!hooks.clean};\n#define KIND ${hooks.only ? hooks.only.toFixed(1) : 'floor(vTp.w+.5)'}\n` + 'varying vec4 vTp; varying float vUp; float sH=0., wt_=0., sG=1.; vec3 sN;',
    vert: (hooks.vert || '') + `vTp=tp; vUp=normal.y;
#ifdef USE_INSTANCING
 vTp.xyz+=instanceMatrix[3].zxy*.37;
#endif
`, color: COLOR + (hooks.color || ''), norm: NORM, end: END, emit: hooks.emit });
}
