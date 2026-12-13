'use strict';

const canvas = document.querySelector('#island');
const islandPage = canvas.closest('main');
const cover = document.querySelector('#cover');
const enter = document.querySelector('#enter');
const entryStatus = document.querySelector('#entry-status');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const started = performance.now();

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
  return .026*sin(dot(q,vec2(.54,.82))-t*.94)
    + .028*sin(dot(q,vec2(.86,1.44))-t*1.38)
    + .017*sin(dot(q,vec2(-1.42,2.30))-t*1.85)
    + .009*sin(dot(q,vec2(2.12,3.14))-t*2.04);
}
`;

const vertexSource = `
attribute vec3 position;
attribute vec3 normal;
attribute vec3 tint;
attribute vec2 uv;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform float reefTime;
uniform bool plazaVisible;
uniform float time;
uniform highp int surface;
uniform vec4 swimmer;
uniform float pitch;
uniform vec3 frogPath[${frogSamples}];
uniform float frogBanks[${frogSamples}];
uniform vec3 frogDirections[${frogSamples}];
${waveGLSL}
${meadowWindGLSL}
varying vec3 p;
varying vec3 n;
varying vec3 c;
varying vec2 st;
void main() {
  p=surface==8?position*.536:position;
  if(surface==41) p.xz+=meadowBend(p.xz,time,uv.x,uv.y);
  if(surface==36) p.z+=sin(time*3.2+p.x*6.0)*.11*smoothstep(.16,.69,-p.x);
  n=normal;
  if (surface==1 && !plazaVisible) {
    p.y=tint.x;
    n=vec3(tint.y,.04,tint.z);
  }
  if(surface==9) p.y+=sin(reefTime*4.3+p.x)*pow(abs(p.z),1.5)*.18;
  if(surface==11) p.xz*=1.0+.065*sin(reefTime*3.5);
  if(surface==12) p.z+=sin(reefTime*13.0+p.x*8.0)*max(0.0,-p.x)*.23;
  if (surface==0) p.y=seaHeight(p.xz,time);
  if(surface==19) {
    float sampleAt=clamp(p.x/${frogHalfLength.toFixed(2)}*.5+.5,0.0,1.0)*${(frogSamples-1).toFixed(1)};
    int segment=int(min(floor(sampleAt),${(frogSamples-2).toFixed(1)}));
    float along=sampleAt-float(segment);
    vec3 center=mix(frogPath[segment],frogPath[segment+1],along);
    vec3 axis=normalize(mix(frogDirections[segment],frogDirections[segment+1],along));
    vec3 side=normalize(vec3(-axis.z,0.0,axis.x));
    vec3 upAxis=normalize(cross(side,axis));
    float bank=mix(frogBanks[segment],frogBanks[segment+1],along);
    vec3 bankedSide=side*cos(bank)-upAxis*sin(bank);
    upAxis=upAxis*cos(bank)+side*sin(bank);
    side=bankedSide;
    p=center+upAxis*p.y+side*p.z;
    n=normalize(axis*n.x+upAxis*n.y+side*n.z);
  } else if (surface>=3) {
    float cp=cos(pitch), sp=sin(pitch);
    vec2 heading=vec2(cos(swimmer.w),sin(swimmer.w));
    vec2 side=vec2(-heading.y,heading.x);
    vec2 tilted=mat2(cp,sp,-sp,cp)*p.xy;
    float heightScale=surface>=20 && surface<=25 ? ${wheel.heightScale.toFixed(4)} : 1.0;
    tilted.y*=heightScale;
    p=vec3(swimmer.x+(heading*tilted.x+side*p.z).x,
      swimmer.y+tilted.y,swimmer.z+(heading*tilted.x+side*p.z).y);
    tilted=mat2(cp,sp,-sp,cp)*n.xy;
    vec2 facing=heading*tilted.x+side*n.z;
    n=vec3(facing.x,tilted.y/heightScale,facing.y);
  }
  c=tint;
  st=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);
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
  [2.71,4.59,-Math.PI/2],[3.98,.85,-1.36]
];
let selectedLighting=0;

const fragmentSource = `
precision highp float;
uniform float time;
uniform highp int surface;
uniform vec3 forward;
uniform vec4 splashA;
uniform vec4 splashB;
uniform vec4 sharkWake;
uniform vec3 camera;
uniform float perspective;
uniform sampler2D modelTexture;
uniform sampler2D detailTexture;
uniform sampler2D pathMask;
uniform bool pathsVisible;
uniform sampler2D reefContact;
uniform bool texturedModel;
uniform float cabinCutaway;
uniform float landmarkLight;
uniform bool plazaVisible;
uniform float libraryVisible;
uniform int lightingMode;
uniform vec3 weather;
uniform vec3 streetLights[${lampSites.length}];
uniform float lingnanVisible;
uniform bool treesVisible;
uniform vec3 treeShadows[${parkTrees.length}];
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
${islandLightGLSL}
${meadowLightGLSL}


float hillHeight(vec2 q, vec2 center, float radius, float height) {
  vec2 d=q-center;
  return height*exp(-dot(d,d)/(radius*radius));
}
vec2 libraryCoordinates(vec2 delta) {
  const float c=${libraryCos.toFixed(6)};
  const float s=${librarySin.toFixed(6)};
  return vec2(dot(delta,vec2(c,s)),dot(delta,vec2(-s,c)));
}
// Project in each building's own coordinates so courses follow the rotated library.
vec3 architectureFinish(vec3 base, vec3 normal, vec3 light) {
  bool library=(surface==8);
  vec2 localPoint=library ? libraryCoordinates(p.xz-vec2(${libraryPose[0]},${libraryPose[2]}))
                          : p.xz-vec2(${lingnanPose[0]},${lingnanPose[2]});
  vec2 localNormal=library ? libraryCoordinates(normal.xz) : normal.xz;
  vec2 face=abs(normal.y)>.68 ? localPoint
    : vec2(abs(localNormal.x)>abs(localNormal.y)?localPoint.y:localPoint.x,
           p.y-(library?${libraryPose[1]}:${lingnanPose[1]}));
  vec3 view=perspective>.5?normalize(camera-p):-forward;
  float diffuse=max(dot(normal,light),0.0);
  bool glass=base.b-base.r>.12 && base.g-base.r>.10;
  bool paintedFrame=base.r-base.g>.26;
  bool paleStone=base.r>.65 && abs(base.r-base.b)<.10;
  vec3 sky=skyIrradiance(normal);
  if(glass) {
    vec3 reflection=skyIrradiance(reflect(-view,normal));
    float fresnel=.12+.47*pow(1.0-clamp(dot(normal,view),0.0,1.0),3.0);
    return mix(base*(.70+.27*diffuse),reflection,fresnel)
      +keyColor()*min(.16,islandGGX(normal,view,light,.23,.055)*.5);
  }
  // Planting surfaces and smoothly painted red frames keep their own finishes.
  vec3 finish=base;
  if(abs(base.g-base.r)<.16 && !paintedFrame) {
    vec2 uv=face*1.40;
    vec3 detail=texture2D(detailTexture,uv).rgb;
    float plaster=detail.g-.5;
    float courses=detail.b-.56;
    float masonry=paleStone?.41:(!library && base.r<.42?.90:.50);
    finish*=1.0+plaster*.68+courses*masonry;
  }
  float roughness=paintedFrame?.37:.68;
  float sheen=islandGGX(normal,view,light,roughness,.035);
  return finish*(vec3(.51,.535,.55)+sky*.27+keyColor()*diffuse*.60)
    +keyColor()*min(paintedFrame?.11:.033,sheen*.33);
}
// Rounded river pebbles sit almost flush with packed earth. Local coordinates
// keep the stones continuous along curves and through every fork.
vec3 trailFinish(vec2 q, float mask, float grain) {
  float core=smoothstep(.19,.96,mask);
  float loam=noise(q*2.8)-.5;
  vec3 dirt=mix(vec3(.709,.500,.247),vec3(.853,.690,.409),core);
  dirt+=vec3(.083,.071,.042)*loam + .021*grain;
  dirt+=vec3(.043,.035,.022)*(texture2D(detailTexture,q*2.35).g-.5);

  vec2 grid=mat2(.91,.414,-.414,.91)*q*5.0;
  grid+=vec2(.28*sin(q.y*3.2),.22*sin(q.x*2.3));
  vec2 cell=floor(grid);
  float seed=hash(cell+vec2(11.5,39.8));
  if(seed>.39) {
    float kind=hash(cell+24.6);
    vec2 center=.31+.38*vec2(hash(cell+11.8),hash(cell-4.6));
    vec2 v=fract(grid)-center;
    float a=kind*4.7;
    mat2 rotate=mat2(cos(a),sin(a),-sin(a),cos(a));
    float size=.124+.155*hash(cell-26.2);
    vec2 stone=(rotate*v)/(size*vec2(1.0,.63+.21*kind));
    float contour=1.0+.045*clamp(stone.x,-1.0,1.0)+.066*sin(3.3*stone.y+5.0*kind)+.032*cos(4.1*stone.x+3.0*seed);
    float radius=length(stone)*contour;
    // Widen the soft outline at island scale to avoid sparkling at subpixel sizes.
    float aa=perspective>.5?clamp(length(camera.xz-q)*.02,.055,.36):.28;
    float seat=1.0-smoothstep(.94-aa,1.18+aa,radius);
    float face=1.0-smoothstep(.80-aa,.97+aa,radius);
    vec2 sunInStone=rotate*(mat2(.91,.414,-.414,.91)*normalize(islandSun().xz));
    float relief=dot(clamp(stone,-1.0,1.0),sunInStone);
    vec3 pebble=dirt+vec3(.052,.049,.029)+relief*.072+(seed-.65)*.055;
    dirt=mix(dirt,dirt*vec3(.78,.755,.72),seat*core*(.50-.22*clamp(relief,-1.0,1.0)));
    dirt=mix(dirt,pebble,face*core);
  }
  return dirt;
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
  float land=mix(graded,naturalHeight,smoothstep(.88,.985,r));
  if (!plazaVisible) return land;
  float plazaDistance=length(q);
  float plaza=mix(${centralPlaza.bed},${centralPlaza.grade},smoothstep(${(centralPlaza.radius-.13).toFixed(2)},${centralPlaza.radius},plazaDistance));
  return mix(plaza,land,smoothstep(${centralPlaza.apron},${centralPlaza.blendEnd},plazaDistance));
}
float hillShade(vec3 point) {
  float blocked=0.0;
  for(int i=1;i<=5;i++) {
    float stepSize=float(i)*.72;
    vec3 ray=point+islandSun()*stepSize;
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
  if(perspective<.5 && surface>0 && (surface<9 || surface==14) && surface!=3 && p.y<seaHeight(q,time)) discard;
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
    float shelfWidth=5.4+.70*sin(a*2.0+.4)+.43*cos(a*4.0);
    // Overlapping sandbanks change how quickly the seabed falls away.
    float bank=noise(q*.31)*.70+noise(q*.79)*.30-.50;
    float shoreFade=smoothstep(.05,1.6,distance);
    float shelf=max(0.,distance+.13+bank*2.1*shoreFade)/shelfWidth;
    float depth=1.0-exp(-shelf*shelf*.86-shelf*.24);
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
    float fresnel=waterFresnel(dot(view,normal));
    float meters=.045+9.5*pow(depth,1.16);
    vec3 transmitted=refract(-view,normal,1.0/1.333);
    vec2 seabed=q+(transmitted.xz/max(-transmitted.y,.32)-(-view).xz/max(view.y,.32))*
      (meters*.43)+slope*(.26+.42*depth);
    float ridges=sin(seabed.y*11.0+seabed.x*3.0+noise(seabed*.82)*5.5);
    float specks=causticField(seabed);
    float bottomShade=noise(seabed*1.14);
    vec3 sand=mix(vec3(.876,.755,.648),vec3(.982,.901,.784),bottomShade);
    sand+=ridges*.024+grain*.018+specks*.17*(1.0-depth);
    vec3 reflected=reflect(-view,normal);
    vec3 sky=skyIrradiance(reflected);
    vec3 water=mix(vec3(.22,.67,.71),vec3(.041,.22,.37),pow(depth,.74));
    vec3 transmission=waterTransmission(meters/max(-transmitted.y,.30));
    col=(water*(1.0-transmission)+sand*transmission)*(.91+.09*max(islandSun().y,0.0));
    col=mix(col,sky,fresnel);
    col=mix(col,vec3(1.0,.982,.971),clamp(pointerLight*.53,0.0,.78));
    float shine=islandGGX(normal,view,islandSun(),.17,.0204);
    col+=keyColor()*min(shine*.98,.60);
    if (perspective<.5) {
      float offset=(q.x+.45*q.y+5.3)/5.2;
      float sunPath=exp(-offset*offset);
      float facets=sin(dot(q,vec2(5.8,4.2))-time*2.8+3.5*ripple);
      float glitter=pow(.5+.5*facets,14.0)*(.32+.68*ripple);
      col=mix(col,vec3(1.0,.985,.935),sunPath*(.052+glitter*.23)*(1.0-.85*weather.y));
    }
    float rolling=pow(.5+.5*cos(phase),13.0)*breakers;
    float foamDist=distance+.24-.13*sin(time*.95+a*12.0)-.15*(ripple-.5);
    float foam=exp(-abs(foamDist)*15.0)*(.43+.57*ripple);
    col=mix(col,vec3(1.0,.99,.98),foam*.84+rolling*.25);
    if(pathsVisible && depth<.55) {
      vec2 shoreUV=q/vec2(24.,18.)+.5;
      float occlusion=texture2D(reefContact,shoreUV).r;
      // A thin broken wash around the real stone footprints as the swell rises.
      float wash=texture2D(reefContact,shoreUV+slope*.0013).g;
      float foamThread=wash*(.29+.41*ripple)*(.62+.38*sin(phase+time*.55));
      col*=1.-.18*occlusion;
      col=mix(col,vec3(.91,.97,.96),foamThread);
    }
    float ringA=exp(-abs(length(q-splashA.xy)-splashA.z)*13.0)*splashA.w;
    float ringB=exp(-abs(length(q-splashB.xy)-splashB.z)*13.0)*splashB.w;
    col=mix(col,vec3(1.0,.99,.98),clamp((ringA+ringB)*(.6+.4*ripple),0.0,1.0));
    col=mix(col,vec3(1.0,.985,.99),wake(q,sharkWake)*.32);
    if (perspective>.5) {
      float fog=smoothstep(13.0,53.0,length(q-camera.xz));
      col=mix(col,mix(vec3(.69,.842,.932),skyIrradiance(vec3(0.,.13,-1.)),.46),fog);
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
    vec3 light=islandSun();
    float diffuse=max(dot(normal,light),0.0);
    if (surface==1) {
      float grass=1.0-smoothstep(.862,.913,st.x+(noise(q*4.0)-.5)*.019);
      vec2 brush=q*vec2(.82,1.25);
      float patch=noise(brush*.44)*.73+noise(brush*1.46)*.27;
      float cover=meadowCover(q);
      vec3 meadow=mix(vec3(.26,.435,.245),vec3(.50,.64,.31),patch);
      // Mipmapped painted blades settle into smooth masses from above. Two scales
      // break up repetition while retaining the direction of growth near the path.
      vec2 turfUV=vec2(.93*q.x+.37*q.y,-.37*q.x+.93*q.y);
      float clump=texture2D(detailTexture,turfUV*.83).r-.5;
      float blades=texture2D(detailTexture,q*1.75).r-.5;
      meadow+=vec3(.22,.29,.095)*clump+vec3(.12,.15,.072)*blades;
      meadow=mix(meadow,meadow*vec3(.91,1.025,.89),cover*.65);
      float turfLight=meadowCanopyLight(.03+cover*.086,light,1.9,.30);
      meadow*=mix(turfLight,1.0,.48);
      vec3 beach=mix(vec3(.85,.68,.50),vec3(.98,.85,.65),(1.0-smoothstep(.89,1.035,st.x)));
      vec2 libraryShadow=abs(libraryCoordinates(q-vec2(${(libraryPose[0]+.60).toFixed(3)},${(libraryPose[2]+.51).toFixed(3)})));
      float buildingShade=1.0-.22*libraryVisible*(1.0-groundBlend(libraryShadow,vec2(.96,.87),.64));
      vec2 lingnanShadow=abs(q-vec2(${lingnanPose[0]+.62},${lingnanPose[2]+.46}));
      float lingnanShade=1.0-.23*lingnanVisible*(1.0-groundBlend(lingnanShadow,vec2(1.60,.53),.72));
      float direct=diffuse*hillShade(p)*buildingShade*lingnanShade;
      vec3 ambient=vec3(.55,.57,.57)+skyIrradiance(normal)*.31;
      col=mix(beach+grain*.014,meadow,grass)*(ambient+keyColor()*(direct*.62));
      col+=vec3(.020,.018,.001)*direct*grass;
      if(pathsVisible) {
        float trail=texture2D(pathMask,q/${trailMapWidth.toFixed(1)}+.5).r;
        if(trail>.012) {
          float tips=smoothstep(-.13,.21,blades)*.17+.045*noise(q*38.);
          if(trail<.93 && perspective>.5) {
            float teeth=1.-min(1.,abs(fract(dot(q,vec2(51.2,32.6))+noise(q*38.)*.30)-.5)*5.);
            float tuft=smoothstep(.37,.73,noise(q*17.0+8.3));
            tips+=teeth*tuft*.47*(1.-smoothstep(1.4,5.0,length(q-camera.xz)));
          }
          float coverage=smoothstep(.035,.32,trail-tips);
          vec3 earth=trailFinish(q,trail,grain)*(ambient+keyColor()*direct*.55);
          col=mix(col,earth,coverage);
        }
      }
      if(pathsVisible && st.x>.81) col*=1.-.31*texture2D(reefContact,q/vec2(24.,18.)+.5).r;
      if(treesVisible) {
        float treeShade=0.0;
        for(int i=0;i<${parkTrees.length};i++) {
          vec3 tree=treeShadows[i];
          vec2 offset=(q-tree.xy-vec2(.24,.20)*tree.z)/tree.z;
          treeShade=max(treeShade,1.0-smoothstep(.016,.20,dot(offset,offset)));
        }
        col*=1.0-treeShade*.23;
      }
    } else if(surface==41) {
      vec3 view=perspective>.5?normalize(camera-p):-forward;
      float tip=st.x*st.x;
      float canopy=meadowCanopyLight((1.0-st.x)*.14,light,2.9,.24);
      float translucency=pow(max(dot(view,light),0.0),2.0)*.28;
      float diffuseWrap=clamp((abs(dot(normal,light))+.28)/1.28,0.0,1.0);
      vec3 pigment=mix(c*.54,c*vec3(1.09,1.03,.81),tip);
      col=pigment*(.66+keyColor()*(diffuseWrap*.66+translucency)*canopy);
      col+=skyIrradiance(normal)*(.027+tip*.033);
    } else if(surface==42) {
      vec3 view=perspective>.5?normalize(camera-p):-forward;
      float dip=dot(q,vec2(.40,-.26))+.24*noise(q*2.4)+.12*st.x;
      float layer=p.y*5.60+dip;
      float bands=noise(vec2(layer*3.1,st.x))-.5;
      float fault=1.-smoothstep(.025,.102,abs(fract(layer+.05*noise(q*6.1))-.48));
      vec2 faceUV=vec2(q.x*.67+q.y*.74,p.y+.24*(q.x-q.y));
      float grain=texture2D(detailTexture,faceUV*1.47).g-.5;
      float tide=seaHeight(q,time);
      float dry=smoothstep(tide-.015,tide+.17+.046*noise(q*8.),p.y);
      float crown=smoothstep(.20,.85,normal.y)*dry;
      float mineral=noise(q*3.8+vec2(p.y*2.1,st.x))*.63+noise(q*9.2)*.37;
      float quartz=smoothstep(.49,.67,mineral)*smoothstep(-.07,.36,normal.y);
      vec3 stone=c*(.96+.17*bands+.24*grain-.083*fault);
      stone=mix(stone,vec3(.81,.72,.59),quartz*.38);
      stone=mix(stone*vec3(.70,.75,.79),stone,dry);
      stone+=vec3(.13,.092,.045)*crown;
      col=stone*(vec3(.40,.38,.37)+skyIrradiance(normal)*.32+keyColor()*diffuse*.64*hillShade(p));
      col+=keyColor()*min(.15,islandGGX(normal,view,light,mix(.22,.61,dry),.045)*.36);
      float submerged=1.-smoothstep(tide-.14,tide+.006,p.y);
      col=mix(col,vec3(.24,.58,.58)+causticField(q)*.12,submerged*.46);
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
      bool ferris=surface>=20 && surface<=22;
      bool foliage=surface==27 || surface==28;
      bool coasterSign=(surface>=29 && surface<=34) || surface==43 || surface==44;
      bool sceneryTexture=surface>=35 && surface<=40;
      vec4 texel=vec4(1.0);
      if(texturedModel || (surface==14 && c.r<0.0) || ferris || foliage || surface==19 || coasterSign || sceneryTexture) texel=texture2D(modelTexture,st);
      if(foliage && texel.a<.34) discard;
      if(surface==44 && texel.a<.46) discard;
      if(surface==22 && p.y>cabinCutaway) discard;
      if(ferris && texel.a<(surface==22 && perspective>.5 ? .88 : .40)) discard;
      vec3 base=(texturedModel || (surface==14 && c.r<0.0) || ferris || surface==19 || coasterSign || sceneryTexture)?texel.rgb:c;
      if(surface==20 || surface==21) {
        float luma=dot(base,vec3(.299,.587,.114));
        base=mix(vec3(.28,.037,.069),vec3(.84,.25,.30),smoothstep(.05,.74,luma));
        base=mix(base,texel.rgb,.16);
      }
      if(surface==22) {
        float luma=dot(base,vec3(.299,.587,.114));
        vec3 enamel=mix(vec3(.26,.13,.19),vec3(1.0,.94,.79),smoothstep(.12,.68,luma));
        base=mix(enamel,base,.37);
      }
      if(surface==44) base*=c;
      col=base*(vec3(.51,.54,.57)+skyIrradiance(normal)*.28+keyColor()*(diffuse*.55))+gloss*.20;
      if(surface==8 || (surface==14 && c.r>=0.0)) col=architectureFinish(base,normal,light);
      if(surface>=36 && surface<=40) col=mix(col,vec3(.30,.68,.80),(1.0-smoothstep(-.21,.035,p.y))*.53);
      if(coasterSign) col=mix(col,surface==44?texel.rgb*c:texel.rgb,.66);
      if(foliage) col=base*(.68+.48*max(0.0,dot(normal,light)*.63+.37))*(.83+.22*texel.r);
      if(surface==3) {
        float immersion=smoothstep(-.05,.65,seaHeight(q,time)-p.y);
        col=mix(col,vec3(.28,.59,.69),immersion*.35);
        col=mix(col,vec3(.24,.50,.66),.45*weather.y);
      }
    } else {
      float wood=noise(st*vec2(5.0,62.0))+noise(st*vec2(12.0,125.0))*.4;
      col=c*(vec3(.53,.56,.59)+skyIrradiance(normal)*.28+keyColor()*(diffuse*.55))+(.69-wood)*.095;
    }
  }
  // Broad moving cloud shadows pass across the land and water together.
  float cloudField=noise(q*.083+vec2(-time*.017,time*.006));
  float cloudShade=smoothstep(.53,.77,cloudField)*weather.z*(1.0-weather.y);
  col*=1.0-cloudShade*.21;
  if(weather.x>0.0) {
    float westernLight=exp(-abs(q.x+.53*q.y+6.5)*.17);
    col=mix(col,col*vec3(1.075,.90,.78)+vec3(.16,.060,.026)*westernLight,weather.x);
    if(surface==0) {
      float shimmer=pow(.5+.5*sin(q.y*9.4+q.x*3.1+time*2.5+noise(q*2.0)*4.0),12.0);
      col=mix(col,vec3(1.0,.69,.39),westernLight*shimmer*.52*weather.x);
    }
  }
  if(weather.y>0.0) {
    col=mix(col,col*vec3(.31,.43,.61)+vec3(.021,.046,.091),weather.y);
    if(surface==0) {
      float moonPath=exp(-abs(q.x-.30*q.y-6.0)*.34);
      float sparkle=pow(.5+.5*sin(q.y*12.1+q.x*.83-time*2.1+noise(q)*5.0),16.0);
      col+=vec3(.24,.38,.53)*moonPath*sparkle*.35*weather.y;
    }
  }
  float lampGlow=mix(.43*weather.x,.87,weather.y);
  if(lampGlow>0.0) {
    float lamps=0.0;
    for(int i=0;i<${lampSites.length};i++) {
      vec3 delta=streetLights[i]-p;
      float footprint=dot(delta.xz,delta.xz);
      lamps+=exp(-footprint*2.15)*exp(-abs(delta.y-.72)*1.45);
    }
    col+=min(lamps,1.15)*vec3(.47,.26,.073)*lampGlow;
  }
  if(surface==15) col=mix(col,min(col+vec3(.69,.48,.22),vec3(1.0,.90,.65)),st.x*lampGlow);
  if(surface==17 && c.r>1.0) col=mix(vec3(.81,.76,.57),vec3(1.0,.84,.49),lampGlow);
  if(surface==24) col=mix(vec3(1.0,.85,.56),vec3(1.0,.72,.33),weather.y);
  col=mix(col,vec3(1.0,.97,.78),landmarkLight*.21);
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

function meadowHeightAt(x, z, r) {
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

function plazaHeightAt(x,z,land) {
  const distance=Math.hypot(x,z);
  if(distance>=centralPlaza.blendEnd) return land;
  const rim=Math.min(1,Math.max(0,(distance-(centralPlaza.radius-.13))/.13));
  const plaza=centralPlaza.bed+(centralPlaza.grade-centralPlaza.bed)*rim*rim*(3-2*rim);
  const apron=Math.min(1,Math.max(0,(distance-centralPlaza.apron)/(centralPlaza.blendEnd-centralPlaza.apron)));
  return plaza+(land-plaza)*apron*apron*(3-2*apron);
}

// A level patch of turf supports all four casters. Its edge blends back into the hillside.
const clawGroundRadius=Math.hypot(clawSite.x/9.6,clawSite.z/7)/coast(Math.atan2(clawSite.z/7,clawSite.x/9.6));
const clawGrade=meadowHeightAt(clawSite.x,clawSite.z,clawGroundRadius);
function furnishedHeightAt(x,z,meadow) {
  const ground=plazaHeightAt(x,z,meadow);
  const dx=x-clawSite.x,dz=z-clawSite.z;
  if(Math.abs(dx)>=.98 || Math.abs(dz)>=.88) return ground;
  const blend=groundBlend(dx,dz,.66,.56,.32);
  return clawGrade+(ground-clawGrade)*blend;
}

function heightAt(x,z,r) {
  return furnishedHeightAt(x,z,meadowHeightAt(x,z,r));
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
      function sample(dx,dz) {
        const px=x+dx, pz=z+dz, ex=px/9.6, ez=pz/7;
        const meadow=meadowHeightAt(px,pz,Math.hypot(ex,ez)/coast(Math.atan2(ez,ex)));
        return [meadow,furnishedHeightAt(px,pz,meadow)];
      }
      const center=sample(0,0), left=sample(-.02,0), right=sample(.02,0);
      const back=sample(0,-.02), front=sample(0,.02);
      // Terrain has no painted vertex colors. Keep the original meadow height and
      // its two slopes in that channel for the cover, before the pool is shown.
      points[ring][section]=[[x,center[1],z], [left[1]-right[1],.04,back[1]-front[1]],
        [center[0],left[0]-right[0],back[0]-front[0]], [r,0]];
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

// Each animal blends four independently chosen bearings and offshore distances.
function createDolphin(index) {
  const between=(lo,hi)=>lo+(hi-lo)*Math.random();
  let direction=index?-1:1;
  let angle=(index?4.34:.98)-direction*1.7+between(-.35,.35);
  function waypoint() {
    angle+=direction*between(.55,1.16);
    return [angle,between(.32,.91)];
  }
  const points=Array.from({length:4},waypoint);
  let span=between(5.8,8.8),u=0,age=0,wait=between(3,10);
  let jumpAge=-1,duration=0,height=0,rippleAge=2,rippleX=0,rippleZ=0;
  let heading;
  function position(t) {
    const t2=t*t,t3=t*t2;
    const weights=[(1-t)**3,3*t3-6*t2+4,-3*t3+3*t2+3*t+1,t3];
    let a=0,offshore=0;
    points.forEach(([bearing,gap],i)=>{
      a+=weights[i]*bearing/6;
      offshore+=weights[i]*gap/6;
    });
    const dockGap=.76*Math.max(0,Math.cos(a-2.23))**8;
    const radius=1.07+.04*Math.sin(3*a+.5)+offshore+dockGap;
    return [9.6*radius*Math.cos(a),7*radius*Math.sin(a)];
  }
  return function step(dt,night) {
    rippleAge+=dt;
    if(!night || jumpAge>=0) {
      age+=dt;
      u+=dt*(jumpAge>=0?1.32:1)/span;
      if(u>=1) {
        u-=1;
        points.shift();
        if(Math.random()<.15) direction*=-1;
        points.push(waypoint());
        span=between(5.8,8.8);
      }
    }
    const [x,z]=position(u),[aheadX,aheadZ]=position(u+.0005);
    const course=Math.atan2(aheadZ-z,aheadX-x);
    heading??=course;
    const turn=Math.atan2(Math.sin(course-heading),Math.cos(course-heading));
    heading+=Math.max(-dt*2.3,Math.min(dt*2.3,turn));
    const depth=-.26+.065*Math.sin(age*1.25+index);
    let y=depth,pitch=.045*Math.sin(age*1.25+index);
    if(jumpAge<0 && !night) {
      wait-=dt;
      if(wait<=0) {
        jumpAge=0; duration=between(1.45,2.15); height=between(.84,1.57);
        rippleAge=0;rippleX=x;rippleZ=z;
      }
    }
    if(jumpAge>=0) {
      jumpAge+=dt;
      const fraction=Math.min(1,jumpAge/duration);
      const arc=Math.sin(Math.PI*fraction);
      y+=height*arc*arc;
      pitch+=.70*Math.sin(2*Math.PI*fraction);
      if(fraction===1) {
        jumpAge=-1; wait=between(5.2,16);
        rippleAge=0;rippleX=x;rippleZ=z;
      }
    }
    return {pose:[x,y,z,heading],pitch,
      splash:[rippleX,rippleZ,.15+rippleAge*.83,Math.max(0,1-rippleAge/1.15)]};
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

// Slowly changing courses take the float around the whole island.
function sharkCourse(time) {
  const angle=.22+time*.078+.23*Math.sin(time*.11)+.10*Math.sin(time*.37);
  const clearance=.37+.12*Math.sin(time*.16+.6)+.058*Math.cos(time*.29);
  const dockArc=Math.max(0,Math.cos(angle-2.26));
  const dockClearance=.70*dockArc**14;
  const radius=coast(angle)+clearance+dockClearance;
  return [radius*9.6*Math.cos(angle),radius*7*Math.sin(angle)];
}
function floatingShark(time) {
  const [x,z]=sharkCourse(time),[nx,nz]=sharkCourse(time+.075);
  return [x,.055+Math.sin(time*2.05)*.037,z,Math.atan2(nz-z,nx-x)];
}

// Sector lighting is baked into island coordinates. The packed vertices carry
// quantized position, normal, albedo and the glass lighting mask.
function unpackParkLighting(raw) {
  const data=new DataView(raw);
  const count=data.getUint32(0,true),indexCount=data.getUint32(4,true);
  const indexStart=8+13*count;
  if(indexStart+indexCount*4!==raw.byteLength) throw new Error('路灯场景数据不完整');
  const vertices=new Float32Array(count*11);
  for(let i=0;i<count;i++) {
    const src=8+i*13,dst=i*11;
    for(let axis=0;axis<3;axis++) {
      vertices[dst+axis]=data.getInt16(src+2*axis,true)/2400;
      vertices[dst+3+axis]=data.getInt8(src+6+axis)/127;
      vertices[dst+6+axis]=data.getUint8(src+9+axis)/255;
    }
    vertices[dst+9]=data.getUint8(src+12);
  }
  const indices=new Uint32Array(indexCount);
  for(let i=0;i<indexCount;i++) indices[i]=data.getUint32(indexStart+4*i,true);
  return {vertices,indices};
}

function createScene(createIslandRenderer,track) {
  const {uniforms,begin,finish,uploadMesh,textureAt,canvasTexture,show,clawWorld}=createIslandRenderer(
    canvas,vertexSource,fragmentSource,scheduleFrame,track
  );
  islandClawWorld=clawWorld;
  refreshBag();
  track('码头小女孩',loadDockHost(clawWorld));
  const meshes=[waterMesh(),terrain(),dock()].map(data=>uploadMesh(data));
  meshes[4]=uploadMesh(yacht());
  reefMeshes().forEach((mesh,index)=>{meshes[index+9]=uploadMesh(mesh);});
  const {grounds,tracks,signFaces,grass,pathMask}=parkMeshes();
  uniforms.pathMask.value=canvasTexture(pathMask);
  const billboard=coasterBillboard();
  meshes[45]=uploadMesh(billboard.frame);
  coasterBillboardArtwork().forEach((art,index)=>{
    const texture=canvasTexture(art);
    meshes[43+index]={...uploadMesh(index===0?billboard.face:billboard.lettering),texture};
  });
  meshes[41]=uploadMesh(grass);
  meshes[42]=uploadMesh(islandRockMesh());
  meshes[16]=uploadMesh(grounds);
  meshes[46]=uploadMesh(tracks);
  ferrisDecorations().forEach((data,index)=>{meshes[23+index]=uploadMesh(data);});

  async function sceneAsset(path) {
    const response=await fetch(path);
    if(!response.ok) throw new Error('无法读取场景资源 '+path);
    return response;
  }
  async function packedMesh(path) {
    const packed=await (await sceneAsset(path)).arrayBuffer();
    const header=new Uint8Array(packed,0,2);
    return header[0]===31 && header[1]===139
      ? new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : packed;
  }
  track('海豚',packedMesh('./materials/river-dolphin.gz').then(raw=>{
    const count=new DataView(raw).getUint32(0,true);
    const vertices=new Float32Array(raw,4,count*11);
    const indices=new Uint16Array(raw,4+vertices.byteLength);
    meshes[3]=uploadMesh(vertices,indices);
    scheduleFrame();
  }));
  track('过山车沿线路牌',Promise.all(signFaces.map(async ({vertices,image},index)=>{
      const texture=await textureAt('./coaster/signs/'+image+'.jpg');
      meshes[29+index]={...uploadMesh(vertices),texture};
      scheduleFrame();
  })));

  async function loadFrog() {
    const [raw,texture]=await Promise.all([
      packedMesh('./coaster/frog.gz'),textureAt('./coaster/frog.png')
    ]);
    if(!raw.byteLength || raw.byteLength%132) throw new Error('奶蛙车身模型数据不完整');
    meshes[19]={...uploadMesh(new Float32Array(raw)),texture};
    frogReady=true;
    scheduleFrame();
  }
  track('奶蛙车身',loadFrog());

  async function loadTrees() {
    const [raw,broad,needle]=await Promise.all([
      packedMesh('./trees/canopies.gz'),
      textureAt('./trees/spray-broad.png'),
      textureAt('./trees/spray-needle.png')
    ]);
    const header=new DataView(raw);
    let offset=0;
    const models=treePalettes.map(()=>[0,1].map(()=>{
      const count=header.getUint32(offset,true);
      offset+=4;
      if(!count || count%33 || offset+count*4>raw.byteLength) throw new Error('树木模型数据不完整');
      const data=new Float32Array(raw,offset,count);
      offset+=count*4;
      return data;
    }));
    plantedTrees(models).forEach((data,index)=>{
      meshes[26+index]={...uploadMesh(data),texture:[null,broad,needle][index]};
    });
    scheduleFrame();
  }
  track('树木',loadTrees());
  uniforms.treeShadows.value=new Float32Array(parkTrees.flatMap(([x,z,,height])=>[x,z,height]));

  async function loadFerris() {
    const [parts,textures]=await Promise.all([
      Promise.all(['base','rim','cabin'].map(async name=>{
        const raw=await packedMesh('./ferris/'+name+'.gz');
        if(!raw.byteLength || raw.byteLength%132) throw new Error('摩天轮模型数据不完整');
        return new Float32Array(raw);
      })),
      Promise.all(['frame','cabin'].map(name=>textureAt('./ferris/'+name+'.png')))
    ]);
    parts.forEach((data,index)=>{
      meshes[20+index]={...uploadMesh(data),texture:textures[index===2?1:0]};
    });
    ferrisReady=true;
    scheduleFrame();
  }
  track('摩天轮',loadFerris());
  const lampLights=lampSites.flatMap(([x,z])=>[x,groundAt(x,z)+.83,z]);
  track('路灯',packedMesh('./materials/park-lighting.gz').then(raw=>{
    const {vertices,indices}=unpackParkLighting(raw);
    meshes[15]=uploadMesh(vertices,indices);
    scheduleFrame();
  }));
  track('图书馆',fetch('./library/mesh.bin').then(response=>{
    if(!response.ok) throw new Error('无法读取图书馆模型');
    return response.arrayBuffer();
  }).then(binary=>{
    if(!binary.byteLength || binary.byteLength%132) throw new Error('图书馆模型数据不完整');
    meshes[8]=uploadMesh(new Float32Array(binary));
    scheduleFrame();
  }));

  async function loadLingnan() {
    const [binary,texture]=await Promise.all([packedMesh('./lingnan/mesh.gz'),textureAt('./lingnan/emblem.jpg')]);
    if(!binary.byteLength || binary.byteLength%132) throw new Error('岭南教学楼模型数据不完整');
    meshes[14]={...uploadMesh(new Float32Array(binary)),texture};
    scheduleFrame();
  }
  track('岭南教学楼',loadLingnan());

  track('泳圈鲨鱼',Promise.all(Array.from({length:5},async (_,index)=>{
    const path='./shark/swim-'+index;
    const [raw,texture]=await Promise.all([packedMesh(path+'.gz'),textureAt(path+'.png')]);
    if(!raw.byteLength || raw.byteLength%132) throw new Error('泳圈鲨鱼模型数据不完整');
    return {...uploadMesh(new Float32Array(raw)),texture};
  })).then(parts=>{
    parts.forEach((part,index)=>{meshes[36+index]=part;});
    scheduleFrame();
  }));

  const emptyRipples=new Float32Array(40);
  const swimmers=[createDolphin(0),createDolphin(1)];
  let previousDolphinTime;
  let reefClock=0;
  let previousReefTime;
  let wasNight=false;
  let sharkClock=0, previousSharkTime;
  return function draw(time, entrance, onFoot, fireworksAge=-1) {
    const scale = Math.min(devicePixelRatio || 1, 1.8, Math.sqrt(3900000/(innerWidth*innerHeight)));
    const width = Math.max(1,Math.round(innerWidth*scale));
    const height = Math.max(1,Math.round(innerHeight*scale));
    const aspect=width/height;
    waterView=null;
    if (onFoot) {
      const yaw=onFoot.heading??0, pitch=onFoot.tilt;
      const c=Math.cos(pitch);
      begin(width,height,onFoot.eye,[Math.cos(yaw)*c,-Math.sin(pitch),Math.sin(yaw)*c],
        onFoot.vertical??Math.max(.46,.40/aspect),true,onFoot.roll??0);
    } else {
      const pitch=entrance===1 ? .59 : .56;
      const halfWidth=entrance===1 ? Math.max(11.2,aspect*6.6)*1.07 : Math.max(aspect*8.5,13.4);
      const halfHeight=halfWidth/aspect;
      const s=Math.sin(pitch),c=Math.cos(pitch);
      const focusY=entrance===1 ? .30 : -halfHeight*.21/c;
      if(entrance===1) waterView={halfWidth,halfHeight,pitch,focusY};
      begin(width,height,[entrance===1?-.67:1.1,focusY+32*s,32*c],[0,-s,-c],halfHeight,false);
    }
    uniforms.time.value=time;
    uniforms.pointerRipples.value=waterView?rippleUniform():emptyRipples;
    const night=Boolean(waterView && selectedLighting===2);
    if(!onFoot && previousReefTime!==undefined && !night && !wasNight) {
      reefClock+=Math.max(0,time-previousReefTime);
    }
    previousReefTime=onFoot?undefined:time;
    wasNight=night;
    uniforms.reefTime.value=reefClock;
    const reef=onFoot?null:reefPoses(reefClock);
    const dolphinDt=entrance===1 && previousDolphinTime!==undefined
      ? Math.max(0,Math.min(.20,time-previousDolphinTime)) : 0;
    previousDolphinTime=entrance===1?time:undefined;
    const dolphins=swimmers.map(step=>step(dolphinDt,selectedLighting===2));
    showSleepSigns(night?reef:null,dolphins,waterView);
    updateDockHost(waterView,entrance===1,time);
    updateLandmarks(waterView,entrance===1 && !park && !islandTour);
    uniforms.splashA.value=dolphins[0].splash;
    uniforms.splashB.value=dolphins[1].splash;
    if(entrance===1 && previousSharkTime!==undefined && selectedLighting!==2 && !motion.matches) {
      sharkClock+=Math.max(0,Math.min(.10,time-previousSharkTime));
    }
    previousSharkTime=entrance===1?time:undefined;
    const shark=floatingShark(sharkClock);
    updateLandmarkGlow(performance.now());
    highlightIslandClaw(landmarkGlow[5]);
    updateSharkHotspot(waterView,entrance===1 && meshes[36]?shark:null);
    const boat=[-9.64,.12+Math.sin(time*2.7)*.027,8.56,-.86];
    uniforms.sharkWake.value.set(shark[0],shark[2],shark[3],entrance===1 && meshes[36] && selectedLighting!==2 && !motion.matches ? .55 : 0);
    const showLibrary=Boolean(meshes[8]);
    const showLingnan=Boolean(meshes[14]);
    uniforms.libraryVisible.value=Number(showLibrary);
    uniforms.lingnanVisible.value=Number(showLingnan);
    const entered=entrance===1;
    uniforms.treesVisible.value=Boolean(meshes[26]);
    const now=performance.now();
    const rides=parkModels(now);
    const mode=entered?selectedLighting:0;
    uniforms.lightingMode.value=mode;
    const {dusk,night:nightLight,cloud}=islandWeather;
    uniforms.weather.value.set(entered?dusk:0,entered?nightLight:0,entered?cloud:0);
    uniforms.streetLights.value=lampLights;
    uniforms.frogPath.value=frogPath;
    uniforms.frogDirections.value=frogDirections;
    uniforms.frogBanks.value=frogBanks;

    meshes.forEach((asset,surface)=>{
      if(surface>=20 && surface<=25 && !ferrisReady) return;
      if(surface===3) {
        for(const dolphin of dolphins) {
          if(entered) show(surface,asset,dolphin.pose,dolphin.pitch);
        }
      } else if(surface>=9 && surface<=13) {
        if(reef) for(const pose of reef[surface-9]) show(surface,asset,pose);
      } else if(surface===19) {
        const distance=coasterTravel(now);
        for(let i=0;i<frogSamples;i++) {
          const {center,forward,bank}=frogFrame(distance+frogSampleOffset(i));
          frogBanks[i]=bank;
          frogPath.set(center,i*3);
          frogDirections.set(forward,i*3);
        }
        show(surface,asset);
      } else if(surface>=20 && surface<=25) {
        const poses=rides[surface<=22?surface-20:surface-19];
        poses.forEach((pose,index)=>{
          const occupied=surface===22 && park?.mode==='wheel' && park.cabin===index && onFoot;
          show(surface,asset,pose,pose[4]??0,occupied?pose[1]-.105*wheel.heightScale:1000);
        });
      } else if(surface===8 || surface===14) {
        show(surface,asset,surface===8?libraryPose:lingnanPose);
      } else if(surface>=36 && surface<=40) {
        show(surface,asset,shark);
      } else if(surface===4) {
        show(surface,asset,boat);
      } else {
        show(surface,asset);
      }
    });
    finish(time,fireworksAge,scale,onFoot?.frontSeat);
    return entered || (uniforms.plazaVisible.value && showLibrary && showLingnan && meshes[26] && frogReady && ferrisReady);
  };
}

let draw;
let enteredAt;
let entranceReady=false;

const sky=document.querySelector('#sea-sky');
const lightingControls=document.querySelector('#lighting');
let animationFrame;
function enterIsland() {
  if (!entranceReady || contextLost || enteredAt !== undefined) return;
  enteredAt=performance.now();
  resetPrizeBag();
  islandAudio.start();
  cover.classList.add('finished');
  cover.inert=true;
  if(draw) lightingControls.hidden=false;
  canvas.setAttribute('aria-label','已登岛。自由奶蛙像高举火炬，立在环形水池中。游艇停在码头，泳圈鲨鱼在海里游动。');
  canvas.tabIndex=-1;
  canvas.focus();
  if(draw) prepareClawPage();
  scheduleFrame();
}

function scheduleFrame() {
  animationFrame ??= requestAnimationFrame(frame);
}

function frame(now) {
  animationFrame=undefined;
  if(contextLost) return;
  const age=now-started;
  const time=motion.matches?0:age/1000;
  if (enteredAt===undefined || !draw) {
    draw?.(time,0);
    if (draw && !motion.matches) scheduleFrame();
    return;
  }

  lightingControls.hidden=false;
  const fireworksAge=tickIslandTime(now);
  parkPanel.hidden=Boolean(!park || islandTour || sharkFollow || hostVisit);
  const onFoot=clawCamera()||hostCamera(now)||sharkCamera(now)||tourCamera(now)||parkCamera(now);
  updateFriend(now,true);
  sky.hidden=!onFoot;
  updatePhotoButton(fireworksAge,Boolean(onFoot));
  const takePhoto=photoRequested;
  draw(time,1,onFoot,fireworksAge);
  if(takePhoto) captureIslandPhoto();
  if (!motion.matches || park || islandTour || sharkFollow || hostVisit || fireworksAge>=0 || pointerRipples.length) scheduleFrame();
}

enter.addEventListener('click',enterIsland);
document.addEventListener('keydown',event=>{
  if(event.key==='Enter' && !event.repeat && !event.isComposing && enteredAt===undefined &&
     (event.target===document.body || event.target===document.documentElement)){
    event.preventDefault();
    enter.click();
  }
});

async function loadInterface() {
  const preview=matchMedia('(orientation: portrait)').matches?'island-preview-mobile.jpg':'island-preview.jpg';
  const urls=['./'+preview+'?v=populated','./assets/resume-portrait.jpg','./host/night-portrait.png',
    ...Array.from({length:12},(_,i)=>'./claw/sprites/'+i+'.png')];
  await Promise.all([
    ...urls.map(url=>{
      const image=new Image();
      image.src=url;
      return image.decode();
    }),
    document.fonts.load('1em "Island Hand"'),document.fonts.load('1em "Luckiest Guy"'),
    import('./claw/companion.mjs?v=rear-seat')
  ]);
}

async function start() {
  const pending=new Set();
  const jobs=[];
  let failed=false;
  function report() {
    if(failed || contextLost) return;
    const next=pending.values().next().value;
    entryStatus.textContent=next
      ? '已完成 '+(jobs.length-pending.size)+'/'+jobs.length+' 组 · 正在加载'+next+'…'
      : '正在绘制完整小岛…';
  }
  function track(name,promise) {
    pending.add(name);
    jobs.push(promise.then(()=>{
      pending.delete(name);
      report();
    },error=>{
      if(!failed) entryStatus.textContent=name+'加载失败，请重新加载。';
      failed=true;
      console.error(name,error);
    }));
  }
  try {
    if(window.islandShellErrors.length) throw new Error('页面文件加载失败');
    const {createIslandRenderer}=await import('./island-renderer.mjs?v=full-island');
    const render=createScene(createIslandRenderer,track);
    track('头像、字体和玩偶图鉴',loadInterface());
    track('娃娃机和 12 个玩偶',prepareClawPage());
    report();
    await Promise.all(jobs);
    if(failed) return;
    draw=(...args)=>{
      const visible=render(...args);
      if(visible && canvas.hidden) {
        canvas.hidden=false;
        islandPage.classList.remove('static-preview');
      }
      return visible;
    };
    if(contextLost) return;
    if(!draw(0,0)) throw new Error('场景尚未绘制完成');
    entranceReady=true;
    enter.disabled=false;
    entryStatus.parentElement.hidden=true;
    if(new URLSearchParams(location.search).get('play')==='claw') enterClawFromLink();
    scheduleFrame();
  } catch(error) {
    entranceReady=false;
    enter.disabled=true;
    entryStatus.parentElement.hidden=false;
    failed=true;
    entryStatus.textContent='无法完整打开 3D 小岛，请重新加载。';
    console.error('小岛启动失败',error);
  }
}

canvas.addEventListener('pointermove',pointAtWater);

let contextLost=false;
canvas.addEventListener('webglcontextlost',event => {
  event.preventDefault();
  canvas.hidden=true;
  sleepLayer.hidden=true;
  closeSharkView();
  sharkHotspot.hidden=true;
  islandPage.classList.add('static-preview');
  sky.hidden=true;
  contextLost=true;
  enter.disabled=true;
  entryStatus.parentElement.hidden=false;
  entryStatus.textContent='3D 画面中断，请重新加载。';
});
canvas.addEventListener('webglcontextrestored',()=>{if(enteredAt===undefined) { location.reload(); return; } contextLost=false; scheduleFrame();});
window.addEventListener('resize',() => {
  if (motion.matches) scheduleFrame();
});
motion.addEventListener('change',() => {
  scheduleFrame();
});
requestAnimationFrame(start);
