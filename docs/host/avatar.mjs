import * as THREE from '../claw/vendor/three.module.js';
import { GLTFLoader } from './GLTFLoader.mjs';

export async function makeIslandHost(anisotropy) {
  const {scene,animations}=await new GLTFLoader().loadAsync('./host/owner.glb');
  const root=new THREE.Group();
  root.add(scene);
  scene.traverse(node=>{
    if(!node.isMesh) return;
    node.frustumCulled=false;
    node.castShadow=true;
    node.material.envMapIntensity=.35;
    node.material.color.multiplyScalar(.79);
    for(const map of [node.material.map,node.material.normalMap,node.material.roughnessMap]){
      if(map) map.anisotropy=anisotropy;
    }
  });
  const walk=animations.find(clip=>clip.name==='Walking');
  const mixer=new THREE.AnimationMixer(scene);
  const action=walk?mixer.clipAction(walk):null;
  if(action) action.play();
  function pose(time) {
    if(action) {
      // Keep her feet on the dock while she waits, using a small part of her authored motion.
      const sample=.05+.019*Math.sin(time*1.7);
      mixer.setTime(walk.duration*sample);
    }
  }
  pose(0);
  const bounds=new THREE.Box3().setFromObject(scene,true);
  const scale=.74/(bounds.max.y-bounds.min.y);
  scene.scale.setScalar(scale);
  scene.position.set(-scale*(bounds.min.x+bounds.max.x)/2,-scale*bounds.min.y,0);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(.50,.38),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 local;
      void main(){ local=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`varying vec2 local;
      void main(){ float strength=.28*(1.0-smoothstep(.12,1.0,length(local))); gl_FragColor=vec4(.21,.13,.09,strength); }`
  }));
  shadow.rotation.x=-Math.PI/2;
  shadow.position.y=.003;
  root.add(shadow);
  return {root,pose};
}
