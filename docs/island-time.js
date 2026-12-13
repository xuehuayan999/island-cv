'use strict';

const clockButton=document.querySelector('#pause-island-time');
const minuteHand=document.querySelector('#minute-hand');
const secondHand=document.querySelector('#second-hand');
let dialElapsed=Date.now()%3_600_000, islandTimeLabel='08:00';
const fireworksDialog=document.querySelector('#fireworks-note');
const fireworksLook=document.querySelector('#fireworks-look');
const fireworksReturn=document.querySelector('#fireworks-return');
const fireworksNext=document.querySelector('#fireworks-next');
const fireworksLine=fireworksDialog.querySelector('p');
const nightLines=[
  '快抬头看！今晚的烟花要开始啦。',
  '烟花的美，恰恰在于它是一场盛大的告别。',
  '我们无法预知某个瞬间的价值，直到它成为永恒。'
];
let nightLine=0;
function setNightLine(index) {
  nightLine=index;
  fireworksLine.textContent=nightLines[index];
  fireworksNext.setAttribute('aria-label',index===nightLines.length-1?'结束对话':'继续对话');
}
// Light and weather follow the same clock, including the dawn across midnight.
const islandWeather={dusk:0,night:0,cloud:0};
const smoothInterval=(start,end,value)=>{
  const t=Math.min(1,Math.max(0,(value-start)/(end-start)));
  return t*t*(3-2*t);
};
function updateIslandWeather(elapsed) {
  islandWeather.dusk=smoothInterval(23_000,51_000,elapsed)*(1-smoothInterval(99_000,108_000,elapsed));
  islandWeather.night=smoothInterval(48_000,67_000,elapsed)*(1-smoothInterval(97_000,107_000,elapsed));
  islandWeather.cloud=.45-.28*Math.cos(elapsed/nextDayAt*2*Math.PI);
  const hour=elapsed<sunsetAt ? 8+9*elapsed/sunsetAt :
    elapsed<nightAt ? 17+3*(elapsed-sunsetAt)/(nightAt-sunsetAt) :
    20+12*(elapsed-nightAt)/(nextDayAt-nightAt);
  const minutes=Math.floor(hour*60)%1440;
  const display=[Math.floor(minutes/60),minutes%60].map(value=>String(value).padStart(2,'0')).join(':');
  islandTimeLabel=display;
  // A quiet, real-tempo dial. The island's shorter day still governs weather and photos.
  minuteHand.setAttribute('transform','rotate('+((dialElapsed/10000)%360)+' 32 32)');
  secondHand.setAttribute('transform','rotate('+((dialElapsed*.006)%360)+' 32 32)');
}
const sunsetAt=48_000, nightAt=64_000, nextDayAt=108_000;
const rehearsalLength=33_000;
let clockTime=0, clockLast, clockPaused=false, clockWake;
let fireworksStart, fireworksWatch, fireworksDismissed=false;
let seenFireworksNote=false;

clockButton.addEventListener('click',()=>{
  const now=performance.now();
  if(!clockPaused) tickIslandTime(now);
  clockPaused=!clockPaused;
  clockLast=clockPaused?undefined:now;
  clockButton.title=clockPaused?'继续小岛时间':'暂停小岛时间';
  clockButton.setAttribute('aria-label',clockButton.title);
  clockButton.setAttribute('aria-pressed',String(clockPaused));
  scheduleFrame();
});
document.addEventListener('visibilitychange',()=>{
  clockLast=undefined;
  if(!document.hidden) scheduleFrame();
});

function tickIslandTime(now) {
  if(!clockPaused && !document.hidden) {
    const delta=Math.max(0,now-(clockLast??now));
    dialElapsed+=delta;
    clockTime=(clockTime+delta)%nextDayAt;
    clockLast=now;
  }
  updateIslandWeather(clockTime);
  const next=clockTime>=nightAt?2:clockTime>=sunsetAt?1:0;
  if(next!==selectedLighting) {
    selectedLighting=next;
    islandAudio.setAtmosphere(next);
    if(next===2) {
      fireworksStart=now;
      fireworksDismissed=seenFireworksNote;
      if(!fireworksDismissed) setNightLine(0);
    } else {
      fireworksStart=undefined;
    }
  }
  const showing=fireworksStart!==undefined && now-fireworksStart<rehearsalLength;
  const talking=next===2 && (showing || seenFireworksNote);
  fireworksDialog.hidden=!talking || fireworksDismissed || Boolean(hostVisit) || !clawPage.hidden;
  if(!fireworksDialog.hidden) seenFireworksNote=true;
  const canWatch=!hostVisit && clawPage.hidden && !islandTour && !sharkFollow && (!park || park.mode==='walk');
  if(fireworksWatch && (!showing || !canWatch || park!==fireworksWatch.walk)) fireworksWatch=undefined;
  fireworksLook.hidden=!showing || !canWatch;
  fireworksReturn.hidden=!fireworksWatch;
  islandMain.classList.toggle('watching-fireworks',Boolean(fireworksWatch));
  if(motion.matches) {
    clearTimeout(clockWake);
    if(!clockPaused) {
      clockWake=setTimeout(scheduleFrame,150);
    }
  }
  return showing?(now-fireworksStart)/1000:-1;
}

const fireworksCenter=[-.15,6.55,-9.65];

function aimAtFireworks(now,eye) {
  if(!fireworksWatch?.turning) return;
  const watch=fireworksWatch;
  const [dx,dy,dz]=fireworksCenter.map((value,index)=>value-eye[index]);
  const yaw=Math.atan2(dz,dx)-watch.heading;
  const tilt=-Math.atan2(dy,Math.hypot(dx,dz));
  const blend=motion.matches?1:smoothInterval(0,880,now-watch.started);
  park.heading=watch.heading+Math.atan2(Math.sin(yaw),Math.cos(yaw))*blend;
  park.walkTilt=watch.tilt+(tilt-watch.tilt)*blend;
  if(blend===1) watch.turning=false;
}

function leaveFireworksView() {
  if(fireworksWatch && park===fireworksWatch.walk) {
    park.heading=fireworksWatch.heading;
    park.walkTilt=fireworksWatch.tilt;
  }
  fireworksWatch=undefined;
  scheduleFrame();
}

fireworksLook.addEventListener('click',()=>{
  if(!park) startParkWalk(hostDock.x,hostDock.z,dockHeading,true);
  if(park.mode!=='walk') return;
  if(!fireworksWatch) {
    fireworksWatch={walk:park,heading:park.heading,tilt:park.walkTilt??.13,started:performance.now(),turning:true};
  }
  canvas.focus({preventScroll:true});
  scheduleFrame();
});
fireworksReturn.addEventListener('click',()=>{
  leaveFireworksView();
  canvas.focus({preventScroll:true});
});
function dismissFireworksNote() {
  fireworksDismissed=true;
  fireworksDialog.hidden=true;
  canvas.focus({preventScroll:true});
}
fireworksNext.addEventListener('click',()=>{
  if(nightLine===nightLines.length-1) dismissFireworksNote();
  else setNightLine(nightLine+1);
});
fireworksDialog.addEventListener('click',event=>{
  if(!event.composedPath().some(node=>node instanceof HTMLButtonElement)) fireworksNext.click();
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && fireworksWatch && !photoPreview.open && bagPanel.hidden) {
    event.stopPropagation();
    leaveFireworksView();
  }
});
