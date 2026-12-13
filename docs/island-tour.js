'use strict';

const landmarkControls=document.querySelector('#landmarks');
const landmarkCard=document.querySelector('#landmark-card');
const landmarkTitle=document.querySelector('#landmark-title');
const landmarkText=document.querySelector('#landmark-text');
const tourExit=document.querySelector('#tour-exit');
const landmarkButtons=[...landmarkControls.querySelectorAll('button')];
// Orthographic silhouettes relative to each model's base, in projected world units.
const landmarkShapes=[
  [
    -1.514,
    -1.429,
    3.028,
    2.271,
    "53% 0%,43% 5%,37% 9%,31% 14%,25% 18%,19% 23%,12% 27%,10% 32%,4% 36%,0% 41%,0% 45%,0% 50%,0% 55%,0% 59%,0% 64%,4% 68%,10% 73%,16% 77%,22% 82%,29% 86%,35% 91%,41% 95%,47% 100%,47% 100%,78% 95%,83% 91%,89% 86%,96% 82%,96% 77%,93% 73%,92% 68%,96% 64%,100% 59%,100% 55%,100% 50%,100% 45%,100% 41%,100% 36%,96% 32%,90% 27%,84% 23%,78% 18%,71% 14%,65% 9%,59% 5%,53% 0%"
  ],
  [
    -1.856,
    -1.016,
    3.712,
    1.425,
    "29% 0%,29% 5%,0% 9%,0% 14%,0% 18%,0% 23%,0% 27%,0% 32%,0% 36%,0% 41%,0% 45%,0% 50%,0% 55%,0% 59%,0% 64%,0% 68%,0% 73%,0% 77%,0% 82%,0% 86%,10% 91%,42% 95%,42% 100%,58% 100%,58% 95%,90% 91%,100% 86%,100% 82%,100% 77%,100% 73%,100% 68%,100% 64%,100% 59%,100% 55%,100% 50%,100% 45%,100% 41%,100% 36%,100% 32%,100% 27%,100% 23%,100% 18%,100% 14%,100% 9%,71% 5%,29% 0%"
  ],
  [
    -1.21,
    -4.879,
    2.418,
    5.464,
    "17% 0%,4% 5%,0% 9%,3% 14%,6% 18%,13% 23%,15% 27%,15% 32%,21% 36%,24% 41%,19% 45%,17% 50%,19% 55%,21% 59%,24% 64%,26% 68%,31% 73%,20% 77%,9% 82%,6% 86%,8% 91%,31% 95%,59% 100%,63% 100%,81% 95%,94% 91%,98% 86%,97% 82%,86% 77%,84% 73%,85% 68%,84% 64%,87% 59%,93% 55%,96% 50%,93% 45%,88% 41%,82% 36%,73% 32%,67% 27%,73% 23%,29% 18%,17% 14%,18% 9%,14% 5%,18% 0%"
  ],
  null,
  null,
  [
    -0.615,
    -1.178,
    1.225,
    1.356,
    "18% 0%,14% 5%,8% 9%,4% 14%,0% 18%,2% 23%,8% 27%,8% 32%,7% 36%,8% 41%,8% 45%,8% 50%,8% 55%,8% 59%,8% 64%,7% 68%,7% 73%,8% 77%,8% 82%,8% 86%,8% 91%,7% 95%,86% 100%,87% 100%,93% 95%,93% 91%,93% 86%,93% 82%,93% 77%,93% 73%,93% 68%,93% 64%,93% 59%,93% 55%,93% 50%,93% 45%,93% 41%,93% 36%,93% 32%,93% 27%,98% 23%,100% 18%,96% 14%,93% 9%,87% 5%,82% 0%"
  ]
];
const landmarks=[
  {name:'图书馆',school:'广东金融学院',resume:'library-resume',base:()=>libraryPose,center:.43,width:4.70,height:2.86,yaw:-1.86},
  {name:'岭南教学楼',school:'香港岭南大学',resume:'lingnan-resume',base:()=>lingnanPose,center:.54,width:5.58,height:2.90,yaw:-1.13},
  {name:'自由奶蛙像',caption:'岛民们的信仰。它在岛心举起火炬，水池绕着石台缓缓荡开。',base:()=>[-.035,.884,.012],center:2.52,width:5.9,height:7.2,yaw:-1.47},
  {name:'Kitty 摩天轮',caption:'沿着轮圈往上看，每个座舱都在慢慢升高。步行到入口按 G，就能坐着它看海。',base:()=>[wheel.x,wheelBase(),wheel.z],center:0,width:3.95,height:4.6,yaw:-1.43},
  {name:'奶蛙过山车',caption:'奶龙列车从坡顶冲向大海，绕过海湾再回岛。步行到站台按 G 就能上车。',base:()=>[7.0,1.72,-3.65],center:0,width:13.2,height:8.8,yaw:-2.06},
  {name:'Kitty 娃娃机',caption:'玻璃柜里藏着十二个玩偶。走近机台，就能瞄准喜欢的那一只，把它抓进背包。',base:()=>[clawSite.x,groundAt(clawSite.x,clawSite.z),clawSite.z],center:.76,width:2.05,height:2.15,yaw:-1.65}
];
let islandTour,returnFocusIndex,hoverLandmark=-1;
const landmarkGlow=new Float32Array(landmarks.length);
function landmarkFocus(index) {
  const site=landmarks[index], [x,y,z]=site.base();
  return [x,y+site.center,z];
}
function easeLens(t) {
  const x=Math.max(0,Math.min(1,t));
  return x*x*x*(x*(x*6-15)+10);
}

function openIslandTour(index,keyboard=false) {
  islandTour={index,started:performance.now(),keyboard};
  hoverLandmark=-1;
  const site=landmarks[index];
  landmarkTitle.textContent=site.school ?? site.name;
  landmarkCard.classList.toggle('has-resume',Boolean(site.resume));
  if(site.resume) {
    landmarkText.replaceChildren(document.getElementById(site.resume).firstElementChild.cloneNode(true));
  } else {
    landmarkText.textContent=site.caption;
  }
  landmarkCard.hidden=!site.resume;
  landmarkCard.scrollTop=0;
  tourExit.hidden=false;
  tourExit.focus({preventScroll:true});
  scheduleFrame();
}

function closeIslandTour() {
  if(!islandTour) return;
  if(islandTour.keyboard) returnFocusIndex=islandTour.index;
  islandTour=undefined;
  tourExit.hidden=true;
  landmarkCard.hidden=true;
  canvas.focus({preventScroll:true});
  scheduleFrame();
}

function tourCamera(now) {
  if(!islandTour) return null;
  const {index,started}=islandTour,site=landmarks[index];
  const elapsed=(now-started)/1000;
  const phase=elapsed%14;
  const reveal=motion.matches?1:easeLens((phase-.25)/2.25)*(1-easeLens((phase-8.7)/3.2));
  const swing=motion.matches?1:easeLens((phase-.72)/2.65)*(1-easeLens((phase-10.1)/3.5));
  const aspect=innerWidth/innerHeight;
  const halfFrame=Math.max(site.height*.5,site.width*.5/aspect);
  const flat=Math.max(.066,halfFrame/65);
  const wide=.455;
  // Keep the subject's projected size as the lens widens and the camera comes closer.
  const lens=Math.exp(Math.log(flat)+(Math.log(wide)-Math.log(flat))*reveal);
  const distance=halfFrame/lens;
  const focus=landmarkFocus(index);
  const yaw=site.yaw+(index===0?-.40:.36)*swing;
  const tilt=(index===4?.59:.43)-(index===2?.42:.18)*reveal;
  if(landmarkCard.hidden && (elapsed>=1.85 || motion.matches)) {
    landmarkCard.hidden=false;
  }
  const horizontal=distance*Math.cos(tilt);
  return {eye:[focus[0]-Math.cos(yaw)*horizontal,focus[1]+distance*Math.sin(tilt),focus[2]-Math.sin(yaw)*horizontal],
    heading:yaw,tilt,vertical:lens};
}

// The wheel and track share the same world coordinates as the ride geometry.
landmarkShapes[3]=[-1.54,-1.58,3.08,3.33,'50% 0%,75% 6%,95% 27%,100% 48%,96% 69%,78% 85%,71% 100%,28% 100%,22% 85%,4% 69%,0% 48%,5% 27%,25% 6%'];
landmarkShapes[4]=[-2.70,-2.03,5.40,3.78,'0% 44%,10% 30%,38% 0%,54% 0%,74% 17%,94% 35%,100% 53%,98% 74%,76% 93%,47% 100%,17% 88%,0% 66%'];
let landmarkLayout='';
function updateLandmarks(view,enabled) {
  landmarkControls.hidden=!enabled || !view;
  if(landmarkControls.hidden) {
    hoverLandmark=-1;
    return;
  }
  const layout=[view.halfWidth,view.halfHeight,view.pitch,view.focusY].join('/');
  if(layout!==landmarkLayout) {
    landmarkLayout=layout;
    landmarkButtons.forEach((button,i)=>{
      const [x,y,z]=i===4?[coaster.x,1.82,coaster.z]:landmarks[i].base();
      const [dx,dy,w,h,outline]=landmarkShapes[i];
      button.style.left=(50+50*(x+.67+dx)/view.halfWidth)+'%';
      button.style.top=(50+50*(dy-(y-view.focusY)*Math.cos(view.pitch)+z*Math.sin(view.pitch))/view.halfHeight)+'%';
      button.style.width=(50*w/view.halfWidth)+'%';
      button.style.height=(50*h/view.halfHeight)+'%';
      button.style.clipPath='polygon('+outline+')';
      button.style.zIndex=String(Math.round((z+10)*10));
    });
  }
  if(returnFocusIndex!==undefined) {
    landmarkButtons[returnFocusIndex].focus({preventScroll:true});
    returnFocusIndex=undefined;
  }
}

let glowTime;
function updateLandmarkGlow(now) {
  const blend=motion.matches?1:1-Math.exp(-Math.min(80,now-(glowTime??now-16))/105);
  glowTime=now;
  for(let i=0;i<landmarkGlow.length;i++) {
    const target=Number(i===hoverLandmark && !landmarkControls.hidden);
    const next=landmarkGlow[i]+(target-landmarkGlow[i])*blend;
    landmarkGlow[i]=Math.abs(next-target)<.005?target:next;
  }
}
landmarkButtons.forEach((button,index)=>{
  function highlight() { hoverLandmark=index; scheduleFrame(); }
  function clear() { if(hoverLandmark===index) hoverLandmark=-1; scheduleFrame(); }
  button.addEventListener('pointerenter',highlight);
  button.addEventListener('pointerleave',clear);
  button.addEventListener('focus',highlight);
  button.addEventListener('blur',clear);
  button.addEventListener('click',event=>openIslandTour(index,event.detail===0));
});
tourExit.addEventListener('click',closeIslandTour);
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && islandTour) closeIslandTour();
});

const sharkHotspot=document.querySelector('#shark-hotspot');
const sharkExit=document.querySelector('#shark-exit');
let sharkFollow;
let lastSharkPose;

function updateSharkHotspot(view,pose) {
  lastSharkPose=pose;
  const show=Boolean(view && pose && !park && !islandTour && !sharkFollow);
  sharkHotspot.hidden=!show;
  if(!show) return;
  const [x,y,z]=pose;
  sharkHotspot.style.left=(50+50*(x+.67)/view.halfWidth)+'%';
  sharkHotspot.style.top=(50-50*((y+.27-view.focusY)*Math.cos(view.pitch)-z*Math.sin(view.pitch))/view.halfHeight)+'%';
}

function sharkCamera(now) {
  if(!sharkFollow || !lastSharkPose) return null;
  const [x,y,z]=lastSharkPose;
  const ease=motion.matches?1:easeLens((now-sharkFollow.started)/850);
  const heading=Math.atan2(-z,-x)+.38, tilt=.37+.08*(1-ease);
  const distance=3.09+4.0*(1-ease);
  const horizontal=distance*Math.cos(tilt);
  return {
    eye:[x-Math.cos(heading)*horizontal,y+.24+distance*Math.sin(tilt),z-Math.sin(heading)*horizontal],
    heading,tilt,vertical:Math.max(.40,.34/Math.max(.4,innerWidth/innerHeight))
  };
}

function closeSharkView() {
  if(!sharkFollow) return;
  sharkFollow=undefined;
  sharkExit.hidden=true;
  if(waterView && lastSharkPose) updateSharkHotspot(waterView,lastSharkPose);
  canvas.focus({preventScroll:true});
  scheduleFrame();
}

sharkHotspot.addEventListener('click',()=>{
  if(sharkHotspot.hidden || !lastSharkPose) return;
  sharkFollow={started:performance.now()};
  sharkHotspot.hidden=true;
  sharkExit.hidden=false;
  sharkExit.focus({preventScroll:true});
  scheduleFrame();
});
sharkExit.addEventListener('click',closeSharkView);
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && sharkFollow) closeSharkView();
});
