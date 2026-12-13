'use strict';

const photoButton=document.querySelector('#fireworks-photo');
const photoPreview=document.querySelector('#photo-preview');
const photoPrint=document.querySelector('#polaroid');
const photoImage=document.querySelector('#photo-image');
const photoCaption=document.querySelector('#photo-caption');
const photoSave=document.querySelector('#photo-save');
const photoDownload=document.querySelector('#photo-download');
let photoRequested=false, photoProcessing=false, currentPhoto, storedPhoto=false;

function updatePhotoButton(showAge,firstPerson) {
  const available=showAge>=2.65 && firstPerson && !hostVisit && clawPage.hidden;
  photoButton.hidden=!available;
  photoButton.disabled=photoProcessing;
  if(!available) photoRequested=false;
}

photoButton.addEventListener('click',()=>{
  photoRequested=true;
  scheduleFrame();
});

function captureIslandPhoto() {
  photoRequested=false;
  photoProcessing=true;
  photoButton.disabled=true;
  // Copy while the WebGL drawing buffer still holds this frame.
  const print=document.createElement('canvas');
  const scale=Math.min(1,1350/Math.max(canvas.width,canvas.height));
  print.width=Math.max(1,Math.round(canvas.width*scale));
  print.height=Math.max(1,Math.round(canvas.height*scale));
  print.getContext('2d').drawImage(canvas,0,0,print.width,print.height);
  const caption='小岛烟花 · '+islandTimeLabel;
  print.toBlob(blob=>{
    photoProcessing=false;
    if(blob) openIslandPhoto({url:URL.createObjectURL(blob),caption},false);
    scheduleFrame();
  },'image/jpeg',.93);
}

function openIslandPhoto(photo,stored) {
  currentPhoto=photo;
  storedPhoto=stored;
  photoImage.src=photo.url;
  photoCaption.textContent=photo.caption;
  photoDownload.href=photo.url;
  photoDownload.download=photo.caption.replace(' · ','-').replace(':','-')+'.jpg';
  photoSave.hidden=stored;
  photoPreview.showModal();
  if(!stored && !motion.matches) {
    photoPrint.animate([
      {transform:'translateY(-95%)',opacity:0},
      {opacity:1,offset:.42},
      {transform:'translateY(0)',opacity:1}
    ],{duration:700,easing:'cubic-bezier(.21,.6,.32,1)'});
  }
}

photoSave.addEventListener('click',()=>{
  if(!currentPhoto || storedPhoto) return;
  saveIslandPhoto(currentPhoto);
  storedPhoto=true;
  photoPreview.close();
  bagOpen.hidden=false;
  bagOpen.focus({preventScroll:true});
});
document.querySelector('#photo-close').addEventListener('click',()=>photoPreview.close());
photoPreview.addEventListener('close',()=>{
  // A close event can arrive after another photo has already opened.
  if(photoPreview.open) return;
  if(currentPhoto && !storedPhoto) URL.revokeObjectURL(currentPhoto.url);
  currentPhoto=undefined;
  photoImage.removeAttribute('src');
  photoDownload.removeAttribute('href');
});
photoPreview.addEventListener('keydown',event=>event.stopPropagation());
