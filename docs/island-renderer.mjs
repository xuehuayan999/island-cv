import * as THREE from './claw/vendor/three.module.js';
import { createIslandSky } from './island-sky.mjs?v=weather';
import { createMonument } from './monument.mjs?v=landmark-clock';
import { createIslandFireworks } from './island-fireworks.mjs?v=sky-dialog';

import {createFrontSeat} from './coaster/front-seat.mjs?v=boarding';

export function createIslandRenderer(canvas, vertexShader, fragmentShader, redraw) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: 'high-performance'});
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const landscape = new THREE.Group();
  const coverScene = new THREE.Scene();
  coverScene.add(landscape);
  const overview = new THREE.OrthographicCamera(-1, 1, 1, -1, .04, 160);
  const firstPerson = new THREE.PerspectiveCamera(52, 1, .07, 110);
  const aim = new THREE.Vector3();
  const layers = [];
  const loader = new THREE.TextureLoader();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  let monument, currentCamera = overview, activeScene = coverScene;
  let groundShadow;

  const neutral = new THREE.DataTexture(new Uint8Array([128,128,128,255]), 1, 1);
  neutral.needsUpdate = true;
  const blankMask = new THREE.DataTexture(new Uint8Array([0,0,0,255]), 1, 1);
  blankMask.needsUpdate = true;
  const uniforms = {
    time: {value: 0}, reefTime: {value: 0}, perspective: {value: 0},
    camera: {value: new THREE.Vector3()}, forward: {value: new THREE.Vector3()},
    pathsVisible: {value: false}, pathMask: {value: blankMask}, reefContact: {value: blankMask},
    plazaVisible: {value: false}, libraryVisible: {value: 0}, lingnanVisible: {value: 0}, treesVisible: {value: false},
    weather: {value:new THREE.Vector3()}, lightingMode: {value: 0}, streetLights: {value: []}, treeShadows: {value: []},
    pointerRipples: {value: new Float32Array(40)}, sharkWake: {value: new THREE.Vector4()},
    splashA: {value: [0,0,0,0]}, splashB: {value: [0,0,0,0]},
    frogBanks: {value: null}, frogPath: {value: null}, frogDirections: {value: null}, detailTexture: {value: neutral}
  };
  const sky = createIslandSky(THREE, uniforms.time, uniforms.weather);
  const fireworks=createIslandFireworks(THREE);
  landscape.add(sky,fireworks.points);
  loader.loadAsync('./materials/island-detail.png').then(texture => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = anisotropy;
    uniforms.detailTexture.value = texture;
    redraw();
  }).catch(error => console.warn('小岛材质纹理未加载', error));

  loader.loadAsync('./materials/reef-contact.png').then(texture => {
    texture.anisotropy = anisotropy;
    uniforms.reefContact.value = texture;
    redraw();
  }).catch(error => console.warn('礁石水线细节未加载', error));

  const ready = createMonument(THREE).then(result => {
    monument = result;
    if (groundShadow) monument.scene.add(groundShadow);
    redraw();
  }).catch(error => console.error('自由奶蛙像未加载', error));

  canvas.addEventListener('webglcontextrestored', () => {
    monument?.invalidate();
  });

  function uploadMesh(data,indices) {
    const buffer = new THREE.InterleavedBuffer(data instanceof Float32Array ? data : new Float32Array(data), 11);
    const geometry = new THREE.BufferGeometry();
    for (const [name, size, offset] of [['position',3,0], ['normal',3,3], ['tint',3,6], ['uv',2,9]]) {
      geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, size, offset));
    }
    if(indices) geometry.setIndex(new THREE.BufferAttribute(indices,1));
    return {geometry};
  }

  // The old island atlases store their UV origin in the upper left.
  function prepareAtlas(texture) {
    texture.flipY = false;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
    return texture;
  }
  async function textureAt(url) { return prepareAtlas(await loader.loadAsync(url)); }
  function canvasTexture(canvas) { return prepareAtlas(new THREE.CanvasTexture(canvas)); }

  function begin(width, height, eye, forward, halfHeight, isPerspective, roll=0) {
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
    const aspect = width / height;
    sky.visible = isPerspective;
    if (isPerspective) {
      currentCamera = firstPerson;
      currentCamera.aspect = aspect;
      currentCamera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfHeight));
    } else {
      currentCamera = overview;
      currentCamera.top = halfHeight;
      currentCamera.bottom = -halfHeight;
      currentCamera.left = -aspect * halfHeight;
      currentCamera.right = aspect * halfHeight;
    }
    currentCamera.position.fromArray(eye);
    uniforms.camera.value.copy(currentCamera.position);
    uniforms.forward.value.fromArray(forward);
    currentCamera.lookAt(aim.copy(currentCamera.position).add(uniforms.forward.value));
    if(roll) currentCamera.rotateZ(roll);
    currentCamera.updateProjectionMatrix();
    uniforms.perspective.value = Number(isPerspective);
    for (const layer of layers) {
      if (!layer) continue;
      for (let i = 0; i < layer.used; i++) layer.instances[i].visible = false;
      layer.used = 0;
    }
  }

  function createLayer(surface, asset) {
    const landmark=surface===8?0:surface===14?1:
      surface>=20 && surface<=25?3:surface===19 || (surface>=29 && surface<=34) || (surface>=43 && surface<=46)?4:-1;
    const submerged = surface >= 9 && surface <= 13;
    const material = new THREE.RawShaderMaterial({
      vertexShader, fragmentShader, side: THREE.DoubleSide, transparent: submerged,
      forceSinglePass: true, depthWrite: surface !== 0,
      uniforms: {
        ...uniforms, landmarkLight:{value:0}, surface: {value: surface}, pitch: {value: 0},
        swimmer: {value: new THREE.Vector4()}, modelTexture: {value: asset.texture || null},
        cabinCutaway: {value: 1000}, texturedModel: {value: false}
      }
    });
    if (surface === 1) {
      groundShadow = new THREE.Mesh(asset.geometry, new THREE.ShadowMaterial({
        color: 0x344049, opacity: .24, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      }));
      groundShadow.receiveShadow = true;
      if (monument) monument.scene.add(groundShadow);
    }
    return {material, landmark, instances: [], used: 0};
  }

  const fixedPose = [0,0,0,0];
  function show(surface, asset, pose = fixedPose, pitch = 0, cutaway = 1000) {
    const layer = layers[surface] ??= createLayer(surface, asset);
    layer.material.uniforms.landmarkLight.value=landmarkGlow[layer.landmark]??0;
    let mesh = layer.instances[layer.used];
    if (!mesh) {
      mesh = new THREE.Mesh(asset.geometry, layer.material);
      // Ride, animal and building positions are applied inside their vertex shader.
      mesh.frustumCulled = false;
      mesh.renderOrder = surface === 0 ? -1000 : surface;
      mesh.onBeforeRender = function() {
        const u = this.material.uniforms;
        u.swimmer.value.fromArray(this.userData.pose);
        u.pitch.value = this.userData.pitch;
        u.cabinCutaway.value = this.userData.cutaway;
        this.material.uniformsNeedUpdate = true;
      };
      layer.instances.push(mesh);
      landscape.add(mesh);
    }
    layer.used++;
    mesh.visible = true;
    mesh.userData.pose = pose;
    mesh.userData.pitch = pitch;
    mesh.userData.cutaway = cutaway;
  }

  const rider=createFrontSeat(redraw);
  landscape.add(rider.rig);
  function finish(time, fireworksAge, pixelScale, seat) {
    rider.pose(seat);
    uniforms.pathsVisible.value = true;
    const showPlaza = Boolean(monument);
    uniforms.plazaVisible.value = showPlaza;
    const scene = showPlaza ? monument.scene : coverScene;
    if (scene !== activeScene) {
      scene.add(landscape);
      activeScene = scene;
    }
    if (monument?.update(time, uniforms.weather.value)) {
      renderer.shadowMap.needsUpdate = true;
    }
    if(monument) monument.highlight(landmarkGlow[2]);
    fireworks.draw(fireworksAge,pixelScale);
    renderer.render(activeScene, currentCamera);
  }
  const clawWorld = {
    attach(group) { landscape.add(group); renderer.shadowMap.needsUpdate=true; },
    refreshShadow() { renderer.shadowMap.needsUpdate=true; },
    get camera() { return currentCamera; },
    updateShadows() { renderer.shadowMap.needsUpdate = true; },
    anisotropy, canvas, redraw
  };
  return {uniforms, begin, finish, uploadMesh, textureAt, canvasTexture, show, ready, clawWorld};
}
