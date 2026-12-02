'use strict';

const wheel={x:4.65,z:3.22,r:1.24};
const coaster={x:4.50,z:-2.18,rx:2.55,rz:1.48};
const gates=[[3.55,3.95],[4.50,-.29]];
const parkTrees=[[-7.05,-.9],[-5.43,-2.92],[-3.9,-3.87],[.97,-4.36],[3.1,-4.44],[6.1,-4.1],[7.2,.22],[6.5,2.0],[-1.2,5.25],[1.65,5.18]];
const parkBenches=[[-2.91,5.04],[1.16,3.71],[3.18,1.98]];
const parkPanel=document.querySelector('#park-panel');
const parkStatus=document.querySelector('#park-status');
const parkAction=document.querySelector('#park-action');
const parkBack=document.querySelector('#park-back');
const parkKeys=new Set();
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
function wheelBase() { return groundAt(wheel.x,wheel.z)+1.66; }
function rail(t) {
  return [coaster.x+coaster.rx*Math.cos(t),1.42+.91*(.5+.5*Math.cos(t+.7))**2+.24*Math.sin(2*t)**2+.74*((1-Math.cos(t))/2)**4,
    coaster.z+coaster.rz*Math.sin(t)];
}
function railAngle(t) {
  const a=rail(t-.015),b=rail(t+.015);
  return Math.atan2(b[2]-a[2],b[0]-a[0]);
}

function parkMeshes() {
  const cream=[.96,.85,.68], rose=[.76,.39,.35], sage=[.46,.62,.43], brass=[.94,.66,.33];
  const wood=[.68,.46,.29], path=[.89,.76,.58], iron=[.29,.31,.24];
  const world=modelBuilder(), rim=modelBuilder(), cabin=modelBuilder(), train=modelBuilder();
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
  const wheelY=wheelBase();
  for(const z of [wheel.z-.40,wheel.z+.40]) {
    for(const x of [wheel.x-.76,wheel.x+.76]) {
      const y=groundAt(x,z);
      box(world,x,y-.025,z,.26,.10,.24,cream);
      bar(world,[x,y+.07,z],[wheel.x,wheelY,z],.12,cream);
    }
    bar(world,[wheel.x-.53,wheelY-.78,z],[wheel.x+.53,wheelY-.78,z],.07,rose);
  }
  bar(world,[wheel.x,wheelY,wheel.z-.62],[wheel.x,wheelY,wheel.z+.62],.18,brass);
  const circle=(i,z)=>[wheel.r*Math.cos(i*Math.PI/24),wheel.r*Math.sin(i*Math.PI/24),z];
  for(let i=0;i<48;i++) for(const z of [-.095,.095]) {
    bar(rim,circle(i,z),circle(i+1,z),.052,cream);
    if(i%4===0) box(rim,...circle(i,z),.066,.065,.068,[1.12,.76,.39]);
    if(i%6===0) bar(rim,[0,0,z],circle(i,z),.034,rose);
  }
  for(const z of [-.22,.22]) {
    box(cabin,0,-.56,z,.55,.16,.065,rose);
    box(cabin,0,-.36,z,.54,.032,.045,cream);
    for(const x of [-.255,.255]) box(cabin,x,-.57,z,.038,.48,.045,cream);
  }
  box(cabin,0,-.59,0,.55,.06,.49,sage);
  box(cabin,0,-.11,0,.60,.08,.51,cream);
  box(cabin,0,-.042,0,.065,.10,.065,brass);
  box(cabin,-.12,-.52,0,.13,.12,.33,sage);

  const railSide=(t,side)=>{
    const p=rail(t),a=railAngle(t);
    return [p[0]-Math.sin(a)*side*.14,p[1],p[2]+Math.cos(a)*side*.14];
  };
  const start=Math.PI/2;
  for(let i=0;i<128;i++) {
    const t=start+i*Math.PI/64,next=t+Math.PI/64;
    for(const side of [-1,1]) bar(world,railSide(t,side),railSide(next,side),.037,rose);
    if(i%2===0) bar(world,railSide(t,-1.36),railSide(t,1.36),.043,cream);
    if(i%8===0) {
      for(const side of [-1,1]) {
        const [x,y,z]=railSide(t,side);
        bar(world,[x,groundAt(x,z)-.04,z],[x,y-.03,z],.06,cream);
      }
    }
  }
  const station=rail(start);
  box(world,station[0],station[1]-.16,station[2]+.27,1.07,.09,.29,wood);
  box(train,0,-.09,0,.53,.135,.31,sage);
  box(train,.19,.02,0,.17,.075,.33,sage);
  box(train,-.13,.02,0,.095,.20,.30,cream);
  for(const z of [-.135,.135]) box(train,0,.02,z,.41,.09,.04,brass);

  function footpath(points) {
    let previous;
    for(let i=0;i<points.length-1;i++) {
      const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
      for(let j=0;j<=9;j++) {
        const t=j/9;
        const point=b.map((v,k)=>.5*(2*v+(-a[k]+c[k])*t+
          (2*a[k]-5*v+4*c[k]-d[k])*t*t+(-a[k]+3*v-3*c[k]+d[k])*t*t*t));
        const tangent=b.map((v,k)=>.5*(-a[k]+c[k]+2*(2*a[k]-5*v+4*c[k]-d[k])*t+
          3*(-a[k]+3*v-3*c[k]+d[k])*t*t));
        const length=Math.hypot(...tangent);
        const section=[1,-1].map(side=>{
          const x=point[0]-tangent[1]/length*.18*side;
          const z=point[1]+tangent[0]/length*.18*side;
          return [x,groundAt(x,z)+.028,z];
        });
        if(previous && j!==0) world.quad(previous[1],previous[0],section[0],section[1],path);
        previous=section;
      }
    }
  }
  footpath([[-5,5.1],[-4.4,4.85],[-3.7,4.52],[-2.8,4.34],[-1.8,4.3],[-.8,4.40],[.1,4.50],[1.3,4.38],[2.3,4.12],[3.55,3.95]]);
  footpath([[2.3,4.12],[2.00,3.55],[1.81,2.82],[1.88,2],[2.20,1.27],[2.76,.60],[3.59,.08],[4.50,-.29]]);
  footpath([[-4.4,4.85],[-4.9,4.27],[-5.26,3.65],[-5.58,2.91],[-5.6,2.45]]);
  footpath([[-.8,4.4],[-1.1,3.52],[-1.35,2.68],[-1.38,1.6],[-1.1,.5],[-.85,-.52],[-1,-1.49],[-1.19,-3.33]]);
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
  for(const [x,z] of parkTrees) {
    const y=groundAt(x,z);
    bar(world,[x,y,z],[x+.06,y+.63,z],.075,wood);
    foliage(x,y+.63,z,.30,sage);
    foliage(x+.15,y+.76,z+.09,.32,[.57,.67,.36]);
    foliage(x-.13,y+.82,z-.11,.27,[.49,.60,.31]);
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
  for(const [centerX,centerZ] of [[-3.3,2.8],[-5.1,-1.1],[-2.8,-1.7],[.15,2.93],[.78,-2.1],[2.5,4.91],[6.5,1.13]]) {
    for(let i=0;i<24;i++) {
      const angle=i*2.399;
      const radius=.22+.092*Math.sqrt(i)*2.8;
      const x=centerX+Math.cos(angle)*radius,z=centerZ+Math.sin(angle)*radius;
      if(parkBlocked(x,z)) continue;
      const y=groundAt(x,z), size=.047+(i%5)*.007;
      for(let blade=0;blade<4;blade++) {
        const a=blade*1.9+angle,dx=Math.cos(a)*size,dz=Math.sin(a)*size;
        const color=(i+blade)%3===0?[.44,.64,.29]:[.37,.55,.26];
        world.triangle([x-dz*.22,y,z+dx*.22],[x+dx,y+size,z+dz],[x+dz*.22,y,z-dx*.22],color);
      }
    }
  }
  return [world,rim,cabin,train].map(mesh=>mesh.vertices);
}

const parkPoses=Array.from({length:4},()=>[]);
function parkModels(now) {
  const elapsed=park?.started===undefined?0:Math.max(0,(now-park.started)/1000);
  const wheelProgress=park?.mode==='wheel'?Math.min(1,elapsed/23):0;
  const angle=wheelProgress*Math.PI*2;
  const cabins=Array.from({length:8},(_,i)=>{
    const a=-Math.PI/2+i*Math.PI/4+angle;
    return [wheel.x+wheel.r*Math.cos(a),wheelBase()+wheel.r*Math.sin(a),wheel.z,0];
  });
  const normalized=park?.mode==='coaster'?Math.min(1,elapsed/15):0;
  const travel=normalized*normalized*(3-2*normalized);
  const t=Math.PI/2+travel*Math.PI*2;
  const cars=Array.from({length:3},(_,i)=>{
    const u=t-i*.23,[x,y,z]=rail(u),a=rail(u-.03),b=rail(u+.03);
    return [x,y+.10,z,railAngle(u),Math.atan2(b[1]-a[1],Math.hypot(b[0]-a[0],b[2]-a[2]))];
  });
  parkPoses[0]=[[0,0,0,0]];
  parkPoses[1]=[[wheel.x,wheelBase(),wheel.z,0,angle]];
  parkPoses[2]=cabins;
  parkPoses[3]=cars;
  return parkPoses;
}

function parkBlocked(x,z) {
  const ex=x/9.6,ez=z/7;
  if(Math.hypot(ex,ez)/coast(Math.atan2(ez,ex))>.845) return true;
  const dx=x-libraryPose[0], dz=z-libraryPose[2];
  if(Math.abs(dx*libraryCos+dz*librarySin)<1.26 && Math.abs(-dx*librarySin+dz*libraryCos-.25)<1.40) return true;
  if(Math.abs(x-lingnanPose[0])<2.05 && Math.abs(z-lingnanPose[2])<.97) return true;
  if(parkTrees.some(([tx,tz])=>Math.hypot(x-tx,z-tz)<.16)) return true;
  if(parkBenches.some(([bx,bz])=>Math.abs(x-bx)<.30 && Math.abs(z-bz)<.19)) return true;
  if(((x-wheel.x)/1.53)**2+((z-wheel.z)/.95)**2<1.01) return true;
  return ((x-coaster.x)/2.78)**2+((z-coaster.z)/1.72)**2<1.01;
}

function parkCamera(now) {
  if(!park) return null;
  const dt=Math.min(.035,Math.max(0,(now-(parkPrevious??now))/1000));
  parkPrevious=now;
  if(park.mode==='walk') {
    const has=(...keys)=>Number(keys.some(key=>parkKeys.has(key)));
    park.heading+=(has('ArrowRight')-has('ArrowLeft'))*dt*1.8;
    const f=has('w','ArrowUp')-has('s','ArrowDown'), side=has('d')-has('a');
    const x=park.x+(Math.cos(park.heading)*f-Math.sin(park.heading)*side)*dt*1.55;
    const z=park.z+(Math.sin(park.heading)*f+Math.cos(park.heading)*side)*dt*1.55;
    if(!parkBlocked(x,park.z)) park.x=x;
    if(!parkBlocked(park.x,z)) park.z=z;
    const nearby=gates.findIndex(([x,z])=>Math.hypot(x-park.x,z-park.z)<.70);
    park.nearby=nearby;
    const label=nearby===0?'乘坐摩天轮':nearby===1?'开始过山车':'';
    if(parkAction.textContent!==label) parkAction.textContent=label;
    parkAction.hidden=nearby<0;
    return {eye:[park.x,groundAt(park.x,park.z)+.49,park.z],heading:park.heading,tilt:.13};
  }

  const models=parkModels(now);
  const elapsed=(now-park.started)/1000;
  const wheelRide=park.mode==='wheel';
  const done=elapsed>=(wheelRide?23:15);
  const message=done?'已到站，可以下车':wheelRide?'摩天轮 · 乘坐中':'过山车 · 行驶中';
  if(parkStatus.textContent!==message) parkStatus.textContent=message;
  parkAction.hidden=true;
  if(wheelRide){
    const [x,y,z]=models[2][0];
    return {eye:[x,y-.26,z+.02],heading:2.35,tilt:.23};
  }
  const [x,y,z,heading,pitch]=models[3][0];
  return {eye:[x-.10*Math.cos(heading),y+.21,z-.10*Math.sin(heading)],heading,tilt:.10-pitch*.48};
}

function leavePark() {
  parkTransition();
  if(park?.mode==='wheel' || park?.mode==='coaster') {
    const [x,z]=gates[park.mode==='wheel'?0:1];
    park={mode:'walk',x,z,heading:park.mode==='wheel'?-Math.PI/2:Math.PI/2};
    parkStatus.textContent='↑ ↓ 前后移动 · ← → 转向 · A / D 横移';
    parkBack.textContent='返回俯瞰';
  } else {
    park=null;
    parkStatus.textContent='沿小路前往摩天轮或过山车';
    parkAction.textContent='步行游览';
    parkAction.hidden=false;
    parkBack.hidden=true;
  }
  parkKeys.clear();
  scheduleFrame();
}

parkAction.addEventListener('click',()=>{
  parkTransition();
  if(!park) {
    park={mode:'walk',x:-4.9,z:4.8,heading:-.10,nearby:-1};
    parkStatus.textContent='↑ ↓ 前后移动 · ← → 转向 · A / D 横移';
    parkBack.hidden=false;
    parkBack.textContent='返回俯瞰';
  } else if(park.mode==='walk' && park.nearby>=0) {
    park.mode=park.nearby===0?'wheel':'coaster';
    park.started=performance.now();
    parkBack.textContent='下车';
  }
  parkKeys.clear();
  scheduleFrame();
});
parkBack.addEventListener('click',leavePark);
window.addEventListener('keydown',event=>{
  if(!park) return;
  if(event.key==='Escape') { leavePark(); return; }
  if(event.key.toLowerCase()==='e' && !event.repeat && !parkAction.hidden) parkAction.click();
  const key=event.key.length===1?event.key.toLowerCase():event.key;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(key)){
    parkKeys.add(key);
    event.preventDefault();
  }
});
window.addEventListener('keyup',event=>parkKeys.delete(event.key.length===1?event.key.toLowerCase():event.key));
window.addEventListener('blur',()=>parkKeys.clear());
