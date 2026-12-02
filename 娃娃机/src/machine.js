import * as THREE from 'three';
import {
  WHITE_TEX, FLAT_BUMP, GEO, canvasTexture, makeCanvas, roundedRect, starPath, makeGlowTexture, makeStickerTexture,
  makePosterTexture, makeGlassReflectionTexture, makeTileTexture, roundedBox, mesh, ellipsoid,
  plasticMaterial, plushMaterial, chromeMaterial, clamp, lerp, damp, TAU, rand,
} from './utils.js';

/* ------------------------------------------------------------------ *
 *  The machine itself: a cream-and-coral seaside cabinet with scalloped
 *  awning, warm bulbs, glass, chute and a fully animated three-prong claw.
 * ------------------------------------------------------------------ */

export const MACHINE = {
  width: 6.8,
  depth: 3.1,
  baseHeight: 1.32,
  floorY: 1.46,
  glassTop: 4.84,
  interior: { minX: -2.72, maxX: 2.72, minZ: -1.07, maxZ: .96 },
  chute: { x: 2.08, z: .62, radius: .48 },
  backStepY: 1.60,
  home: { x: -1.28, z: .08 },
  clawHigh: 4.0,
  clawLow: 3.05,
};

const PALETTE = {
  shell: 0xfff2da,
  shellDark: 0xf2dcb9,
  coral: 0xff8d80,
  coralDeep: 0xef6e68,
  pink: 0xffc4bc,
  peach: 0xffd8b3,
  mint: 0x9edfd2,
  butter: 0xffdc82,
  teal: 0x2e6f78,
  cream: 0xfffbef,
  chrome: 0xd9e3e6,
};

function shellMat(color = PALETTE.shell, rough = .37) {
  return new THREE.MeshLambertMaterial({ color, map: WHITE_TEX, bumpMap: FLAT_BUMP });
}

function addGlow(parent, x, y, z, scale = .22, color = 0xffe6ad, opacity = .55) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,247,213,.95)', 'rgba(255,197,94,0)'),
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }));
  sprite.position.set(x, y, z);
  sprite.scale.set(scale, scale, 1);
  parent.add(sprite);
  return sprite;
}

function addBulb(parent, x, y, z, scale = .038, group = null) {
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(1, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, toneMapped: false })
  );
  bulb.position.set(x, y, z);
  bulb.scale.setScalar(scale);
  parent.add(bulb);
  const glow = addGlow(parent, x, y, z + .03, scale * 7.5, 0xffcf7c, .5);
  if (group) group.push({ bulb, glow, offset: Math.random() * TAU });
  return bulb;
}

/* ---------------- textures ---------------- */
function makeStripeTexture() {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  const colors = ['#ff8d80', '#fff8e8'];
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = colors[i % 2];
    ctx.fillRect(i * 32, 0, 32, 128);
  }
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.fillRect(0, 0, 512, 8);
  return canvasTexture(c, { anisotropy: 8 });
}

function makeSignTexture() {
  const w = 1024, h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // soft inner glow
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * .55);
  g.addColorStop(0, 'rgba(255,255,255,.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2 - 12);
  ctx.font = '400 128px "ZCOOL KuaiLe", "Yuanti SC", sans-serif';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,.95)';
  ctx.lineWidth = 18;
  ctx.strokeText('浪花抓抓', 0, 0);
  const grad = ctx.createLinearGradient(0, -70, 0, 70);
  grad.addColorStop(0, '#ff9f7c');
  grad.addColorStop(.55, '#f4746b');
  grad.addColorStop(1, '#e45b68');
  ctx.fillStyle = grad;
  ctx.fillText('浪花抓抓', 0, 0);
  ctx.fillStyle = 'rgba(255,255,255,.32)';
  ctx.font = '400 128px "ZCOOL KuaiLe", "Yuanti SC", sans-serif';
  ctx.fillText('浪花抓抓', 0, -5);
  ctx.restore();
  ctx.fillStyle = '#5b9a9c';
  ctx.font = '700 33px "Baloo 2", sans-serif';
  ctx.letterSpacing = '9px';
  ctx.fillText('W A V E   C A T C H', w / 2, 218);
  // side stars
  for (const x of [80, 944]) {
    starPath(ctx, x, 130, 30, 13);
    ctx.fillStyle = '#ffd260';
    ctx.fill();
    ctx.strokeStyle = '#fff3c0';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  return canvasTexture(c, { anisotropy: 8, wrap: THREE.ClampToEdgeWrapping });
}

function makeDisplayCanvas() {
  const c = makeCanvas(512, 256);
  return c;
}

function drawDisplay(canvas, coins) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);
  ctx.fillStyle = '#e7f8ef';
  roundedRect(ctx, 4, 4, 504, 248, 36);
  ctx.fill();
  ctx.strokeStyle = '#8fcfc0';
  ctx.lineWidth = 5;
  ctx.stroke();
  // scanlines
  ctx.fillStyle = 'rgba(62,125,120,.06)';
  for (let y = 12; y < 245; y += 8) ctx.fillRect(10, y, 492, 1);
  const glow = ctx.createRadialGradient(176, 128, 0, 176, 128, 160);
  glow.addColorStop(0, 'rgba(255,255,255,.55)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#2b6e74';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 148px "Baloo 2", sans-serif';
  ctx.fillText(String(coins).padStart(2, '0'), 42, 118);
  ctx.fillStyle = '#5f9e97';
  ctx.font = '700 38px "Baloo 2", sans-serif';
  ctx.fillText('PLAY', 54, 204);
  ctx.fillStyle = '#f3b743';
  starPath(ctx, 402, 112, 40, 17);
  ctx.fill();
  ctx.fillStyle = '#6a9b94';
  ctx.font = '700 24px "Baloo 2", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('1 COIN', 470, 190);
  ctx.fillStyle = '#e8786d';
  ctx.fillText('1 PRIZE', 470, 222);
}


function makeMatTexture() {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#ffe8df');
  g.addColorStop(1, '#ffded6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = 'rgba(255,255,255,.7)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 10; i++) {
    const x = rand(20, 492), y = rand(20, 236), s = rand(5, 13);
    starPath(ctx, x, y, s, s * .42);
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const x = rand(25, 487), y = rand(25, 231), r = rand(3, 7);
    ctx.fillStyle = i % 2 ? 'rgba(255,166,152,.32)' : 'rgba(116,206,191,.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(239,145,128,.26)';
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 7]);
  for (let k = 0; k < 2; k++) {
    ctx.beginPath();
    for (let x = 22; x <= 490; x += 8) {
      const y = 214 + k * 12 + Math.sin(x * .035 + k) * 5;
      if (x === 22) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255,255,255,.8)';
  ctx.lineWidth = 3;
  roundedRect(ctx, 12, 12, 488, 232, 24);
  ctx.stroke();
  return canvasTexture(c, { anisotropy: 8, wrap: THREE.ClampToEdgeWrapping });
}

function makeStickerStar() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.translate(128, 128);
  ctx.rotate(-.15);
  starPath(ctx, 0, 0, 94, 40);
  ctx.fillStyle = '#ff8d80';
  ctx.fill();
  ctx.strokeStyle = '#fff8e8';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = '#fff8e8';
  ctx.font = '400 42px "ZCOOL KuaiLe", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('好运', 0, 84);
  return canvasTexture(c, { anisotropy: 8, wrap: THREE.ClampToEdgeWrapping });
}

/* ---------------- glass / claw ---------------- */
function createGlass() {
  return new THREE.MeshBasicMaterial({
    color: 0xdffbff,
    transparent: true,
    opacity: .1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

function makeArmGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -.05, 0),
    new THREE.Vector3(.12, -.26, 0),
    new THREE.Vector3(.28, -.47, 0),
    new THREE.Vector3(.2, -.68, 0),
    new THREE.Vector3(.14, -.82, 0),
  ]);
  return new THREE.TubeGeometry(curve, 24, .045, 8, false);
}

function createClaw(machine, glowGroup) {
  const claw = new THREE.Group();
  claw.name = 'claw';
  machine.add(claw);
  const chrome = chromeMaterial(0xaebbb9, { roughness: .18, metalness: 1, envMapIntensity: 1.7 });
  const pinkMetal = new THREE.MeshPhongMaterial({ color: 0xffa39a, specular: 0xffe0d4, shininess: 120 });
  // top cable collar
  mesh(GEO.cylinder, chrome, claw, { p: [0, .26, 0], s: [.075, .16, .075], r: [0, 0, 0] });
  mesh(GEO.sphere, chrome, claw, { p: [0, .18, 0], s: [.1, .1, .1] });
  mesh(GEO.cylinder, new THREE.MeshPhongMaterial({ color: 0x4f686b, shininess: 100 }), claw, { p: [0, .12, 0], s: [.17, .09, .17] });
  mesh(GEO.cylinder, chrome, claw, { p: [0, .075, 0], s: [.19, .035, .19] });
  // hub
  mesh(GEO.cylinder, plasticMaterial(0xfff2dd, { roughness: .3 }), claw, { p: [0, .06, 0], s: [.25, .17, .25] });
  mesh(GEO.sphere, pinkMetal, claw, { p: [0, -.04, 0], s: [.25, .14, .25] });
  mesh(GEO.cylinder, chrome, claw, { p: [0, -.12, 0], s: [.16, .07, .16] });
  const ring = mesh(GEO.torus, new THREE.MeshBasicMaterial({ color: 0xffd88f, toneMapped: false }), claw, {
    p: [0, -.03, 0], s: [.25, .25, .25], r: [Math.PI / 2, 0, 0], cast: false,
  });
  const ringGlow = addGlow(claw, 0, -.03, .04, .5, 0xffd587, .34);
  glowGroup.push({ bulb: ring, glow: ringGlow, offset: 1.7 });

  const armGeo = makeArmGeometry();
  const pivots = [];
  for (let i = 0; i < 3; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = i / 3 * TAU + Math.PI / 6;
    claw.add(pivot);
    const arm = new THREE.Mesh(armGeo, chrome);
    arm.castShadow = true;
    pivot.add(arm);
    // pink rubber tip
    const tip = new THREE.Mesh(new THREE.SphereGeometry(.068, 12, 10), pinkMetal);
    tip.position.set(.14, -.82, 0);
    tip.castShadow = true;
    pivot.add(tip);
    // small knuckle
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(.058, 10, 8), pinkMetal);
    knuckle.position.set(.28, -.47, 0);
    pivot.add(knuckle);
    pivots.push(pivot);
  }
  claw.userData = { pivots, open: 1 };
  machine.userData.claw = claw;
  return claw;
}

/* ---------------- main build ---------------- */
export function createMachine(scene) {
  const root = new THREE.Group();
  root.position.y = .16;
  root.name = 'claw-machine';
  scene.add(root);

  const shell = shellMat(PALETTE.shell);
  const cream = shellMat(PALETTE.cream, .43);
  const coral = shellMat(PALETTE.coral, .42);
  const coralDeep = shellMat(PALETTE.coralDeep, .35);
  const mint = shellMat(PALETTE.mint, .46);
  const butter = shellMat(0xffdf92, .48);
  const peach = shellMat(PALETTE.peach, .5);
  const dark = new THREE.MeshLambertMaterial({ color: 0x33565b });

  /* ---- base cabinet ---- */
  mesh(roundedBox(6.8, 1.3, 3.1, .22), shell, root, { p: [0, .65, 0] });
  mesh(roundedBox(6.55, .2, 2.9, .08), cream, root, { p: [0, .1, 0] });
  // front base panel
  mesh(roundedBox(6.3, .92, .12, .16), peach, root, { p: [0, .7, 1.55] });
  // deco stripe
  mesh(roundedBox(6.05, .09, .08, .04), coral, root, { p: [0, .9, 1.62] });
  // feet
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    mesh(roundedBox(.36, .14, .36, .07), butter, root, { p: [sx * 2.9, .02, sz * 1.2] });
  }

  // prize door (right side matches interior chute)
  mesh(roundedBox(1.55, .95, .14, .18), coral, root, { p: [2.28, .57, 1.6] });
  mesh(roundedBox(1.34, .75, .06, .12), peach, root, { p: [2.28, .59, 1.68] });
  const prizeDoorTex = (() => {
    const c = makeCanvas(512, 256);
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#fffaf0');
    grad.addColorStop(1, '#ffe9cf');
    ctx.fillStyle = grad;
    roundedRect(ctx, 2, 2, 508, 252, 34);
    ctx.fill();
    ctx.strokeStyle = '#f27e72';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.fillStyle = '#ffd36a';
    starPath(ctx, 256, 70, 25, 11);
    ctx.fill();
    ctx.fillStyle = '#e86560';
    ctx.font = '700 52px "Baloo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRIZE', 256, 148);
    ctx.fillStyle = '#7b9c93';
    ctx.font = '400 31px "ZCOOL KuaiLe", sans-serif';
    ctx.fillText('取物口 · 从这里带走娃娃', 256, 204);
    return canvasTexture(c, { anisotropy: 8 });
  })();
  const prizeDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.28, .64), new THREE.MeshBasicMaterial({ map: prizeDoorTex, transparent: true, depthWrite: false, toneMapped: false }));
  prizeDoor.position.set(2.28, .58, 1.76);
  root.add(prizeDoor);
  mesh(roundedBox(.42, .06, .05, .025), chromeMaterial(0xe5d8c3, { metalness: .8, roughness: .3 }), root, { p: [2.28, .24, 1.72] });
  // little sparkle in prize window
  const prizeSpark = addGlow(root, 2.28, .58, 1.78, .7, 0xffe1a1, .42);

  // refill / coin panel left
  mesh(roundedBox(1.15, .8, .13, .14), peach, root, { p: [-2.4, .57, 1.6] });
  mesh(roundedBox(.52, .11, .03, .04), dark, root, { p: [-2.4, .57, 1.68] });
  const coinSlot = mesh(roundedBox(.08, .25, .03, .02), chromeMaterial(0xd7dfe0, { metalness: .8, roughness: .3 }), root, { p: [-2.4, .56, 1.685] });
  const refillTex = (() => {
    const c = makeCanvas(384, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff9ec';
    roundedRect(ctx, 2, 2, 380, 124, 26);
    ctx.fill();
    ctx.fillStyle = '#3e7f84';
    ctx.font = '700 42px "Baloo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('REFILL', 192, 57);
    ctx.fillStyle = '#e27b6d';
    ctx.font = '400 30px "ZCOOL KuaiLe", sans-serif';
    ctx.fillText('补充游戏币', 192, 99);
    return canvasTexture(c, { anisotropy: 8 });
  })();
  const refillTag = new THREE.Mesh(new THREE.PlaneGeometry(.72, .24), new THREE.MeshBasicMaterial({ map: refillTex, transparent: true, toneMapped: false }));
  refillTag.position.set(-2.4, .72, 1.72);
  root.add(refillTag);

  // base-side stickers
  const playSticker = makeStickerTexture('1 PLAY · 1 PRIZE', '#e96d63');
  const sticker = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .7), new THREE.MeshBasicMaterial({ map: playSticker, transparent: true, toneMapped: false }));
  sticker.position.set(-2.4, .27, 1.73);
  root.add(sticker);

  /* ---- control deck ---- */
  const deck = new THREE.Group();
  deck.position.set(0, 1.17, 1.22);
  deck.rotation.x = .22;
  root.add(deck);
  mesh(roundedBox(4.9, .17, 1.18, .13), shell, deck, { p: [0, 0, 0] });
  mesh(roundedBox(4.62, .06, .9, .1), butter, deck, { p: [0, .1, -.02] });
  // joystick base
  const joyBase = new THREE.Group();
  joyBase.position.set(-1.03, .16, .08);
  deck.add(joyBase);
  mesh(GEO.cylinder, dark, joyBase, { p: [0, .04, 0], s: [.26, .09, .26] });
  mesh(GEO.torus, chromeMaterial(0xcbd7d7, { metalness: .8, roughness: .3 }), joyBase, { p: [0, .09, 0], s: [.24, .24, .24], r: [Math.PI / 2, 0, 0] });
  const stick = new THREE.Group();
  stick.position.y = .1;
  joyBase.add(stick);
  mesh(GEO.cylinder, chromeMaterial(0xcbd7d7, { metalness: .9, roughness: .18 }), stick, { p: [0, .15, 0], s: [.038, .28, .038] });
  mesh(GEO.sphere, shellMat(PALETTE.coralDeep, .18), stick, { p: [0, .32, 0], s: [.13, .13, .13] });
  mesh(GEO.sphere, new THREE.MeshBasicMaterial({ color: 0xff9b8f, toneMapped: false }), stick, { p: [-.04, .36, .05], s: [.034, .022, .03], cast: false });
  // control button
  const bigButton = new THREE.Group();
  bigButton.position.set(.34, .15, .1);
  deck.add(bigButton);
  mesh(GEO.cylinder, coral, bigButton, { p: [0, .05, 0], s: [.2, .11, .2] });
  const buttonTop = mesh(GEO.sphere, coralDeep, bigButton, { p: [0, .12, 0], s: [.145, .09, .145] });
  mesh(GEO.circle, new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: .9, toneMapped: false }), bigButton, { p: [0, .195, .0], s: [.045, .045, 1], r: [-Math.PI / 2, 0, 0], cast: false });
  // small start light
  const startLight = addGlow(deck, .34, .34, .12, .4, 0xffc96e, .45);
  // digital display
  const displayCanvas = makeDisplayCanvas();
  drawDisplay(displayCanvas, 5);
  const displayTex = canvasTexture(displayCanvas, { anisotropy: 8, wrap: THREE.ClampToEdgeWrapping });
  mesh(roundedBox(.96, .5, .12, .07), new THREE.MeshPhongMaterial({ color: 0x2f5a5f, shininess: 40 }), deck, { p: [1.55, .25, .08] });
  const displayPlane = new THREE.Mesh(new THREE.PlaneGeometry(.82, .4), new THREE.MeshBasicMaterial({ map: displayTex, toneMapped: false }));
  displayPlane.position.set(1.55, .26, .18);
  displayPlane.rotation.x = -.1;
  deck.add(displayPlane);
  // two little cup holders / bolts
  for (const x of [-1.75, .95]) {
    mesh(GEO.cylinder, chromeMaterial(0xd7dad0, { roughness: .4, metalness: .6 }), deck, { p: [x, .12, .25], s: [.055, .035, .055] });
  }

  /* ---- glass cabinet ---- */
  const glass = createGlass();
  // frame posts
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    mesh(roundedBox(.28, 3.58, .28, .09), shell, root, { p: [sx * 3.17, 3.12, sz * 1.42] });
    // candy stripes rings
    mesh(GEO.torus, coral, root, { p: [sx * 3.17, 1.53, sz * 1.42], s: [.19, .19, .19], r: [Math.PI / 2, 0, 0], cast: false });
    mesh(GEO.torus, mint, root, { p: [sx * 3.17, 4.69, sz * 1.42], s: [.19, .19, .19], r: [Math.PI / 2, 0, 0], cast: false });
  }
  // lower sill & top crown
  mesh(roundedBox(6.7, .24, 3.0, .09), cream, root, { p: [0, 1.36, 0] });
  mesh(roundedBox(6.7, .28, 3.0, .09), shell, root, { p: [0, 4.86, 0] });
  // glass panes
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 3.36), glass);
  frontGlass.position.set(0, 3.12, 1.48);
  frontGlass.renderOrder = 6;
  root.add(frontGlass);
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(2.48, 3.36), glass);
    side.position.set(sx * 3.31, 3.12, 0);
    side.rotation.y = sx * Math.PI / 2;
    side.renderOrder = 6;
    root.add(side);
  }
  // reflection highlights
  const reflectTex = makeGlassReflectionTexture();
  const reflection = new THREE.Mesh(new THREE.PlaneGeometry(6.15, 3.3), new THREE.MeshBasicMaterial({
    map: reflectTex, transparent: true, opacity: .18, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  reflection.position.set(0, 3.12, 1.492);
  reflection.renderOrder = 7;
  root.add(reflection);
  // soft sea-glass tint and edge sheen
  const tintTex = (() => {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, 'rgba(168,230,255,.38)');
    g.addColorStop(.26, 'rgba(208,246,255,.06)');
    g.addColorStop(.72, 'rgba(210,250,246,0)');
    g.addColorStop(1, 'rgba(255,226,195,.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(-.4);
    const streak = ctx.createLinearGradient(-300, 0, 300, 0);
    streak.addColorStop(0, 'rgba(255,255,255,0)');
    streak.addColorStop(.44, 'rgba(255,255,255,0)');
    streak.addColorStop(.5, 'rgba(255,255,255,.32)');
    streak.addColorStop(.56, 'rgba(255,255,255,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(-320, -260, 640, 520);
    ctx.restore();
    return canvasTexture(c, { anisotropy: 4, wrap: THREE.ClampToEdgeWrapping });
  })();
  const glassTint = new THREE.Mesh(new THREE.PlaneGeometry(6.15, 3.32), new THREE.MeshBasicMaterial({
    map: tintTex, transparent: true, opacity: .62, depthWrite: false, toneMapped: false,
  }));
  glassTint.position.set(0, 3.12, 1.493);
  glassTint.renderOrder = 7;
  root.add(glassTint);

  // sticker on glass
  const luckyStar = new THREE.Mesh(new THREE.PlaneGeometry(.72, .72), new THREE.MeshBasicMaterial({
    map: makeStickerStar(), transparent: true, depthWrite: false, toneMapped: false,
  }));
  luckyStar.position.set(-2.62, 1.82, 1.505);
  luckyStar.rotation.z = -.08;
  luckyStar.renderOrder = 8;
  root.add(luckyStar);
  // top and side glass glints
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .32, depthWrite: false, toneMapped: false });
  const topGlint = new THREE.Mesh(new THREE.PlaneGeometry(6.1, .035), glintMat);
  topGlint.position.set(0, 4.73, 1.495);
  topGlint.renderOrder = 8;
  root.add(topGlint);
  const sideGlint = new THREE.Mesh(new THREE.PlaneGeometry(.028, 3.3), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .18, depthWrite: false, toneMapped: false }));
  sideGlint.position.set(2.98, 3.1, 1.496);
  sideGlint.renderOrder = 8;
  root.add(sideGlint);

  // interior back wall
  const tileTex = makeTileTexture();
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(6.24, 3.5), new THREE.MeshLambertMaterial({
    map: tileTex, color: 0xe5f3ee,
  }));
  wall.position.set(0, 3.1, -1.29);
  wall.receiveShadow = false;
  root.add(wall);
  // side interior wall trims / base
  for (const sx of [-1, 1]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(.08, 3.5, 2.5), cream);
    trim.position.set(sx * 3.03, 3.1, 0);
    root.add(trim);
  }
  // back wall baseboard
  mesh(roundedBox(6.2, .24, .1, .05), mint, root, { p: [0, 1.48, -1.24] });

  // poster
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.8), new THREE.MeshBasicMaterial({ map: makePosterTexture(true), toneMapped: false }));
  poster.position.set(-2.28, 3.24, -1.225);
  poster.rotation.z = .015;
  root.add(poster);
  mesh(roundedBox(1.45, 1.94, .06, .06), cream, root, { p: [-2.28, 3.24, -1.31], receive: false });
  // frame front overlays poster? frame behind gives border. add corner pins
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    ellipsoid(root, plasticMaterial(0xffd46c), [-2.28 + sx * .67, 3.24 + sy * .9, -1.26], [.025, .025, .01], [0, 0, 0], { cast: false });
  }
  // little rules card on right
  const rulesTex = (() => {
    const c = makeCanvas(384, 480);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff7e4';
    roundedRect(ctx, 4, 4, 376, 472, 24);
    ctx.fill();
    ctx.strokeStyle = '#99cfc4';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#3c7b80';
    ctx.font = '400 54px "ZCOOL KuaiLe", sans-serif';
    ctx.fillText('今日好运', 192, 80);
    ctx.fillStyle = '#ef786b';
    ctx.font = '700 32px "Baloo 2", sans-serif';
    ctx.fillText('LUCKY STAR', 192, 122);
    starPath(ctx, 192, 230, 72, 32);
    ctx.fillStyle = '#ffd260';
    ctx.fill();
    ctx.strokeStyle = '#f1b24f';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#638f8d';
    ctx.font = '400 29px "ZCOOL KuaiLe", sans-serif';
    ctx.fillText('对准中心 · 抓得更稳', 192, 358);
    ctx.fillText('今天也要开心呀', 192, 407);
    ctx.fillStyle = '#ef8a7d';
    ctx.font = '700 24px "Baloo 2", sans-serif';
    ctx.fillText('GOOD LUCK!', 192, 448);
    return canvasTexture(c, { anisotropy: 8 });
  })();
  const rules = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.36), new THREE.MeshBasicMaterial({ map: rulesTex, toneMapped: false }));
  rules.position.set(2.1, 3.18, -1.225);
  rules.rotation.z = -.03;
  root.add(rules);
  mesh(roundedBox(1.22, 1.48, .055, .05), cream, root, { p: [2.1, 3.18, -1.31], receive: false });

  // pennant garland
  const garland = new THREE.Group();
  const garlandColors = [0xff9b8f, 0xffd878, 0x9edfd2, 0xbcdfef, 0xffbacc];
  for (let i = 0; i < 13; i++) {
    const x = -2.6 + i * .43;
    const y = 4.47 - Math.sin((i / 12) * Math.PI) * .18;
    const shape = new THREE.Shape();
    shape.moveTo(-.11, 0); shape.lineTo(.11, 0); shape.lineTo(0, -.28); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: .012, bevelEnabled: false });
    const flag = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: garlandColors[i % garlandColors.length], side: THREE.DoubleSide }));
    flag.position.set(x, y, -1.18);
    garland.add(flag);
  }
  // string
  const points = [];
  for (let i = 0; i <= 30; i++) {
    const t = i / 30;
    points.push(new THREE.Vector3(-2.8 + t * 5.6, 4.5 - Math.sin(t * Math.PI) * .18, -1.16));
  }
  const string = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 30, .006, 4, false), new THREE.MeshBasicMaterial({ color: 0xd3b38a }));
  garland.add(string);
  root.add(garland);

  // floor mat & chute
  mesh(roundedBox(5.9, .12, 2.45, .06), cream, root, { p: [0, 1.39, -.02] });
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(5.65, 2.18), new THREE.MeshLambertMaterial({
    map: makeMatTexture(),
  }));
  mat.rotation.x = -Math.PI / 2;
  mat.position.set(0, 1.455, -.02);
  mat.receiveShadow = true;
  root.add(mat);
  // chute opening
  mesh(roundedBox(.98, .06, .8, .1), new THREE.MeshPhongMaterial({ color: 0x447b7c, shininess: 30 }), root, { p: [MACHINE.chute.x, 1.46, MACHINE.chute.z] });
  const rim = mesh(roundedBox(1.08, .1, .9, .14), coral, root, { p: [MACHINE.chute.x, 1.435, MACHINE.chute.z] });
  mesh(roundedBox(1.16, .03, .98, .12), cream, root, { p: [MACHINE.chute.x, 1.455, MACHINE.chute.z] });
  // inner dark opening slightly above rim to avoid z fighting
  mesh(roundedBox(.76, .025, .56, .08), new THREE.MeshLambertMaterial({ color: 0x183b40 }), root, { p: [MACHINE.chute.x, 1.478, MACHINE.chute.z] });
  addGlow(root, MACHINE.chute.x, 1.55, MACHINE.chute.z, 1.2, 0xffd08a, .13);
  // prize arrow decal
  const arrowTex = (() => {
    const c = makeCanvas(256, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(255,248,232,.92)';
    roundedRect(ctx, 2, 2, 252, 124, 26);
    ctx.fill();
    ctx.fillStyle = '#e96f65';
    ctx.font = '400 48px "ZCOOL KuaiLe", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('取物口 ↓', 128, 79);
    return canvasTexture(c, { anisotropy: 8 });
  })();
  const arrow = new THREE.Mesh(new THREE.PlaneGeometry(.7, .35), new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, toneMapped: false }));
  arrow.rotation.x = -Math.PI / 2;
  arrow.position.set(1.22, 1.468, .64);
  arrow.rotation.z = Math.PI / 2;
  root.add(arrow);

  // ceiling light panel
  mesh(roundedBox(4.5, .06, 1.2, .05), new THREE.MeshBasicMaterial({ color: 0xfff8dc, toneMapped: false }), root, { p: [0, 4.68, .1], cast: false });
  addGlow(root, 0, 4.55, .2, 3.6, 0xffe2b0, .10);

  // back display step
  const stepMat = new THREE.MeshLambertMaterial({ color: 0xffe6d8 });
  mesh(roundedBox(5.7, .14, .55, .07), stepMat, root, { p: [0, 1.53, -.79] });
  mesh(roundedBox(5.7, .035, .05, .02), mint, root, { p: [0, 1.49, -.51] });
  for (let i = 0; i < 12; i++) {
    const scallop = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), stepMat);
    scallop.scale.set(1, .55, 1);
    scallop.position.set(-2.6 + i * .47, 1.475, -.51);
    root.add(scallop);
  }

  // gantry rails
  const railMat = chromeMaterial(0xdbe4e4, { roughness: .22, metalness: .92 });
  for (const z of [-1.12, 1.12]) {
    const rail = mesh(GEO.cylinder, railMat, root, { p: [0, 4.58, z], s: [.045, 5.35, .045], r: [0, 0, Math.PI / 2] });
  }
  const bridge = new THREE.Group();
  root.add(bridge);
  mesh(roundedBox(.18, .13, 2.45, .05), shellMat(0xece2cd, .3), bridge, { p: [0, 0, 0] });
  mesh(roundedBox(.225, .055, 2.5, .025), coral, bridge, { p: [0, .075, 0] });
  const trolley = new THREE.Group();
  root.add(trolley);
  mesh(roundedBox(.38, .2, .34, .06), chromeMaterial(0xd8dfdf, { roughness: .25, metalness: .85 }), trolley, { p: [0, 0, 0] });
  mesh(roundedBox(.3, .12, .26, .04), coral, trolley, { p: [0, .12, 0] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    mesh(GEO.cylinder, dark, trolley, { p: [sx * .14, -.09, sz * .13], s: [.055, .09, .055], r: [0, 0, Math.PI / 2] });
  }
  // cable
  const cable = new THREE.Mesh(GEO.cylinder, new THREE.MeshPhongMaterial({ color: 0x4e5554, shininess: 90, specular: 0x8fa0a0 }), root);
  cable.scale.set(.012, 1, .012);
  root.add(cable);

  const glowGroup = [];
  const claw = createClaw(root, glowGroup);
  claw.scale.setScalar(1.35);

  // claw glow
  addGlow(claw, 0, -0.05, 0, .62, 0xffd88f, .10);

  // reticle
  const reticleGroup = new THREE.Group();
  root.add(reticleGroup);
  const reticleMat = new THREE.MeshBasicMaterial({ color: 0xffa292, transparent: true, opacity: .5, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const reticle = new THREE.Mesh(new THREE.RingGeometry(.3, .36, 40), reticleMat);
  reticle.rotation.x = -Math.PI / 2;
  reticle.renderOrder = 9;
  reticleGroup.add(reticle);
  const reticleDot = new THREE.Mesh(new THREE.CircleGeometry(.045, 20), reticleMat);
  reticleDot.rotation.x = -Math.PI / 2;
  reticleDot.renderOrder = 9;
  reticleGroup.add(reticleDot);
  for (let i = 0; i < 4; i++) {
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(.035, .11), reticleMat);
    tick.rotation.x = -Math.PI / 2;
    tick.rotation.z = i / 4 * TAU;
    tick.position.set(Math.cos(i / 4 * TAU) * .42, 0, Math.sin(i / 4 * TAU) * .42);
    tick.renderOrder = 9;
    reticleGroup.add(tick);
  }
  reticleGroup.position.set(MACHINE.home.x, MACHINE.floorY + .02, MACHINE.home.z);
  reticleGroup.renderOrder = 9;

  /* ---- crown / awning / sign ---- */
  mesh(roundedBox(7.0, .66, 3.18, .18), shell, root, { p: [0, 5.22, 0] });
  mesh(roundedBox(6.86, .18, 3.05, .08), mint, root, { p: [0, 4.98, 0] });
  // awning canopy
  const stripeTex = makeStripeTexture();
  const awning = new THREE.Group();
  awning.position.set(0, 5.3, 1.48);
  awning.rotation.x = .16;
  root.add(awning);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.86, .09, 1.28), new THREE.MeshLambertMaterial({ map: stripeTex }));
  canopy.position.set(0, 0, .5);
  canopy.castShadow = true;
  awning.add(canopy);
  // scalloped valance
  for (let i = 0; i < 13; i++) {
    const scallop = new THREE.Mesh(new THREE.SphereGeometry(.265, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), shellMat(i % 2 ? 0xfff8e8 : PALETTE.coral, .55));
    scallop.scale.set(1, .62, .55);
    scallop.rotation.x = Math.PI;
    scallop.position.set(-3.23 + i * .538, -.11, 1.13);
    awning.add(scallop);
  }
  // sign board — coral rim, cream face, coral lettering
  mesh(roundedBox(5.78, 1.2, .2, .2), coral, root, { p: [0, 5.86, 1.3] });
  mesh(roundedBox(5.46, .94, .1, .14), cream, root, { p: [0, 5.86, 1.405] });
  const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.22, .98), new THREE.MeshBasicMaterial({ map: makeSignTexture(), transparent: true, toneMapped: false }));
  signPlane.position.set(0, 5.86, 1.62);
  root.add(signPlane);
  // roof top cap
  mesh(roundedBox(6.7, .16, 2.95, .08), peach, root, { p: [0, 5.58, -.06] });
  // little sun ornament on top
  const topSun = new THREE.Group();
  topSun.position.set(0, 6.25, .75);
  root.add(topSun);
  ellipsoid(topSun, shellMat(0xffd05d, .5), [0, 0, 0], [.3, .3, .11]);
  for (let i = 0; i < 8; i++) {
    const ray = mesh(GEO.cone, shellMat(0xffc65a, .5), topSun, {
      p: [Math.cos(i / 8 * TAU) * .41, Math.sin(i / 8 * TAU) * .41, 0],
      s: [.065, .16, .04], r: [0, 0, -i / 8 * TAU + Math.PI / 2],
    });
  }
  mesh(GEO.circle, new THREE.MeshBasicMaterial({ color: 0xfff3ba, toneMapped: false }), topSun, { p: [0, 0, .12], s: [.17, .17, 1], cast: false });

  // bulbs along front posts, sign and awning
  const bulbGroup = [];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      addBulb(root, sx * 3.17, 1.52 + i * .48, 1.57, .032, bulbGroup);
    }
  }
  for (let i = 0; i < 11; i++) {
    addBulb(root, -2.6 + i * .52, 6.46, 1.45, .034, bulbGroup);
  }
  // glow halos near awning
  for (let i = 0; i < 5; i++) {
    addGlow(root, -2.9 + i * 1.45, 5.32, 1.94, .6, 0xffdaa0, .18);
  }

  // small side sign on right
  const sideSignTex = (() => {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff8e8';
    roundedRect(ctx, 4, 4, 248, 248, 36);
    ctx.fill();
    ctx.strokeStyle = '#9edfd2';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#3a7c81';
    ctx.textAlign = 'center';
    ctx.font = '400 46px "ZCOOL KuaiLe", sans-serif';
    ctx.fillText('好运', 128, 105);
    ctx.fillStyle = '#ee7b6d';
    ctx.font = '700 30px "Baloo 2", sans-serif';
    ctx.fillText('LUCKY', 128, 160);
    starPath(ctx, 128, 200, 27, 12);
    ctx.fillStyle = '#ffd15b';
    ctx.fill();
    return canvasTexture(c, { anisotropy: 8 });
  })();
  const sideSign = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9), new THREE.MeshBasicMaterial({ map: sideSignTex, toneMapped: false }));
  sideSign.position.set(3.38, 2.3, .55);
  sideSign.rotation.y = Math.PI / 2;
  root.add(sideSign);


  /* ---- fine hardware details ---- */
  const trimChrome = chromeMaterial(0xd8e0dc, { shininess: 160 });
  // slim metal trim around the glass
  for (const sx of [-1, 1]) {
    mesh(roundedBox(.032, 3.28, .022, .008), trimChrome, root, { p: [sx * 3.035, 3.12, 1.515], cast: false });
  }
  for (const y of [1.5, 4.72]) {
    mesh(roundedBox(6.1, .03, .022, .008), trimChrome, root, { p: [0, y, 1.515], cast: false });
  }
  // corner bolt heads
  for (const sx of [-1, 1]) for (const y of [1.5, 4.72]) {
    mesh(GEO.cylinder, trimChrome, root, {
      p: [sx * 3.035, y, 1.535], s: [.036, .022, .036], r: [Math.PI / 2, 0, 0], cast: false,
    });
  }
  // control-deck screws
  for (const x of [-1.75, -.48, .88]) for (const z of [-.36, .38]) {
    mesh(GEO.cylinder, trimChrome, deck, { p: [x, .195, z], s: [.022, .012, .022], cast: false });
  }
  // prize door hinges
  for (const x of [1.56, 3.0]) {
    mesh(roundedBox(.11, .06, .035, .012), trimChrome, root, { p: [x, .185, 1.72], cast: false });
  }
  // tiny speaker / vent slots on the lower front
  for (let i = 0; i < 4; i++) {
    mesh(roundedBox(.5 - i * .06, .018, .018, .008), new THREE.MeshLambertMaterial({ color: 0x8f6d4d }), root, {
      p: [.5, .46 + i * .035, 1.625], cast: false,
    });
  }
  // cable boot and a small brass tag on the claw hub
  mesh(GEO.cylinder, new THREE.MeshPhongMaterial({ color: 0x3a4d4d, shininess: 90 }), claw, { p: [0, .3, 0], s: [.085, .06, .085] });
  mesh(roundedBox(.055, .04, .012, .006), new THREE.MeshBasicMaterial({ color: 0xffd36e, toneMapped: false }), claw, { p: [.19, .05, .15], cast: false });

  // little brass serial plaque on the front board
  const plaqueTex = (() => {
    const c = makeCanvas(512, 192);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 192);
    ctx.fillStyle = '#fff6e2';
    roundedRect(ctx, 4, 4, 504, 184, 26);
    ctx.fill();
    ctx.strokeStyle = '#d9b37a';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#c78d4f';
    ctx.font = '700 34px "Baloo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WAVE CATCH', 256, 67);
    ctx.fillStyle = '#8a9d8d';
    ctx.font = '400 23px "ZCOOL KuaiLe", sans-serif';
    ctx.fillText('浪花抓抓 · NO. 0824', 256, 108);
    ctx.strokeStyle = '#ef9d86';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 150; x <= 362; x += 6) {
      const y = 142 + Math.sin(x * .06) * 5;
      if (x === 150) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    return canvasTexture(c, { anisotropy: 8 });
  })();
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(.86, .32), new THREE.MeshBasicMaterial({ map: plaqueTex, transparent: true, toneMapped: false }));
  plaque.position.set(-.28, .48, 1.63);
  root.add(plaque);

  /* ---- interior lights ---- */

  const insideLight = new THREE.PointLight(0xffe4c4, 4.2, 8, 2);
  insideLight.position.set(0, 4.35, .35);
  root.add(insideLight);

  // soft cloud puffs behind the glass (decor)
  for (const [x, y, s] of [[-2.55, 4.25, .5], [2.55, 4.15, .4]]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ color: 0xfff9e8, transparent: true, opacity: .16, depthWrite: false, toneMapped: false }));
    puff.position.set(x, y, -1.2);
    puff.scale.set(s * 2.2, s * .8, s * .3);
    root.add(puff);
  }

  /* ---- API state ---- */
  const state = {
    time: 0,
    coins: 5,
    open: 1,
    targetOpen: 1,
    joyX: 0, joyY: 0, joyVX: 0, joyVY: 0,
    buttonPress: 0,
    reticleNear: false,
    sparkBurst: 0,
  };

  function setClaw(x, y, z) {
    claw.position.set(x, y, z);
    bridge.position.set(x, 4.63, 0);
    trolley.position.set(x, 4.62, z);
    const top = 4.52;
    const len = Math.max(.08, top - (y + .2));
    cable.position.set(x, top - len / 2, z);
    cable.scale.set(.012, len, .012);
  }

  function setOpen(v) { state.targetOpen = clamp(v, 0, 1); }

  function setReticle(x, z, near = false) {
    reticleGroup.position.x = x;
    reticleGroup.position.z = z;
    state.reticleNear = near;
    const col = near ? 0x7ce0b0 : 0xffa292;
    reticleMat.color.setHex(col);
    reticleMat.opacity = near ? .78 : .45;
  }

  function setJoystick(x, y) { state.joyX = x; state.joyY = y; }
  function pressButton(v) { state.buttonPress = v; }
  function setCoins(n) {
    state.coins = n;
    drawDisplay(displayCanvas, n);
    displayTex.needsUpdate = true;
  }
  function flashPrize() { state.sparkBurst = 1; prizeSpark.material.opacity = 1; }

  // initial pose
  setClaw(MACHINE.home.x, MACHINE.clawHigh, MACHINE.home.z);
  claw.userData.pivots.forEach((p) => { p.rotation.z = .12; });

  function update(t, dt) {
    state.time = t;
    // prongs smoothly open/close
    state.open = damp(state.open, state.targetOpen, 7, dt);
    const angle = lerp(-.34, .12, state.open);
    claw.userData.pivots.forEach((p) => { p.rotation.z = angle; });
    // joystick visual follows input
    state.joyVX = damp(state.joyVX, state.joyX * .34, 10, dt);
    state.joyVY = damp(state.joyVY, state.joyY * .34, 10, dt);
    stick.rotation.z = -state.joyVX;
    stick.rotation.x = state.joyVY;
    buttonTop.scale.y = .09 * (1 - state.buttonPress * .38);
    buttonTop.position.y = .12 - state.buttonPress * .025;
    // bulbs shimmer
    bulbGroup.forEach((b, i) => {
      const p = .65 + Math.sin(t * 1.15 + b.offset) * .23;
      b.glow.material.opacity = p * .38;
      b.bulb.material.color.setHSL(.12, .8, .72 + Math.sin(t * 1.1 + i) * .05);
    });
    // reien reticle pulse
    const pulse = 1 + Math.sin(t * 3.1) * .05;
    reticleGroup.scale.setScalar(pulse);
    reticleGroup.position.y = MACHINE.floorY + .03 + Math.sin(t * 2.2) * .006;
    // prize window twinkle
    prizeSpark.material.opacity = .4 + Math.sin(t * 1.8) * .15 + state.sparkBurst * .5;
    startLight.material.opacity = .32 + Math.sin(t * 2.2) * .12;
    // spark burst decays
    if (state.sparkBurst > 0) state.sparkBurst = Math.max(0, state.sparkBurst - dt * 1.7);
    // very subtle sign glint
    signPlane.material.color.setHSL(0, 0, .96 + Math.sin(t * .5) * .015);
    // chute glow pulse
  }

  return {
    root,
    claw,
    MACHINE,
    state,
    update,
    setClaw,
    setOpen,
    setReticle,
    setJoystick,
    pressButton,
    setCoins,
    flashPrize,
    get clawOpen() { return state.open; },
  };
}
