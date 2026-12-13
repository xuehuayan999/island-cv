'use strict';

const wheel={x:4.65,z:3.22,r:1.2435,heading:-.16,heightScale:1.28};
const wheelStep=Math.PI/8;
const wheelDuration=23;
let wheelAngleOffset=0;
let wheelClockStart;
function idleWheelAngle(now) {
  wheelClockStart??=now;
  return motion.matches?wheelAngleOffset:wheelAngleOffset+(now-wheelClockStart)*.00012;
}
const coaster={x:4.50,z:-2.18,rx:2.55,rz:1.48};
const coasterStart=Math.PI/2;

const frogSamples=17;
const frogHalfLength=.82;
let frogReady=false;
const gates=[[3.55,3.95],[4.50,-.29],clawGate];
// Tree positions frame the shore and footpaths without masking the two rides.
const parkTrees=[
  [-7.05,-.90,0,1.18,.43],[-5.43,-2.92,2,1.24,1.02],[-3.90,-3.87,1,1.12,2.3],
  [.97,-4.36,2,1.30,2.8],[3.10,-4.44,4,1.15,.85],[6.96,1.10,4,1.14,1.85],
  [7.20,.22,0,1.22,1.1],[6.50,2.00,1,1.02,2.95],
  [-1.20,5.25,3,1.10,.30],[1.65,5.18,3,.91,2.7],
  // A loose grove behind the library, with an opening toward its entrance.
  [-6.17,-1.88,1,.91,1.7],[-6.83,-1.67,4,.75,2.5],[-4.81,-3.36,0,.92,3.9],
  // Groups on either side of the inland path leave the center open.
  [-3.54,-.66,0,1.26,.82],[-4.24,-.98,1,.88,2.4],[-3.89,.08,1,.79,5.3],
  [1.25,-3.61,1,1.12,3.4],[1.55,-2.98,2,.89,1.6],
  // Low trees mark the meadow and the waterfront.
  [-2.71,2.84,1,.86,4.5],[-2.02,5.06,3,.72,2.15]
];
const treePalettes=[
  [[.21,.35,.25],[.55,.71,.38]],
  [[.24,.38,.28],[.65,.74,.43]],
  [[.15,.32,.27],[.44,.62,.40]],
  [[.49,.27,.36],[.98,.77,.80]],
  [[.18,.34,.29],[.47,.65,.47]]
];
function plantedTrees(models) {
  const batches=[[],[],[]];
  for(const [x,z,variant,height,angle] of parkTrees) {
    const y=groundAt(x,z)-.015, c=Math.cos(angle), s=Math.sin(angle);
    const [wood,leaves]=models[variant];
    const [shade,tip]=treePalettes[variant];
    const needle=variant===2 || variant===4;
    for(const [data,batch] of [[wood,0],[leaves,needle?2:1]]) {
      for(let i=0;i<data.length;i+=11) {
        const [px,py,pz,nx,ny,nz,value,,,u,v]=data.subarray(i,i+11);
        const brightness=Math.min(1,Math.max(0,value*2.25-.12));
        const color=batch?shade.map((channel,j)=>channel+(tip[j]-channel)*brightness):
          [.40*value,.27*value,.17*value];
        vertex(batches[batch],[x+height*(px*c-pz*s),y+height*py,z+height*(px*s+pz*c)],
          [nx*c-nz*s,ny,nx*s+nz*c],color,[u,v]);
      }
    }
  }
  return batches;
}
const parkBenches=[[-2.91,5.04],[1.75,3.71],[3.18,1.98]];
const parkPanel=document.querySelector('#park-panel');
const parkStatus=document.querySelector('#park-status');
const parkAction=document.querySelector('#park-action');
const parkBack=document.querySelector('#park-back');
const walkResume=document.querySelector('#walk-resume');
const wheelLookHint=document.querySelector('#wheel-look-hint');
let wheelDrag;
const parkKeys=new Set();
const padPointers=new Map();
function clearParkKeys() {
  parkKeys.clear();
  padPointers.clear();
}
function keyHeld(key) {
  return parkKeys.has(key) || [...padPointers.values()].includes(key);
}
function jumpOnFoot() {
  if(park?.mode==='walk' && park.jumpStarted===undefined) {
    park.jumpStarted=performance.now();
    scheduleFrame();
  }
}
let ferrisReady=false;
let park=null;
let parkPrevious;
function parkTransition() {
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelector('#cut').animate([{opacity:.78},{opacity:0}],{duration:370,easing:'ease-out'});
  }
}

function groundAt(x,z) {
  const ex=x/9.6,ez=z/7;
  return heightAt(x,z,Math.hypot(ex,ez)/coast(Math.atan2(ez,ex)));
}
// The promenade bends inward beside the coaster fence to keep the entire loop walkable.
function plazaWalkSection(angle) {
  const pinch=(.5+.5*Math.cos(angle+.64))**11;
  const point=offset=>[(centralPlaza.radius+offset)*Math.cos(angle),(centralPlaza.radius+offset)*Math.sin(angle)];
  return [point(.21-.19*pinch),point(.60-.40*pinch)];
}

function wheelBase() { return groundAt(wheel.x,wheel.z)+1.42016*wheel.heightScale; }
// Periodic cubic B-spline: the station, crest and offshore turn share a continuous curvature.
const railKnots=[
  [4.50,1.36,-.70],[3.43,1.36,-.70],[2.52,1.58,-1.02],[1.98,1.96,-1.96],
  [2.04,2.46,-2.92],[2.86,3.04,-3.53],[4.06,3.62,-3.86],[5.12,4.12,-4.26],
  [5.94,4.20,-4.87],[6.64,1.78,-5.65],[7.77,.89,-6.83],[9.40,.76,-7.33],
  [11.06,.76,-7.04],[12.26,.79,-5.92],[12.52,.81,-4.43],[11.92,.83,-3.22],
  [10.64,.88,-2.45],[9.28,1.04,-1.91],[8.13,1.19,-1.49],[6.89,1.33,-.97],
  [5.57,1.36,-.70]
];
const railSections=railKnots.length;
const railSectionAngle=2*Math.PI/railSections;
function railSection(t) {
  const u=(t-coasterStart)/railSectionAngle;
  return (u%railSections+railSections)%railSections;
}
function rail(t) {
  const section=railSection(t),i=Math.floor(section),u=section-i,v=1-u;
  const weights=[v*v*v,4-6*u*u+3*u*u*u,1+3*u+3*u*u-3*u*u*u,u*u*u];
  const p=[0,0,0];
  for(let j=0;j<4;j++) {
    const knot=railKnots[(i+j+railSections-1)%railSections], w=weights[j]/6;
    for(let axis=0;axis<3;axis++) p[axis]+=w*knot[axis];
  }
  return p;
}
function turnBlend(x) {
  const u=Math.max(0,Math.min(1,x));
  return u*u*(3-2*u);
}
function railBank(t) {
  const s=railSection(t);
  return .17*turnBlend((s-9.5)/2)*(1-turnBlend((s-14)/2));
}
function railDirection(t,span=.012) {
  const a=rail(t-span),b=rail(t+span);
  const delta=b.map((value,i)=>value-a[i]);
  const length=Math.hypot(...delta);
  return delta.map(value=>value/length);
}

const railSteps=512;
const railLengths=new Float64Array(railSteps+1);
function prepareRailLengths() {
  let previous=rail(coasterStart);
  for(let i=1;i<=railSteps;i++) {
    const point=rail(coasterStart+i*2*Math.PI/railSteps);
    railLengths[i]=railLengths[i-1]+Math.hypot(...point.map((value,j)=>value-previous[j]));
    previous=point;
  }
}
prepareRailLengths();

function railAtDistance(distance) {
  const length=railLengths[railSteps];
  const target=((distance%length)+length)%length;
  let low=0,high=railSteps;
  while(high-low>1) {
    const mid=(low+high)>>1;
    if(railLengths[mid]<=target) low=mid;
    else high=mid;
  }
  const fraction=(target-railLengths[low])/(railLengths[high]-railLengths[low]);
  return coasterStart+(low+fraction)*2*Math.PI/railSteps;
}

function bankedUp(forward,bank) {
  const [x,y,z]=forward, h=Math.hypot(x,z), c=Math.cos(bank), s=Math.sin(bank);
  return [(-x*y*c-z*s)/h,h*c,(-z*y*c+x*s)/h];
}
function frogFrame(distance) {
  const t=railAtDistance(distance);
  const center=rail(t),forward=railDirection(t);
  const bank=railBank(t);
  return {center,forward,up:bankedUp(forward,bank),bank};
}

const frogSampleOffset=index=>frogHalfLength*(2*index/(frogSamples-1)-1);

// Match the train vertex shader: adjacent rail samples bend the mesh as it goes around curves.
function frogCarFrame(distance,offset) {
  const sample=(offset/frogHalfLength*.5+.5)*(frogSamples-1);
  const index=Math.min(Math.floor(sample),frogSamples-2);
  const fraction=sample-index;
  const a=frogFrame(distance+frogSampleOffset(index));
  const b=frogFrame(distance+frogSampleOffset(index+1));
  const lerp=(first,second)=>first.map((v,i)=>v+(second[i]-v)*fraction);
  const axis=lerp(a.forward,b.forward);
  const length=Math.hypot(...axis);
  const forward=axis.map(v=>v/length);
  const bank=a.bank+(b.bank-a.bank)*fraction;
  return {center:lerp(a.center,b.center),forward,up:bankedUp(forward,bank),bank};
}

const frogPath=new Float32Array(frogSamples*3);
const frogDirections=new Float32Array(frogSamples*3);
const frogBanks=new Float32Array(frogSamples);
// Integrate the speed once in distance space. All seats, riders and views use the same clock.
const rideTimes=new Float64Array(railSteps+1), rideSpeeds=new Float64Array(railSteps+1);
function prepareRideTiming() {
  const length=railLengths[railSteps];
  let lastY=rail(coasterStart)[1];
  for(let i=1;i<=railSteps;i++) {
    const s=i/railSteps*railSections,d=railLengths[i],ds=d-railLengths[i-1];
    const y=rail(coasterStart+s*railSectionAngle)[1],prev=rideSpeeds[i-1];
    const squared=prev*prev+2*(3.6*(lastY-y)-(.036+.024*prev*prev)*ds);
    const gravitySpeed=Math.sqrt(Math.max(.55*.55,squared));
    const lift=.87-.17*turnBlend((s-6.7)/.95);
    const release=turnBlend((s-7.5)/.85);
    const brake=turnBlend((s-14.7)/2.7);
    const target=(lift+(gravitySpeed-lift)*release)*(1-brake)+.78*brake;
    const stationLimit=Math.sqrt(2*.52*Math.min(d,length-d));
    rideSpeeds[i]=Math.min(target,stationLimit);
    rideTimes[i]=rideTimes[i-1]+2*ds/(prev+rideSpeeds[i]);
    lastY=y;
  }
}
prepareRideTiming();
const coasterDuration=rideTimes[railSteps];
function coasterTravel(now) {
  if(park?.mode!=='coaster') return 0;
  const t=(now-park.started)/1000;
  if(t<=0) return 0;
  if(t>=coasterDuration) return railLengths[railSteps];
  let lo=0,hi=railSteps;
  while(hi-lo>1) {
    const mid=(hi+lo)>>1;
    if(rideTimes[mid]<=t) lo=mid; else hi=mid;
  }
  const dt=t-rideTimes[lo],u=dt/(rideTimes[hi]-rideTimes[lo]);
  return railLengths[lo]+dt*(rideSpeeds[lo]+.5*u*(rideSpeeds[hi]-rideSpeeds[lo]));
}

const coasterSignSpecs=[
  [.72,1206,1121,1],[2.05,1206,1208,2],[3.55,1206,1402,3],
  [5.25,904,1122,5],[18.75,1206,1190,4],[20.30,904,1104,6]
];
function coasterSignLayout() {
  return coasterSignSpecs.map(([section,pixelsWide,pixelsHigh,image])=>{
    const t=coasterStart+section*railSectionAngle;
    const [x,y,z]=rail(t),[dx,,dz]=railDirection(t);
    const h=Math.hypot(dx,dz);
    const featured=image===4, height=featured?.94:.59;
    const offset=featured?.93:.75;
    const center=[x-dz/h*offset,y+(featured?.62:.44),z+dx/h*offset];
    const approach=rail(t-(featured?2.05:.90)*railSectionAngle);
    const nx=approach[0]-center[0],nz=approach[2]-center[2],length=Math.hypot(nx,nz);
    const normal=[nx/length,0,nz/length];
    return {center,normal,image,side:[normal[2],0,-normal[0]],height,width:height*pixelsWide/pixelsHigh};
  });
}
const coasterSigns=coasterSignLayout();
const returnSign=coasterSigns.find(sign=>sign.image===4);
function signCorner({center,side,normal},x,y,depth) {
  return center.map((value,i)=>value+side[i]*x+normal[i]*depth+(i===1?y:0));
}

// The red channel records distance into the trail. Painting the whole network
// per inset makes each junction one piece and lets the actual hillside carry it.
const trailMapWidth=16;
function paintTrailMask(strips) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#000';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  const scale=canvas.width/trailMapWidth;
  ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2);
  for(let layer=0;layer<=7;layer++) {
    const inset=layer*.006;
    const shade=Math.round(255*(layer+1)/8);
    ctx.fillStyle='rgb('+shade+','+shade+','+shade+')';
    for(const {sections,closed} of strips) {
      const sides=[[],[]];
      for(const [a,b] of sections) {
        const dx=b[0]-a[0],dz=b[1]-a[1];
        const t=inset/Math.hypot(dx,dz);
        sides[0].push([a[0]+dx*t,a[1]+dz*t]);
        sides[1].push([b[0]-dx*t,b[1]-dz*t]);
      }
      ctx.beginPath();
      const trace=side=>{
        ctx.moveTo(...side[0]);
        for(let i=1;i<side.length;i++) ctx.lineTo(...side[i]);
        ctx.closePath();
      };
      if(closed) {
        trace(sides[0]);trace(sides[1]);
        ctx.fill('evenodd');
      } else {
        trace(sides[0].concat(sides[1].reverse()));
        ctx.fill();
        for(const [a,b] of [sections[0],sections[sections.length-1]]) {
          ctx.beginPath();
          ctx.arc((a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(b[0]-a[0],b[1]-a[1])/2-inset,0,2*Math.PI);
          ctx.fill();
        }
      }
    }
  }
  return canvas;
}

function parkMeshes() {
  const skyRail=[.48,.69,.85], milkSupport=[.95,.80,.50], mintTie=[.44,.69,.55];
  const cream=[.96,.85,.68], rose=[.76,.39,.35], sage=[.46,.62,.43];
  const wood=[.68,.46,.29], iron=[.29,.31,.24];
  const world=modelBuilder(), grass=[];
  function box(mesh,x,y,z,w,h,d,color) {
    const a=[x-w/2,y,z-d/2],b=[x-w/2,y,z+d/2],c=[x+w/2,y,z+d/2],e=[x+w/2,y,z-d/2];
    const top=p=>[p[0],y+h,p[2]];
    mesh.quad(top(a),top(b),top(c),top(e),color);
    for(const [p,q] of [[a,b],[b,c],[c,e],[e,a]]) mesh.quad(p,q,top(q),top(p),color);
  }
  function bar(mesh,a,b,width,color) {
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    const length=Math.hypot(dx,dy,dz);
    if(length<.001) return;
    const horizontal=Math.hypot(dx,dz);
    const u=horizontal>.001?[-dz/horizontal,0,dx/horizontal]:[1,0,0];
    const v=[dy*u[2]-dz*u[1],dz*u[0]-dx*u[2],dx*u[1]-dy*u[0]].map(n=>n/length);
    const ring=p=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>p.map((n,k)=>n+(u[k]*i+v[k]*j)*width/2));
    const r=ring(a),s=ring(b);
    for(let i=0;i<4;i++) mesh.quad(r[i],r[(i+1)%4],s[(i+1)%4],s[i],color);
  }
  const tracks=modelBuilder();
  const railSide=(t,side,drop=0)=>{
    const p=rail(t),axis=railDirection(t),up=bankedUp(axis,railBank(t));
    const across=[axis[1]*up[2]-axis[2]*up[1],axis[2]*up[0]-axis[0]*up[2],axis[0]*up[1]-axis[1]*up[0]];
    return p.map((n,i)=>n+across[i]*side*.065-up[i]*drop);
  };
  const slices=320,sides=8;
  function tubeRing(t,side,drop,radius) {
    const center=railSide(t,side,drop);
    const up=bankedUp(railDirection(t),railBank(t));
    const outside=railSide(t,side+1,drop);
    const across=center.map((v,i)=>(outside[i]-v)/.065);
    return Array.from({length:sides},(_,j)=>{
      const a=j*2*Math.PI/sides;
      return center.map((v,i)=>v+radius*(Math.cos(a)*across[i]+Math.sin(a)*up[i]));
    });
  }
  function steelTube(a,b,r,color) {
    const axis=b.map((v,i)=>v-a[i]), length=Math.hypot(...axis);
    if(length<.001) return;
    const n=axis.map(v=>v/length),h=Math.hypot(n[0],n[2]);
    const u=h>.001?[-n[2]/h,0,n[0]/h]:[1,0,0];
    const v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];
    const ring=point=>Array.from({length:10},(_,j)=>point.map((p,k)=>
      p+r*(u[k]*Math.cos(j*Math.PI/5)+v[k]*Math.sin(j*Math.PI/5))));
    const first=ring(a),last=ring(b);
    for(let j=0;j<10;j++) tracks.quad(first[j],first[(j+1)%10],last[(j+1)%10],last[j],color);
  }
  function supportFoot(x,z) {
    const y=groundAt(x,z);
    steelTube([x,y-.13,z],[x,y+.05,z],.10,[.74,.74,.66]);
    steelTube([x,y+.05,z],[x,y+.077,z],.067,mintTie);
    return [x,y+.07,z];
  }
  for(let i=0;i<slices;i++) {
    const t=railAtDistance(railLengths[railSteps]*i/slices);
    const next=railAtDistance(railLengths[railSteps]*(i+1)/slices);
    for(const side of [-1,0,1]) {
      const drop=side===0?.092:0,radius=side===0?.031:.019;
      const a=tubeRing(t,side,drop,radius),b=tubeRing(next,side,drop,radius);
      for(let j=0;j<sides;j++) {
        const k=(j+1)%sides;
        tracks.quad(a[j],a[k],b[k],b[j],side===0?mintTie:skyRail);
      }
    }
    if(i%4===0) for(const side of [-1,1]) bar(tracks,railSide(t,side,.012),railSide(t,0,.09),.027,mintTie);
    if(i%10===0) {
      const saddle=railSide(t,0,.12),height=saddle[1]-groundAt(saddle[0],saddle[2]);
      if(height>1.28) {
        const spread=Math.min(.48,.22+.075*height);
        const feet=[-1,1].map(side=>{
          const [x,,z]=railSide(t,side*spread/.065);
          const foot=supportFoot(x,z);
          steelTube(foot,saddle,.047,milkSupport);
          return foot;
        });
        const along=(foot,f)=>foot.map((value,k)=>value+(saddle[k]-value)*f);
        steelTube(along(feet[0],.10),along(feet[1],.50),.019,mintTie);
        steelTube(along(feet[1],.10),along(feet[0],.50),.019,mintTie);
      } else {
        const [x,y,z]=saddle;
        const foot=supportFoot(x,z);
        steelTube(foot,saddle,.054,milkSupport);
        steelTube([x,y-.055,z],saddle,.068,mintTie);
      }
      for(const side of [-1,1]) steelTube(saddle,railSide(t,side,.018),.025,mintTie);
    }
  }
  const station=rail(coasterStart);
  box(tracks,station[0],station[1]-.16,station[2]+.24,1.28,.09,.30,wood);
  for(const offset of [-.52,.52]) {
    const x=station[0]+offset,z=station[2]+.29;
    bar(tracks,[x,groundAt(x,z)-.025,z],[x,station[1]-.13,z],.065,milkSupport);
  }

  const signFaces=coasterSigns.map(sign=>{
    const face=modelBuilder(), frame=[.46,.67,.56], back=[.94,.83,.59];
    const {width,height,normal}=sign;
    const corners=(w,h,d)=>[
      signCorner(sign,-w/2,h/2,d),signCorner(sign,w/2,h/2,d),
      signCorner(sign,w/2,-h/2,d),signCorner(sign,-w/2,-h/2,d)
    ];
    const rear=corners(width+.063,height+.063,-.035);
    const outer=corners(width+.063,height+.063,.013);
    const points=corners(width,height,.023);
    tracks.quad(...rear,back);
    for(let i=0;i<4;i++) {
      const next=(i+1)%4;
      tracks.quad(outer[next],outer[i],rear[i],rear[next],frame);
      tracks.quad(points[next],points[i],outer[i],outer[next],frame);
    }
    for(const offset of [-.31,.31]) {
      const [x,y,z]=signCorner(sign,width*offset,-height/2,-.015);
      bar(tracks,[x,groundAt(x,z)-.055,z],[x,y+.10,z],.051,frame);
    }
    const uv=[[0,0],[1,0],[1,1],[0,1]];
    for(const i of [0,1,2,0,2,3]) vertex(face.vertices,points[i],normal,[1,1,1],uv[i]);
    return {vertices:face.vertices,image:sign.image};
  });

  const pathSamples=[], trailStrips=[];
  function footpath(points) {
    const sections=[];
    for(let i=0;i<points.length-1;i++) {
      const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
      for(let j=0;j<=9;j++) {
        const t=j/9;
        const point=b.map((v,k)=>.5*(2*v+(-a[k]+c[k])*t+
          (2*a[k]-5*v+4*c[k]-d[k])*t*t+(-a[k]+3*v-3*c[k]+d[k])*t*t*t));
        pathSamples.push(point);
        const tangent=b.map((v,k)=>.5*(-a[k]+c[k]+2*(2*a[k]-5*v+4*c[k]-d[k])*t+
          3*(-a[k]+3*v-3*c[k]+d[k])*t*t));
        const length=Math.hypot(...tangent);
        if(j || !i) sections.push([1,-1].map(side=>[
          point[0]-tangent[1]/length*.18*side,
          point[1]+tangent[0]/length*.18*side
        ]));
      }
    }
    trailStrips.push({sections,closed:false});
  }
  // A continuous level path frames the circular water, with branches to each entrance.
  const promenade=[];
  for(let i=0;i<128;i++) {
    const band=plazaWalkSection(i*Math.PI/64);
    pathSamples.push([(band[0][0]+band[1][0])/2,(band[0][1]+band[1][1])/2]);
    promenade.push(band);
  }
  trailStrips.push({sections:promenade,closed:true});
  footpath([[-5,5.1],[-4.4,4.85],[-3.7,4.52],[-2.8,4.34],[-1.8,4.3],[-.8,4.40],[.1,4.50],[1.3,4.38],[2.3,4.12],[3.55,3.95]]);
  footpath([[2.3,4.12],[2.17,3.49],[1.95,2.87],[1.63,2.03]]);
  footpath([[2.44,.75],[2.88,.64],[3.53,.25],[4.50,-.29]]);
  footpath([[-4.4,4.85],[-4.9,4.27],[-5.26,3.65],[-5.58,2.91],[-5.6,2.45]]);
  footpath([[-.8,4.4],[-1.07,3.68],[-1.39,2.90],[-1.66,2.01]]);
  footpath([[-.92,-2.44],[-1.07,-2.78],[-1.19,-3.10]]);
  footpath([[-2.46,.85],[-3.19,1.19],[-4.05,1.78],[-4.74,2.49],[-5.34,3.45]]);
  function fence(cx,cz,rx,rz,gap,count) {
    let previous=null;
    for(let i=0;i<=count;i++) {
      const a=gap+.31+i*(Math.PI*2-.62)/count;
      const x=cx+rx*Math.cos(a),z=cz+rz*Math.sin(a),y=groundAt(x,z);
      box(world,x,y,z,.054,.24,.054,cream);
      if(previous) for(const h of [.07,.17]) bar(world,[previous[0],previous[1]+h,previous[2]],[x,y+h,z],.031,cream);
      previous=[x,y,z];
    }
  }
  fence(wheel.x,wheel.z,1.53,.95,2.56,23);
  fence(coaster.x,coaster.z,2.78,1.72,Math.PI/2,29);

  function foliage(x,y,z,r,color) {
    function crown(a,b) {
      const irregular=1+.065*Math.cos(a*5.0+b*4.0);
      const nx=Math.cos(a)*Math.cos(b),ny=Math.sin(b),nz=Math.sin(a)*Math.cos(b);
      return [[x+r*nx*irregular,y+r*ny*.70,z+r*nz*irregular],[nx,ny/.70,nz],color,[0,0]];
    }
    for(let row=0;row<6;row++) for(let col=0;col<12;col++) {
      const a=col*Math.PI/6,b=(row/6-.5)*Math.PI;
      const p=crown(a,b),q=crown(a+Math.PI/6,b),w=crown(a+Math.PI/6,b+Math.PI/6),e=crown(a,b+Math.PI/6);
      for(const point of [p,q,w,p,w,e]) vertex(world.vertices,...point);
    }
  }
  for(const [x,z] of [[-3.6,4.22],[.6,4.77],[2.69,3.71],[2.36,1.41],[3.19,.21],[-2.05,-2.85],[-5.53,2.23],[5.93,3.44]]) {
    for(let i=0;i<10;i++) {
      const a=i*2.399,d=.06+.025*i,xx=x+Math.cos(a)*d,zz=z+Math.sin(a)*d,y=groundAt(xx,zz);
      box(world,xx,y,zz,.020,.09,.020,sage);
      foliage(xx,y+.10,zz,.045,i%3===0?rose:i%3===1?[.89,.59,.68]:[.93,.86,.62]);
    }
  }
  for(const [x,z] of parkBenches) {
    const y=groundAt(x,z);
    for(const offset of [-.19,.19]) box(world,x+offset,y,z,.05,.14,.20,iron);
    for(const offset of [-.064,0,.064]) box(world,x,y+.13,z+offset,.51,.033,.052,wood);
    box(world,x,y+.23,z-.10,.51,.068,.03,wood);
  }
  // Meadow patches keep the path surfaces clear, with upright growth and curved blade ends.
  function tuft(x,z,i,baseHeight) {
    if(Math.hypot(x,z)<centralPlaza.radius+.16 || parkBlocked(x,z) || pathSamples.some(([px,pz])=>(x-px)**2+(z-pz)**2<.093)) return;
    const y=groundAt(x,z)-.006;
    const stiffness=.66+.54*(.5+.5*Math.sin(i*5.17));
    for(let blade=0;blade<6;blade++) {
      const a=blade*2.399+i*1.873,sx=Math.cos(a),sz=Math.sin(a);
      const height=baseHeight*(.68+.31*Math.sin(i*.78+blade*3.12));
      const width=.006+.009*(.5+.5*Math.sin(i*2.14+blade*1.41));
      const light=.5+.5*Math.cos(i*.87+blade*.38);
      const color=[.30+.18*light,.49+.17*light,.20+.12*light];
      const n=[-sx*.67,.49,-sz*.67];
      const reach=height*(.35+.25*(blade%3));
      const rootX=x+sx*.024,rootZ=z+sz*.024;
      const p=(t,side)=>[rootX+sx*reach*t*t-sz*width*side*(1-t*.81),
        y+height*t*(1-.17*t),rootZ+sz*reach*t*t+sx*width*side*(1-t*.81)];
      const add=(t,side)=>vertex(grass,p(t,side),n,color,[t,stiffness]);
      for(const [u,v] of [[0,.43],[.43,.76]]) {
        add(u,1);add(v,1);add(u,-1);
        add(v,1);add(v,-1);add(u,-1);
      }
      add(.76,1);add(1,0);add(.76,-1);
    }
  }
  const patches=[[-3.3,2.8,1.36],[-5.0,-1.1,1.58],[-2.83,-1.8,1.51],[.18,2.70,1.13],
    [.70,-1.35,1.23],[2.62,4.97,.88],[6.52,1.10,.98],[-4.0,4.03,.70],
    [3.15,.91,.62],[-.16,5.30,.87]];
  patches.forEach(([cx,cz,radius],patch)=>{
    const count=Math.round(76+radius*53);
    for(let i=0;i<count;i++) {
      const angle=i*2.399+patch*1.32, d=radius*Math.sqrt((i+.3)/count);
      const edge=.88+.12*Math.cos(angle*4+patch);
      const x=cx+Math.cos(angle)*d*edge,z=cz+Math.sin(angle)*d*edge*.87;
      const canopy=.12+.13*(1-d/radius)+.07*(.5+.5*Math.sin(i*2.7+patch*4.31));
      tuft(x,z,i+patch*137,canopy);
    }
  });
  return {grounds:world.vertices,tracks:tracks.vertices,signFaces,grass,pathMask:paintTrailMask(trailStrips)};
}

function ferrisDecorations() {
  const badge=modelBuilder(), lights=modelBuilder(), bows=modelBuilder();
  const cream=[1,.93,.78], dark=[.13,.055,.085], red=[.69,.085,.16];
  const burgundy=[.37,.05,.10], blush=[.95,.47,.55], gold=[.99,.65,.22];
  function face(mesh,points,z,color,side) {
    const depth=mesh===badge?z+.25:z;
    const vertices=points.map(([x,y])=>[x*side,y,depth*side]);
    for(let i=1;i<vertices.length-1;i++) mesh.triangle(vertices[0],vertices[i],vertices[i+1],color);
  }
  function oval(mesh,x,y,rx,ry,z,color,side=1,angle=0) {
    const points=Array.from({length:24},(_,i)=>{
      const a=i*Math.PI/12, u=rx*Math.cos(a),v=ry*Math.sin(a);
      return [x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle)];
    });
    face(mesh,points,z,color,side);
  }
  function bow(mesh,x,y,size,z,side) {
    oval(mesh,x-size*.59,y,size*.68,size*.43,z,red,side,-.43);
    oval(mesh,x+size*.59,y,size*.68,size*.43,z,red,side,.43);
    oval(mesh,x,y,size*.34,size*.34,z+.003,burgundy,side);
  }
  for(const side of [-1,1]) {
    if(side===1) {
      oval(badge,0,0,.306,.280,.202,burgundy,side);
      oval(badge,0,0,.270,.241,.207,gold,side);
      for(const ear of [-1,1]) face(badge,[[ear*.095,.117],[ear*.209,.231],[ear*.223,.100]],.213,cream,side);
      oval(badge,0,-.014,.223,.161,.215,cream,side);
      oval(badge,-.090,.009,.042,.032,.221,dark,side,-.48);
      oval(badge,.090,.009,.042,.032,.221,dark,side,.48);
      oval(badge,0,-.035,.024,.015,.223,gold,side);
      oval(badge,-.143,-.055,.036,.014,.223,blush,side);
      oval(badge,.143,-.055,.036,.014,.223,blush,side);
      oval(badge,0,-.080,.072,.032,.223,dark,side);
      face(badge,[[-.050,-.065],[-.017,-.065],[-.034,-.099]],.227,cream,side);
      face(badge,[[.017,-.065],[.050,-.065],[.034,-.099]],.227,cream,side);
      for(const sign of [-1,1]) {
        oval(badge,sign*.197,-.029,.056,.007,.225,dark,side,sign*.22);
        oval(badge,sign*.195,-.061,.053,.007,.225,dark,side,-sign*.14);
      }
      bow(badge,.149,.125,.063,.230,side);
    }
    bow(bows,0,-.130,.032,.126,side);
    for(let i=0;i<48;i++){
      const a=i*Math.PI/24,x=1.275*Math.cos(a),y=1.275*Math.sin(a);
      oval(lights,x*side,y,.023,.023,.210,[1.2,.80,.42],side);
    }
  }
  return [badge.vertices,lights.vertices,bows.vertices];
}

const parkPoses=Array.from({length:7},()=>[]);
function parkModels(now) {
  const elapsed=park?.started===undefined?0:Math.max(0,(now-park.started)/1000);
  let angle=idleWheelAngle(now);
  if(park?.mode==='wheel') {
    const progress=Math.min(1,elapsed/wheelDuration);
    const turn=2*Math.PI-park.boardingOffset;
    angle=park.startAngle+turn*(.5-.5*Math.cos(Math.PI*progress));
  }
  const hub=wheelBase();
  const cabins=Array.from({length:16},(_,i)=>{
    const a=-Math.PI/2+i*wheelStep+angle;
    const lateral=wheel.r*Math.cos(a);
    return [wheel.x+lateral*Math.cos(wheel.heading),hub+wheel.r*Math.sin(a)*wheel.heightScale,
      wheel.z+lateral*Math.sin(wheel.heading),wheel.heading];
  });
  parkPoses[0]=[[wheel.x,hub-1.42016*wheel.heightScale,wheel.z,wheel.heading]];
  parkPoses[1]=[[wheel.x,hub,wheel.z,wheel.heading,angle]];
  parkPoses[2]=cabins;

  parkPoses[4]=[[wheel.x,hub,wheel.z,wheel.heading]];
  parkPoses[5]=parkPoses[1];
  parkPoses[6]=cabins;
  return parkPoses;
}

// Distance to the outside of each facade, including the library's rotation.
function schoolEdge(index,x,z) {
  if(index===0) {
    const dx=x-libraryPose[0],dz=z-libraryPose[2];
    return Math.max(Math.abs(dx*libraryCos+dz*librarySin)-1.26,
      Math.abs(-dx*librarySin+dz*libraryCos-.25)-1.40);
  }
  return Math.max(Math.abs(x-lingnanPose[0])-2.05,Math.abs(z-lingnanPose[2])-.97);
}
function nearbySchool(x,z) {
  const library=schoolEdge(0,x,z),lingnan=schoolEdge(1,x,z);
  if(Math.min(library,lingnan)>1.15) return -1;
  return library<=lingnan?0:1;
}
function readSchool(index) {
  const site=landmarks[index];
  walkResume.querySelector('h2').textContent=site.school;
  walkResume.querySelector('.walk-resume-details').replaceChildren(
    document.getElementById(site.resume).firstElementChild.cloneNode(true));
  clearParkKeys();
  endWheelDrag();
  walkResume.showModal();
  walkResume.scrollTop=0;
}
walkResume.addEventListener('close',()=>{
  clearParkKeys();
  canvas.focus({preventScroll:true});
  scheduleFrame();
});

function parkBlocked(x,z) {
  if(dockFooting(x,z)) return false;
  if(Math.hypot(x,z)<centralPlaza.radius+.025) return true;
  const ex=x/9.6,ez=z/7;
  if(Math.hypot(ex,ez)/coast(Math.atan2(ez,ex))>.845) return true;
  if(schoolEdge(0,x,z)<0 || schoolEdge(1,x,z)<0) return true;
  if(parkTrees.some(([tx,tz])=>Math.hypot(x-tx,z-tz)<.16)) return true;
  if(parkBenches.some(([bx,bz])=>Math.abs(x-bx)<.30 && Math.abs(z-bz)<.19)) return true;
  if(lampSites.some(([lx,lz])=>Math.hypot(x-lx,z-lz)<.145)) return true;
  if(coasterSigns.some(({center,side,normal,width})=>{
    const dx=x-center[0],dz=z-center[2];
    return Math.abs(dx*side[0]+dz*side[2])<width/2+.09 &&
      Math.abs(dx*normal[0]+dz*normal[2])<.13;
  })) return true;
  if(clawReady && Math.abs(x-clawSite.x)<.60 && Math.abs(z-clawSite.z)<.54) return true;
  if(((x-wheel.x)/1.53)**2+((z-wheel.z)/.95)**2<1.01) return true;
  return ((x-coaster.x)/2.78)**2+((z-coaster.z)/1.72)**2<1.01;
}

function parkCamera(now) {
  if(!park) return null;
  const dt=Math.min(.035,Math.max(0,(now-(parkPrevious??now))/1000));
  parkPrevious=now;
  const has=(...keys)=>Number(keys.some(keyHeld));
  if(park.mode==='walk') {
    if(walkResume.open) return park.walkView;
    const turn=has('ArrowRight')-has('ArrowLeft');
    if(turn && fireworksWatch) fireworksWatch.turning=false;
    park.heading+=turn*dt*1.8;
    const f=has('w','ArrowUp')-has('s','ArrowDown'), side=has('d')-has('a');
    const x=park.x+(Math.cos(park.heading)*f-Math.sin(park.heading)*side)*dt*1.55;
    const z=park.z+(Math.sin(park.heading)*f+Math.cos(park.heading)*side)*dt*1.55;
    if(!parkBlocked(x,park.z)) park.x=x;
    if(!parkBlocked(park.x,z)) park.z=z;
    const nearby=gates.findIndex(([x,z],index)=>[ferrisReady,frogReady,clawReady][index] && Math.hypot(x-park.x,z-park.z)<.70);
    park.nearby=nearby;
    park.school=nearby<0?nearbySchool(park.x,park.z):-1;
    const label=park.school>=0?'E · '+landmarks[park.school].name+'简历':['G · 乘坐摩天轮','G · 乘坐过山车','玩 Kitty 娃娃机'][nearby]??'';
    if(parkAction.textContent!==label) parkAction.textContent=label;
    parkAction.hidden=nearby<0 && park.school<0;
    const ground=groundAt(park.x,park.z);
    const floor=dockFooting(park.x,park.z)?Math.max(.50,ground):ground;
    const airborne=park.jumpStarted!==undefined;
    const t=airborne?Math.max(0,(now-park.jumpStarted)/1000):0;
    const lift=Math.max(0,t*(2.85-4.5*t));
    if(airborne && t>=2.85/4.5) delete park.jumpStarted;
    const cameraStep=!airborne && park.fromHost && !motion.matches && (f || side) ? .009*Math.sin(now/79) : 0;
    const eye=[park.x,floor+(park.fromHost?.86:.49)+lift+cameraStep,park.z];
    aimAtFireworks(now,eye);
    const view={eye,heading:park.heading,tilt:park.walkTilt??.13};
    park.walkView=view;
    if(!airborne && !fireworksWatch) approachClaw(view);
    return view;
  }

  if(park.boarding) {
    const age=now-park.boarding.started;
    if(age<1800) {
      parkStatus.textContent=age<1150?'同行玩偶正在先上车…':'同行玩偶已就座，即将出发';
      parkAction.hidden=true;
      const eye=park.boarding.player;
      const {p}=friendSeat(0);
      const delta=p.map((v,i)=>v-eye[i]);
      return {eye,heading:Math.atan2(delta[2],delta[0]),
        tilt:-Math.atan2(delta[1],Math.hypot(delta[0],delta[2])),vertical:.55};
    }
    park.boarding=undefined;
    park.started=now;
    parkTransition();
  }
  const elapsed=(now-park.started)/1000;
  const wheelRide=park.mode==='wheel';
  const done=elapsed>=(wheelRide?wheelDuration:coasterDuration);
  const message=done?'已到站，可以下车':wheelRide?'摩天轮 · 乘坐中':'过山车 · 行驶中';
  if(parkStatus.textContent!==message) parkStatus.textContent=message;
  parkAction.hidden=true;
  if(wheelRide){
    const [x,y,z]=parkModels(now)[2][park.cabin];
    turnWheelView(
      (has('ArrowRight','d')-has('ArrowLeft','a'))*dt*1.6,
      (has('ArrowDown','s')-has('ArrowUp','w'))*dt*1.25
    );
    return {
      eye:[x-.077*Math.sin(wheel.heading),y-.047*wheel.heightScale,z+.077*Math.cos(wheel.heading)],
      heading:park.lookHeading,tilt:park.lookTilt,vertical:.56
    };
  }
  const distance=coasterTravel(now);
  const seat=frogCarFrame(distance,.30);
  const ahead=rail(railAtDistance(distance+.92)), behind=rail(railAtDistance(distance+.12));
  const delta=ahead.map((v,i)=>v-behind[i]);
  const blend=1-Math.exp(-Math.max(0,dt)*10);
  park.lookYaw+=(park.targetYaw-park.lookYaw)*blend;
  park.lookPitch+=(park.targetPitch-park.lookPitch)*blend;
  const eye=seat.center.map((v,i)=>v+seat.up[i]*.40);
  let heading=Math.atan2(delta[2],delta[0]);
  let tilt=.055-.83*Math.atan2(delta[1],Math.hypot(delta[0],delta[2]));
  // Briefly frame the roadside picture on portrait screens, unless the rider is looking around.
  const section=railSection(railAtDistance(distance));
  const framing=turnBlend((section-15.5)/1.25)*(1-turnBlend((section-17.4)/1.15))
    *turnBlend((1.4-innerWidth/innerHeight)/.9)*(1-turnBlend(Math.abs(park.lookYaw)/.5));
  if(framing>0) {
    const [dx,dy,dz]=returnSign.center.map((value,i)=>value-eye[i]);
    const turn=Math.atan2(dz,dx)-heading;
    heading+=framing*Math.atan2(Math.sin(turn),Math.cos(turn));
    tilt+=framing*(-Math.atan2(dy,Math.hypot(dx,dz))-tilt);
  }
  return {eye,frontSeat:seat,heading:heading+park.lookYaw,tilt:tilt+park.lookPitch,
    roll:motion.matches?0:-seat.bank*.85,vertical:.63};

}

function turnWheelView(yaw,pitch) {
  park.lookHeading=(park.lookHeading+yaw)%(Math.PI*2);
  park.lookTilt=Math.max(-1.18,Math.min(1.23,park.lookTilt+pitch));
}

function endWheelDrag() {
  if(!wheelDrag) return;
  const {pointerId}=wheelDrag;
  wheelDrag=undefined;
  canvas.classList.remove('wheel-dragging');
  if(canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
}

function leavePark() {
  parkTransition();
  endWheelDrag();
  canvas.classList.remove('wheel-look');
  if(park && park.mode!=='walk') {
    if(park.mode==='wheel') {
      endWheelDrag();
      wheelLookHint.hidden=true;
      canvas.classList.remove('wheel-look');
      const now=performance.now();
      wheelAngleOffset=parkModels(now)[1][0][4]%(Math.PI*2);
      wheelClockStart=now;
    }
    const [x,z]=gates[park.nearby];
    park={mode:'walk',x,z,heading:park.mode==='coaster'?Math.PI/2:-Math.PI/2,fromHost:park.fromHost};
    parkStatus.textContent='';
    canvas.classList.add('wheel-look');
    parkBack.textContent='返回俯瞰';
    canvas.focus({preventScroll:true});
  } else {
    park=null;
    parkStatus.textContent='';
    parkAction.hidden=true;
    parkBack.hidden=true;
  }
  clearParkKeys();
  scheduleFrame();
}



function startParkWalk(x,z,heading,fromHost=false) {
  park={mode:'walk',x,z,heading,nearby:-1,fromHost};
  parkPrevious=undefined;
  clearParkKeys();
  parkStatus.textContent='';
  canvas.classList.add('wheel-look');
  parkBack.hidden=false;
  parkBack.textContent='返回俯瞰';
  canvas.focus({preventScroll:true});
  scheduleFrame();
}

parkAction.addEventListener('click',()=>{
  if(park?.mode==='walk' && park.school>=0) { readSchool(park.school); return; }
  if(park?.mode==='walk' && park.nearby===2) { openClawPage(park.walkView); return; }
  parkTransition();
  if(!park) {
    if(dockHost) startParkWalk(hostDock.x,hostDock.z,dockHeading,true);
    else startParkWalk(-4.9,4.8,-.10);
  } else if(park.mode==='walk' && park.nearby>=0) {
    endWheelDrag();
    canvas.classList.remove('wheel-look');
    park.mode=park.nearby===0?'wheel':'coaster';
    park.started=performance.now();
    if(park.mode==='wheel') {
      park.lookHeading=wheel.heading+Math.PI/2;
      park.lookTilt=.16;
      wheelLookHint.hidden=false;
      canvas.classList.add('wheel-look');
      park.startAngle=idleWheelAngle(park.started);
      const step=Math.round(park.startAngle/wheelStep);
      park.boardingOffset=park.startAngle-step*wheelStep;
      park.cabin=(((-step)%16)+16)%16;
    }
    if(park.mode==='coaster') {
      park.lookYaw=park.lookPitch=park.targetYaw=park.targetPitch=0;
      canvas.classList.add('wheel-look');
      if(startFriendBoarding(park.started)) park.started+=1800;
    }
    parkBack.textContent=park.mode==='coaster'?'G · 下车':'下车';
  }
  clearParkKeys();
  scheduleFrame();
});
parkBack.addEventListener('click',leavePark);
document.addEventListener('pointerdown',event=>{
  if(!['walk','wheel','coaster'].includes(park?.mode) || !clawPage.hidden || event.target!==canvas || !event.isPrimary || event.button!==0) return;
  if(fireworksWatch) fireworksWatch.turning=false;
  wheelDrag={pointerId:event.pointerId,x:event.clientX,y:event.clientY};
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add('wheel-dragging');
});
document.addEventListener('pointermove',event=>{
  if(!park || event.pointerId!==wheelDrag?.pointerId) return;
  const dx=event.clientX-wheelDrag.x,dy=event.clientY-wheelDrag.y;
  if(park.mode==='walk') {
    park.heading-=dx*.005;
    park.walkTilt=Math.max(-1.35,Math.min(1.22,(park.walkTilt??.13)+dy*.005));
  } else if(park.mode==='coaster') {
    park.targetYaw=Math.max(-1.6,Math.min(1.6,park.targetYaw-dx*.005));
    park.targetPitch=Math.max(-.85,Math.min(.85,park.targetPitch+dy*.005));
  } else if(park.mode==='wheel') turnWheelView(-dx*.006,-dy*.006);
  wheelDrag.x=event.clientX;
  wheelDrag.y=event.clientY;
  scheduleFrame();
});
for(const type of ['pointerup','pointercancel','lostpointercapture']) {
  document.addEventListener(type,event=>{
    if(event.pointerId===wheelDrag?.pointerId) endWheelDrag();
  });
}
window.addEventListener('keydown',event=>{
  if(!park || walkResume.open || photoPreview.open) return;
  if(!clawPage.hidden) {
    if(event.key==='Escape') closeClawPage();
    return;
  }
  if(event.key==='Escape') {
    if(!bagPanel.hidden) { closeBag(); return; }
    leavePark(); return;
  }
  if(!bagPanel.hidden || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
  const gKey=event.code==='KeyG' || event.key.toLowerCase()==='g';
  if(park.mode==='coaster' && gKey) {
    event.preventDefault();
    if(!event.repeat) leavePark();
    return;
  }
  const rideGate=park.nearby===0 || park.nearby===1;
  const operate=rideGate?gKey:(park.nearby===2 || park.school>=0) && event.code==='KeyE';
  if(park.mode==='walk' && operate && !parkAction.hidden) {
    event.preventDefault();
    if(!event.repeat) parkAction.click();
    return;
  }
  if(park.mode==='walk' && event.code==='Space' && !event.target.closest?.('button,input,select,textarea,a,summary')) {
    event.preventDefault();
    parkKeys.add('Space');
    if(!event.repeat) jumpOnFoot();
    return;
  }
  const key=event.key.length===1?event.key.toLowerCase():event.key;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(key)){
    parkKeys.add(key);
    event.preventDefault();
  }
});
window.addEventListener('keyup',event=>parkKeys.delete(event.code==='Space'?'Space':event.key.length===1?event.key.toLowerCase():event.key),true);
document.addEventListener('visibilitychange',()=>{if(document.hidden) clearParkKeys();});
window.addEventListener('blur',()=>{
  clearParkKeys();
  endWheelDrag();
});
