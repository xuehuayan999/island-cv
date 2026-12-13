'use strict';

function reefMeshes() {
  function rounded(mesh, center, radii, colors, roll=0) {
    const [rx,ry,rz]=radii;
    const c=Math.cos(roll),s=Math.sin(roll);
    function point(a,b) {
      const x=Math.cos(a)*Math.cos(b), y=Math.sin(b), z=Math.sin(a)*Math.cos(b);
      const px=rx*x, py=ry*y;
      const nx=x/rx, ny=y/ry;
      return [
        [center[0]+c*px-s*py,center[1]+s*px+c*py,center[2]+rz*z],
        [c*nx-s*ny,s*nx+c*ny,z/rz],
        colors[y<-.2?1:0],[0,0]
      ];
    }
    for(let j=0;j<8;j++) for(let i=0;i<14;i++) {
      const a=i*Math.PI/7,b=(j/8-.5)*Math.PI;
      const p=point(a,b), q=point(a+Math.PI/7,b), r=point(a+Math.PI/7,b+Math.PI/8), t=point(a,b+Math.PI/8);
      for(const corner of [p,q,r,p,r,t]) vertex(mesh.vertices,...corner);
    }
  }
  function solid(color) { return [color,color]; }
  const manta=modelBuilder();
  const ink=[.16,.26,.35], wing=[.29,.41,.49], silver=[.69,.74,.74];
  rounded(manta,[.02,.04,0],[.69,.13,.32],[ink,silver]);
  for(const side of [-1,1]) {
    const root=[.27,.02,0], nose=[.51,.01,side*.21], tip=[-.18,.07,side*1.31];
    const rear=[-.60,-.02,side*.26], fold=[-.09,.075,side*.58];
    for(const [a,b] of [[root,nose],[nose,tip],[tip,rear],[rear,root]]) manta.triangle(a,fold,b,wing);
    rounded(manta,[.53,.012,side*.15],[.19,.045,.065],solid(ink));
  }
  rounded(manta,[-.94,-.015,0],[.49,.028,.033],solid(ink));
  const turtle=modelBuilder();
  rounded(turtle,[0,.005,0],[.52,.21,.36],[[.49,.35,.18],[.56,.46,.29]]);
  for(const [x,y,z] of [[.26,.16,0],[0,.19,0],[-.24,.155,0],[.11,.14,.19],[-.12,.14,-.19],[.11,.14,-.19],[-.12,.14,.19]]) {
    rounded(turtle,[x,y,z],[.105,.035,.09],solid([.68,.52,.27]));
  }
  rounded(turtle,[.57,-.036,0],[.20,.11,.13],solid([.39,.49,.30]));
  for(const side of [-1,1]) {
    rounded(turtle,[.24,-.07,side*.37],[.32,.047,.135],solid([.41,.49,.31]),.45);
    rounded(turtle,[-.33,-.07,side*.30],[.20,.05,.11],solid([.41,.49,.31]),-.28);
  }
  const jelly=modelBuilder();
  rounded(jelly,[0,.12,0],[.28,.18,.28],[[.94,.74,.87],[.65,.41,.66]]);
  for(let i=0;i<7;i++) {
    const a=i*2.4;
    rounded(jelly,[Math.cos(a)*.16,-.11,Math.sin(a)*.16],[.016,.19,.018],solid([.80,.56,.77]),.19*Math.sin(a));
  }
  const fish=modelBuilder();
  rounded(fish,[.03,0,0],[.18,.075,.044],[[.54,.60,.66],[.88,.85,.71]]);
  fish.triangle([-.09,0,0],[-.24,.075,0],[-.22,-.065,0],[.74,.63,.40]);
  const coral=modelBuilder();
  const branch=[.65,.31,.37], tips=[.92,.57,.47];
  for(const [x,y,z,r,tilt] of [[0,.23,0,.32,0],[-.19,.29,.02,.24,.48],[.20,.28,0,.24,-.58],[.10,.33,.18,.24,-.18],[-.06,.29,-.19,.22,.13]]) {
    rounded(coral,[x,y,z],[.072,r,.071],[tips,branch],tilt);
  }
  rounded(coral,[0,.03,0],[.31,.074,.24],solid([.61,.45,.45]));
  return [manta,turtle,jelly,fish,coral].map(mesh=>mesh.vertices);
}

function reefPoses(time) {
  function reefPoint(angle,radius) {
    const r=radius*coast(angle);
    return [Math.cos(angle)*r*9.6,Math.sin(angle)*r*7];
  }
  function swimAround(angle,radius,depth,direction) {
    const [x,z]=reefPoint(angle,radius);
    const [nextX,nextZ]=reefPoint(angle+.01*direction,radius);
    return [x,depth,z,Math.atan2(nextZ-z,nextX-x)];
  }
  const manta=[swimAround(.66+time*.16,1.36,-.39,1),swimAround(3.67+time*.125,1.32,-.41,1),swimAround(3.1-time*.121,1.61,-.62,-1)];
  const turtle=[swimAround(2.05-time*.13,1.22,-.21,-1),swimAround(-.4-time*.11,1.30,-.23,-1),swimAround(.45+time*.094,1.56,-.53,1)];
  const jelly=[.13,1.35,2.75,4.1,5.2].map((angle,i)=>
    swimAround(angle+.065*Math.sin(time*.65+i),1.31,-.33+.075*Math.sin(time*1.8+i),1));
  for(const a of [.31,2.25,4.65]) jelly.push(swimAround(a+.06*Math.sin(time*.64+a),1.59,-.43,1));
  const fish=[];
  for(let school=0;school<5;school++) {
    const turn=school%2===1?-1:1;
    for(let i=0;i<12;i++) {
      const angle=1.04+school*2.04+turn*time*(.18+school*.033)+Math.floor(i/3)*.041;
      const width=(school<3?1.18:1.53)+(i%3)*.042+.014*Math.sin(time*2.6+i);
      fish.push(swimAround(angle,width,(school<3?-.25:-.50)-(i%4)*.035,turn));
    }
  }
  const coral=[];
  for(const [angle,spread] of [[.33,.08],[1.45,.075],[2.84,.065],[4.07,.08],[5.45,.078]]) {
    for(let i=0;i<4;i++) {
      const theta=angle+(i-1.5)*spread;
      const [x,z]=reefPoint(theta,1.16+(i%2)*.09);
      coral.push([x,-.86-(i%2)*.12,z,i*1.4]);
    }
  }
  return [manta,turtle,jelly,fish,coral];
}

const sleepLayer=document.querySelector('#sleep-signs');
const sleepSigns=Array.from({length:11},(_,index)=>{
  const sign=document.createElement('i');
  sign.className='sleep-sign';
  sign.style.setProperty('--offset',String(-index*.32)+'s');
  for(let i=0;i<3;i++) {
    const letter=document.createElement('span');
    letter.textContent='z';
    sign.append(letter);
  }
  sleepLayer.append(sign);
  return sign;
});

function showSleepSigns(reef,dolphins,view) {
  if(!reef || !view) {
    sleepLayer.hidden=true;
    return;
  }
  sleepLayer.hidden=false;
  const poses=[...reef[0],...reef[1],reef[2][1],reef[2][4],reef[3][5],...dolphins.map(item=>item.pose)];
  const pitch=view.pitch;
  poses.forEach(([x,y,z],index)=>{
    const px=.5+(x+.67)/(2*view.halfWidth);
    const py=.5-((y-view.focusY)*Math.cos(pitch)-z*Math.sin(pitch))/(2*view.halfHeight);
    const sign=sleepSigns[index];
    sign.hidden=px<.034 || px>.95 || py<.12 || py>.96;
    sign.style.left=(px*100)+'%';
    sign.style.top=(py*100)+'%';
  });
}

const pointerRipples=[];
let waterView;

function pointAtWater(event) {
  if (!waterView || event.pointerType==='touch' && !event.buttons) return;
  const bounds=canvas.getBoundingClientRect();
  const nx=(event.clientX-bounds.left)/bounds.width*2-1;
  const ny=1-(event.clientY-bounds.top)/bounds.height*2;
  const x=-.67+nx*waterView.halfWidth;
  const z=(-ny*waterView.halfHeight-waterView.focusY*Math.cos(waterView.pitch))/Math.sin(waterView.pitch);
  const ex=x/9.6,ez=z/7;
  if(Math.hypot(ex,ez)<coast(Math.atan2(ez,ex))*.996) return;
  const now=performance.now()/1000;
  const previous=pointerRipples.at(-1);
  if(previous && (now-previous.time<.045 || Math.hypot(x-previous.x,z-previous.z)<.45)) return;
  pointerRipples.push({x,z,time:now});
  islandAudio.effect('ripple');
  if(pointerRipples.length>10) pointerRipples.shift();
  scheduleFrame();
}

function rippleUniform() {
  const now=performance.now()/1000;
  while(pointerRipples.length && now-pointerRipples[0].time>1.45) pointerRipples.shift();
  const values=new Float32Array(40);
  pointerRipples.forEach(({x,z,time},i)=>values.set([x,z,now-time,1],i*4));
  return values;
}
