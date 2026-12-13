'use strict';

const islandPrizeNames=['宫崎骏','比奇堡','大笑奶蛙','海绵','肌肉 Kitty','痞老板','企鹅','青蛙','杀马特','兔子','小玉','Layeye'];
const walkablePrizes=new Set([1,3,4,6,7,8,9]);
function emptyPrizeBag() {
  return {items:[],photos:[],companion:null};
}
let localPrizeBag=emptyPrizeBag();

function readPrizeBag() {
  return localPrizeBag;
}

function resetPrizeBag() {
  for(const photo of localPrizeBag.photos) URL.revokeObjectURL(photo.url);
  localPrizeBag=emptyPrizeBag();
  window.dispatchEvent(new Event('prize-bag-change'));
}

function saveIslandPrize(index,follow=false) {
  // The embedded cabinet and the island share the current visit's backpack.
  if(window.parent!==window && typeof window.parent.saveIslandPrize==='function') {
    window.parent.saveIslandPrize(index,follow);
    return;
  }
  const bag=readPrizeBag();
  if(index!==null && !bag.items.includes(index)) bag.items.push(index);
  if(follow) bag.companion=walkablePrizes.has(index)?index:null;
  window.dispatchEvent(new Event('prize-bag-change'));
}

function saveIslandPhoto(photo) {
  readPrizeBag().photos.push(photo);
  window.dispatchEvent(new Event('prize-bag-change'));
}
