'use strict';

const canvas = document.querySelector('#island');
const islandPage = canvas.closest('main');
const cover = document.querySelector('#cover');
const progress = document.querySelector('#progress');
const percentage = document.querySelector('#percentage');
const enter = document.querySelector('#enter');
const loadingRow = progress.closest('.loading');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const started = performance.now();

function loading(value) {
  progress.value = value;
  percentage.textContent = value + '%';
}

const coastlineGLSL = `
float coast(float a) {
  return 1.0 + .075*sin(3.0*a+.5) + .043*cos(5.0*a-.4)
    + .025*sin(8.0*a+.9) + .018*cos(11.0*a);
}
`;

function coast(a) {
  return 1 + .075 * Math.sin(3*a+.5) + .043 * Math.cos(5*a-.4)
    + .025 * Math.sin(8*a+.9) + .018 * Math.cos(11*a);
}

const waveGLSL = `
float seaHeight(vec2 q, float t) {
  return .031*sin(dot(q,vec2(.86,1.44))-t*1.38)
    + .017*sin(dot(q,vec2(-1.42,2.30))-t*1.85)
    + .009*sin(dot(q,vec2(2.12,3.14))-t*2.04);
}
`;

const vertexSource = `
attribute vec3 position;
attribute vec3 normal;
attribute vec3 tint;
attribute vec2 uv;
uniform vec3 camera;
uniform vec3 up;
uniform vec3 forward;
uniform vec2 frame;
uniform vec3 right;
uniform float perspective;
uniform float reefTime;
uniform float time;
uniform highp int surface;
uniform vec4 swimmer;
uniform float pitch;
${waveGLSL}
varying vec3 p;
varying vec3 n;
varying vec3 c;
varying vec2 st;
void main() {
  p=surface==8?position*.536:position;
  n=normal;
  if(surface==9) p.y+=sin(reefTime*4.3+p.x)*pow(abs(p.z),1.5)*.18;
  if(surface==11) p.xz*=1.0+.065*sin(reefTime*3.5);
  if(surface==12) p.z+=sin(reefTime*13.0+p.x*8.0)*max(0.0,-p.x)*.23;
  if (surface==0) p.y=seaHeight(p.xz,time);
  if (surface>=3) {
    float cp=cos(pitch), sp=sin(pitch);
    vec2 heading=vec2(cos(swimmer.w),sin(swimmer.w));
    vec2 side=vec2(-heading.y,heading.x);
    vec2 tilted=mat2(cp,sp,-sp,cp)*p.xy;
    p=vec3(swimmer.x+(heading*tilted.x+side*p.z).x,
      swimmer.y+tilted.y,swimmer.z+(heading*tilted.x+side*p.z).y);
    tilted=mat2(cp,sp,-sp,cp)*n.xy;
    vec2 facing=heading*tilted.x+side*n.z;
    n=vec3(facing.x,tilted.y,facing.y);
  }
  c=tint;
  st=uv;
  vec3 delta=p-camera;
  float depth=dot(delta,forward);
  vec2 projected=vec2(dot(delta,right),dot(delta,up))/frame;
  gl_Position=perspective>.5
    ? vec4(projected,depth*1.0014-.14,depth)
    : vec4(projected,depth/100.0,1.0);
}
`;

const lingnanPose = [-1.19, .96, -4.10, 0];
const lingnanGround = lingnanPose[1]-.015;
const libraryPose = [-6.48, .60, 1.15, -Math.PI/4];
const libraryCos = Math.cos(libraryPose[3]);
const librarySin = Math.sin(libraryPose[3]);

const terrainHills = [
  [2,-3.8,2.3,1.65], [-3.9,-2.6,2.6,.94], [4.6,.65,2.4,.79], [-2,2.5,3,.26]
];

const lampSites=[
  [-5.83,4.97,-.32],[-4.16,5.11,Math.PI-.32],
  [-6.23,2.82,-Math.PI/4],[-4.92,1.51,Math.PI*3/4],
  [-2.91,-3.08,0],[.53,-3.08,Math.PI],
  [2.71,4.59,-Math.PI/2],[3.71,.13,Math.PI]
];
let selectedLighting=0;

const fragmentSource = `
precision highp float;
uniform float time;
uniform highp int surface;
uniform vec3 forward;
uniform vec4 splashA;
uniform vec4 splashB;
uniform vec4 harbor;
uniform vec4 yachtWake;
uniform vec4 sharkWake;
uniform vec3 camera;
uniform float perspective;
uniform vec4 cinematicShark;
uniform sampler2D modelTexture;
uniform bool texturedModel;
uniform float libraryVisible;
uniform int lightingMode;
uniform vec3 streetLights[${lampSites.length}];
uniform float lingnanVisible;
uniform vec4 pointerRipples[10];
varying vec3 p;
varying vec3 n;
varying vec3 c;
varying vec2 st;
${coastlineGLSL}
${waveGLSL}
float hash(vec2 q) {
  vec3 v=fract(vec3(q.xyx)*.1031);
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 q) {
  vec2 i=floor(q), f=fract(q);
  f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
    mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);
}
const vec3 sunlight=vec3(-.615,.563,-.552);
const vec3 sunTint=vec3(1.10,1.065,.97);

float hillHeight(vec2 q, vec2 center, float radius, float height) {
  vec2 d=q-center;
  return height*exp(-dot(d,d)/(radius*radius));
}
vec2 libraryCoordinates(vec2 delta) {
  const float c=${libraryCos.toFixed(6)};
  const float s=${librarySin.toFixed(6)};
  return vec2(dot(delta,vec2(c,s)),dot(delta,vec2(-s,c)));
}
float groundBlend(vec2 local, vec2 footprint, float width) {
  float t=clamp(length(max(abs(local)-footprint,0.0))/width,0.0,1.0);
  return t*t*t*(t*(t*6.0-15.0)+10.0);
}
float sandAndGrassHeight(vec2 q) {
  vec2 scaled=q/vec2(9.6,7.0);
  float r=length(scaled)/coast(atan(scaled.y,scaled.x));
  float edge=1.0-smoothstep(.845,1.005,r);
  float naturalHeight=-.028+edge*(.46
    ${terrainHills.map(([x,z,r,h])=>'+hillHeight(q,vec2('+x.toFixed(2)+','+z.toFixed(2)+'),'+r.toFixed(2)+','+h.toFixed(2)+')').join(' ')});
  vec2 fromLibrary=libraryCoordinates(q-vec2(${libraryPose[0]},${libraryPose[2]}))-vec2(0,.29);
  float libraryBlend=groundBlend(fromLibrary,vec2(1.15,1.31),1.65);
  float libraryGround=mix(.585,naturalHeight,libraryBlend);
  vec2 fromLingnan=q-vec2(${lingnanPose[0]},${lingnanPose[2]});
  float lingnanBlend=groundBlend(fromLingnan,vec2(1.90,.79),2.35);
  float graded=mix(${lingnanGround.toFixed(3)},libraryGround,lingnanBlend);
  return mix(graded,naturalHeight,smoothstep(.88,.985,r));
}
float hillShade(vec3 point) {
  float blocked=0.0;
  for(int i=1;i<=5;i++) {
    float stepSize=float(i)*.72;
    vec3 ray=point+sunlight*stepSize;
    float difference=sandAndGrassHeight(ray.xz)-ray.y;
    blocked=max(blocked,smoothstep(-.09,.18,difference));
  }
  return 1.0-blocked*.60;
}
float wake(vec2 q, vec4 trail) {
  vec2 bow=vec2(cos(trail.z),sin(trail.z));
  vec2 relative=q-trail.xy;
  float back=-dot(relative,bow);
  float cross=abs(dot(relative,vec2(-bow.y,bow.x)));
  float streak=exp(-abs(cross-(.13+.21*back))*15.0);
  return streak*smoothstep(.30,.74,back)*(1.0-smoothstep(.9,2.5,back))*trail.w;
}
float causticField(vec2 p) {
  vec2 motion=vec2(time*.29,-time*.21);
  vec2 q=p*6.1+motion;
  float warp=noise(q*.38)*5.0;
  float first=abs(sin(q.x+warp+sin(q.y*.8)));
  float second=abs(sin(q.y-warp+sin(q.x*.92)));
  return pow(1.0-min(first,second),11.0)*(.45+.55*noise(q*.65));
}
void main() {
  vec2 q=p.xz;
  vec3 col;
  float alpha=1.0;
  // In the overhead view, draw water color without blocking submerged geometry.
  // Clip the underwater portions of terrain and surface props at the moving waterline.
  if(perspective<.5 && surface>0 && (surface<9 || surface==14) && !(surface==3 && lightingMode==2) && p.y<seaHeight(q,time)) discard;
  float grain=noise(q*13.0)-.5;
  if (surface==0) {
    vec2 ellipse=q/vec2(9.6,7.0);
    float a=atan(ellipse.y,ellipse.x);
    float distance=(length(ellipse)/coast(a)-1.0)*8.0;
    float phase=distance*5.8-time*1.65+sin(a*9.0)*.6;
    float breakers=exp(-max(0.0,distance)*.94);
    float ripple=noise(q*vec2(2.5,4.2)+vec2(time*.12,-time*.12));
    float level=seaHeight(q,time);
    vec2 slope=vec2(seaHeight(q+vec2(.055,0),time)-level,
      seaHeight(q+vec2(0,.055),time)-level)/.055;
    slope+=vec2(cos(phase),sin(phase))*breakers*.043;
    slope+=.022*vec2(sin(dot(q,vec2(4.6,7.1))-time*2.1),
      cos(dot(q,vec2(-3.7,9.4))+time*1.7));
    float shelfWidth=3.9+.83*sin(a*2.0+.4)+.64*cos(a*4.0);
    float depth=smoothstep(-.17,shelfWidth,distance);
    float pointerLight=0.0;
    for(int i=0;i<10;i++) {
      vec4 ripplePoint=pointerRipples[i];
      vec2 d=q-ripplePoint.xy;
      float ring=length(d)-ripplePoint.z*3.1;
      float decay=max(0.0,1.0-ripplePoint.z/1.45)*ripplePoint.w;
      float waveRing=exp(-abs(ring)*10.0)*decay;
      slope+=d/max(length(d),.10)*sin(ring*29.0)*waveRing*.068;
      pointerLight+=waveRing*(.6+.4*cos(ring*27.0));
    }
    vec3 normal=normalize(vec3(-slope.x,1.0,-slope.y));
    vec3 view=perspective>.5?normalize(camera-p):-forward;
    float fresnel=.04+.42*pow(1.0-max(dot(view,normal),0.0),3.0);
    vec2 seabed=q+slope*(.65+1.25*depth);
    float ridges=sin(seabed.y*11.0+seabed.x*3.0+noise(seabed*.82)*5.5);
    float specks=causticField(seabed);
    float bottomShade=noise(seabed*1.14);
    vec3 sand=mix(vec3(.876,.755,.648),vec3(.982,.901,.784),bottomShade);
    sand+=ridges*.024+grain*.018+specks*.19*(1.0-depth*.45);
    vec3 bay=mix(vec3(.43,.82,.86),vec3(.58,.90,.91),noise(q*.24));
    vec3 ocean=mix(vec3(.145,.49,.70),vec3(.255,.64,.80),noise(q*.21));
    vec3 water=mix(bay,ocean,smoothstep(.10,.98,depth));
    col=mix(sand,water,.26+.74*depth);
    col=mix(col,vec3(.87,.96,1.0),fresnel*.72);
    col=mix(col,vec3(1.0,.982,.971),clamp(pointerLight*.57,0.0,.78));
    vec3 reflected=reflect(-view,normal);
    float shine=pow(max(dot(reflected,normalize(vec3(-.07,.82,-.57))),0.0),115.0);
    col=mix(col,vec3(1.,.987,.99),shine*.26);
    if (perspective<.5) {
      float offset=(q.x+.45*q.y+5.3)/5.2;
      float sunPath=exp(-offset*offset);
      float facets=sin(dot(q,vec2(5.8,4.2))-time*2.8+3.5*ripple);
      float glitter=pow(.5+.5*facets,14.0)*(.32+.68*ripple);
      col=mix(col,vec3(1.0,.985,.935),sunPath*(.10+glitter*.36));
    }
    float rolling=pow(.5+.5*cos(phase),13.0)*breakers;
    float foamDist=distance+.24-.13*sin(time*.95+a*12.0)-.15*(ripple-.5);
    float foam=exp(-abs(foamDist)*15.0)*(.43+.57*ripple);
    col=mix(col,vec3(1.0,.99,.98),foam*.84+rolling*.25);
    float ringA=exp(-abs(length(q-splashA.xy)-splashA.z)*13.0)*splashA.w;
    float ringB=exp(-abs(length(q-splashB.xy)-splashB.z)*13.0)*splashB.w;
    col=mix(col,vec3(1.0,.99,.98),clamp((ringA+ringB)*(.6+.4*ripple),0.0,1.0));
    float gap=length(q-harbor.xy);
    float border=abs(gap-harbor.w);
    float outline=1.0-smoothstep(.072,.18,border);
    float core=1.0-smoothstep(.015,.075,border);
    float pulse=.83+.17*sin(time*3.1);
    float glow=exp(-3.4*border)*.30*pulse;
    float inside=(1.0-smoothstep(.25,harbor.w,gap))*.17;
    col=mix(col,vec3(1.0,.88,.47),(glow+inside)*harbor.z);
    col=mix(col,vec3(.73,.48,.21),outline*.79*harbor.z);
    col=mix(col,vec3(1.0,.96,.68),core*.99*harbor.z);
    col=mix(col,vec3(1.0,.985,.99),clamp(wake(q,yachtWake)*.84+wake(q,sharkWake)*.69,0.0,1.0));
    if (perspective>.5) {
      vec2 relative=q-cinematicShark.xy;
      float silhouette=exp(-dot(relative*vec2(.83,3.8),relative*vec2(.83,3.8)));
      col=mix(col,vec3(.38,.36,.46),silhouette*.48*cinematicShark.w);
      float fog=smoothstep(13.0,53.0,length(q-camera.xz));
      col=mix(col,vec3(.69,.842,.932),fog);
      float sunTrail=exp(-abs(q.y-camera.z+.24*(q.x-camera.x))*1.15);
      float glints=pow(.5+.5*sin(q.x*9.0+q.y*3.0+time*2.5+5.0*ripple),8.0);
      float ripples=pow(.5+.5*sin(q.x*6.3-q.y*1.8-time*2.3+3.5*ripple),7.0);
      col=mix(col,vec3(1.0,.967,.933),(glints*sunTrail*.54+ripples*.17)*(1.0-fog));
    }
    // Contact shadow beneath the two dock runs in shallow water.
    vec2 dockAxis=vec2(-.69,.724);
    vec2 relative=q-vec2(-5.8,6.0)-vec2(.17,.26);
    float along=dot(relative,dockAxis), across=dot(relative,vec2(-.724,-.69));
    float mainShadow=(1.0-smoothstep(.42,.84,abs(across)))
      *smoothstep(-.5,0.0,along)*(1.0-smoothstep(3.8,4.4,along));
    float endShadow=(1.0-smoothstep(.35,.75,abs(along-3.8)))
      *smoothstep(-.45,0.0,across)*(1.0-smoothstep(2.15,2.65,across));
    col=mix(col,vec3(.60,.41,.44),max(mainShadow,endShadow)*.17);
  } else {
    vec3 normal=normalize(n);
    vec3 light=perspective>.5?normalize(vec3(.43,.76,-.48)):
      lightingMode==1?normalize(vec3(-.84,.29,-.41)):
      lightingMode==2?normalize(vec3(.33,.69,-.64)):sunlight;
    float diffuse=max(dot(normal,light),0.0);
    if (surface==1) {
      float grass=1.0-smoothstep(.862,.913,st.x+(noise(q*4.0)-.5)*.019);
      vec2 brush=q*vec2(.82,1.25);
      float patch=noise(brush*.44)*.73+noise(brush*1.46)*.27;
      vec3 meadow=mix(vec3(.32,.53,.25),vec3(.59,.73,.35),patch);
      float fine=noise(q*vec2(7.0,3.25))-.5;
      meadow+=fine*.026+grain*.009;
      vec3 beach=mix(vec3(.85,.68,.50),vec3(.98,.85,.65),(1.0-smoothstep(.89,1.035,st.x)));
      vec2 libraryShadow=abs(libraryCoordinates(q-vec2(${(libraryPose[0]+.60).toFixed(3)},${(libraryPose[2]+.51).toFixed(3)})));
      float buildingShade=1.0-.22*libraryVisible*(1.0-groundBlend(libraryShadow,vec2(.96,.87),.64));
      vec2 lingnanShadow=abs(q-vec2(${lingnanPose[0]+.62},${lingnanPose[2]+.46}));
      float lingnanShade=1.0-.23*lingnanVisible*(1.0-groundBlend(lingnanShadow,vec2(1.60,.53),.72));
      float direct=diffuse*hillShade(p)*buildingShade*lingnanShade;
      vec3 ambient=vec3(.73,.78,.82);
      col=mix(beach+grain*.014,meadow,grass)*(ambient+sunTint*(direct*.52));
      col+=vec3(.020,.018,.001)*direct*grass;
    } else if (surface>=9 && surface<=13) {
      vec2 ellipse=q/vec2(9.6,7.0);
      if (length(ellipse)/coast(atan(ellipse.y,ellipse.x))<1.015) discard;
      vec3 waterTint=vec3(.28,.66,.80);
      float glint=causticField(q)*.29;
      float offshore=length(ellipse)/coast(atan(ellipse.y,ellipse.x));
      float clarity=(surface==11?.77:surface==13?.91:.98)*(1.0-.24*smoothstep(1.23,1.90,offshore));
      col=mix(c*(.79+diffuse*.33)+glint,waterTint,.22);
      alpha=clarity;
    } else if (surface>=3) {
      float gloss=pow(max(dot(reflect(forward,normalize(n)), normalize(vec3(-.34,.8,.35))),0.0),24.0);
      vec3 base=(texturedModel || (surface==14 && c.r<0.0))?texture2D(modelTexture,st).rgb:c;
      col=base*(vec3(.68,.72,.76)+sunTint*(diffuse*.49))+gloss*.20;
      if(surface==3 && lightingMode==2) col=mix(col,vec3(.24,.50,.66),.56);
    } else {
      float wood=noise(st*vec2(5.0,62.0))+noise(st*vec2(12.0,125.0))*.4;
      col=c*(vec3(.70,.74,.78)+sunTint*(diffuse*.49))+(.69-wood)*.095;
    }
  }
  if(lightingMode==1) {
    float westernLight=exp(-abs(q.x+.53*q.y+6.5)*.17);
    col=col*vec3(1.075,.90,.78)+vec3(.16,.060,.026)*westernLight;
    if(surface==0) {
      float shimmer=pow(.5+.5*sin(q.y*9.4+q.x*3.1+time*2.5+noise(q*2.0)*4.0),12.0);
      col=mix(col,vec3(1.0,.69,.39),westernLight*shimmer*.52);
    }
  } else if(lightingMode==2) {
    col=col*vec3(.31,.41,.57)+vec3(.021,.046,.091);
    if(surface==0) {
      float moonPath=exp(-abs(q.x-.30*q.y-6.0)*.34);
      float sparkle=pow(.5+.5*sin(q.y*12.1+q.x*.83-time*2.1+noise(q)*5.0),16.0);
      col+=vec3(.24,.38,.53)*moonPath*sparkle*.35;
      float harborEdge=abs(length(q-harbor.xy)-harbor.w);
      col+=vec3(.76,.51,.18)*exp(-harborEdge*19.0)*harbor.z;
    }
  }
  if(lightingMode>0) {
    float lamps=0.0;
    for(int i=0;i<${lampSites.length};i++) {
      vec3 delta=streetLights[i]-p;
      float footprint=dot(delta.xz,delta.xz);
      lamps+=exp(-footprint*2.15)*exp(-abs(delta.y-.72)*1.45);
    }
    col+=min(lamps,1.15)*vec3(.47,.26,.073)*(lightingMode==2?.87:.43);
    if((surface==15 || surface==17) && c.r>1.0) col=vec3(1.0,.84,.49);
  } else if((surface==15 || surface==17) && c.r>1.0) col=vec3(.81,.76,.57);
  gl_FragColor=vec4(col,alpha);
}
`;

function hill(x, z, cx, cz, radius, height) {
  return height * Math.exp(-((x-cx)**2+(z-cz)**2)/(radius*radius));
}

function groundBlend(x,z,halfWidth,halfDepth,width) {
  const outside=Math.hypot(Math.max(0,Math.abs(x)-halfWidth),Math.max(0,Math.abs(z)-halfDepth));
  const t=Math.min(1,outside/width);
  return t*t*t*(t*(t*6-15)+10);
}

function heightAt(x, z, r) {
  const elevation=terrainHills.reduce((base,parameters)=>base+hill(x,z,...parameters),.46);
  const edge = Math.max(0, Math.min(1, (1.005-r)/.16));
  const naturalHeight=-.028+elevation*edge*edge*(3-2*edge)-Math.max(0,r-1)*1.4;
  const dx=x-libraryPose[0], dz=z-libraryPose[2];
  const localX=dx*libraryCos+dz*librarySin;
  const localZ=-dx*librarySin+dz*libraryCos;
  const libraryBlend=groundBlend(localX,localZ-.29,1.15,1.31,1.65);
  const libraryGround=.585+(naturalHeight-.585)*libraryBlend;
  const lingnanBlend=groundBlend(x-lingnanPose[0],z-lingnanPose[2],1.90,.79,2.35);
  const graded=lingnanGround+(libraryGround-lingnanGround)*lingnanBlend;
  const coastFade=Math.max(0,Math.min(1,(r-.88)/.105));
  return graded+(naturalHeight-graded)*coastFade*coastFade*(3-2*coastFade);
}

function vertex(target, p, n, color, uv) {
  target.push(...p, ...n, ...color, ...uv);
}

function terrain() {
  const points = [];
  const vertices = [];
  const rings = 64;
  const sections = 160;
  for (let ring=0; ring<=rings; ring++) {
    points[ring] = [];
    for (let section=0; section<=sections; section++) {
      const r = ring/rings*1.05;
      const a = section/sections*2*Math.PI;
      const x = Math.cos(a)*9.6*coast(a)*r;
      const z = Math.sin(a)*7*coast(a)*r;
      function y(dx, dz) {
        const ex = (x+dx)/9.6;
        const ez = (z+dz)/7;
        return heightAt(x+dx,z+dz,Math.hypot(ex,ez)/coast(Math.atan2(ez,ex)));
      }
      points[ring][section] = [[x,y(0,0),z], [y(-.02,0)-y(.02,0),.04,y(0,-.02)-y(0,.02)], [0,0,0], [r,0]];
    }
  }
  for (let i=0; i<rings; i++) {
    for (let j=0; j<sections; j++) {
      const a = points[i][j], b = points[i+1][j], c = points[i+1][j+1], d = points[i][j+1];
      for (const point of [a,c,b,a,d,c]) vertex(vertices,...point);
    }
  }
  return vertices;
}

function dock() {
  const vertices = [];
  const along = [-.69,.724], across = [-.724,-.69];
  function point(a,b,y) {
    return [-5.8+a*along[0]+b*across[0],y,6+a*along[1]+b*across[1]];
  }
  function box(a,b,y,length,width,height,color) {
    const corners = [
      point(a,b,y), point(a+length,b,y), point(a+length,b+width,y), point(a,b+width,y),
      point(a,b,y+height), point(a+length,b,y+height), point(a+length,b+width,y+height), point(a,b+width,y+height)
    ];
    const faces = [
      [[4,5,6,7],[0,1,0]], [[0,1,5,4],[-across[0],0,-across[1]]],
      [[1,2,6,5],[along[0],0,along[1]]], [[2,3,7,6],[across[0],0,across[1]]],
      [[3,0,4,7],[-along[0],0,-along[1]]]
    ];
    for (const [ids,n] of faces) {
      for (const i of [0,1,2,0,2,3]) {
        const p = corners[ids[i]];
        vertex(vertices,p,n,color,[p[0]*.7+p[1],p[2]+p[0]]);
      }
    }
  }
  const beam = [.67,.43,.24];
  box(-1.04,-.43,.26,5.30,.86,.16,beam);
  box(3.41,.42,.26,.85,2.12,.16,beam);
  for (let i=0;i<30;i++) {
    const variation = Math.sin(i*9.17)*.027;
    box(-1.06+i*.178,-.49,.42,.168,.98,.078,[.86+variation,.63+variation,.37+variation]);
  }
  for (let i=0;i<12;i++) {
    const variation = Math.cos(i*7.2)*.025;
    box(3.39,.49+i*.175,.42,.90,.166,.078,[.86+variation,.63+variation,.37+variation]);
  }
  for (const [a,b] of [[-.65,-.48],[-.65,.31],[.62,-.48],[.62,.31],[1.95,-.48],
    [1.95,.31],[3.27,-.48],[4.12,-.48],[3.39,1.31],[4.12,1.31],[3.39,2.42],[4.12,2.42]]) {
    box(a,b,-.44,.15,.15,1.06,[.74,.49,.27]);
  }
  return vertices;
}

function dolphin() {
  const vertices = [];
  function ellipsoid(center, radii, rotation, colors) {
    function point(a,b) {
      const unit=[Math.cos(b)*Math.cos(a),Math.sin(b),Math.cos(b)*Math.sin(a)];
      const x=unit[0]*radii[0], y=unit[1]*radii[1], z=unit[2]*radii[2];
      const cos=Math.cos(rotation), sin=Math.sin(rotation);
      const nx=unit[0]/radii[0], ny=unit[1]/radii[1];
      const tint=unit[1]<-.31?colors[1]:colors[0];
      return [[center[0]+x*cos-y*sin,center[1]+x*sin+y*cos,center[2]+z],
        [nx*cos-ny*sin,nx*sin+ny*cos,unit[2]/radii[2]],tint,[0,0]];
    }
    for(let row=0;row<14;row++){
      const b=row*Math.PI/14-Math.PI/2, next=b+Math.PI/14;
      for(let col=0;col<24;col++){
        const a=col*Math.PI/12, end=a+Math.PI/12;
        for(const v of [point(a,b),point(end,b),point(end,next),point(a,b),point(end,next),point(a,next)]) {
          vertex(vertices,...v);
        }
      }
    }
  }
  const skin=[[.34,.48,.60],[.75,.84,.87]];
  ellipsoid([0,0,0],[.83,.255,.25],.03,skin);
  ellipsoid([.58,.015,0],[.36,.21,.21],-.12,skin);
  ellipsoid([.86,-.055,0],[.28,.082,.115],-.12,skin);
  ellipsoid([-.65,-.055,0],[.48,.13,.13],.12,skin);
  ellipsoid([-.21,.29,0],[.13,.30,.061],.54,skin);
  for(const side of [-1,1]){
    ellipsoid([-.02,-.095,side*.23],[.30,.064,.16],.33,skin);
    ellipsoid([-1.06,-.085,side*.19],[.23,.041,.24],.12,skin);
    const eye=[.70,.083,side*.176];
    ellipsoid(eye,[.036,.038,.023],0,[[.06,.09,.13],[.06,.09,.13]]);
  }
  return vertices;
}

function waterMesh() {
  const vertices=[];
  for(let z=-64;z<64;z+=1){
    for(let x=-68;x<68;x+=1){
      for(const [px,pz] of [[x,z],[x+1,z],[x+1,z+1],[x,z],[x+1,z+1],[x,z+1]]) {
        vertex(vertices,[px,0,pz],[0,1,0],[0,0,0],[0,0]);
      }
    }
  }
  return vertices;
}

function swim(time,index) {
  const clock=(time+(index?3.6:1.4))%(index?11.4:8.8);
  const start=index?[11.8,5.9]:[3.8,10.65];
  const heading=index?-1.1:-.19;
  const progress=Math.min(1,clock/2.9);
  const travel=progress*4.1;
  const arc=Math.sin(progress*Math.PI);
  return {
    pose:[start[0]+Math.cos(heading)*travel,-.5+arc*1.48,start[1]+Math.sin(heading)*travel,heading],
    pitch:.68*Math.cos(progress*Math.PI),
    splash:[start[0]+Math.cos(heading)*(clock<1.4?.48:3.7),
      start[1]+Math.sin(heading)*(clock<1.4?.48:3.7),
      .16+Math.max(0,clock-(clock<1.4?.36:2.49))*.72,
      clock<1.4?Math.max(0,1-Math.abs(clock-.65)*2.2):Math.max(0,1-Math.abs(clock-2.85)*1.6)]
  };
}

function modelBuilder() {
  const vertices=[];
  function triangle(a,b,c,color) {
    const u=b.map((value,i)=>value-a[i]);
    const v=c.map((value,i)=>value-a[i]);
    const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    for(const point of [a,b,c]) vertex(vertices,point,normal,color,[0,0]);
  }
  function quad(a,b,c,d,color) {
    triangle(a,b,c,color);
    triangle(a,c,d,color);
  }
  return {vertices,triangle,quad};
}

function yacht() {
  const {vertices,triangle,quad}=modelBuilder();
  const outline=[[.91,0],[.42,.30],[-.50,.31],[-.70,.23],[-.70,-.23],[-.50,-.31],[.42,-.30]];
  const deck=[.99,.96,.91], hull=[.91,.91,.90], stripe=[.62,.23,.35];
  for(let i=0;i<outline.length;i++){
    const [x,z]=outline[i], [nextX,nextZ]=outline[(i+1)%outline.length];
    const a=[x,.17,z], b=[nextX,.17,nextZ], c=[nextX,.025,nextZ*.87], d=[x,.025,z*.87];
    triangle([0,.17,0],b,a,deck);
    quad(a,b,[nextX,.095,nextZ*.94],[x,.095,z*.94],hull);
    quad([x,.095,z*.94],[nextX,.095,nextZ*.94],c,d,stripe);
  }
  const frontLeft=[.35,.17,-.23], frontRight=[.35,.17,.23];
  const rearLeft=[-.44,.17,-.23], rearRight=[-.44,.17,.23];
  const roofFL=[.09,.42,-.17], roofFR=[.09,.42,.17];
  const roofRL=[-.37,.40,-.17], roofRR=[-.37,.40,.17];
  const glass=[.17,.32,.43], sideGlass=[.24,.41,.51];
  quad(frontRight,frontLeft,roofFL,roofFR,glass);
  quad(frontLeft,rearLeft,roofRL,roofFL,sideGlass);
  quad(rearRight,frontRight,roofFR,roofRR,sideGlass);
  quad(rearLeft,rearRight,roofRR,roofRL,hull);
  quad(roofFL,roofRL,roofRR,roofFR,deck);
  return vertices;
}

function sharkTail() {
  const {vertices,triangle}=modelBuilder();
  const tip=[-.67,.65,0], bend=[-.51,.43,0], foot=[-.62,-.12,0];
  const front=[.15,.11,0], back=[-.33,.12,0];
  for(const side of [-1,1]){
    const ridge=[-.25,.26,side*.097];
    const light=side===1?[.31,.37,.46]:[.40,.46,.56];
    const face=(a,b)=>side===1?triangle(ridge,b,a,light):triangle(ridge,a,b,light);
    for(const [a,b] of [[tip,bend],[bend,back],[back,foot],[foot,front],[front,tip]]) face(a,b);
  }
  return vertices;
}

function sunDeck() {
  const {vertices,quad}=modelBuilder();
  const cream=[.99,.949,.861], timber=[.79,.54,.32], stitched=[.94,.85,.73];
  const front=1.38, back=-1.0;
  quad([back,.18,-.87],[back,.18,.87],[front,.18,.66],[front,.18,-.66],timber);
  for(let plank=0;plank<15;plank++){
    const x=back+plank*.157;
    quad([x,.184,-.66],[x,.184,.66],[x+.15,.184,.66],[x+.15,.184,-.66],
      plank%2?[.82,.61,.40]:[.86,.65,.43]);
  }
  quad([-.88,.38,-.43],[-.88,.38,.43],[.48,.27,.43],[.48,.27,-.43],cream);
  quad([.48,.27,-.43],[.48,.27,.43],[.53,.19,.43],[.53,.19,-.43],stitched);
  quad([-.88,.24,.43],[.48,.19,.43],[.48,.27,.43],[-.88,.38,.43],stitched);
  for(const side of [-1,1]){
    const z=side*.72;
    const outside=z+side*.082;
    quad([back,.32,z],[back,.32,outside],[front,.32,outside],[front,.32,z],cream);
    quad([front,.32,z],[back,.32,z],[back,.18,z],[front,.18,z],stitched);
  }
  return vertices;
}

function approachingShark() {
  const {vertices,triangle}=modelBuilder();
  const dark=[.28,.34,.43], light=[.43,.50,.59];
  function fin(base,front,top,back,width){
    triangle(base,top,front,dark);
    triangle(base,back,top,light);
    const opposite=[base[0],base[1],-width];
    triangle(opposite,front,top,light);
    triangle(opposite,top,back,dark);
  }
  fin([.08,-.12,.12],[.55,-.045,0],[-.26,.51,0],[-.57,-.075,0],.12);
  fin([-1.85,-.14,.095],[-1.55,-.08,0],[-2.32,.33,0],[-2.20,-.16,0],.095);
  return vertices;
}

function openingCamera(seconds) {
  const rocking=motion.matches?0:Math.sin(seconds*1.85);
  const approach=Math.max(0,Math.min(1,(seconds-2.55)/3.95));
  const sharkX=34-approach*(19.6+2.5*approach);
  const sharkZ=-5.15+Math.sin(seconds*3.2)*.16-approach*1.24;
  return {
    eye:[9.95,.76+rocking*.024,-6.9],
    tilt:.13+(motion.matches?0:approach*.11+rocking*.009),
    deck:[10.14,.01+rocking*.013,-6.9,0],
    shark:[sharkX,.035,sharkZ,Math.PI+Math.sin(seconds*4.3)*.08],
    showShark:seconds>=2.55
  };
}

async function loadSharkModel(gl) {
  const directory='./shark/';
  async function file(name) {
    const response=await fetch(directory+name);
    if(!response.ok) throw new Error('鲨鱼模型资源读取失败');
    return response;
  }
  const [parts,mesh]=await Promise.all([
    file('mesh.json').then(response=>response.json()),
    file('mesh.bin').then(response=>response.arrayBuffer())
  ]);
  const textures=await Promise.all([0,1,2,3].map(async id=>{
    const bitmap=await createImageBitmap(await (await file(id+'.png')).blob());
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    bitmap.close();
    return texture;
  }));
  return parts.map(part=>{
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh,part.start,(part.end-part.start)/4),gl.STATIC_DRAW);
    const indexBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(mesh,part.indices,part.count),gl.STATIC_DRAW);
    return {buffer,indexBuffer,count:part.count,texture:textures[part.texture]};
  });
}

function streetLamp() {
  const {vertices,quad,triangle}=modelBuilder();
  const iron=[.12,.18,.17], bronze=[.37,.29,.19], brass=[.70,.52,.29];
  const glass=[1.2,.84,.50];
  function section(x,y,bottomRadius,top,topRadius,color) {
    const corners=6;
    function point(radius,level,i) {
      const angle=i*Math.PI*2/corners+Math.PI/6;
      return [x+Math.cos(angle)*radius,level,Math.sin(angle)*radius];
    }
    for(let i=0;i<corners;i++) {
      quad(point(bottomRadius,y,i),point(topRadius,top,i),
        point(topRadius,top,i+1),point(bottomRadius,y,i+1),color);
      triangle([x,top,0],point(topRadius,top,i+1),point(topRadius,top,i),color);
    }
  }
  section(0,0,.080,.038,.080,bronze);
  section(0,.038,.063,.096,.045,iron);
  section(0,.091,.028,.79,.021,iron);
  section(0,.15,.036,.183,.036,brass);
  const armRadius=.17;
  for(let i=0;i<18;i++) {
    const a=Math.PI-i*Math.PI/18;
    const b=a-Math.PI/18;
    const radius=.021;
    for(let side=0;side<8;side++) {
      const u=side*Math.PI/4,v=u+Math.PI/4;
      const point=(angle,ring)=>{
        const r=armRadius+radius*Math.cos(ring);
        return [armRadius+r*Math.cos(angle),.79+r*Math.sin(angle),radius*Math.sin(ring)];
      };
      quad(point(a,u),point(a,v),point(b,v),point(b,u),iron);
    }
  }
  section(.34,.762,.020,.797,.020,brass);
  section(.34,.724,.099,.767,.035,bronze);
  section(.34,.557,.071,.725,.088,glass);
  section(.34,.53,.070,.558,.080,bronze);
  section(.34,.498,.010,.53,.053,brass);
  for(const a of [Math.PI/6,Math.PI/2,Math.PI*5/6,Math.PI*7/6,Math.PI*3/2,Math.PI*11/6]) {
    const x=Math.cos(a),z=Math.sin(a);
    quad([.34+x*.071-z*.006,.55,z*.071+x*.006],[.34+x*.071+z*.006,.55,z*.071-x*.006],
      [.34+x*.089+z*.006,.723,z*.089-x*.006],[.34+x*.089-z*.006,.723,z*.089+x*.006],bronze);
  }
  return vertices;
}

function streetLampPoses() {
  return lampSites.map(([x,z,angle])=>{
    const ex=x/9.6,ez=z/7;
    const r=Math.hypot(ex,ez)/coast(Math.atan2(ez,ex));
    return [x,heightAt(x,z,r),z,angle];
  });
}

function createScene() {
  const gl = canvas.getContext('webgl', {alpha:true, antialias:true});
  if (!gl) throw new Error('WebGL unavailable');
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  const program = gl.createProgram();
  gl.attachShader(program,compile(gl.VERTEX_SHADER,vertexSource));
  gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0,0,0,0);

  const attributes = ['position','normal','tint','uv'].map(name => gl.getAttribLocation(program,name));
  const uniforms = Object.fromEntries(['camera','up','forward','frame','time','surface','swimmer','pitch','splashA','splashB','harbor','yachtWake','sharkWake','right','perspective','cinematicShark','modelTexture','texturedModel','libraryVisible','lingnanVisible','pointerRipples[0]','lightingMode','streetLights[0]','reefTime']
    .map(name => [name,gl.getUniformLocation(program,name)]));
  function uploadMesh(data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data instanceof Float32Array?data:new Float32Array(data),gl.STATIC_DRAW);
    return {buffer,count:data.length/11};
  }
  const meshes=[waterMesh(),terrain(),dock(),dolphin(),yacht(),sharkTail(),sunDeck(),approachingShark()].map(uploadMesh);
  reefMeshes().forEach((mesh,index)=>{meshes[index+9]=uploadMesh(mesh);});
  meshes[15]=uploadMesh(streetLamp());
  parkMeshes().forEach((geometry,index)=>{meshes[16+index]=uploadMesh(geometry);});
  const lampPoses=streetLampPoses();
  const lampLights=lampPoses.flatMap(([x,y,z,angle])=>[x+.34*Math.cos(angle),y+.64,z+.34*Math.sin(angle)]);
  fetch('./library/mesh.bin').then(response=>{
    if(!response.ok) throw new Error('无法读取图书馆模型');
    return response.arrayBuffer();
  }).then(binary=>{
    if(!binary.byteLength || binary.byteLength%132) throw new Error('图书馆模型数据不完整');
    meshes[8]=uploadMesh(new Float32Array(binary));
    scheduleFrame();
  }).catch(error=>console.warn('图书馆模型未加载',error));

  let lingnanTexture;
  async function loadLingnan() {
    const [geometry,emblem]=await Promise.all([
      fetch('./lingnan/mesh.gz'),fetch('./lingnan/emblem.jpg')
    ]);
    if(!geometry.ok || !emblem.ok) throw new Error('无法读取岭南教学楼资源');
    const [packed,bitmap]=await Promise.all([
      geometry.arrayBuffer(),emblem.blob().then(blob=>createImageBitmap(blob))
    ]);
    const header=new Uint8Array(packed,0,2);
    const binary=header[0]===31 && header[1]===139
      ? await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : packed;
    if(!binary.byteLength || binary.byteLength%132) throw new Error('岭南教学楼模型数据不完整');
    lingnanTexture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,lingnanTexture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    bitmap.close();
    meshes[14]=uploadMesh(new Float32Array(binary));
    scheduleFrame();
  }
  loadLingnan().catch(error=>console.warn('岭南教学楼未加载',error));

  let sharkModel;
  loadSharkModel(gl).then(model=>{
    sharkModel=model;
  }).catch(error=>console.warn('过场使用备用鲨鱼模型',error));

  let reefClock=0;
  let previousReefTime;
  let wasNight=false;
  return function draw(time, entrance, opening, onFoot) {
    const scale = Math.min(devicePixelRatio || 1, 1.8, Math.sqrt(3900000/(innerWidth*innerHeight)));
    const width = Math.max(1,Math.round(innerWidth*scale));
    const height = Math.max(1,Math.round(innerHeight*scale));
    if (canvas.width!==width || canvas.height!==height) {
      canvas.width=width;
      canvas.height=height;
    }
    gl.viewport(0,0,width,height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const aspect=width/height;
    gl.uniform1f(uniforms.perspective,opening||onFoot?1:0);
    waterView=null;
    if (opening || onFoot) {
      const camera=opening||onFoot;
      const yaw=camera.heading??0;
      const x=Math.cos(yaw),z=Math.sin(yaw);
      const s=Math.sin(camera.tilt),c=Math.cos(camera.tilt);
      gl.uniform3fv(uniforms.camera,camera.eye);
      gl.uniform3f(uniforms.up,x*s,c,z*s);
      gl.uniform3f(uniforms.forward,x*c,-s,z*c);
      gl.uniform3f(uniforms.right,-z,0,x);
      const vertical=camera.vertical??Math.max(.46,.40/aspect);
      gl.uniform2f(uniforms.frame,aspect*vertical,vertical);
    } else {
      gl.uniform3f(uniforms.right,1,0,0);
      const pitch=.59+entrance*.39;
      const halfWidth=Math.max(aspect*7.5,12.8)+entrance*Math.max(2.5,aspect*2.5);
      const halfHeight=halfWidth/aspect;
      if(entrance===1) waterView={halfWidth,halfHeight};
      const offset=(1-entrance)*halfHeight*.30;
      const s=Math.sin(pitch), c=Math.cos(pitch);
      gl.uniform3f(uniforms.camera,-.67,32*s-offset*c,32*c+offset*s);
      gl.uniform3f(uniforms.up,0,c,-s);
      gl.uniform3f(uniforms.forward,0,-s,-c);
      gl.uniform2f(uniforms.frame,halfWidth,halfHeight);
    }
    gl.uniform1f(uniforms.time,time);
    gl.uniform4fv(uniforms['pointerRipples[0]'],waterView?rippleUniform():new Float32Array(40));
    const night=Boolean(waterView && selectedLighting===2);
    if(waterView && previousReefTime!==undefined && !night && !wasNight) {
      reefClock+=Math.max(0,time-previousReefTime);
    }
    previousReefTime=waterView?time:undefined;
    wasNight=night;
    gl.uniform1f(uniforms.reefTime,reefClock);
    const reef=waterView?reefPoses(reefClock):null;
    const dolphins=night ? [
      {pose:[7.1,-.44,9.8,.18],pitch:0,splash:[0,0,0,0]},
      {pose:[12.0,-.47,3.8,-1.06],pitch:0,splash:[0,0,0,0]}
    ] : [swim(time,0),swim(time,1)];
    if (!night && (entrance<.95 || motion.matches)) {
      for(const dolphin of dolphins){
        dolphin.pose[1]=-3;
        dolphin.splash[3]=0;
      }
    }
    showSleepSigns(night?reef:null,dolphins,waterView);
    updateLandmarks(waterView,Boolean(parkedBoat && !park && !islandTour));
    gl.uniform4fv(uniforms.splashA,dolphins[0].splash);
    gl.uniform4fv(uniforms.splashB,dolphins[1].splash);
    const vessels=opening?null:voyageModels(time);
    const shark=opening?.showShark?opening.shark:null;
    gl.uniform4fv(uniforms.cinematicShark,shark?[shark[0],shark[2],0,1]:[0,0,0,0]);
    gl.uniform4f(uniforms.harbor,...dockEntrance,vessels?.shark?1:0,dockRadius);
    gl.uniform4fv(uniforms.yachtWake,vessels?[vessels.boat[0],vessels.boat[2],vessels.boat[3],vessels.wake]:[0,0,0,0]);
    gl.uniform4fv(uniforms.sharkWake,vessels?.shark?[vessels.shark[0],vessels.shark[2],vessels.shark[3],vessels.wake]:shark?[shark[0],shark[2],shark[3],.85]:[0,0,0,0]);
    const showLibrary=Boolean(entrance===1 && meshes[8] && !opening);
    const showLingnan=Boolean(entrance===1 && meshes[14] && !opening);
    gl.uniform1f(uniforms.libraryVisible,Number(showLibrary));
    gl.uniform1f(uniforms.lingnanVisible,Number(showLingnan));
    gl.uniform1i(uniforms.texturedModel,0);
    const showStreetLights=entrance===1 && !opening;
    const rides=showStreetLights?parkModels(performance.now()):null;
    gl.uniform1i(uniforms.lightingMode,showStreetLights?selectedLighting:0);
    gl.uniform3fv(uniforms['streetLights[0]'],lampLights);
    meshes.forEach(({buffer,count},surface) => {
      const cinematic=surface===6 || surface===7;
      if (opening && surface!==0 && !cinematic) return;
      if (!opening && cinematic) return;
      if (surface===8 && !showLibrary) return;
      if (surface===14 && !showLingnan) return;
      if (surface===15 && !showStreetLights) return;
      if (surface>=16 && !rides) return;
      const submerged=surface>=9 && surface<=13;
      if (submerged && !reef) return;
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      let offset=0;
      attributes.forEach((attribute,index) => {
        const size=index===3?2:3;
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribPointer(attribute,size,gl.FLOAT,false,44,offset);
        offset+=size*4;
      });
      gl.uniform1i(uniforms.surface,surface);
      if(surface===3){
        for(const dolphin of dolphins){
          if(!night && dolphin.pose[1]<-.28) continue;
          gl.uniform4fv(uniforms.swimmer,dolphin.pose);
          gl.uniform1f(uniforms.pitch,dolphin.pitch);
          gl.drawArrays(gl.TRIANGLES,0,count);
        }
      } else if(submerged){
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform1f(uniforms.pitch,0);
        for(const pose of reef[surface-9]) {
          gl.uniform4fv(uniforms.swimmer,pose);
          gl.drawArrays(gl.TRIANGLES,0,count);
        }
        gl.disable(gl.BLEND);
      } else if(surface>=16){
        for(const pose of rides[surface-16]) {
          gl.uniform4f(uniforms.swimmer,pose[0],pose[1],pose[2],pose[3]);
          gl.uniform1f(uniforms.pitch,pose[4]??0);
          gl.drawArrays(gl.TRIANGLES,0,count);
        }
      } else if(surface===15){
        gl.uniform1f(uniforms.pitch,0);
        for(const pose of lampPoses) {
          gl.uniform4fv(uniforms.swimmer,pose);
          gl.drawArrays(gl.TRIANGLES,0,count);
        }
      } else if(surface===8 || surface===14){
        if(surface===14){
          gl.uniform1i(uniforms.modelTexture,0);
          gl.bindTexture(gl.TEXTURE_2D,lingnanTexture);
        }
        gl.uniform4fv(uniforms.swimmer,surface===8?libraryPose:lingnanPose);
        gl.uniform1f(uniforms.pitch,0);
        gl.drawArrays(gl.TRIANGLES,0,count);
      } else if(cinematic){
        const pose=surface===6?opening.deck:shark;
        if(!pose) return;
        gl.uniform4fv(uniforms.swimmer,pose);
        gl.uniform1f(uniforms.pitch,0);
        if(surface===7 && sharkModel) {
          gl.uniform1i(uniforms.texturedModel,1);
          gl.uniform1i(uniforms.modelTexture,0);
          gl.disableVertexAttribArray(attributes[2]);
          for(const part of sharkModel) {
            gl.bindBuffer(gl.ARRAY_BUFFER,part.buffer);
            gl.vertexAttribPointer(attributes[0],3,gl.FLOAT,false,32,0);
            gl.vertexAttribPointer(attributes[1],3,gl.FLOAT,false,32,12);
            gl.vertexAttribPointer(attributes[3],2,gl.FLOAT,false,32,24);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,part.indexBuffer);
            gl.bindTexture(gl.TEXTURE_2D,part.texture);
            gl.drawElements(gl.TRIANGLES,part.count,gl.UNSIGNED_SHORT,0);
          }
        } else gl.drawArrays(gl.TRIANGLES,0,count);
      } else if(surface>=4){
        const pose=surface===4?vessels?.boat:vessels?.shark;
        if(!pose) return;
        gl.uniform4fv(uniforms.swimmer,pose);
        gl.uniform1f(uniforms.pitch,0);
        gl.drawArrays(gl.TRIANGLES,0,count);
      } else {
        const overheadWater=surface===0 && !opening;
        if(overheadWater) gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES,0,count);
        if(overheadWater) gl.depthMask(true);
      }
    });
  };
}

let draw;
let enteredAt;
let countdownAt;
let openingSkipped=false;
let startedVoyage=false;
const sky=document.querySelector('#sea-sky');
const cut=document.querySelector('#cut');
const countdown=document.querySelector('#countdown');
const skipOpening=document.querySelector('#skip-opening');
const lightingControls=document.querySelector('#lighting');
const lightingButtons=[...lightingControls.querySelectorAll('button')];
for(const button of lightingButtons) {
  button.addEventListener('click',()=>{
    selectedLighting=Number(button.dataset.light);
    islandAudio.setAtmosphere(selectedLighting);
    for(const choice of lightingButtons) choice.setAttribute('aria-pressed',String(choice===button));
    scheduleFrame();
  });
}
let animationFrame;
function enterIsland() {
  if (enter.hidden || enteredAt !== undefined) return;
  enteredAt=performance.now();
  islandAudio.start();
  cover.classList.add('finished');
  cover.inert=true;
  if (draw) {
    sky.hidden=false;
    skipOpening.hidden=false;
    canvas.setAttribute('aria-label','第一人称游艇甲板，蓝天白云下是蓝色大海，一只鲨鱼正从远处逼近。');
  }
  canvas.tabIndex=-1;
  canvas.focus();
  scheduleFrame();
}

function scheduleFrame() {
  animationFrame ??= requestAnimationFrame(frame);
}

function frame(now) {
  animationFrame=undefined;
  const age=now-started;
  if (enter.hidden) {
    const loaded=Math.min(1,age/(motion.matches?350:1850));
    loading(Math.floor(loaded*100));
    if (loaded===1) {
      loadingRow.hidden=true;
      enter.hidden=false;
    }
  }
  const time=motion.matches?0:age/1000;
  if (enteredAt===undefined || !draw) {
    draw?.(time,0);
    if (enter.hidden || (draw && !motion.matches)) scheduleFrame();
    return;
  }

  const elapsed=(now-enteredAt)/1000;
  const cutawayTime=5.55;
  const duration=motion.matches?3.5:cutawayTime;
  if (countdownAt===undefined && !openingSkipped && elapsed<duration) {
    const sceneTime=elapsed/duration*cutawayTime;
    const scene=openingCamera(sceneTime);
    cut.style.opacity=Math.max(0,Math.min(1,(elapsed-(duration-.32))/.23));
    draw(time,0,scene);
    scheduleFrame();
    return;
  }
  if (countdownAt===undefined) {
    if(document.activeElement===skipOpening) canvas.focus();
    skipOpening.hidden=true;
    sky.hidden=true;
    canvas.setAttribute('aria-label','全屏小岛俯瞰，图书馆在岛的左侧，岭南教学楼在岛后方，清澈的蓝色浅海中有珊瑚与鱼群。游艇从右上方驶向左下方的木码头。');
    countdownAt=now;
    countdown.hidden=false;
    beginVoyage();
    voyagePanel.hidden=true;
    steering.hidden=true;
  }
  const remaining=Math.max(0,3-Math.floor((now-countdownAt)/1000));
  if (remaining) {
    const label=String(remaining);
    if(countdown.textContent!==label) countdown.textContent=label;
    cut.style.opacity=openingSkipped?0:Math.max(0,1-(now-countdownAt)/190);
  } else if (!startedVoyage) {
    startedVoyage=true;
    countdown.hidden=true;
    lightingControls.hidden=false;
    cut.style.opacity=0;
    voyagePanel.hidden=false;
    steering.hidden=false;
    clearSteering();
  }
  if (startedVoyage) updateVoyage(now,1);
  const parkAvailable=Boolean(parkedBoat);
  if(parkAvailable && !arrivalShown) {
    arrivalShown=true;
    if(!motion.matches) openIslandTour(0,now,true);
  }
  parkPanel.hidden=!parkAvailable || Boolean(islandTour);
  const onFoot=parkAvailable?(tourCamera(now)||parkCamera(now)):null;
  sky.hidden=!onFoot;
  sky.dataset.light=String(selectedLighting);
  draw(time,1,undefined,onFoot);
  if (!motion.matches || voyage || park || islandTour || !startedVoyage || pointerRipples.length) scheduleFrame();
}

enter.addEventListener('click',enterIsland);
skipOpening.addEventListener('click',()=>{
  openingSkipped=true;
  scheduleFrame();
});
document.addEventListener('keydown',event => {
  if (event.key==='Enter' && !event.repeat && !event.isComposing) enterIsland();
});

function start() {
  try {
    const render=createScene();
    draw=(...argumentsForScene)=>{
      render(...argumentsForScene);
      if(canvas.hidden) {
        canvas.hidden=false;
        islandPage.classList.remove('static-preview');
      }
    };
  } catch (error) {
    islandPage.classList.add('static-preview');
    console.warn('小岛使用静态预览',error);
  }
  scheduleFrame();
}

canvas.addEventListener('pointermove',pointAtWater);
canvas.addEventListener('click',inspectClickedBuilding);
canvas.addEventListener('webglcontextlost',event => {
  event.preventDefault();
  canvas.hidden=true;
  sleepLayer.hidden=true;
  islandPage.classList.add('static-preview');
  skipOpening.hidden=true;
  sky.hidden=true;
  cut.style.opacity=0;
  draw=undefined;
});
canvas.addEventListener('webglcontextrestored',start);
window.addEventListener('resize',() => {
  if (motion.matches) scheduleFrame();
});
motion.addEventListener('change',() => {
  scheduleFrame();
});
requestAnimationFrame(start);
