'use strict';

const hostButton=document.querySelector('#dock-host');
const hostCard=document.querySelector('#host-dialog');
const hostStart=document.querySelector('#host-start');
const hostLine=document.querySelector('#host-line');
const dockLines=[
  '你好，欢迎来到这座小岛！',
  '图书馆和教学楼里，藏着关于岛主的经历。',
  '岛上可以坐过山车、摩天轮，也可以抓娃娃。到了夜晚，还有烟花秀。',
  '一起去逛逛吧！'
];
function showDockLine(index) {
  hostVisit.line=index;
  hostLine.textContent=dockLines[index];
  const final=index===dockLines.length-1;
  hostStart.classList.toggle('dialog-progress',!final);
  hostStart.setAttribute('aria-label',final?'一起逛小岛':'继续对话');
  const arrow=document.createElement('span');
  arrow.setAttribute('aria-hidden','true');
  hostStart.replaceChildren(final?'一起逛小岛':arrow);
}
const hostPad=document.querySelector('#host-walk-pad');
const padButtons=[...hostPad.querySelectorAll('button')];
const arrowKeys={w:'ArrowUp',a:'ArrowLeft',s:'ArrowDown',d:'ArrowRight'};
const dockAlong=[-.69,.724], dockAcross=[-.724,-.69];
const hostDock={x:-5.8+.94*dockAlong[0],y:.5,z:6+.94*dockAlong[1]};
const dockHeading=Math.atan2(-dockAlong[1],-dockAlong[0]);
let dockHost,hostVisit,hostShadow;

function dockFooting(x,z) {
  const dx=x+5.8,dz=z-6;
  const a=dx*dockAlong[0]+dz*dockAlong[1];
  const b=dx*dockAcross[0]+dz*dockAcross[1];
  return (a>=-1.51 && a<=4.12 && Math.abs(b)<.37) ||
    (a>=3.55 && a<=4.12 && b>=.26 && b<=2.42);
}

async function loadDockHost(world) {
  const {makeIslandHost}=await import('./host/avatar.mjs?v=1');
  dockHost=await makeIslandHost(world.anisotropy);
  dockHost.root.position.set(hostDock.x,hostDock.y,hostDock.z);
  dockHost.root.rotation.y=Math.PI/2-(dockHeading+Math.PI+.15);
  dockHost.root.visible=false;
  world.attach(dockHost.root);
  hostShadow=world.updateShadows;
  scheduleFrame();
}

function updateDockHost(view,entered,time) {
  const visible=!(park?.mode==='walk' && park.fromHost);
  if(dockHost && visible!==dockHost.root.visible) {
    dockHost.root.visible=visible;
    hostShadow();
  }
  hostButton.hidden=!(entered && view && (dockHost || hostButton.classList.contains('model-unavailable')) && !hostVisit && !park && !islandTour && !sharkFollow);
  hostPad.hidden=!(park?.mode==='walk' && clawPage.hidden && !hostVisit && bagPanel.hidden && !photoPreview.open);
  if(!hostPad.hidden) for(const button of padButtons) {
    const key=button.dataset.step;
    button.classList.toggle('active',keyHeld(key) || parkKeys.has(arrowKeys[key]));
  }
  if(dockHost && hostVisit) dockHost.pose(time);
  if(hostButton.hidden) return;
  const {halfWidth,halfHeight,focusY,pitch}=view;
  hostButton.style.left=(50+50*(hostDock.x+.67)/halfWidth)+'%';
  hostButton.style.top=(50-50*((hostDock.y+.40-focusY)*Math.cos(pitch)-hostDock.z*Math.sin(pitch))/halfHeight)+'%';
}

function hostCamera(now) {
  if(!hostVisit) return null;
  const phase=motion.matches?1:easeLens((now-hostVisit.started)/980);
  if(phase>=.97 && hostCard.hidden) {
    hostCard.hidden=false;
    hostStart.focus({preventScroll:true});
  }
  const heading=dockHeading+.15,tilt=.38-.26*phase;
  const aspect=innerWidth/innerHeight;
  const vertical=Math.max(.37,.24/aspect);
  const distance=(aspect<.85?3.40:2.85)+4.8*(1-phase);
  const focusHeight=aspect<.85?.25:.62;
  const horizontal=distance*Math.cos(tilt);
  return {
    eye:[hostDock.x-Math.cos(heading)*horizontal,hostDock.y+focusHeight+distance*Math.sin(tilt),hostDock.z-Math.sin(heading)*horizontal],
    heading,tilt,vertical
  };
}

function closeHostVisit(restoreFocus=true) {
  if(!hostVisit) return;
  hostVisit=undefined;
  hostCard.hidden=true;
  if(restoreFocus) {
    hostButton.hidden=false;
    hostButton.focus({preventScroll:true});
  }
  scheduleFrame();
}

hostButton.addEventListener('click',()=>{
  if(hostButton.hidden || hostVisit || park || islandTour || sharkFollow) return;
  hostVisit={started:performance.now()};
  showDockLine(0);
  scheduleFrame();
});
hostCard.addEventListener('click',event=>{
  if(hostVisit && !event.composedPath().some(node=>node instanceof HTMLButtonElement)) hostStart.click();
});
hostStart.addEventListener('click',()=>{
  if(!hostVisit) return;
  if(hostVisit.line<dockLines.length-1) {
    showDockLine(hostVisit.line+1);
    return;
  }
  parkTransition();
  closeHostVisit(false);
  startParkWalk(hostDock.x,hostDock.z,dockHeading,true);
  canvas.focus({preventScroll:true});
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && hostVisit) closeHostVisit();
});
for(const button of padButtons) {
  const key=button.dataset.step;
  function press(id) {
    if(hostPad.hidden || padPointers.has(id)) return;
    padPointers.set(id,key);
    if(key==='Space') jumpOnFoot();
    scheduleFrame();
  }
  button.addEventListener('pointerdown',event=>{
    if(event.button!==0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    press(event.pointerId);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']) {
    button.addEventListener(type,event=>padPointers.delete(event.pointerId));
  }
  button.addEventListener('keydown',event=>{
    if(event.code!=='Space' && event.key!=='Enter') return;
    event.preventDefault();
    event.stopPropagation();
    press(button);
  });
  button.addEventListener('keyup',()=>padPointers.delete(button));
  button.addEventListener('blur',()=>padPointers.delete(button));
}
