'use strict';

const names=islandPrizeNames;
const pickup=document.querySelector('#pickup');
const prizeCard=document.querySelector('#prize-card');
const stash=document.querySelector('#stash');
const takeAlong=document.querySelector('#take-along');
const heldButton=document.querySelector('#held-prize');
let pendingPrize,heldPrize;
const board=document.querySelector('#board');
const aim=document.querySelector('#aim');
const drop=document.querySelector('#drop');
const refill=document.querySelector('#refill');
const stick=document.querySelector('#stick');
const knob=stick.querySelector('span');
const count=document.querySelector('#count');
const result=document.querySelector('#result');
const exit=document.querySelector('#exit');
const view=document.querySelector('#view');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
let x=.5,y=.53,busy=false,won=0;
let pointer,frame,lastFrame,scene3D;
let aimedPrize;
const keys=new Set();
const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
const cabinetWidth=1.42, cabinetDepth=1.04;
const flatBed=document.createElement('div');
flatBed.id='flat-bed';
const flatFill=document.createElement('div');
flatFill.id='flat-fill';
flatFill.setAttribute('aria-hidden','true');
flatBed.append(flatFill,aim);
board.append(flatBed);

const prizes=names.map((name,i)=>{
  const el=document.createElement('figure'), image=document.createElement('img'), caption=document.createElement('figcaption');
  el.className='toy';
  image.src='./claw/sprites/'+i+'.png';
  image.alt='';
  caption.textContent=name;
  el.append(image,caption);
  flatBed.insertBefore(el,aim);
  return {name,el,caught:false};
});

// Keep the same staggered arrangement on the island, when playing, and on refill.
const prizePositions=[[-.040,-.191],[-.040,.150],[-.595,.335],[-.367,-.291],[-.216,.345],[.333,-.378],
  [.55,.260],[.17,.330],[-.568,.004],[.424,-.08],[.155,.019],[-.239,.052]];
function arrangePrizes() {
  prizes.forEach((prize,i)=>{
    const [x,z]=prizePositions[i];
    prize.x=.5+x/cabinetWidth;
    prize.y=.5+z/cabinetDepth;
    prize.yaw=.31*Math.sin(i*2.4);
    prize.lean=.075*Math.cos(i*3);
    prize.el.style.left=prize.x*100+'%';
    prize.el.style.top=prize.y*100+'%';
    prize.el.style.zIndex=String(2+Math.round(prize.y*20));
    prize.el.style.setProperty('--toy-tilt',(prize.yaw*.4+prize.lean)+'rad');
  });
}
arrangePrizes();

function addFlatFiller() {
  const tones=['#f9c77a','#91c5af','#e5a394','#a8cbd4','#c9add5','#f1d5ad'];
  const shapes=['shell','star','pearl'];
  for(let i=0;i<42;i++) {
    const filler=document.createElement('i');
    filler.className='flat-filler '+shapes[i%shapes.length];
    filler.style.left=(5+(i%7+Math.random()*.65)*13)+'%';
    filler.style.top=(8+(Math.floor(i/7)+Math.random()*.65)*15)+'%';
    filler.style.setProperty('--fill-tone',tones[Math.floor(Math.random()*tones.length)]);
    filler.style.setProperty('--fill-angle',(Math.random()-.5)*85+'deg');
    flatFill.append(filler);
  }
}
addFlatFiller();

function move(nextX,nextY) {
  aimedPrize=undefined;
  x=Math.max(.067,Math.min(.933,nextX));
  y=Math.max(.086,Math.min(.88,nextY));
  aim.style.left=x*100+'%';
  aim.style.top=y*100+'%';
  scene3D?.aim(x,y);
  refreshMarkers();
}
move(x,y);

function tick(now) {
  frame=undefined;
  const dt=Math.min(.040,(now-(lastFrame??now))/1000);
  lastFrame=now;
  let dx=pointer?.x??0,dy=pointer?.y??0;
  for(const key of keys) { dx+=directions[key][0]; dy+=directions[key][1]; }
  if(scene3D) [dx,dy]=scene3D.relativeDirection(dx,dy);
  const speed=.64*dt/Math.max(1,Math.hypot(dx,dy));
  if(!busy) move(x+dx*speed,y+dy*speed);
  if(keys.size || pointer) frame=requestAnimationFrame(tick);
  else lastFrame=undefined;
}
function startMoving() {
  frame??=requestAnimationFrame(tick);
}
function stopMoving() {
  keys.clear();
  if(pointer) {
    const {id}=pointer;
    pointer=undefined;
    if(stick.hasPointerCapture(id)) stick.releasePointerCapture(id);
  }
  knob.style.transform='';
}
function joystick(event) {
  const bounds=stick.getBoundingClientRect(),radius=bounds.width*.32;
  const dx=(event.clientX-bounds.left-bounds.width/2)/radius;
  const dy=(event.clientY-bounds.top-bounds.height/2)/radius;
  const scale=Math.max(1,Math.hypot(dx,dy));
  pointer={id:event.pointerId,x:dx/scale,y:dy/scale};
  knob.style.transform='translate('+pointer.x*radius+'px,'+pointer.y*radius+'px)';
  startMoving();
}
stick.addEventListener('pointerdown',event=>{
  if(event.button!==0 || pointer) return;
  stick.setPointerCapture(event.pointerId);
  joystick(event);
});
stick.addEventListener('pointermove',event=>{
  if(pointer?.id===event.pointerId) joystick(event);
});
for(const type of ['pointerup','pointercancel','lostpointercapture']) stick.addEventListener(type,event=>{
  if(pointer?.id===event.pointerId) stopMoving();
});
board.addEventListener('pointerdown',event=>{
  if(busy || event.button!==0) return;
  const bounds=(scene3D?board:flatBed).getBoundingClientRect();
  const px=(event.clientX-bounds.left)/bounds.width, py=(event.clientY-bounds.top)/bounds.height;
  if(px<0 || px>1 || py<0 || py>1) return;
  const point=scene3D?scene3D.point(px,py):[px,py];
  if(point) {
    move(point[0],point[1]);
    aimedPrize=point[2];
  }
});
function leave(event) {
  if(window.parent===window) return;
  event.preventDefault();
  stopMoving();
  window.parent.postMessage('island:exit-claw',location.origin);
}
exit.addEventListener('click',leave);
window.addEventListener('blur',stopMoving);
window.addEventListener('keydown',event=>{
  if(event.key==='Escape') { leave(event); return; }
  if(Object.hasOwn(directions,event.key)) {
    event.preventDefault();
    if(document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    keys.add(event.key);
    startMoving();
  }
  if(event.code==='Space' && event.target.tagName!=='BUTTON' && event.target.tagName!=='A') {
    event.preventDefault();
    if(!event.repeat) grab();
  }
});
window.addEventListener('keyup',event=>keys.delete(event.key));
function updateControls() {
  count.textContent='已抓到 '+won+' / '+prizes.length;
  drop.disabled=busy || pendingPrize!==undefined || heldPrize!==undefined || won===prizes.length;
  view.disabled=busy;
  refill.hidden=won!==prizes.length || pendingPrize!==undefined || heldPrize!==undefined;
  refreshMarkers();
}
async function animate(element,keyframes,duration) {
  await element.animate(keyframes,{duration:reduceMotion.matches?0:duration,easing:'ease-in-out'}).finished;
}
async function grab() {
  if(drop.disabled || busy || won===prizes.length) return;
  busy=true;
  updateControls();
  let target=aimedPrize?.caught?undefined:aimedPrize;
  if(!target && scene3D) target=scene3D.targetAt(x,y);
  if(!scene3D) {
    let nearest=.109;
    for(const prize of prizes) {
      const distance=Math.hypot((x-prize.x)*cabinetWidth,(y-prize.y)*cabinetDepth);
      if(!prize.caught && distance<=nearest) { target=prize; nearest=distance; }
    }
  }
  result.textContent='抓爪正在下降…';
  if(scene3D) {
    try {
      await scene3D.grab(x,y,prizes.indexOf(target));
    } catch(error) {
      result.textContent='抓取暂时中断，请再试一次。';
      busy=false;
      updateControls();
      console.warn('娃娃机抓取中断',error);
      return;
    }
  } else await grabFlat(target);
  if(target) {
    target.caught=true;
    target.el.hidden=true;
    won++;
    pendingPrize=prizes.indexOf(target);
    result.textContent='玩偶已落入取物口，点一下拾取。';
  } else result.textContent='抓空了，再对准一点试试。';
  busy=false;
  updateControls();
  if(pendingPrize!==undefined) pickup.focus({preventScroll:true});
}
async function grabFlat(target) {
  await animate(aim,[{scale:1},{scale:.62}],310);
  aim.classList.add('closed');
  if(target) target.el.classList.add('caught');
  const lift=animate(aim,[{scale:.62},{scale:1}],310);
  if(target) {
    await Promise.all([lift,animate(target.el,[{translate:'0 0'},{translate:'0 -12px',scale:1.08}],310)]);
    const bounds=flatBed.getBoundingClientRect();
    const dx=(.5-target.x)*bounds.width,dy=(.98-target.y)*bounds.height;
    await animate(target.el,[{translate:'0 -12px',scale:1.08,opacity:1},{translate:dx+'px '+dy+'px',scale:.25,opacity:0}],470);
  } else await lift;
  aim.classList.remove('closed');
}
drop.addEventListener('click',grab);
refill.addEventListener('click',()=>{
  if(busy || won!==prizes.length) return;
  for(const prize of prizes) {
    prize.caught=false;
    prize.el.hidden=false;
    prize.el.classList.remove('caught');
  }
  won=0;
  scene3D?.refill();
  updateControls();
  result.textContent='玩偶已补满。';
  drop.focus();
});


function placeMarker(element,point) {
  element.style.left=50+50*point[0]+'%';
  element.style.top=50-50*point[1]+'%';
}
function refreshMarkers() {
  pickup.hidden=pendingPrize===undefined;
  if(!pickup.hidden) placeMarker(pickup,scene3D?.outlet()??[0,-.59]);
}
function showHeldPrize() {
  if(heldPrize===undefined) return;
  document.querySelector('#prize-portrait').src='./claw/sprites/'+heldPrize+'.png';
  document.querySelector('#prize-label').textContent=names[heldPrize];
  takeAlong.hidden=!walkablePrizes.has(heldPrize);
  heldButton.hidden=true;
  prizeCard.hidden=false;
  stash.focus({preventScroll:true});
}
pickup.addEventListener('click',()=>{
  if(pendingPrize===undefined) return;
  heldPrize=pendingPrize;
  pendingPrize=undefined;
  scene3D?.clearTray();
  result.textContent='已拾取 '+names[heldPrize];
  updateControls();
  showHeldPrize();
});
function storeHeldPrize(follow) {
  if(heldPrize===undefined) return;
  saveIslandPrize(heldPrize,follow);
  result.textContent=follow?names[heldPrize]+'会在岛上和你同行。':'已收入背包。';
  heldPrize=undefined;
  prizeCard.hidden=true;
  heldButton.hidden=true;
  updateControls();
  (refill.hidden?drop:refill).focus({preventScroll:true});
}
stash.addEventListener('click',()=>storeHeldPrize(false));
takeAlong.addEventListener('click',()=>storeHeldPrize(true));
heldButton.addEventListener('click',showHeldPrize);
document.querySelector('#later').addEventListener('click',()=>{
  prizeCard.hidden=true;
  heldButton.hidden=false;
  heldButton.focus();
});
window.addEventListener('resize',()=>requestAnimationFrame(refreshMarkers));

function enableFlat() {
  scene3D?.dispose();
  scene3D=undefined;
  board.classList.remove('is-3d');
  view.hidden=true;
  window.parent.postMessage('island:flat-claw',location.origin);
  result.textContent='点按玩偶，再按下爪。';
}

async function start3D() {
  window.clawStarted=true;
  busy=true;
  updateControls();
  result.textContent='正在准备 3D 玩偶…';
  try {
    scene3D=await window.parent.createIslandClaw(board,prizes);
    board.classList.add('is-3d');
    view.hidden=false;
    scene3D.canvas.addEventListener('webglcontextlost',enableFlat,{once:true});
    move(x,y);
    result.textContent=matchMedia('(pointer: coarse)').matches?'点按玩偶或拖动摇杆瞄准。':'点按玩偶或用方向键瞄准。';
    window.parent.postMessage('island:claw-ready',location.origin);
  } catch(error) {
    enableFlat();
    console.warn('Kitty 3D 娃娃机未能启动',error);
  } finally {
    board.classList.remove('is-loading');
    busy=false;
    updateControls();
  }
}
function updateView(overhead) {
  view.setAttribute('aria-pressed',String(overhead));
  view.textContent=overhead?'斜前方视角':'俯视瞄准';
  requestAnimationFrame(refreshMarkers);
}
view.addEventListener('click',()=>{
  if(scene3D && !busy) updateView(scene3D.toggleView());
});
window.addEventListener('message',event=>{
  if(event.origin!==location.origin || event.source!==window.parent) return;
  if(event.data==='island:claw-opened') {
    requestAnimationFrame(()=>requestAnimationFrame(refreshMarkers));
    return;
  }
  if(event.data!=='island:claw-closed') return;
  stopMoving();
  if(scene3D) updateView(scene3D.setOverhead(false));
});
start3D();
