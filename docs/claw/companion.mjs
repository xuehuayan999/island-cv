import * as THREE from './vendor/three.module.js';

export async function createPrizeCompanion(index, anisotropy) {
  const path='./claw/prizes/'+index;
  const [response,texture]=await Promise.all([fetch(path+'.gz'),new THREE.TextureLoader().loadAsync(path+'.jpg')]);
  if(!response.ok || !response.body) throw new Error('同行玩偶模型读取失败');
  const packed=await response.arrayBuffer();
  const data=new Uint8Array(packed,0,2)[0]===31
    ? await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : packed;
  const original=new Float32Array(data);
  const buffer=new THREE.InterleavedBuffer(original.slice(),11).setUsage(THREE.DynamicDrawUsage);
  let min=Infinity,max=-Infinity;
  for(let i=1;i<original.length;i+=11) {
    min=Math.min(min,original[i]); max=Math.max(max,original[i]);
  }
  const height=max-min;
  const feet=[];
  for(let i=0;i<original.length;i+=11) {
    buffer.array[i+1]-=min;
    buffer.array[i+10]=1-buffer.array[i+10];
    const weight=1-THREE.MathUtils.smoothstep((original[i+1]-min)/height,.012,index===1?.34:.22);
    if(weight>.001) feet.push([i,weight,original[i]>0?1:-1]);
  }
  const geometry=new THREE.BufferGeometry();
  for(const [name,size,offset] of [['position',3,0],['normal',3,3],['uv',2,9]]) {
    geometry.setAttribute(name,new THREE.InterleavedBufferAttribute(buffer,size,offset));
  }
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=anisotropy;
  const material=new THREE.MeshStandardMaterial({map:texture,roughness:.85,color:0xd6d6d6});
  const root=new THREE.Group();
  const mesh=new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;
  const walkingScale=.32/height;
  mesh.scale.setScalar(walkingScale);
  root.add(mesh);
  let lastPose=-1, seated=false;
  const front=new THREE.Vector3(), upright=new THREE.Vector3(), right=new THREE.Vector3();
  const seatBasis=new THREE.Matrix4();
  function sit(forward,up) {
    front.fromArray(forward);
    upright.fromArray(up);
    right.crossVectors(upright,front).normalize();
    root.quaternion.setFromRotationMatrix(seatBasis.makeBasis(right,upright,front));
    if(seated) return;
    gait(0,false);
    seated=true;
    mesh.scale.setScalar(walkingScale*.76);
    for(let i=0;i<original.length;i+=11) {
      const aboveFeet=original[i+1]-min;
      const bend=1-THREE.MathUtils.smoothstep(aboveFeet/height,.05,.40);
      buffer.array[i+1]=aboveFeet*.76;
      buffer.array[i+2]=original[i+2]+bend*height*.14;
    }
    buffer.needsUpdate=true;
  }
  function gait(now, moving) {
    if(seated) {
      seated=false;
      for(let i=0;i<original.length;i+=11) {
        buffer.array[i+1]=original[i+1]-min;
        buffer.array[i+2]=original[i+2];
      }
      mesh.scale.setScalar(walkingScale);
      buffer.needsUpdate=true;
      lastPose=-2;
    }
    const phase=moving?Math.floor(now/33):-1;
    if(phase===lastPose) return;
    lastPose=phase;
    const step=moving?Math.sin(phase*.39):0;
    for(const [i,weight,side] of feet) {
      const swing=side*step;
      buffer.array[i+2]=original[i+2]+swing*weight*height*.105;
      buffer.array[i+1]=original[i+1]-min+Math.max(0,swing)*weight*height*.047;
    }
    mesh.rotation.z=step*.035;
    mesh.position.y=moving?.010*Math.abs(step):0;
    buffer.needsUpdate=true;
  }
  function dispose() {
    root.removeFromParent();
    geometry.dispose();
    material.dispose();
    texture.dispose();
  }
  return {root,gait,sit,dispose};
}
