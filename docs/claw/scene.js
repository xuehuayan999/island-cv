import * as THREE from './vendor/three.module.js';

const width=1.42, depth=1.04, top=.77, travelHeight=.708;
const toX=x=>(x-.5)*width;
const toZ=z=>(z-.5)*depth;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');

// These sewn sea creatures are part of the cabinet lining, below the playable layer.
function createPlushLining(scene) {
  const sphere=new THREE.SphereGeometry(1,20,12);
  const star=sphere.clone();
  const points=star.attributes.position;
  for(let i=0;i<points.count;i++) {
    const x=points.getX(i),z=points.getZ(i);
    const radius=.69+.30*Math.cos(5*Math.atan2(z,x))*Math.hypot(x,z);
    points.setXYZ(i,x*radius,points.getY(i),z*radius);
  }
  star.computeVertexNormals();
  const outline=new THREE.Shape();
  outline.moveTo(0,.45);
  outline.bezierCurveTo(-.35,.49,-.83,.20,-1,-.40);
  outline.bezierCurveTo(-.64,-.18,-.25,-.26,0,-.09);
  outline.bezierCurveTo(.25,-.26,.64,-.18,1,-.40);
  outline.bezierCurveTo(.83,.20,.35,.49,0,.45);
  const fluke=new THREE.ExtrudeGeometry(outline,{
    depth:.16,bevelEnabled:true,bevelSize:.065,bevelThickness:.10,bevelSegments:3,curveSegments:8
  });
  fluke.translate(0,0,-.08);
  fluke.rotateX(Math.PI/2);
  const rounded=[],stars=[],tails=[];
  let toyParts,minY,maxY,ceiling=0;
  const piece=new THREE.Object3D(), toy=new THREE.Object3D();
  function stitch(list,color,x,y,z,sx,sy,sz,ax=0,ay=0,az=0) {
    piece.position.set(x,y,z);
    piece.rotation.set(ax,ay,az);
    piece.scale.set(sx,sy,sz);
    piece.updateMatrix();
    const transform=new THREE.Matrix4().multiplyMatrices(toy.matrix,piece.matrix);
    const m=transform.elements;
    const height=list===tails?1.08*Math.abs(m[1])+.19*Math.abs(m[5])+.55*Math.abs(m[9])
      : Math.hypot(m[1],m[5],m[9]);
    minY=Math.min(minY,m[13]-height);
    maxY=Math.max(maxY,m[13]+height);
    toyParts.push(transform);
    list.push([transform,color]);
  }
  const oval=(...args)=>stitch(rounded,...args);
  let seed=341027;
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const ink=0x484555, shell=0xffeacb;
  const starColors=[0xe9a854,0xf9a081,0xf5c96d,0xd98091];
  const whaleColors=[0x6ba7c1,0x70afa5,0x98a4ca,0x579bb6];
  const sealColors=[0xe9d8bf,0xa3afb7,0xbcae9a,0xd6c2a8];
  const pick=colors=>colors[Math.floor(random()*colors.length)];
  const centers=[];
  // Pack from loose handfuls, choosing the best of a few random gaps for each plush.
  for(let i=0;i<39;i++) {
    toyParts=[]; minY=Infinity; maxY=-Infinity;
    const kind=Math.floor(random()*3);
    const scale=.78+.48*random(), radius=.109*scale;
    let best;
    for(let j=0;j<28;j++) {
      const x=(random()*2-1)*(.769-.137*scale);
      const z=-.025+(random()*2-1)*(.538-.142*scale);
      let gap=Infinity;
      for(const neighbor of centers) {
        gap=Math.min(gap,Math.hypot(x-neighbor.x,z-neighbor.z)-neighbor.radius-radius);
      }
      if(!best||gap>best.gap) best={x,z,radius,gap};
    }
    centers.push(best);
    const nest=THREE.MathUtils.clamp(-best.gap,0,.040);
    toy.scale.setScalar(scale);
    toy.position.set(best.x,.054*scale+nest,best.z);
    toy.rotation.set((random()-.5)*.69,(random()-.5)*Math.PI*2,(random()-.5)*.64);
    toy.updateMatrix();
    if(kind===0) {
      stitch(stars,pick(starColors),0,0,0,.124,.052,.120);
      for(const x of [-.021,.021]) {
        oval(ink,x,.049,.012,.005,.0035,.006);
        oval(0xe59083,x*1.7,.044,.020,.009,.003,.004);
      }
      oval(0xba6f66,0,.047,.032,.009,.003,.004);
      for(let arm=0;arm<5;arm++) {
        const angle=arm*Math.PI*2/5;
        oval(0xfbe4b8,.083*Math.cos(angle),.036,.080*Math.sin(angle),.010,.003,.003,0,-angle);
      }
    } else if(kind===1) {
      const body=pick(whaleColors);
      oval(body,0,.004,.020,.081,.064,.093);
      oval(shell,0,-.017,.058,.064,.039,.062);
      oval(body,0,.002,-.064,.052,.041,.062,-.12);
      stitch(tails,body,0,.016,-.109,.084,.062,.085,-.22);
      oval(body,0,.059,-.009,.013,.022,.030,-.40);
      for(const side of [-1,1]) {
        oval(body,side*.077,-.004,.006,.046,.015,.026,0,side*.58,side*.23);
        oval(ink,side*.052,.032,.089,.007,.008,.006);
        oval(0xe4a29f,side*.058,.020,.086,.011,.005,.006);
      }
    } else {
      const fur=pick(sealColors);
      oval(fur,0,-.005,-.019,.072,.053,.100);
      oval(fur,0,.019,.048,.072,.056,.068);
      oval(ink,0,.038,.117,.010,.006,.006);
      for(const side of [-1,1]) {
        oval(shell,side*.012,.028,.108,.023,.015,.015);
        oval(ink,side*.034,.053,.099,.007,.007,.005);
        oval(ink,side*.026,.031,.119,.003,.002,.002);
        oval(ink,side*.030,.025,.117,.003,.002,.002);
        oval(fur,side*.066,-.017,.005,.033,.014,.046,0,-side*.54);
        oval(fur,side*.026,-.014,-.104,.031,.014,.036,0,side*.53);
      }
    }
    const lift=Math.max(0,.001-minY);
    for(const transform of toyParts) transform.elements[13]+=lift;
    ceiling=Math.max(ceiling,maxY+lift);
  }
  const fabric=new THREE.MeshStandardMaterial({roughness:.98});
  const lining=new THREE.Group();
  for(const [geometry,parts] of [[sphere,rounded],[star,stars],[fluke,tails]]) {
    const mesh=new THREE.InstancedMesh(geometry,fabric,parts.length);
    parts.forEach(([matrix,color],i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,new THREE.Color(color));
    });
    mesh.computeBoundingSphere();
    lining.add(mesh);
  }
  scene.add(lining);
  const probe=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  return {
    ceiling,
    heightAt(x,z) {
      lining.updateWorldMatrix(true,true);
      probe.ray.origin.set(x,.5,z);
      probe.ray.direction.set(0,-1,0);
      probe.ray.applyMatrix4(lining.matrixWorld);
      const hit=probe.intersectObjects(lining.children,false)[0];
      return hit?lining.worldToLocal(hit.point).y:.018;
    }
  };
}

export async function createClawScene(board,prizes,host) {
  const scene=new THREE.Group();
  let overhead=false;
  // The warm strip lights the prize bed at night, while the cabinet follows the island's sun.
  const lamp=new THREE.PointLight(0xffedd3,.045,.88);
  lamp.position.set(.04,.74,.36);
  scene.add(lamp);
  const material=(color,metalness=0)=>new THREE.MeshStandardMaterial({color,metalness,roughness:.50});
  const blue=material(0x508dca), ivory=material(0xfff1db), metal=material(0xadc4de,.47);
  const pink=material(0xb83d66), dark=material(0x283e5a);
  function box(group,w,h,d,x,y,z,mat) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z);
    group.add(mesh);
    return mesh;
  }
  const glass=new THREE.MeshBasicMaterial({
    color:0x9ce2ff,transparent:true,opacity:.11,depthWrite:false
  });
  const trim=material(0x74b3e1);
  const canopyRails=new THREE.Group();
  scene.add(canopyRails);
  box(scene,1.50,.025,1.09,0,-.012,0,ivory);
  box(scene,1.57,.72,.015,0,.37,-.57,glass).renderOrder=1;
  for(const sign of [-1,1]) {
    box(scene,.020,.72,1.10,sign*.79,.38,0,glass).renderOrder=2;
    for(const z of [-.57,.52]) box(scene,.047,.80,.045,sign*.80,.39,z,blue);
    box(canopyRails,.046,.036,1.13,sign*.80,.79,-.024,trim);
  }
  box(canopyRails,1.65,.065,.064,0,.79,.52,blue);
  box(canopyRails,1.65,.065,.064,0,.79,-.57,blue);
  const light=material(0xfff6d6);
  light.emissive.setHex(0xffdda2);
  light.emissiveIntensity=.50;
  box(canopyRails,1.50,.020,.018,0,.750,.505,light);
  const chuteZ=.638;
  box(scene,.33,.013,.185,0,.015,chuteZ,dark);
  for(const side of [-1,1]) {
    box(scene,.021,.062,.19,side*.17,.046,chuteZ,trim);
    box(scene,.35,.062,.016,0,.046,chuteZ+side*.095,trim);
  }
  const tray=new THREE.Group();
  tray.position.set(0,-.485,.79);
  scene.add(tray);
  let delivered;
  const crossbar=box(scene,1.48,.018,.026,0,top,0,metal);
  const carriage=box(scene,.10,.048,.067,0,top,0,pink);
  const cable=box(scene,.008,1,.008,0,0,0,metal);
  const claw=new THREE.Group();
  scene.add(claw);
  box(claw,.105,.042,.089,0,0,0,pink);
  const jaws=Array.from({length:3},(_,i)=>{
    const pivot=new THREE.Group(),axis=new THREE.Group();
    axis.rotation.y=i*2*Math.PI/3;
    pivot.position.set(.025,-.010,0);
    axis.add(pivot);
    claw.add(axis);
    box(pivot,.014,.079,.016,.027,-.030,0,metal).rotation.z=.73;
    box(pivot,.015,.053,.017,.048,-.084,0,metal).rotation.z=-.32;
    box(pivot,.026,.014,.022,.035,-.106,0,dark).rotation.z=-.22;
    return pivot;
  });
  const lining=createPlushLining(scene);
  const ring=new THREE.Mesh(new THREE.RingGeometry(.101,.109,48),new THREE.MeshBasicMaterial({
    color:0xac2852,side:THREE.DoubleSide,depthWrite:false,depthTest:false
  }));
  ring.renderOrder=4;
  ring.rotation.x=-Math.PI/2;
  scene.add(ring);
  const loader=new THREE.TextureLoader();
  async function loadGeometry(path,imagePath) {
    const [packed,texture]=await Promise.all([
      fetch(path).then(response=>{
        if(!response.ok) throw new Error('娃娃机模型读取失败');
        return response.arrayBuffer();
      }),
      loader.loadAsync(imagePath)
    ]);
    const magic=new Uint8Array(packed,0,2);
    const data=magic[0]===31 && magic[1]===139
      ? await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : packed;
    if(!data.byteLength || data.byteLength%132) throw new Error('娃娃机模型格式错误');
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=Math.min(4,host.anisotropy);
    return {vertices:new Float32Array(data),texture};
  }
  function meshFrom(vertices,texture) {
    const geometry=new THREE.BufferGeometry();
    const buffer=new THREE.InterleavedBuffer(vertices,11);
    geometry.setAttribute('position',new THREE.InterleavedBufferAttribute(buffer,3,0));
    geometry.setAttribute('normal',new THREE.InterleavedBufferAttribute(buffer,3,3));
    geometry.setAttribute('uv',new THREE.InterleavedBufferAttribute(buffer,2,9));
    return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map:texture,roughness:.75,side:THREE.DoubleSide}));
  }
  let canopy;
  async function loadCabinet() {
    const {vertices,texture}=await loadGeometry('./claw/cabinet.gz','./claw/cabinet.png');
    const body=[], crown=[];
    for(let i=0;i<vertices.length;i+=33) {
      const y=(vertices[i+1]+vertices[i+12]+vertices[i+23])/3;
      if(y>.541 && y<1.152) continue;
      for(let n=i;n<i+33;n+=11) {
        (y<=.541?body:crown).push(vertices[n]*1.72,
          y<=.541?(vertices[n+1]-.545)*1.43:.81+(vertices[n+1]-1.155)*.74,
          vertices[n+2]*1.52+.041,vertices[n+3],vertices[n+4],vertices[n+5],
          1,1,1,vertices[n+9],1-vertices[n+10]);
      }
    }
    canopy=meshFrom(new Float32Array(crown),texture);
    const base=meshFrom(new Float32Array(body),texture);
    base.castShadow=true;
    scene.add(base,canopy);
  }
  async function loadPrize(index) {
    const path='./claw/prizes/'+index;
    const modelScale=2.24;
    try {
      const {vertices,texture}=await loadGeometry(path+'.gz',path+'.jpg');
      for(let i=0;i<vertices.length;i+=11) {
        vertices[i]*=modelScale;
        vertices[i+1]*=modelScale;
        vertices[i+2]*=modelScale;
        vertices[i+10]=1-vertices[i+10];
      }
      return meshFrom(vertices,texture);
    } catch {
      // A single missing model can use its matching portrait inside the live cabinet.
      const portrait=await loader.loadAsync('./claw/sprites/'+index+'.png');
      portrait.colorSpace=THREE.SRGBColorSpace;
      const size=modelScale*384/2060; // original portrait scale in pixels per model unit
      const geometry=new THREE.PlaneGeometry(size,size).rotateX(-.38);
      return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
        map:portrait,roughness:.86,side:THREE.DoubleSide,alphaTest:.45
      }));
    }
  }
  const cabinetReady=loadCabinet();
  const prizesReady=Promise.all(prizes.map(async (prize,index)=>{
    const mesh=await loadPrize(index);
    mesh.userData.prize=prize;
    scene.add(mesh);
    return {mesh,prize};
  }));
  const [models]=await Promise.all([prizesReady,cabinetReady]);
  const playMeshes=models.map(model=>model.mesh);
  const vertex=new THREE.Vector3();
  function settle(model) {
    const {mesh,prize}=model;
    model.x=toX(prize.x);
    model.z=toZ(prize.y);
    mesh.rotation.set(0,prize.yaw??0,prize.lean??0,'YXZ');
    mesh.position.set(model.x,0,model.z);
    mesh.updateMatrix();
    const positions=mesh.geometry.attributes.position;
    const bounds=new THREE.Box3();
    for(let i=0;i<positions.count;i++) {
      bounds.expandByPoint(vertex.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrix));
    }
    model.bounds=bounds;
    const bedHeight=Math.max(lining.heightAt(model.x,model.z),
      lining.heightAt(model.x+.035,model.z),lining.heightAt(model.x-.035,model.z));
    model.restY=bedHeight-.009-bounds.min.y;
    model.crownY=model.restY+bounds.max.y;
    mesh.position.y=model.restY;
    mesh.visible=true;
    mesh.updateMatrixWorld(true);
  }
  models.forEach(settle);
  const cabinetFinishes=new Set();
  scene.traverse(part=>{ if(part.material?.isMeshStandardMaterial) cabinetFinishes.add(part.material); });
  for(const finish of cabinetFinishes) {
    finish.color.multiplyScalar(.69);
    finish.envMapIntensity=.30;
  }
  host.attach(scene);
  const render=host.redraw;
  function pose(x,y,z,open=1) {
    claw.position.set(x,y,z);
    carriage.position.x=x;
    carriage.position.z=crossbar.position.z=z;
    cable.position.set(x,(top+y)/2,z);
    cable.scale.y=Math.max(.01,top-y);
    for(const pivot of jaws) pivot.rotation.z=THREE.MathUtils.lerp(-.24,.26,open);
  }
  function aim(x,y) {
    pose(toX(x),travelHeight,toZ(y));
    const target=targetAt(x,y);
    const model=models.find(entry=>entry.prize===target);
    ring.position.set(toX(x),(model?.crownY??lining.ceiling)+.009,toZ(y));
    ring.visible=true;
    render();
  }
  const ray=new THREE.Raycaster(),hit=new THREE.Vector3(),inverse=new THREE.Matrix4();
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0),-lining.ceiling);
  const projected=new THREE.Vector3();
  function project(x,y,z) {
    return scene.localToWorld(projected.set(x,y,z)).project(host.camera).toArray();
  }
  const dropRay=new THREE.Raycaster();
  const dropOrigin=new THREE.Vector3();
  const dropDirection=new THREE.Vector3(0,-1,0);
  const dropSamples=[[0,0]];
  for(const radius of [.057,.105]) {
    for(let i=0;i<8;i++) {
      const angle=i*Math.PI/4;
      dropSamples.push([radius*Math.cos(angle),radius*Math.sin(angle)]);
    }
  }
  function targetAt(x,y) {
    const X=toX(x), Z=toZ(y), radius=.109;
    const candidates=models.filter(({mesh,bounds})=>mesh.visible &&
      X>=bounds.min.x-radius && X<=bounds.max.x+radius &&
      Z>=bounds.min.z-radius && Z<=bounds.max.z+radius).map(({mesh})=>mesh);
    if(!candidates.length) return undefined;
    for(const [dx,dz] of dropSamples) {
      dropRay.set(scene.localToWorld(dropOrigin.set(X+dx,top+.02,Z+dz)),dropDirection);
      const match=dropRay.intersectObjects(candidates,false)[0];
      if(match) return match.object.userData.prize;
    }
  }
  function outlet() {
    return project(0,-.41,.85);
  }
  function relativeDirection(dx,dy) {
    const origin=project(0,.36,0);
    const right=project(.22,.36,0);
    const down=project(0,.36,.22);
    const a=right[0]-origin[0],b=down[0]-origin[0],c=origin[1]-right[1],d=origin[1]-down[1];
    const determinant=a*d-b*c;
    if(Math.abs(determinant)<.00001) return [dx,dy];
    const scale=Math.hypot(a,c);
    return [(d*dx-b*dy)/determinant*scale,(a*dy-c*dx)/determinant*scale];
  }
  function clearTray() {
    if(delivered) tray.remove(delivered);
    delivered=undefined;
    render();
  }
  function point(x,y) {
    ray.setFromCamera(new THREE.Vector2(x*2-1,1-y*2),host.camera);
    const hitToy=ray.intersectObjects(playMeshes,false).find(hit=>hit.object.visible);
    if(hitToy) {
      const {prize}=hitToy.object.userData;
      return [prize.x,prize.y,prize];
    }
    ray.ray.applyMatrix4(inverse.copy(scene.matrixWorld).invert());
    if(!ray.ray.intersectPlane(plane,hit) || Math.abs(hit.x)>width/2 || Math.abs(hit.z)>depth/2) return null;
    return [hit.x/width+.5,hit.z/depth+.5];
  }
  function tween(duration,update) {
    if(reducedMotion.matches) { update(1);render();return Promise.resolve(); }
    return new Promise(resolve=>{
      let start;
      function frame(now) {
        start??=now;
        const t=Math.min(1,(now-start)/duration);
        update(t*t*(3-2*t));render();
        if(t<1) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
  }
  async function grab(x,y,index) {
    ring.visible=false;
    const X=toX(x), Z=toZ(y), prize=models[index];
    const gx=prize?.x??X,gz=prize?.z??Z;
    // Even on an empty drop, the lowest metal fingertip clears every lining toy.
    // Center at travel height before descending. Never carry a toy across the pile or through the lip.
    const clearance=.132;
    const nearbyCrown=models.reduce((height,model)=>{
      const {min,max}=model.bounds;
      if(!model.mesh.visible || gx<min.x-.09 || gx>max.x+.09 || gz<min.z-.09 || gz>max.z+.09) return height;
      return Math.max(height,model.crownY);
    },lining.ceiling);
    const low=Math.min(travelHeight,Math.max(nearbyCrown+clearance,(prize?.crownY??0)+clearance));
    await tween(120,t=>pose(THREE.MathUtils.lerp(X,gx,t),travelHeight,THREE.MathUtils.lerp(Z,gz,t)));
    await tween(330,t=>pose(gx,THREE.MathUtils.lerp(travelHeight,low,t),gz));
    await tween(140,t=>pose(gx,low,gz,1-t));
    if(prize) {
      const {mesh}=prize;
      const bottom=prize.bounds.min.y;
      const carryingScale=.42;
      const carryFloor=.49;
      const carryY=carryFloor-bottom*carryingScale;
      await tween(400,t=>{
        const scale=THREE.MathUtils.lerp(1,carryingScale,t);
        pose(gx,THREE.MathUtils.lerp(low,travelHeight,t),gz,0);
        mesh.scale.setScalar(scale);
        mesh.position.y=THREE.MathUtils.lerp(prize.restY+bottom,carryFloor,t)-bottom*scale;
      });
      await tween(550,t=>{
        const px=THREE.MathUtils.lerp(gx,0,t), pz=THREE.MathUtils.lerp(gz,chuteZ,t);
        pose(px,travelHeight,pz,0);
        mesh.position.set(px,carryY,pz);
      });
      await tween(340,t=>{
        pose(0,travelHeight,chuteZ,Math.min(1,t*4));
        mesh.position.y=THREE.MathUtils.lerp(carryY,.012-bottom*carryingScale,t*t);
      });
      mesh.visible=false;
      mesh.position.set(gx,prize.restY,gz);
      mesh.scale.setScalar(1);
      clearTray();
      delivered=mesh.clone();
      delivered.visible=true;
      delivered.scale.setScalar(.50);
      delivered.position.set(0,-bottom*.50,0);
      delivered.rotation.set(0,0,0);
      tray.add(delivered);
      await tween(240,t=>pose(THREE.MathUtils.lerp(0,X,t),travelHeight,THREE.MathUtils.lerp(chuteZ,Z,t)));
    } else {
      await tween(320,t=>pose(gx,THREE.MathUtils.lerp(low,travelHeight,t),gz,t));
    }
    if(!prize) await tween(150,t=>pose(THREE.MathUtils.lerp(gx,X,t),travelHeight,THREE.MathUtils.lerp(gz,Z,t)));
    aim(x,y);
  }
  function refill() {
    models.forEach(settle);
    render();
  }
  function setOverhead(value) {
    overhead=value;
    canopy.visible=canopyRails.visible=!overhead;
    crossbar.visible=!overhead;
    host.setOverhead(overhead);
    return overhead;
  }
  function dispose() {
    host.detach(scene);
    const textures=new Set(),materials=new Set();
    scene.traverse(object=>{
      if(!object.isMesh) return;
      object.geometry.dispose();
      for(const mat of [].concat(object.material)) {
        materials.add(mat);
        if(mat.map) textures.add(mat.map);
      }
    });
    for(const mat of materials) mat.dispose();
    for(const texture of textures) texture.dispose();
  }
  aim(.5,.53);
  return {aim,point,targetAt,outlet,relativeDirection,clearTray,grab,refill,setOverhead,toggleView:()=>setOverhead(!overhead),dispose,canvas:host.canvas};
}
