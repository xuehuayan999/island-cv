'use strict';

const clawSite={x:.40,z:3.53,scale:.65};
const clawGate=[clawSite.x,clawSite.z+.98];
const clawPage=document.querySelector('#claw-page');
const islandMain=document.querySelector('main');
const cabinetFloor=.779;
let clawReady=false;
let islandClawWorld,activeClawGroup,clawOverhead=false;
let clawWalkView,clawExitLatch=false;
const clawHighlightMaterials=new Map();
let clawHighlight=-1;
function highlightIslandClaw(amount) {
  if(amount===clawHighlight) return;
  clawHighlight=amount;
  for(const [material,base] of clawHighlightMaterials) {
    material.emissive.copy(base);
    material.emissive.r+=.19*amount;
    material.emissive.g+=.16*amount;
    material.emissive.b+=.08*amount;
  }
}

function clawCamera() {
  if(clawPage.hidden) return null;
  const aspect=innerWidth/innerHeight;
  const fromAbove=clawOverhead||islandMain.classList.contains('claw-flat');
  if(!fromAbove && clawWalkView) return clawWalkView;
  const heading=fromAbove?-Math.PI/2:-1.79;
  const tilt=fromAbove?1.24:.24;
  const vertical=fromAbove?.37:.40;
  const halfHeight=fromAbove?Math.max(.91,1.13/aspect):Math.max(1.52,1.19/aspect);
  const distance=halfHeight/vertical*clawSite.scale;
  const ground=groundAt(clawSite.x,clawSite.z);
  const targetY=ground+(cabinetFloor+(fromAbove?.19:.23))*clawSite.scale;
  const horizontal=distance*Math.cos(tilt);
  return {
    eye:[clawSite.x-Math.cos(heading)*horizontal,targetY+Math.sin(tilt)*distance,
      clawSite.z-Math.sin(heading)*horizontal],
    heading,tilt,vertical
  };
}

// Build in the island's own realm so all models share its camera, lights and WebGL context.
window.createIslandClaw=async function(board,prizes) {
  if(!islandClawWorld) throw new Error('小岛 3D 场景不可用');
  const {createClawScene}=await import('./claw/scene.js?v=full-island');
  const host={
    canvas:islandClawWorld.canvas,
    anisotropy:islandClawWorld.anisotropy,
    get camera() { return islandClawWorld.camera; },
    redraw:scheduleFrame,
    attach(group) {
      activeClawGroup=group;
      clawHighlightMaterials.clear();
      group.traverse(part=>{
        for(const mat of [].concat(part.material??[])) {
          if(mat.emissive && !clawHighlightMaterials.has(mat)) clawHighlightMaterials.set(mat,mat.emissive.clone());
        }
      });
      clawHighlight=-1;
      group.scale.setScalar(clawSite.scale);
      group.position.set(clawSite.x,groundAt(clawSite.x,clawSite.z)+cabinetFloor*clawSite.scale,clawSite.z);
      group.visible=true;
      clawReady=true;
      islandClawWorld.attach(group);
      scheduleFrame();
    },
    detach(group) {
      group.removeFromParent();
      islandClawWorld.refreshShadow();
      if(activeClawGroup===group) { activeClawGroup=undefined; clawReady=false; clawHighlightMaterials.clear(); }
      scheduleFrame();
    },
    setOverhead(value) {
      clawOverhead=value;
      scheduleFrame();
    }
  };
  return createClawScene(board,prizes,host);
};

let clawPageReady;
function prepareClawPage() {
  if(clawPageReady) return clawPageReady;
  clawPageReady=new Promise((resolve,reject)=>{
    let pageLoaded=false, gameLoaded=false;
    function onMessage(event) {
      if(event.origin!==location.origin || event.source!==clawPage.contentWindow) return;
      if(event.data==='island:claw-ready') { gameLoaded=true; if(pageLoaded) finish(); }
      if(event.data==='island:flat-claw') finish(new Error('娃娃机未完成 3D 加载'));
    }
    function onLoad() {
      const doc=clawPage.contentDocument;
      if(!doc || !clawPage.contentWindow.clawStarted || [...doc.querySelectorAll('link[rel="stylesheet"]')].some(link=>!link.sheet)) {
        finish(new Error('娃娃机页面加载失败'));
        return;
      }
      pageLoaded=true;
      if(gameLoaded) finish();
    }
    function finish(error) {
      window.removeEventListener('message',onMessage);
      clawPage.removeEventListener('load',onLoad);
      if(error) reject(error); else resolve();
    }
    window.addEventListener('message',onMessage);
    clawPage.addEventListener('load',onLoad);
    clawPage.src='./claw.html?view=island&v=full-island';
  });
  return clawPageReady;
}

function openClawPage(walkView) {
  if(!clawPage.hidden) return;
  prepareClawPage();
  endWheelDrag();
  clawWalkView=walkView;
  clawOverhead=false;
  clearParkKeys();
  clawPage.hidden=false;
  islandMain.inert=true;
  islandMain.classList.add('playing-claw');
  clawPage.focus();
  clawPage.contentWindow?.postMessage('island:claw-opened',location.origin);
  scheduleFrame();
}
function closeClawPage() {
  if(clawPage.hidden) return;
  clawPage.hidden=true;
  clawExitLatch=true;
  clawWalkView=undefined;
  clawOverhead=false;
  clawPage.contentWindow?.postMessage('island:claw-closed',location.origin);
  islandMain.inert=false;
  islandMain.classList.remove('playing-claw');
  clearParkKeys();
  parkPrevious=undefined;
  parkAction.focus({preventScroll:true});
  scheduleFrame();
}
function approachClaw(view) {
  const dx=clawSite.x-park.x,dz=clawSite.z-park.z;
  const distance=Math.hypot(dx,dz);
  if(distance>1.85) clawExitLatch=false;
  if(clawExitLatch || !clawReady || !clawPage.hidden || park.nearby!==2 || dz>-.89 || distance>1.65) return;
  const facing=(Math.cos(view.heading)*dx+Math.sin(view.heading)*dz)/distance;
  const bedTilt=Math.atan2(view.eye[1]-groundAt(clawSite.x,clawSite.z)-.66,distance);
  if(facing>.91 && Math.abs(view.tilt-bedTilt)<.29) openClawPage(view);
}
function enterClawFromLink() {
  if(!entranceReady || contextLost) return;
  enterIsland();
  startParkWalk(clawGate[0],clawGate[1],-Math.PI/2);
  park.nearby=2;
  parkAction.hidden=false;
  parkAction.textContent='玩 Kitty 娃娃机';
  openClawPage();
}
window.addEventListener('message',event=>{
  if(event.origin===location.origin && event.source===clawPage.contentWindow && event.data==='island:exit-claw') {
    closeClawPage();
  } else if(event.origin===location.origin && event.source===clawPage.contentWindow && event.data==='island:flat-claw') {
    islandMain.classList.add('claw-flat');
    scheduleFrame();
  }
});
