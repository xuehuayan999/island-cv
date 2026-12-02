import * as THREE from 'three';
import {
  makeCanvas, canvasTexture, makeSandTexture, makeWoodTexture, makeCloudTexture,
  makeFoamTexture, makeGlowTexture, makeEnvTexture, makeStarGeometry, roundedRect,
  makeStarGeometry as starGeo, makeSparkleTexture, rand, clamp, plushMaterial, plasticMaterial, mesh, ellipsoid,
} from './utils.js';

/* ------------------------------------------------------------------ *
 *  Sunshine coast set-dressing. The camera sits on the sand, looking
 *  at a pastel claw machine with the sea, palms and parasols behind.
 * ------------------------------------------------------------------ */

const SKY_VERT = /* glsl */`
  varying vec3 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */`
  varying vec3 vWorld;
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uWarm;
  uniform vec3 uSunDir;
  uniform float uTime;

  void main() {
    vec3 dir = normalize(vWorld - cameraPosition);
    float h = clamp(dir.y, 0.0, 1.0);
    vec3 col = mix(uHorizon, uTop, pow(h, 0.34));
    float s = max(dot(dir, normalize(uSunDir)), 0.0);
    col += uWarm * pow(s, 900.0) * 3.2;
    col += uWarm * pow(s, 24.0) * 0.14;
    // feathery heat-haze bands near the horizon
    float bands = sin(dir.y * 85.0 + uTime * 0.12) * 0.5 + 0.5;
    col += vec3(1.0, 0.93, 0.78) * bands * 0.01 * smoothstep(0.22, 0.0, dir.y);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const SEA_VERT = /* glsl */`
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vUv;
  void main() {
    vec3 pos = position;
    float w1 = sin(pos.x * 0.18 + uTime * 0.75) * 0.10;
    float w2 = sin(pos.z * 0.26 - uTime * 0.55 + pos.x * 0.08) * 0.08;
    float w3 = sin((pos.x + pos.z) * 0.55 + uTime * 1.4) * 0.025;
    pos.y += w1 + w2 + w3;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorld = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SEA_FRAG = /* glsl */`
  uniform float uTime;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uHorizon;
  uniform vec3 uSun;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    float dist = clamp((-vWorld.z - 5.0) / 80.0, 0.0, 1.0);
    vec3 col = mix(uShallow, uDeep, pow(dist, 0.72));
    float ripple = sin(vWorld.x * 1.25 + vWorld.z * 4.6 + uTime * 0.85) * 0.5 + 0.5;
    ripple += sin(vWorld.x * 3.6 - vWorld.z * 2.4 - uTime * 1.25) * 0.5 + 0.5;
    ripple += noise(vec2(vWorld.x * 0.8, vWorld.z * 1.6 - uTime * 0.35)) * 1.0;
    float crest = smoothstep(1.35, 2.35, ripple) * 0.05;
    col += vec3(0.92, 1.0, 0.97) * crest;
    float fine = sin(vWorld.x * 7.0 + vWorld.z * 11.0 + uTime * 2.0) * 0.5 + 0.5;
    col += vec3(0.9, 1.0, 0.97) * fine * 0.012;
    // sun glitter path
    float path = exp(-pow((vWorld.x - 13.0) / 12.0, 2.0));
    float glint = pow(max(0.0, sin(vWorld.z * 3.3 + uTime * 1.8 + sin(vWorld.x * 1.1)) * 0.5 + 0.5), 18.0);
    col += uSun * glint * path * (1.0 - dist * 0.35) * 0.85;
    // little rolling foam near the shore
    float shore = 1.0 - smoothstep(5.2, 9.5, -vWorld.z);
    float bands = sin(-vWorld.z * 2.7 + uTime * 1.05 + sin(vWorld.x * 0.22) * 1.4) * 0.5 + 0.5;
    col += vec3(1.0) * smoothstep(0.65, 0.98, bands) * shore * 0.26;
    // fade into the horizon
    col = mix(col, uHorizon, smoothstep(42.0, 82.0, -vWorld.z));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function makeBeachBallTexture() {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff8e8';
  ctx.fillRect(0, 0, 512, 256);
  const colors = ['#ff7c73', '#ffd45e', '#79cfd7', '#fff8e8', '#ff9db2', '#8abde6'];
  const w = 512 / colors.length;
  colors.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(i * w, 0);
    ctx.lineTo((i + 1) * w, 0);
    ctx.lineTo((i + 1) * w + 20, 256);
    ctx.lineTo(i * w + 20, 256);
    ctx.closePath();
    ctx.fill();
  });
  ctx.fillStyle = '#fff9e8';
  ctx.beginPath();
  ctx.arc(256, 128, 40, 0, Math.PI * 2);
  ctx.fill();
  return canvasTexture(c, { anisotropy: 4 });
}

function createSky(scene, sunDir) {
  const geo = new THREE.SphereGeometry(120, 48, 28);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x30a4dd).convertSRGBToLinear() },
      uHorizon: { value: new THREE.Color(0xd9f3ef).convertSRGBToLinear() },
      uWarm: { value: new THREE.Color(0xffe7a3).convertSRGBToLinear() },
      uSunDir: { value: sunDir.clone() },
      uTime: { value: 0 },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.renderOrder = -10;
  scene.add(sky);
  return { sky, mat };
}

function createSea(scene) {
  const geo = new THREE.PlaneGeometry(220, 100, 120, 64);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color(0x4ccfc9).convertSRGBToLinear() },
      uDeep: { value: new THREE.Color(0x0d6e9f).convertSRGBToLinear() },
      uHorizon: { value: new THREE.Color(0xa8e0e8).convertSRGBToLinear() },
      uSun: { value: new THREE.Color(0xffe4a0).convertSRGBToLinear() },
    },
    vertexShader: SEA_VERT,
    fragmentShader: SEA_FRAG,
    side: THREE.DoubleSide,
  });
  const sea = new THREE.Mesh(geo, mat);
  sea.position.set(0, -0.32, -55);
  sea.receiveShadow = false;
  scene.add(sea);
  return { sea, mat };
}

function createClouds(scene) {
  const tex = makeCloudTexture();
  const group = new THREE.Group();
  const specs = [
    [-28, 17, -46, 27, 12, .58, 1.5],
    [26, 13, -42, 21, 9, .45, 1.1],
    [-11, 21, -55, 19, 8, .33, 1.9],
    [44, 22, -60, 24, 10, .3, 1.3],
    [-46, 12, -38, 17, 7, .26, 1.0],
    [-18, 22, -30, 24, 10, .42, 1.7],
    [19, 19, -28, 18, 8, .36, 2.1],
  ];
  specs.forEach(([x, y, z, sx, sy, op, speed], i) => {
    const m = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: op, depthWrite: false, color: 0xfffdf2,
    });
    const s = new THREE.Sprite(m);
    s.position.set(x, y, z);
    s.scale.set(sx, sy, 1);
    s.userData = { baseX: x, speed, phase: i * 2.2 };
    group.add(s);
  });
  scene.add(group);
  return group;
}

function createPalm(x, z, scale = 1, rotation = 0, lean = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotation;
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0xa9784f });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(.16 + lean, 1.8, .04),
    new THREE.Vector3(.4 + lean * 1.6, 3.8, .1),
    new THREE.Vector3(.7 + lean * 2.2, 5.7, .15),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .16, 8, false), trunkMat);
  trunk.scale.setScalar(1);
  trunk.castShadow = true; trunk.receiveShadow = true;
  g.add(trunk);
  // trunk rings
  for (let i = 1; i < 7; i++) {
    const p = curve.getPoint(i / 7);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.165, .018, 5, 12), new THREE.MeshLambertMaterial({ color: 0x8f6443 }));
    ring.position.copy(p);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = true;
    g.add(ring);
  }
  const crown = new THREE.Group();
  crown.position.copy(curve.getPoint(1));
  g.add(crown);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(.4, .26, .95, .2, 1.75, .03);
  leafShape.bezierCurveTo(.95, -.22, .4, -.19, 0, 0);
  const leafGeo = new THREE.ExtrudeGeometry(leafShape, { depth: .028, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: .015, bevelThickness: .012, curveSegments: 10 });
  leafGeo.translate(0, 0, -.014);
  const greens = [0x65b56c, 0x4fa364, 0x80c879, 0x3f8e5b, 0x72bd72];
  const veinMat = new THREE.MeshLambertMaterial({ color: 0x397e51 });
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.MeshLambertMaterial({ color: greens[i % greens.length], side: THREE.DoubleSide });
    const leaf = new THREE.Mesh(leafGeo, mat);
    leaf.rotation.x = -Math.PI / 2;
    leaf.rotation.z = .04;
    leaf.scale.setScalar(1.25);
    const pivot = new THREE.Group();
    pivot.rotation.y = i / 8 * Math.PI * 2 + .2;
    pivot.rotation.z = -.22 + (i % 2) * .12;
    pivot.add(leaf);
    leaf.position.y = .18;
    const vein = new THREE.Mesh(new THREE.CylinderGeometry(.01, .016, 2.05, 5), veinMat);
    vein.rotation.z = Math.PI / 2;
    vein.position.set(1.02, .195, 0);
    vein.scale.setScalar(1.25);
    pivot.add(vein);
    pivot.castShadow = true;
    crown.add(pivot);
  }
  // coconuts
  for (let i = 0; i < 3; i++) {
    const co = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), new THREE.MeshLambertMaterial({ color: 0x8e603b }));
    co.position.set(Math.cos(i * 2.1) * .16, -.05, Math.sin(i * 2.1) * .16);
    co.castShadow = true;
    crown.add(co);
  }
  g.scale.setScalar(scale);
  return g;
}

function createUmbrella(x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const poleMat = new THREE.MeshPhongMaterial({ color: 0xf6e9d3, shininess: 30 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.065, .075, 4.3, 12), poleMat);
  pole.position.y = 2.1;
  pole.castShadow = true;
  g.add(pole);
  // striped canopy texture
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  const colors = ['#ff8a7e', '#fff7e3'];
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = colors[i % 2];
    ctx.fillRect(i * 32, 0, 32, 128);
  }
  const canopyTex = canvasTexture(c, { anisotropy: 8 });
  const canopyMat = new THREE.MeshLambertMaterial({ map: canopyTex, side: THREE.DoubleSide });
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.35, .9, 16, 1, true), canopyMat);
  canopy.position.y = 4.15;
  canopy.rotation.z = -.08;
  canopy.castShadow = true;
  g.add(canopy);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), poleMat);
  tip.position.y = 4.65;
  g.add(tip);
  // thin ribs under the canopy
  const ribMat = new THREE.MeshLambertMaterial({ color: 0xf1ddc0 });
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const start = new THREE.Vector3(0, 4.28, 0);
    const end = new THREE.Vector3(Math.cos(a) * 2.4, 3.7, Math.sin(a) * 2.4);
    const dir = end.clone().sub(start);
    const len = dir.length();
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, len, 6), ribMat);
    rib.position.copy(start).addScaledVector(dir, .5);
    rib.quaternion.setFromUnitVectors(up, dir.normalize());
    g.add(rib);
  }
  // scalloped edge
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    const col = i % 2 ? 0xfff7e3 : 0xff8a7e;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(.17, 10, 8), new THREE.MeshLambertMaterial({ color: col }));
    dot.scale.set(1, .42, 1);
    dot.position.set(Math.cos(a) * 2.33, 3.72 + Math.sin(a) * -.04, Math.sin(a) * 2.33);
    g.add(dot);
  }
  // base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.4, .5, .18, 16), new THREE.MeshLambertMaterial({ color: 0xd4bd96 }));
  base.position.y = .1;
  base.receiveShadow = true;
  g.add(base);
  g.scale.setScalar(scale);
  return g;
}

function createChair(x, z, rotation = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotation;
  const wood = new THREE.MeshLambertMaterial({ color: 0xdab88a });
  const fabric = new THREE.MeshLambertMaterial({ color: 0xfff2d8 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .55, 8), wood);
      leg.position.set(sx * .42, .27, sz * .28);
      leg.rotation.z = sx * .08;
      leg.castShadow = true;
      g.add(leg);
    }
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(.95, .08, .64), fabric);
  seat.position.y = .53;
  seat.rotation.x = -.3;
  seat.castShadow = true;
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(.95, .7, .08), fabric);
  back.position.set(0, .88, -.3);
  back.rotation.x = .22;
  back.castShadow = true;
  g.add(back);
  for (let i = 0; i < 4; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(.07, .73, .012), new THREE.MeshLambertMaterial({ color: 0xffb3a2 }));
    stripe.position.set(-.33 + i * .22, .88, -.253);
    stripe.rotation.x = .22;
    g.add(stripe);
  }
  return g;
}

function createSurfboard(x, z, rotation = 0) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -.95);
  shape.bezierCurveTo(.34, -.65, .4, .4, 0, 1.05);
  shape.bezierCurveTo(-.4, .4, -.34, -.65, 0, -.95);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: .08, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .03, bevelThickness: .025, curveSegments: 18 });
  geo.center();
  const mat = new THREE.MeshPhongMaterial({ color: 0xfff4dc, shininess: 80 });
  const board = new THREE.Mesh(geo, mat);
  board.rotation.z = rotation;
  board.position.set(x, 1.1, z);
  board.castShadow = true;
  board.receiveShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(.55, .1, .04), new THREE.MeshPhongMaterial({ color: 0xff9e8e, shininess: 60 }));
  stripe.position.set(0, .1, .075);
  board.add(stripe);
  const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(.45, .1, .04), new THREE.MeshPhongMaterial({ color: 0x79cfda, shininess: 60 }));
  stripe2.position.set(0, -.06, .075);
  board.add(stripe2);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(.1, .25, 8), mat);
  fin.position.set(0, -.95, 0);
  fin.rotation.x = Math.PI;
  board.add(fin);
  return board;
}

function createBeachSign(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = -.25;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 1.9, 8), new THREE.MeshLambertMaterial({ color: 0xb78a5c }));
  post.position.y = .95;
  post.castShadow = true;
  g.add(post);
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff8e9';
  roundedRect(ctx, 8, 8, 496, 240, 36);
  ctx.fill();
  ctx.strokeStyle = '#f1a96d';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = '#286f7a';
  ctx.textAlign = 'center';
  ctx.font = '400 72px "ZCOOL KuaiLe", "Yuanti SC", sans-serif';
  ctx.fillText('海边小铺', 256, 112);
  ctx.fillStyle = '#ea8b66';
  ctx.font = '700 34px "Baloo 2", sans-serif';
  ctx.fillText('SEASIDE  STORE', 256, 174);
  ctx.fillStyle = '#81b9b2';
  ctx.font = '400 28px "ZCOOL KuaiLe", sans-serif';
  ctx.fillText('汽水 · 冰淇淋 · 娃娃', 256, 216);
  const tex = canvasTexture(c, { anisotropy: 8 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, .75, .08), [
    new THREE.MeshLambertMaterial({ color: 0xf6dfbc }),
    new THREE.MeshLambertMaterial({ color: 0xf6dfbc }),
    new THREE.MeshLambertMaterial({ color: 0xf6dfbc }),
    new THREE.MeshLambertMaterial({ color: 0xf6dfbc }),
    new THREE.MeshLambertMaterial({ map: tex }),
    new THREE.MeshLambertMaterial({ color: 0xf6dfbc }),
  ]);
  board.position.y = 1.75;
  board.castShadow = true;
  g.add(board);
  return g;
}

function createBeachBall(x, z) {
  const tex = makeBeachBallTexture();
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.46, 24, 18), mat);
  ball.position.set(x, .48, z);
  ball.rotation.set(.3, .6, 1.8);
  ball.castShadow = true;
  ball.receiveShadow = true;
  return ball;
}

function createShells(group) {
  const positions = [
    [-4.4, 2.6, .5, .7], [4.7, 2.1, .8, .45], [-5.6, -1.6, .5, 1.1],
    [5.9, -3.4, .6, .35], [3.9, 3.2, .35, .8],
  ];
  const colors = [0xffe5c2, 0xffcfc4, 0xfff5e0, 0xf7cfa1, 0xffe0c8];
  positions.forEach(([x, z, s, rot], i) => {
    const shell = new THREE.Group();
    shell.position.set(x, .04, z);
    shell.rotation.y = rot;
    const base = new THREE.Mesh(new THREE.SphereGeometry(.26, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: colors[i] }));
    base.scale.set(1, .35, .8);
    base.castShadow = true;
    shell.add(base);
    for (let k = 0; k < 5; k++) {
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(.12 + k * .028, .006, 4, 18, Math.PI), new THREE.MeshLambertMaterial({ color: 0xe9b898 }));
      ridge.rotation.set(Math.PI / 2, 0, 0);
      ridge.position.y = .025;
      shell.add(ridge);
    }
    shell.scale.setScalar(s);
    group.add(shell);
  });
  // starfish
  const starGeo = makeStarGeometry(.34, .14, .08, .03);
  for (let i = 0; i < 3; i++) {
    const star = new THREE.Mesh(starGeo, new THREE.MeshLambertMaterial({ color: [0xffad8c, 0xffc872, 0xff927f][i] }));
    star.rotation.set(-Math.PI / 2 + .05, 0, i * 1.4);
    star.position.set([-3.4, 3.3, 5.1][i], .06, [3.5, -.8, 2.7][i]);
    star.scale.setScalar([.8, 1.1, .65][i]);
    star.castShadow = true;
    group.add(star);
  }
}

function makeGullTexture() {
  const c = makeCanvas(128, 64);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 64);
  ctx.strokeStyle = '#43666a';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  for (const [cx, cy, s] of [[38, 34, 1], [82, 24, .72], [104, 41, .55]]) {
    ctx.beginPath();
    ctx.moveTo(cx - 18 * s, cy + 3);
    ctx.quadraticCurveTo(cx - 8 * s, cy - 8 * s, cx, cy);
    ctx.quadraticCurveTo(cx + 8 * s, cy - 8 * s, cx + 18 * s, cy + 3);
    ctx.stroke();
  }
  return canvasTexture(c, { anisotropy: 2, wrap: THREE.ClampToEdgeWrapping });
}

function createGulls(scene) {
  const tex = makeGullTexture();
  const group = new THREE.Group();
  const spots = [[-19, 15, -29, 2.6], [12, 19, -34, 1.9], [29, 13, -24, 1.4]];
  spots.forEach(([x, y, z, s], i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: .62, depthWrite: false, toneMapped: false,
    }));
    sprite.position.set(x, y, z);
    sprite.scale.set(5.2 * s, 2.6 * s, 1);
    sprite.userData = { baseX: x, baseY: y, phase: i * 1.4, speed: .12 + i * .03 };
    group.add(sprite);
  });
  scene.add(group);
  return group;
}

function createAirParticles(scene) {
  const count = 90;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = rand(-12, 12);
    positions[i * 3 + 1] = rand(.4, 9);
    positions[i * 3 + 2] = rand(-8, 5);
    seeds[i] = Math.random() * 10;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    size: .12,
    map: makeSparkleTexture(),
    transparent: true,
    opacity: .38,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: 0xfff3c2,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.userData.seeds = seeds;
  scene.add(pts);
  return pts;
}

export function createEnvironment(scene) {
  scene.fog = new THREE.Fog(0xc7e9ed, 38, 110);

  const sunDir = new THREE.Vector3(.5, .36, -.79).normalize();
  const { mat: skyMat } = createSky(scene, sunDir);
  const { mat: seaMat } = createSea(scene);

  // Sun disc glow in the sky
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,250,215,.95)', 'rgba(255,211,115,0)'),
    transparent: true,
    opacity: .62,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }));
  sunSprite.position.set(52, 35, -88);
  sunSprite.scale.set(24, 24, 1);
  scene.add(sunSprite);

  const clouds = createClouds(scene);

  // Sand
  const sandTex = makeSandTexture();
  const sandMat = new THREE.MeshLambertMaterial({
    map: sandTex,
    color: 0xf8ddb0,
    bumpMap: sandTex,
    bumpScale: .05,
  });
  const sandGeo = new THREE.PlaneGeometry(180, 60, 60, 30);
  sandGeo.rotateX(-Math.PI / 2);
  const pos = sandGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const dune = Math.sin(x * .12) * .04 + Math.cos(z * .17) * .03;
    pos.setY(i, dune + (Math.abs(x) > 8 ? Math.sin(x * .3 + z) * .07 : 0));
  }
  sandGeo.computeVertexNormals();
  const sand = new THREE.Mesh(sandGeo, sandMat);
  sand.position.set(0, -.08, 11);
  sand.receiveShadow = true;
  scene.add(sand);

  // wet sand / shoreline
  const wetMat = new THREE.MeshPhongMaterial({ color: 0xdcc394, shininess: 30 });
  const wet = new THREE.Mesh(new THREE.PlaneGeometry(180, 4.5), wetMat);
  wet.rotation.x = -Math.PI / 2;
  wet.position.set(0, -.03, -3.4);
  wet.receiveShadow = true;
  scene.add(wet);
  // foam strip
  const foamTex = makeFoamTexture();
  foamTex.repeat.set(4, 1);
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(90, 8), new THREE.MeshBasicMaterial({
    map: foamTex, transparent: true, opacity: .7, depthWrite: false, toneMapped: false,
  }));
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(0, .02, -5.8);
  scene.add(foam);

  // Wooden deck under the machine
  const woodTex = makeWoodTexture();
  const deckMat = new THREE.MeshLambertMaterial({ map: woodTex, bumpMap: woodTex, bumpScale: .025 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(8.8, .22, 5.2), deckMat);
  deck.position.set(0, .05, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  scene.add(deck);
  // rounded deck trim
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xe8c38f });
  for (const z of [-2.56, 2.56]) {
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, 8.75, 12), trimMat);
    trim.rotation.z = Math.PI / 2;
    trim.position.set(0, .06, z);
    trim.castShadow = true;
    scene.add(trim);
  }

  // Set dressing
  scene.add(createPalm(-11, -9, 1.35, .4, -.16));
  scene.add(createPalm(11.5, -10, 1.15, -.6, .12));
  scene.add(createPalm(-16, -18, .95, 1.3, .2));
  const umbrella = createUmbrella(8.6, -4.2, 1.08);
  scene.add(umbrella);
  scene.add(createChair(8.6, -1.9, -.35));
  scene.add(createBeachSign(-7.4, -2.7));
  scene.add(createSurfboard(5.75, -1.2, .16));
  scene.add(createBeachBall(-5.6, 1.65));
  const shellGroup = new THREE.Group();
  createShells(shellGroup);
  scene.add(shellGroup);
  const air = createAirParticles(scene);
  const gulls = createGulls(scene);

  // Lighting
  const hemi = new THREE.HemisphereLight(0xcdefff, 0xf3d4a1, .68);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d4, 2.25);
  sun.position.set(9, 16, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -13;
  sun.shadow.camera.right = 13;
  sun.shadow.camera.top = 14;
  sun.shadow.camera.bottom = -3;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 48;
  sun.shadow.bias = -.00035;
  sun.shadow.normalBias = .025;
  sun.target.position.set(0, 2.4, 0);
  scene.add(sun);
  scene.add(sun.target);
  const ambient = new THREE.AmbientLight(0xfff0dc, .34);
  scene.add(ambient);

  const state = { time: 0 };
  return {
    sun,
    sea: seaMat,
    update(t, dt) {
      state.time = t;
      skyMat.uniforms.uTime.value = t;
      seaMat.uniforms.uTime.value = t;
      foamTex.offset.x = t * .012;
      foamTex.offset.y = Math.sin(t * .5) * .008;
      // clouds drift
      clouds.children.forEach((c) => {
        c.position.x = c.userData.baseX + Math.sin(t * .02 * c.userData.speed + c.userData.phase) * 4.5;
      });
      // sea gull-ish motion / slight light warmth
      sun.intensity = 1.9 + Math.sin(t * .17) * .05;
      // gulls circle lazily in the distance
      gulls.children.forEach((g) => {
        g.position.x = g.userData.baseX + Math.sin(t * g.userData.speed + g.userData.phase) * 3.2;
        g.position.y = g.userData.baseY + Math.sin(t * .4 + g.userData.phase) * .35;
      });
      // air particles rise and drift
      const p = air.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) + dt * (.06 + (i % 5) * .012);
        if (y > 9) y = .3;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(t * .25 + i) * dt * .02);
      }
      p.needsUpdate = true;
    },
  };
}
