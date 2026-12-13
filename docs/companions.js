'use strict';

const bagOpen=document.querySelector('#bag-open');
const bagPanel=document.querySelector('#bag-panel');
const bagItems=document.querySelector('#bag-items');
let friend,requestedFriend;
let friendTime,friendRequest=0,bagCount=0;

function refreshBag() {
  const bag=readPrizeBag();
  bagItems.replaceChildren();
  for(const index of bag.items) {
    const row=document.createElement('li');
    const portrait=new Image();
    portrait.src='./claw/sprites/'+index+'.png';
    portrait.alt='';
    row.append(portrait,document.createTextNode(islandPrizeNames[index]));
    if(walkablePrizes.has(index)) {
      const button=document.createElement('button');
      const going=bag.companion===index;
      button.type='button';
      button.textContent=going?'结束同行':'一起走';
      button.addEventListener('click',()=>saveIslandPrize(going?null:index,true));
      row.append(button);
    }
    bagItems.append(row);
  }
  for(const photo of bag.photos) {
    const row=document.createElement('li');
    row.className='bag-photo';
    const preview=new Image();
    preview.src=photo.url;
    preview.alt='';
    const view=document.createElement('button');
    view.type='button';
    view.textContent='查看';
    view.setAttribute('aria-label','查看 '+photo.caption);
    view.addEventListener('click',()=>openIslandPhoto(photo,true));
    row.append(preview,document.createTextNode(photo.caption),view);
    bagItems.append(row);
  }
  bagCount=bag.items.length+bag.photos.length;
  bagOpen.textContent='背包 · '+bagCount;
  if(islandClawWorld && requestedFriend!==bag.companion) selectFriend(bag.companion);
  scheduleFrame();
}
function closeBag() {
  bagPanel.hidden=true;
  bagOpen.setAttribute('aria-expanded','false');
}
bagOpen.addEventListener('click',()=>{
  if(!bagPanel.hidden) { closeBag(); return; }
  refreshBag();
  bagPanel.hidden=false;
  bagOpen.setAttribute('aria-expanded','true');
});
document.querySelector('#bag-close').addEventListener('click',()=>{
  closeBag();
  bagOpen.focus({preventScroll:true});
});
window.addEventListener('prize-bag-change',refreshBag);

async function selectFriend(index) {
  const request=++friendRequest;
  requestedFriend=index;
  friend?.dispose();
  friend=undefined;
  if(index===null) return;
  try {
    const {createPrizeCompanion}=await import('./claw/companion.mjs?v=rear-seat');
    const loaded=await createPrizeCompanion(index,islandClawWorld.anisotropy);
    if(request!==friendRequest) { loaded.dispose(); return; }
    loaded.root.visible=false;
    islandClawWorld.attach(loaded.root);
    friend=loaded;
    scheduleFrame();
  } catch(error) { console.warn('同行玩偶未加载',error); }
}
function walkFloor(x,z) {
  const y=groundAt(x,z);
  return dockFooting(x,z)?Math.max(.5,y):y;
}
function friendSeat(distance) {
  // The rear seat pocket in frog.gz is centered at x=-.56 and its floor is y=.082.
  const {center,forward,up}=frogCarFrame(distance,-.56);
  return {p:center.map((v,i)=>v+up[i]*.089),forward,up};
}
function startFriendBoarding(now) {
  if(!friend) return false;
  const {root}=friend;
  park.boarding={
    from:root.visible?root.position.toArray():[park.x,walkFloor(park.x,park.z),park.z],
    player:[park.x,walkFloor(park.x,park.z)+(park.fromHost?.86:.49),park.z],
    started:now
  };
  return true;
}
function updateFriend(now,entered) {
  bagOpen.hidden=!entered || !clawPage.hidden || Boolean(hostVisit) || !bagCount;
  if(bagOpen.hidden && !bagPanel.hidden) closeBag();
  if(!friend) return;
  const {root}=friend;
  const visible=Boolean(entered && park && park.mode!=='wheel' && clawPage.hidden);
  if(!visible) { root.visible=false; friendTime=undefined; return; }
  const dt=Math.min(.06,(now-(friendTime??now))/1000);
  friendTime=now;
  if(park.mode==='coaster') {
    const boarding=park.boarding;
    const {p,forward,up}=friendSeat(coasterTravel(now));
    if(boarding) {
      const travel=easeLens((now-boarding.started)/1150);
      root.position.set(...p.map((v,i)=>boarding.from[i]+(v-boarding.from[i])*travel));
      root.position.y+=.26*Math.sin(Math.PI*travel);
      if(travel<.98) {
        friend.gait(now,!motion.matches);
        root.rotation.set(0,Math.PI/2-Math.atan2(forward[2],forward[0]),0);
      } else friend.sit(forward,up);
    } else {
      root.position.set(...p);
      friend.sit(forward,up);
    }
  } else {
    root.rotation.x=root.rotation.z=0;
    const heading=park.heading;
    const candidates=[[.90,.48],[.94,-.47],[.56,0],[-.42,0]];
    let target;
    for(const [forward,side] of candidates) {
      const x=park.x+forward*Math.cos(heading)-side*Math.sin(heading);
      const z=park.z+forward*Math.sin(heading)+side*Math.cos(heading);
      if(!parkBlocked(x,z)) { target=[x,z]; break; }
    }
    if(!target) { root.visible=false; return; }
    const [x,z]=target;
    if(!root.visible || Math.hypot(root.position.x-park.x,root.position.z-park.z)>3) {
      root.position.set(x,walkFloor(x,z),z);
      root.rotation.y=Math.PI/2-heading;
    }
    const dx=x-root.position.x,dz=z-root.position.z;
    const gap=Math.hypot(dx,dz);
    const moving=gap>.042;
    if(moving) {
      const ratio=Math.min(1,dt*(gap>.6?2.3:1.75)/gap);
      const nx=root.position.x+dx*ratio,nz=root.position.z+dz*ratio;
      if(!parkBlocked(nx,nz)) root.position.set(nx,walkFloor(nx,nz),nz);
      root.rotation.y=Math.PI/2-Math.atan2(dz,dx);
    }
    friend.gait(now,moving && !motion.matches);
  }
  root.visible=true;
}
