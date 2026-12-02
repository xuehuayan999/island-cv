'use strict';

const landmarkControls=document.querySelector('#landmarks');
const landmarkCard=document.querySelector('#landmark-card');
const landmarkTitle=document.querySelector('#landmark-title');
const landmarkText=document.querySelector('#landmark-text');
const tourExit=document.querySelector('#tour-exit');
const landmarkButtons=[...landmarkControls.querySelectorAll('button')];
const landmarks=[
  {name:'图书馆',caption:'从侧面看，红色屋架围出圆形中庭。沿入口的台阶，可以看到临海一侧的立面。'},
  {name:'岭南教学楼',caption:'教学楼位于岛后方的坡上，正门上方是校徽，两侧的窗列顺着长立面展开。'}
];
let islandTour;
let arrivalShown=false;

function landmarkFocus(index) {
  const p=index===0?libraryPose:lingnanPose;
  return [p[0],p[1]+(index===0?.38:.53),p[2]];
}
function easeLens(t) {
  const x=Math.max(0,Math.min(1,t));
  return x*x*x*(x*(x*6-15)+10);
}

function openIslandTour(index,now,arrival=false) {
  islandTour={index,now,arrival};
  landmarkCard.hidden=true;
  tourExit.hidden=false;
  tourExit.textContent=arrival?'跳过登岛镜头':'返回小岛';
  scheduleFrame();
}

function closeIslandTour() {
  if(!islandTour) return;
  islandTour=undefined;
  tourExit.hidden=true;
  landmarkCard.hidden=true;
  canvas.focus();
  scheduleFrame();
}

function tourCamera(now) {
  if(!islandTour) return null;
  const {index,arrival}=islandTour;
  const reduced=motion.matches;
  const seconds=(now-islandTour.now)/1000;
  if(arrival && (seconds>=3.4 || reduced)) {
    closeIslandTour();
    return null;
  }
  const phase=reduced?1:easeLens((seconds-.16)/(arrival?2.7:1.65));
  const focus=landmarkFocus(index);
  const nearFrame=index===0?(arrival?1.24:1.54):1.70;
  const frame=arrival?3.45+(nearFrame-3.45)*phase:nearFrame;
  const fov=Math.exp(Math.log(.115)+(Math.log(.43)-Math.log(.115))*phase);
  const distance=frame/fov;
  const yaw=(index===0?-1.53:-1.58)+(index===0?(arrival?-.72:-1.31):-.56)*phase;
  const tilt=.41-(arrival?.19:.08)*phase;
  if(!arrival && (seconds>=1.82 || reduced) && landmarkCard.hidden) {
    landmarkTitle.textContent=landmarks[index].name;
    landmarkText.textContent=landmarks[index].caption;
    landmarkCard.hidden=false;
  }
  const horizontal=distance*Math.cos(tilt);
  return {eye:[focus[0]-Math.cos(yaw)*horizontal,focus[1]+distance*Math.sin(tilt),focus[2]-Math.sin(yaw)*horizontal],
    heading:yaw,tilt,vertical:fov};
}

function updateLandmarks(view,enabled) {
  landmarkControls.hidden=!enabled || !view;
  if(landmarkControls.hidden) return;
  for(let i=0;i<landmarkButtons.length;i++) {
    const [x,y,z]=landmarkFocus(i);
    const button=landmarkButtons[i];
    button.style.left=(50+50*(x+.67)/view.halfWidth)+'%';
    button.style.top=(50-50*((y+.61)*Math.cos(.98)-z*Math.sin(.98))/view.halfHeight)+'%';
  }
}

landmarkButtons.forEach((button,index)=>button.addEventListener('click',()=>openIslandTour(index,performance.now())));
tourExit.addEventListener('click',closeIslandTour);
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && islandTour) closeIslandTour();
});

function inspectClickedBuilding(event) {
  if(!waterView || !parkedBoat || park || islandTour) return;
  const bounds=canvas.getBoundingClientRect();
  const x=(2*(event.clientX-bounds.left)/bounds.width-1)*waterView.halfWidth-.67;
  const height=(1-2*(event.clientY-bounds.top)/bounds.height)*waterView.halfHeight;
  const index=landmarks.findIndex((landmark,i)=>{
    const [cx,cy,cz]=landmarkFocus(i);
    return Math.abs(x-cx)<(i===0?1.18:1.88) &&
      Math.abs(height-(cy*Math.cos(.98)-cz*Math.sin(.98)))<(i===0?1.04:.64);
  });
  if(index>=0) openIslandTour(index,performance.now());
}
