import * as THREE from '../claw/vendor/three.module.js';
import {GLTFLoader} from '../host/GLTFLoader.mjs';

import {boardingGripGeometry} from './boarding-grip.mjs';

// Local +X points across the seat; the train moves toward local -Z.
export function createFrontSeat(redraw) {
  const rig=new THREE.Group();
  rig.visible=false;
  const right=new THREE.Vector3(),up=new THREE.Vector3(),back=new THREE.Vector3();
  const basis=new THREE.Matrix4();
  const barMaterial=new THREE.MeshStandardMaterial({color:0x3a5351,roughness:.72});
  const mountMaterial=new THREE.MeshStandardMaterial({color:0x91b3a9,metalness:.28,roughness:.4});
  const sleeve=new THREE.MeshStandardMaterial({color:0x343844,roughness:.91});
  function rod(a,b,r1,r2,material) {
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start);
    const part=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,delta.length(),16),material);
    part.position.copy(start).lerp(end,.5);
    part.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
    rig.add(part);
  }
  const scale=.55,reach=.30,height=.268,spacing=.080,edge=.132;
  rod([-edge,height,-reach],[edge,height,-reach],.019*scale,.019*scale,barMaterial);
  for(const sign of [-1,1]){
    rod([sign*edge,height,-reach],[sign*edge,.132,-.19],.009,.013,mountMaterial);
    rod([sign*(spacing+.062*scale),height-.035*scale,-reach+.275*scale],
        [sign*.195,height-.135,-.005],.045*scale,.043,sleeve);
  }
  // The first seated frame can precede the full hand download on a cold visit.
  const boardingGeometry=boardingGripGeometry();
  const skin=new THREE.MeshStandardMaterial({color:0xd99a73,roughness:.82});
  const grips=[-1,1].map(sign=>{
    const anchor=new THREE.Group();
    anchor.position.set(sign*spacing,height,-reach);
    anchor.scale.set(sign*scale,scale,scale);
    anchor.add(new THREE.Mesh(boardingGeometry,skin));
    rig.add(anchor);
    return anchor;
  });
  new GLTFLoader().load(new URL('./grip.glb',import.meta.url).href,gltf=>{
    for(const anchor of grips){
      anchor.clear();
      anchor.add(gltf.scene.clone());
    }
    boardingGeometry.dispose();
    skin.dispose();
    redraw();
  },undefined,error=>console.warn('前排双手未加载',error));
  function pose(frame) {
    rig.visible=Boolean(frame);
    if(!frame) return;
    up.fromArray(frame.up);
    back.fromArray(frame.forward).negate();
    right.crossVectors(up,back).normalize();
    basis.makeBasis(right,up,back);
    rig.quaternion.setFromRotationMatrix(basis);
    rig.position.fromArray(frame.center);
  }
  return {rig,pose};
}
