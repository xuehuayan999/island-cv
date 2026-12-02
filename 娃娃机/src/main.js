import * as THREE from 'three';
import { createEnvironment } from './environment.js';
import { createMachine, MACHINE } from './machine.js';
import { createPlush, PLUSH_CATALOG, PLUSH_ORDER } from './plushies.js';
import {
  clamp, lerp, damp, easeInOutCubic, easeOutBack, rand, IS_MOBILE, TAU, makeSoftShadowTexture, WHITE_TEX, FLAT_BUMP,
} from './utils.js';

/* ------------------------------------------------------------------ *
 *  Wave Catch — game loop, controls, micro-interactions and audio.
 * ------------------------------------------------------------------ */

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const canvas = $('#scene');
const ui = $('#uiLayer');
const loadingScreen = $('#loadingScreen');
const introScreen = $('#introScreen');
const statusBubble = $('#statusBubble');
const statusText = $('#statusText');
const coinCountEl = $('#coinCount');
const collectionCountEl = $('#collectionCount');
const attemptsLabel = $('#attemptsLabel');
const gripHud = $('#gripHud');
const gripFill = $('#gripFill');
const gripPct = $('#gripPct');
const gripHint = $('#gripHint');
const grabBtn = $('#grabBtn');
const joystickEl = $('#joystick');
const joyKnob = $('#joyKnob');
const winModal = $('#winModal');
const emptyModal = $('#emptyModal');
const collectionModal = $('#collectionModal');
const helpModal = $('#helpModal');
const collectionGrid = $('#collectionGrid');
const collectionEmpty = $('#collectionEmpty');
const collectionTotal = $('#collectionTotal');
const collectionProgressText = $('#collectionProgressText');
const collectionProgressBar = $('#collectionProgressBar');
const winName = $('#winName');
const winSeries = $('#winSeries');
const winAvatar = $('#winAvatar');
const confettiLayer = $('#confettiLayer');
const winConfetti = $('#winConfetti');
const toastLayer = $('#toastLayer');

const COLLECTION_KEY = 'seaside-claw-collection-v1';
const SETTINGS_KEY = 'seaside-claw-muted-v1';

function notifyParent(type, detail = {}) {
  if (window.parent === window) return;
  try {
    window.parent.postMessage({ type: `wave-catch:${type}`, ...detail }, '*');
  } catch (e) { /* parent may be cross-origin */ }
}

const game = {
  started: false,
  phase: 'intro',
  modalOpen: false,
  coins: 5,
  phaseTime: 0,
  input: { x: 0, y: 0 },
  smoothedInput: { x: 0, y: 0 },
  keys: new Set(),
  claw: { x: MACHINE.home.x, y: MACHINE.clawHigh, z: MACHINE.home.z },
  activeToy: null,
  grabbedToy: null,
  struggle: null,
  grabEvaluated: false,
  slipping: false,
  fallingToys: [],
  prizeFall: null,
  winPending: null,
  cameraProgress: 0,
  startedAt: 0,
  firstMove: false,
  shake: 0,
  collection: {},
  targetName: '',
};

let scene, camera, renderer, env, machine;
let toys = [];
let clock;
let cameraBase = new THREE.Vector3(0, 3.95, 10.6);
let cameraLook = new THREE.Vector3(0, 3.38, 0);
let cameraFov = 37;
let pointerParallax = new THREE.Vector2();
let frame = 0;
let audio = null;
let oceanStarted = false;
const thumbCache = new Map();
let lastPhaseStatus = '';

/* ------------------------------------------------------------------ *
 *  Audio — tiny WebAudio synth, no files needed.
 * ------------------------------------------------------------------ */
class Soundscape {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.motorNodes = null;
  }
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : .85;
    this.master.connect(this.ctx.destination);
    this.startOcean();
    this.startMotorLoop();
  }
  startOcean() {
    if (!this.ctx || oceanStarted) return;
    oceanStarted = true;
    const ctx = this.ctx;
    const len = ctx.sampleRate * 5;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * .96 + white * .04;
      data[i] = last * 2.4;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    filter.Q.value = .2;
    const gain = ctx.createGain();
    gain.gain.value = .12;
    src.connect(filter).connect(gain).connect(this.master);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = .1;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = .05;
    lfo.connect(lfoGain).connect(gain.gain);
    lfo.start();
    src.start();
    this.oceanGain = gain;
  }
  startMotorLoop() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 58;
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 116;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    const gain = ctx.createGain();
    gain.gain.value = .0001;
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain).connect(this.master);
    osc.start(); osc2.start();
    this.motorNodes = { osc, osc2, gain, filter };
  }
  motor(on, pitch = 1) {
    if (!this.ctx || !this.motorNodes) return;
    const t = this.ctx.currentTime;
    const g = this.motorNodes.gain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(on ? .028 : .0001, t, .08);
    this.motorNodes.osc.frequency.setTargetAtTime(58 * pitch, t, .2);
    this.motorNodes.osc2.frequency.setTargetAtTime(116 * pitch, t, .2);
  }
  tone(freq, dur = .12, type = 'sine', vol = .09, delay = 0, dest = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + .012);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(dest || this.master);
    o.start(t);
    o.stop(t + dur + .02);
  }
  noiseBurst(dur = .16, vol = .08, freq = 900) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .8;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(this.master);
    src.start();
  }
  click() { this.tone(580, .09, 'triangle', .07); this.tone(880, .06, 'sine', .035, .03); }
  mash() { this.tone(420 + Math.random() * 120, .045, 'square', .018); this.noiseBurst(.025, .01, 1600); }
  drop() { this.tone(230, .22, 'sine', .08); this.noiseBurst(.18, .04, 600); }
  close() { this.tone(180, .16, 'square', .035); this.noiseBurst(.2, .05, 1200); }
  grab() { this.tone(760, .12, 'sine', .06); this.tone(1040, .18, 'triangle', .04, .07); }
  slip() { this.noiseBurst(.3, .07, 1500); this.tone(310, .25, 'sine', .05); }
  fail() { this.tone(430, .16, 'sine', .05); this.tone(360, .22, 'sine', .05, .13); }
  deliver() { this.tone(620, .1, 'sine', .06); this.tone(880, .15, 'triangle', .05, .08); }
  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => this.tone(f, .32, 'triangle', .075, i * .08));
    this.tone(1567.98, .55, 'sine', .045, .42);
    this.noiseBurst(.35, .035, 2500);
  }
  setMuted(m) {
    this.muted = m;
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(m ? 0 : .85, this.ctx.currentTime, .05);
  }
}

/* ------------------------------------------------------------------ *
 *  Boot
 * ------------------------------------------------------------------ */
async function boot() {
  try {
    if (document.fonts?.ready) await document.fonts.ready;
    try {
      await Promise.all([
        document.fonts.load('400 90px "ZCOOL KuaiLe"'),
        document.fonts.load('700 40px "Baloo 2"'),
      ]);
    } catch (e) { /* fonts are optional */ }

    initThree();
    buildWorld();
    bindUI();
    resize();
    optimizeMaterials();
    await renderer.compileAsync(scene, camera);
    renderer.render(scene, camera);
    generateThumbnails();
    renderCollection();
    setupDebug();
    animate();

    setTimeout(() => {
      loadingScreen.classList.add('is-hidden');
      introScreen.classList.add('is-open');
      introScreen.setAttribute('aria-hidden', 'false');
      ui.classList.add('is-ready');
      setStatus('拖动摇杆，瞄准喜欢的娃娃', 'default', true);
      notifyParent('ready', { name: 'wave-catch' });
    }, 260);
  } catch (err) {
    console.error(err);
    showFatalError(err);
  }
}

function initThree() {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.8 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.debug.checkShaderErrors = false;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(37, 1, .1, 220);
  clock = new THREE.Clock();
  scene.add(camera);
  const muted = safeGet(SETTINGS_KEY) === '1';
  audio = new Soundscape();
  audio.muted = muted;
  document.body.classList.toggle('is-muted', muted);
  $('#soundBtn').setAttribute('aria-pressed', String(!muted));
  $('#soundBtn').setAttribute('aria-label', muted ? '打开声音' : '关闭声音');
}

function buildWorld() {
  env = createEnvironment(scene);
  machine = createMachine(scene);
  const shadowSize = IS_MOBILE ? 768 : 1024;
  env.sun.shadow.mapSize.set(shadowSize, shadowSize);
  env.sun.shadow.mapSize.needsUpdate = true;
  machine.root.position.y = .16;

  const layout = [
    { id: 'squidward', x: -2.44, z: -.77, scale: .94, rot: -.08, raise: .14 },
    { id: 'melody', x: -1.32, z: -.8, scale: .9, rot: -.16, raise: .14 },
    { id: 'xiaoyu', x: .58, z: -.8, scale: .96, rot: .16, raise: .14 },
    { id: 'patrick', x: 2.15, z: -.6, scale: .88, rot: -.2, raise: .14 },
    { id: 'cinnamoroll', x: -2.2, z: -.04, scale: .86, rot: .3 },
    { id: 'kitty', x: 1.22, z: -.18, scale: .96, rot: -.07 },
    { id: 'naiwa', x: -1.76, z: .6, scale: .9, rot: .26 },
    { id: 'crab', x: 2.36, z: .46, scale: .76, rot: -.32 },
    { id: 'nailong', x: -.92, z: .58, scale: 1.02, rot: .1 },
    { id: 'girl', x: .04, z: .7, scale: .93, rot: .02 },
    { id: 'sponge', x: .96, z: .6, scale: .92, rot: .04 },
  ];

  toys = [];
  const contactShadowTex = makeSoftShadowTexture();
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex, transparent: true, opacity: .28, depthWrite: false, toneMapped: false,
  });
  layout.forEach((cfg, i) => {
    const toy = createPlush(cfg.id);
    const groundY = MACHINE.floorY + (cfg.raise || 0);
    toy.scale.setScalar(cfg.scale);
    toy.position.set(cfg.x, groundY, cfg.z);
    toy.rotation.y = cfg.rot;
    toy.userData.layout = cfg;
    toy.userData.groundY = groundY;
    toy.userData.home = { x: cfg.x, z: cfg.z, rot: cfg.rot };
    toy.userData.topY = groundY + toy.userData.height * cfg.scale;
    toy.userData.radius = Math.max(toy.userData.width, toy.userData.depth) * .5 * cfg.scale;
    toy.userData.captured = false;
    toy.userData.grabbed = false;
    toy.userData.falling = false;
    toy.userData.seed = i * 1.7 + Math.random() * 3;
    machine.root.add(toy);
    // soft contact shadow that follows the plush
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(cfg.x, groundY + .008, cfg.z);
    shadow.scale.set(toy.userData.width * cfg.scale * 1.55, toy.userData.depth * cfg.scale * 1.3, 1);
    shadow.renderOrder = 1;
    machine.root.add(shadow);
    toy.userData.shadow = shadow;
    toys.push(toy);
  });

  machine.setClaw(game.claw.x, game.claw.y, game.claw.z);
  machine.setOpen(1);
  machine.setReticle(game.claw.x, game.claw.z, false);
  machine.setCoins(game.coins);

  game.collection = loadCollection();
  renderCollection();
}

function generateThumbnails() {
  const size = 320;
  const rt = new THREE.WebGLRenderTarget(size, size, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthWrite: true,
  });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const prevTarget = renderer.getRenderTarget();
  const prevColor = new THREE.Color();
  renderer.getClearColor(prevColor);
  const prevAlpha = renderer.getClearAlpha();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20);
  cam.layers.set(1);
  scene.traverse((o) => { if (o.isLight) o.layers.enable(1); });
  const center = new THREE.Vector3();
  const dims = new THREE.Vector3();
  const box = new THREE.Box3();

  for (const toy of toys) {
    const meta = toy.userData;
    const saved = { ry: toy.rotation.y, rx: toy.rotation.x, rz: toy.rotation.z };
    toy.rotation.set(0, 0, 0);
    toy.traverse((o) => o.layers.enable(1));
    toy.updateWorldMatrix(true, true);
    box.setFromObject(toy);
    box.getCenter(center);
    box.getSize(dims);
    const half = Math.max(dims.x, dims.y) * .62;
    cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half;
    cam.position.set(center.x, center.y, center.z + 5);
    cam.lookAt(center);
    cam.updateProjectionMatrix();

    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, cam);
    const pixels = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, pixels);
    renderer.setRenderTarget(prevTarget);

    // flip vertically into a transparent sprite canvas
    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = size; spriteCanvas.height = size;
    const sctx = spriteCanvas.getContext('2d');
    const img = sctx.createImageData(size, size);
    const dst = img.data;
    for (let y = 0; y < size; y++) {
      const srcRow = (size - 1 - y) * size * 4;
      const dstRow = y * size * 4;
      dst.set(pixels.subarray(srcRow, srcRow + size * 4), dstRow);
    }
    sctx.putImageData(img, 0, 0);

    const final = document.createElement('canvas');
    final.width = 320; final.height = 320;
    const fctx = final.getContext('2d');
    const grad = fctx.createRadialGradient(160, 140, 24, 160, 160, 210);
    grad.addColorStop(0, '#fffdf4');
    grad.addColorStop(.42, meta.tint);
    grad.addColorStop(1, meta.accent);
    fctx.fillStyle = grad;
    fctx.fillRect(0, 0, 320, 320);
    // tiny stars in the backdrop
    fctx.fillStyle = 'rgba(255,255,255,.52)';
    for (let i = 0; i < 10; i++) {
      const a = i * 2.399;
      const r = 60 + (i % 5) * 24;
      fctx.beginPath();
      fctx.arc(160 + Math.cos(a) * r, 160 + Math.sin(a) * r, i % 3 === 0 ? 2.2 : 1.2, 0, TAU);
      fctx.fill();
    }
    // soft grounding shadow
    const sh = fctx.createRadialGradient(160, 268, 4, 160, 268, 72);
    sh.addColorStop(0, 'rgba(73,82,63,.24)');
    sh.addColorStop(1, 'rgba(73,82,63,0)');
    fctx.save();
    fctx.scale(1, .32);
    fctx.fillStyle = sh;
    fctx.beginPath();
    fctx.arc(160, 268 / .32, 72, 0, TAU);
    fctx.fill();
    fctx.restore();
    fctx.drawImage(spriteCanvas, 18, 12, 284, 284);
    thumbCache.set(meta.plushId, final.toDataURL('image/png'));

    toy.rotation.set(saved.rx, saved.ry, saved.rz);
    toy.traverse((o) => { if (o.layers.mask & 2) o.layers.disable(1); });
    toy.updateWorldMatrix(true, true);
  }

  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevColor, prevAlpha);
  rt.dispose();
}

function optimizeMaterials() {
  const visited = new Set();
  scene.traverse((o) => {
    if (!o.isMesh && !o.isSprite) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => {
      if (!m || visited.has(m)) return;
      visited.add(m);
      if (!m.isShaderMaterial) m.fog = true;
      if (m.isMeshLambertMaterial) {
        if (!m.map) m.map = WHITE_TEX;
        if (!m.bumpMap) m.bumpMap = FLAT_BUMP;
        m.transparent = false;
        m.opacity = 1;
        m.needsUpdate = true;
      } else if (m.isMeshPhongMaterial) {
        m.transparent = false;
        m.opacity = 1;
        m.side = THREE.FrontSide;
        m.needsUpdate = true;
      } else if (m.isMeshBasicMaterial) {
        if (!m.map) m.map = WHITE_TEX;
        m.side = THREE.FrontSide;
        m.toneMapped = false;
        m.needsUpdate = true;
      } else if (m.isMeshStandardMaterial) {
        // Any stragglers become lit Phong materials (no separate shader family).
        const replacement = new THREE.MeshPhongMaterial({
          color: m.color, map: null, specular: 0x888888, shininess: 60,
        });
        if (Array.isArray(o.material)) o.material = o.material.map((mm) => mm === m ? replacement : mm);
        else o.material = replacement;
        m.dispose();
      } else if (m.isSpriteMaterial) {
        m.fog = true;
        m.toneMapped = false;
        m.needsUpdate = true;
      }
    });
  });
}

function showFatalError(err) {
  loadingScreen.innerHTML = `
    <div style="max-width:420px;text-align:center;padding:30px;font-family:sans-serif;color:#2d6c76">
      <div style="font-size:46px;margin-bottom:12px">🌊</div>
      <h2 style="font-size:22px;margin:0 0 8px">海边信号不太好</h2>
      <p style="font-size:13px;line-height:1.7;color:#7e9999">3D 场景没有加载成功，请刷新页面再试一次。<br/><small style="opacity:.65">${String(err?.message || err).slice(0, 120)}</small></p>
    </div>`;
}

/* ------------------------------------------------------------------ *
 *  Camera & resize
 * ------------------------------------------------------------------ */
function updateFraming() {
  const w = window.innerWidth, h = window.innerHeight;
  const aspect = w / h;
  if (aspect < .78) {
    // Portrait: crop the cabinet sides a touch so the plushies stay big.
    cameraFov = 38;
    cameraBase.set(0, 4.25, 19.2);
    cameraLook.set(0, 3.48, 0);
  } else if (aspect < 1.15) {
    cameraFov = 38;
    cameraBase.set(0, 4.15, 14.6);
    cameraLook.set(0, 3.38, 0);
  } else if (aspect < 1.75) {
    cameraFov = 37;
    cameraBase.set(0, 4.25, 13.4);
    cameraLook.set(0, 3.38, 0);
  } else {
    cameraFov = 38;
    const tightLandscape = window.innerHeight < 560;
    cameraBase.set(0, tightLandscape ? 4.15 : 4.1, tightLandscape ? 12.4 : 11.6);
    cameraLook.set(0, tightLandscape ? 3.62 : 3.38, 0);
  }
  camera.fov = cameraFov;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  updateFraming();
}

/* ------------------------------------------------------------------ *
 *  UI helpers
 * ------------------------------------------------------------------ */
function setStatus(text, tone = 'default', force = false) {
  if (!text || (text === lastPhaseStatus && !force)) return;
  lastPhaseStatus = text;
  statusText.textContent = text;
  statusBubble.classList.add('is-visible');
  statusBubble.classList.toggle('is-good', tone === 'good');
  statusBubble.classList.toggle('is-warn', tone === 'warn');
}

function hideStatus() {
  statusBubble.classList.remove('is-visible');
}

function toast(text, ms = 2100) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  toastLayer.appendChild(el);
  setTimeout(() => {
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 320);
  }, ms);
}

function updateCoinUI() {
  coinCountEl.textContent = String(game.coins).padStart(2, '0');
  attemptsLabel.innerHTML = `剩余 <b>${game.coins}</b> 次`;
  machine?.setCoins(game.coins);
}

function setGrabBusy(busy) {
  grabBtn.disabled = busy;
  grabBtn.classList.toggle('is-busy', busy);
  joystickEl.classList.toggle('is-disabled', busy);
  if (busy) {
    game.input.x = 0; game.input.y = 0;
    joyKnob.style.transform = 'translate(0px, 0px)';
  }
}

function setMashMode(on) {
  const b = grabBtn.querySelector('.grab-face b');
  const small = grabBtn.querySelector('.grab-face small');
  const controlLabel = document.querySelector('.grab-unit .control-label');
  grabBtn.classList.toggle('is-mashing', on);
  if (controlLabel) controlLabel.textContent = on ? '连点 · MASH' : '下爪 · GRAB';
  if (on) {
    b.textContent = '连点';
    small.textContent = 'MASH';
    grabBtn.disabled = false;
    grabBtn.classList.remove('is-busy');
    grabBtn.setAttribute('aria-label', '快速连点，保持抓力');
  } else {
    b.textContent = '抓';
    small.textContent = 'GRAB';
    grabBtn.setAttribute('aria-label', '下爪抓取');
  }
}

function showGrip(show) {
  gripHud.classList.toggle('is-visible', show);
  if (show) {
    statusBubble.classList.remove('is-visible');
    statusBubble.style.display = 'none';
  } else {
    statusBubble.style.display = '';
  }
}

function updateGripUI() {
  const s = game.struggle;
  if (!s) return;
  const pct = Math.round(s.grip * 100);
  gripFill.style.width = `${pct}%`;
  gripPct.textContent = `${pct}%`;
  gripHud.classList.toggle('is-low', s.grip < .28);
}

function mash() {
  if (game.modalOpen) return;
  if (game.phase !== 'struggling' || !game.grabbedToy || !game.struggle || game.struggle.failed) return;
  const s = game.struggle;
  s.grip = Math.min(1, s.grip + .062);
  s.taps++;
  audio?.mash();
  haptic(4);
  game.shake = Math.max(game.shake, .006);
  updateGripUI();
  grabBtn.classList.add('is-tapped');
  setTimeout(() => grabBtn.classList.remove('is-tapped'), 80);
}

function failStruggle(reason) {
  const s = game.struggle;
  if (!s || s.failed) return;
  s.failed = true;
  const toy = game.grabbedToy;
  if (toy) {
    game.grabbedToy = null;
    toy.userData.grabbed = false;
    startFall(toy, 1.25);
  }
  showGrip(false);
  setMashMode(false);
  grabBtn.disabled = true;
  grabBtn.classList.add('is-busy');
  audio?.slip();
  audio?.motor(false);
  haptic([18, 40, 18]);
  game.shake = .04;
  setStatus(reason, 'warn', true);
}

function openModal(el) {
  $$('.modal-layer').forEach((m) => {
    if (m !== el) {
      m.classList.remove('is-open');
      m.setAttribute('aria-hidden', 'true');
    }
  });
  el.classList.add('is-open');
  el.setAttribute('aria-hidden', 'false');
  game.modalOpen = true;
  game.input.x = 0; game.input.y = 0;
  joyKnob.style.transform = 'translate(0px, 0px)';
  audio?.motor(false);
}

function closeModal(el) {
  el.classList.remove('is-open');
  el.setAttribute('aria-hidden', 'true');
  if (!$$('.modal-layer.is-open').length) game.modalOpen = false;
}

function closeAllModals() {
  $$('.modal-layer.is-open').forEach((m) => {
    m.classList.remove('is-open');
    m.setAttribute('aria-hidden', 'true');
  });
  game.modalOpen = false;
}

/* ------------------------------------------------------------------ *
 *  Collection
 * ------------------------------------------------------------------ */
function loadCollection() {
  try {
    const raw = localStorage.getItem(COLLECTION_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw);
    return data && typeof data === 'object' ? data : {};
  } catch (e) { return {}; }
}
function saveCollection() {
  try { localStorage.setItem(COLLECTION_KEY, JSON.stringify(game.collection)); } catch (e) {}
}
function collectionTotalCount() {
  return Object.values(game.collection).reduce((a, b) => a + (Number(b) || 0), 0);
}
function addToCollection(id) {
  game.collection[id] = (game.collection[id] || 0) + 1;
  saveCollection();
  renderCollection();
}
function renderCollection() {
  const total = collectionTotalCount();
  collectionCountEl.textContent = String(total);
  collectionTotal.textContent = String(total);
  const ids = PLUSH_ORDER.filter((id) => game.collection[id]);
  const unique = ids.length;
  if (collectionProgressText) collectionProgressText.textContent = `${unique} / ${PLUSH_ORDER.length}`;
  if (collectionProgressBar) collectionProgressBar.style.width = `${(unique / PLUSH_ORDER.length) * 100}%`;
  collectionGrid.innerHTML = '';
  collectionEmpty.style.display = ids.length ? 'none' : 'flex';
  ids.forEach((id) => {
    const meta = PLUSH_CATALOG[id];
    const count = game.collection[id];
    const el = document.createElement('div');
    el.className = 'collection-item';
    el.style.setProperty('--tint', meta.tint);
    el.innerHTML = `
      <span class="item-emoji">${thumbCache.get(id) ? `<img src="${thumbCache.get(id)}" alt="${meta.name}" />` : meta.emoji}</span>
      <b>${meta.name}</b>
      <small>${meta.series}</small>
      ${count > 1 ? `<span class="item-count">×${count}</span>` : ''}
    `;
    collectionGrid.appendChild(el);
  });
}

/* ------------------------------------------------------------------ *
 *  Phase machine
 * ------------------------------------------------------------------ */
function setPhase(phase) {
  game.phase = phase;
  game.phaseTime = 0;
  const struggling = phase === 'struggling';
  const busy = !['ready', 'win', 'intro', 'struggling'].includes(phase);
  setGrabBusy(busy || game.modalOpen);
  if (struggling) {
    grabBtn.disabled = false;
    grabBtn.classList.remove('is-busy');
    joystickEl.classList.add('is-disabled');
    setMashMode(true);
  } else {
    setMashMode(false);
    showGrip(false);
  }
  if (phase === 'ready') {
    machine.pressButton(0);
    machine.setOpen(1);
    game.struggle = null;
    if (game.coins <= 0) {
      // don't interrupt immediately; just remind in the status pill
    }
  }
}

function beginDrop() {
  if (!game.started || game.modalOpen) return;
  if (game.phase !== 'ready') return;
  audio?.init();
  audio?.click();
  haptic(12);
  if (game.coins <= 0) {
    setStatus('游戏币用完啦，先补充一下吧', 'warn', true);
    openModal(emptyModal);
    return;
  }
  game.coins--;
  updateCoinUI();
  game.grabEvaluated = false;
  game.grabbedToy = null;
  game.slipping = false;
  game.struggle = null;
  game.activeToy = null;
  showGrip(false);

  // nearest plush to the claw centre
  let target = null, dist = Infinity;
  for (const toy of toys) {
    if (toy.userData.captured || toy.userData.grabbed) continue;
    const dx = toy.position.x - game.claw.x;
    const dz = toy.position.z - game.claw.z;
    const d = Math.hypot(dx, dz);
    if (d < dist) { dist = d; target = toy; }
  }
  const reach = .66;
  if (target && dist <= reach) {
    game.activeToy = target;
    game.targetName = target.userData.name;
    game.targetDist = dist;
  } else {
    game.activeToy = null;
    game.targetName = '';
    game.targetDist = Infinity;
  }
  game.dropFromY = game.claw.y;
  if (game.activeToy) {
    game.dropToY = clamp(game.activeToy.userData.topY + 1.0, 3.0, 3.66);
  } else {
    game.dropToY = 2.68;
  }
  game.dropDuration = .8 + (game.dropFromY - game.dropToY) * .22;
  setPhase('dropping');
  machine.setJoystick(0, 0);
  machine.setOpen(1);
  machine.pressButton(1);
  machine.setReticle(game.claw.x, game.claw.z, !!game.activeToy);
  setStatus('下爪中…稳住！', 'default', true);
  audio?.motor(true, .9);
  audio?.drop();
}

function updatePhase(dt) {
  if (!game.started || game.modalOpen) return;
  game.phaseTime += dt;
  const t = game.phaseTime;

  if (game.phase === 'dropping') {
    const p = easeInOutCubic(clamp(t / game.dropDuration, 0, 1));
    game.claw.y = lerp(game.dropFromY, game.dropToY, p);
    machine.setClaw(game.claw.x, game.claw.y, game.claw.z);
    if (p >= .999) {
      setPhase('closing');
      machine.setOpen(0);
      machine.pressButton(0);
      setStatus('合拢爪子…', 'default', true);
      audio?.motor(false);
      audio?.close();
      game.shake = .025;
    }
  } else if (game.phase === 'closing') {
    const p = clamp(t / .52, 0, 1);
    machine.setOpen(1 - p);
    if (!game.grabEvaluated && p > .52) {
      game.grabEvaluated = true;
      const toy = game.activeToy;
      if (toy) {
        const d = game.targetDist;
        let chance = d < .18 ? .97 : d < .32 ? .91 : d < .46 ? .72 : .38;
        const grabbed = Math.random() < chance;
        if (grabbed) {
          game.grabbedToy = toy;
          toy.userData.grabbed = true;
          game.slipping = false;
          audio?.grab();
          setStatus('夹住了！准备连点！', 'good', true);
          game.shake = .02;
        } else {
          setStatus('爪子没合拢住，再靠近一点点…', 'warn', true);
          audio?.fail();
        }
      } else {
        setStatus('扑空了，要对准娃娃的正上方哦', 'warn', true);
        audio?.fail();
      }
    }
    if (p >= 1) {
      if (game.grabbedToy) {
        game.struggle = {
          grip: .72,
          taps: 0,
          duration: 2.2,
          startY: game.claw.y,
          failed: false,
          alignment: clamp(1 - (game.targetDist / .66), 0, 1),
        };
        setPhase('struggling');
        showGrip(true);
        updateGripUI();
        audio?.motor(true, 1.05);
      } else {
        setPhase('emptyLift');
        setStatus('这次没夹住…再试一次吧', 'warn', true);
      }
    }
  } else if (game.phase === 'struggling') {
    const s = game.struggle;
    const p = easeInOutCubic(clamp(t / s.duration, 0, 1));
    game.claw.y = lerp(s.startY, MACHINE.clawHigh, p);
    machine.setClaw(game.claw.x, game.claw.y, game.claw.z);
    if (game.grabbedToy && !s.failed) {
      s.grip = Math.max(0, s.grip - dt * .62);
      followToy(game.grabbedToy, dt);
      const wobble = (1 - s.grip) * .22;
      if (wobble > .015) {
        game.grabbedToy.rotation.z += Math.sin(performance.now() * .014) * wobble * .12;
        game.grabbedToy.rotation.x += Math.cos(performance.now() * .011) * wobble * .06;
      }
      updateGripUI();
      if (s.grip <= 0) {
        failStruggle('抓力耗尽，娃娃滑回去了…');
      }
    }
    if (p >= 1) {
      const s2 = game.struggle;
      if (game.grabbedToy && !s2.failed) {
        const luckFail = .07 + (1 - s2.alignment) * .13 + (s2.grip < .3 ? .12 : 0);
        if (Math.random() < luckFail) {
          failStruggle('最后一秒滑走了…再试一次！');
        } else {
          showGrip(false);
          setMashMode(false);
          setPhase('traversing');
          setStatus('抓稳了！送往取物口…', 'good', true);
          game.startX = game.claw.x;
          game.startZ = game.claw.z;
          audio?.motor(true, 1.0);
        }
      }
      if (!game.grabbedToy) {
        setPhase('recovering');
        game.recoverAt = .9;
        machine.setOpen(1);
        audio?.motor(false);
        if (!s2.failed) setStatus('下次再稳一点', 'warn', true);
      }
    }
  } else if (game.phase === 'emptyLift') {
    const p = easeInOutCubic(clamp(t / .8, 0, 1));
    game.claw.y = lerp(game.dropToY, MACHINE.clawHigh, p);
    machine.setClaw(game.claw.x, game.claw.y, game.claw.z);
    if (p >= 1) {
      setPhase('recovering');
      game.recoverAt = .7;
      audio?.motor(false);
    }
  } else if (game.phase === 'traversing') {
    const p = easeInOutCubic(clamp(t / 1.15, 0, 1));
    game.claw.x = lerp(game.startX, MACHINE.chute.x, p);
    game.claw.z = lerp(game.startZ, MACHINE.chute.z, p);
    game.claw.y = MACHINE.clawHigh;
    machine.setClaw(game.claw.x, game.claw.y, game.claw.z);
    if (game.grabbedToy) followToy(game.grabbedToy, dt);
    if (p >= 1) {
      setPhase('delivering');
      setStatus('松爪，收下这只小可爱！', 'good', true);
      game.deliverFromY = game.claw.y;
      audio?.motor(false);
      audio?.deliver();
    }
  } else if (game.phase === 'delivering') {
    const p = easeInOutCubic(clamp(t / .5, 0, 1));
    game.claw.y = lerp(game.deliverFromY, 3.12, p);
    machine.setClaw(game.claw.x, game.claw.y, game.claw.z);
    if (game.grabbedToy) followToy(game.grabbedToy, dt);
    if (p >= 1) {
      machine.setOpen(1);
      machine.flashPrize();
      audio?.grab();
      game.phaseTime = 0;
      game.phase = 'prizeFall';
      if (game.grabbedToy) {
        const toy = game.grabbedToy;
        toy.userData.grabbed = false;
        game.grabbedToy = null;
        game.prizeFall = { toy, vy: .35, t: 0 };
      }
    }
  } else if (game.phase === 'prizeFall') {
    if (game.prizeFall) {
      const f = game.prizeFall;
      f.vy -= 6.2 * dt;
      f.toy.position.y += f.vy * dt;
      f.toy.rotation.z += dt * .8;
      f.toy.rotation.x += dt * .35;
      if (f.toy.position.y < MACHINE.floorY + .05) {
        f.toy.visible = false;
        f.toy.userData.captured = true;
        f.toy.userData.grabbed = false;
        if (f.toy.userData.shadow) f.toy.userData.shadow.visible = false;
        game.winPending = game.winPending || { id: f.toy.userData.plushId };
        game.prizeFall = null;
        game.phaseTime = .1;
      }
    }
    if (game.winPending && game.phaseTime > .35) {
      const pending = game.winPending;
      game.winPending = null;
      triggerWin(pending.id);
    }
  } else if (game.phase === 'recovering') {
    if (t > game.recoverAt) {
      setPhase('ready');
      setStatus('再试一次吧，这次对准正上方', 'default', true);
      game.activeToy = null;
    }
  } else if (game.phase === 'returning') {
    const p = easeInOutCubic(clamp(t / 1.1, 0, 1));
    game.claw.x = lerp(game.returnFromX, MACHINE.home.x, p);
    game.claw.z = lerp(game.returnFromZ, MACHINE.home.z, p);
    game.claw.y = MACHINE.clawHigh;
    machine.setClaw(game.claw.x, game.claw.y, game.claw.z);
    if (p >= 1) {
      setPhase('ready');
      const restock = allToysCaptured();
      if (restock) setTimeout(restockMachine, 450);
      setStatus(restock ? '娃娃都被抓完啦，正在补货…' : (game.coins > 0 ? '拖动摇杆，继续抓一只吧' : '游戏币用完啦，补充一下再来'), restock || game.coins > 0 ? 'good' : 'warn', true);
      if (!restock && game.coins <= 0) setTimeout(() => { if (!game.modalOpen) openModal(emptyModal); }, 450);
    }
  } else if (game.phase === 'ready') {
    updateReadyMovement(dt);
  }

}

function followToy(toy, dt) {
  const scale = toy.userData.layout.scale;
  const targetY = game.claw.y - toy.userData.height * scale - .1;
  const sway = Math.sin(performance.now() * .0025) * .01;
  toy.position.x = damp(toy.position.x, game.claw.x + sway, 30, dt);
  toy.position.y = damp(toy.position.y, targetY, 32, dt);
  toy.position.z = damp(toy.position.z, game.claw.z, 30, dt);
  toy.rotation.y = damp(toy.rotation.y, toy.userData.home.rot + .14, 7, dt);
  toy.rotation.z = damp(toy.rotation.z, Math.sin(performance.now() * .002) * .08, 8, dt);
  toy.rotation.x = damp(toy.rotation.x, 0, 8, dt);
}

function startFall(toy, spin = 1) {
  toy.userData.falling = true;
  toy.userData.fallVy = 0;
  toy.userData.fallSpin = spin;
  game.fallingToys.push(toy);
}

function updateFalling(dt) {
  for (let i = game.fallingToys.length - 1; i >= 0; i--) {
    const toy = game.fallingToys[i];
    toy.userData.fallVy -= 6.4 * dt;
    toy.position.y += toy.userData.fallVy * dt;
    toy.rotation.z += toy.userData.fallSpin * dt * .55;
    toy.rotation.x += toy.userData.fallSpin * dt * .2;
    if (toy.position.y <= (toy.userData.groundY ?? MACHINE.floorY)) {
      toy.position.y = toy.userData.groundY ?? MACHINE.floorY;
      toy.rotation.z = 0;
      toy.rotation.x = 0;
      toy.userData.falling = false;
      toy.userData.home = { x: toy.position.x, z: toy.position.z, rot: toy.rotation.y };
      game.fallingToys.splice(i, 1);
    }
  }
}

function updateReadyMovement(dt) {
  if (!game.started || game.modalOpen) return;
  let ix = game.input.x;
  let iy = game.input.y;
  if (game.keys.has('ArrowLeft') || game.keys.has('KeyA')) ix -= 1;
  if (game.keys.has('ArrowRight') || game.keys.has('KeyD')) ix += 1;
  if (game.keys.has('ArrowUp') || game.keys.has('KeyW')) iy += 1;
  if (game.keys.has('ArrowDown') || game.keys.has('KeyS')) iy -= 1;
  const mag = Math.hypot(ix, iy);
  if (mag > 1) { ix /= mag; iy /= mag; }
  game.smoothedInput.x = damp(game.smoothedInput.x, ix, 8, dt);
  game.smoothedInput.y = damp(game.smoothedInput.y, iy, 8, dt);
  machine.setJoystick(game.smoothedInput.x, game.smoothedInput.y);

  const moving = Math.abs(ix) + Math.abs(iy) > .03;
  if (moving) {
    if (!game.firstMove) {
      game.firstMove = true;
      $('#aimNote')?.classList.remove('is-visible');
    }
    const speed = 2.15;
    game.claw.x = clamp(game.claw.x + ix * speed * dt, -2.48, 2.48);
    game.claw.z = clamp(game.claw.z - iy * 1.55 * dt, -.86, .86);
    machine.setClaw(game.claw.x, game.claw.y, game.claw.z);
    audio?.motor(true, .85);
  } else {
    audio?.motor(false);
  }

  // nearest toy / reticle / live coaching
  let nearest = null, dist = Infinity;
  for (const toy of toys) {
    if (toy.userData.captured || toy.userData.falling || toy.userData.grabbed) continue;
    const d = Math.hypot(toy.position.x - game.claw.x, toy.position.z - game.claw.z);
    if (d < dist) { nearest = toy; dist = d; }
  }
  const near = !!(nearest && dist < .5);
  machine.setReticle(game.claw.x, game.claw.z, near);
  if (moving) {
    if (near) {
      setStatus(`对准「${nearest.userData.name}」啦！按下抓取`, 'good');
    } else if (Math.abs(game.claw.x - MACHINE.chute.x) < .45 && Math.abs(game.claw.z - MACHINE.chute.z) < .4) {
      setStatus('这里是取物口，娃娃会从这里出来', 'default');
    } else {
      setStatus('再靠近一点点…', 'default');
    }
  }
}

function triggerWin(id) {
  const meta = PLUSH_CATALOG[id];
  if (!meta) return;
  toys.forEach((toy) => {
    if (toy.userData.plushId === id && toy.userData.shadow) toy.userData.shadow.visible = false;
  });
  addToCollection(id);
  setPhase('win');
  machine.setOpen(1);
  machine.flashPrize();
  audio?.motor(false);
  audio?.win();
  spawnConfetti();
  haptic([26, 45, 26, 45, 55]);
  winName.textContent = meta.name;
  winSeries.textContent = `${meta.series} · ${game.collection[id] > 1 ? `第 ${game.collection[id]} 只` : '新朋友'}`;
  const thumb = thumbCache.get(id);
  winAvatar.innerHTML = thumb ? `<img src="${thumb}" alt="${meta.name}" />` : `<span>${meta.emoji}</span>`;
  winAvatar.style.background = thumb ? '#fff8e8' : `radial-gradient(circle at 35% 28%, #fffcf0, ${meta.tint} 55%, ${meta.accent})`;
  openModal(winModal);
  setStatus('抓到啦！已经放进娃娃袋', 'good', true);
  toast(`✦ 抓到 ${meta.name} 啦！`);
  notifyParent('win', { id, name: meta.name, series: meta.series, total: collectionTotalCount() });
}

function allToysCaptured() {
  return toys.length > 0 && toys.every((toy) => toy.userData.captured);
}

function restockMachine() {
  for (const toy of toys) {
    const home = toy.userData.home;
    toy.userData.captured = false;
    toy.userData.grabbed = false;
    toy.userData.falling = false;
    toy.visible = true;
    toy.position.set(home.x, toy.userData.groundY ?? MACHINE.floorY, home.z);
    toy.rotation.set(0, home.rot, 0);
    if (toy.userData.shadow) toy.userData.shadow.visible = true;
  }
  toast('✦ 娃娃机补货完成，新朋友上架啦');
  setStatus('补货完成！新的娃娃已经就位', 'good', true);
}

function returnClawHome() {
  game.returnFromX = game.claw.x;
  game.returnFromZ = game.claw.z;
  setPhase('returning');
  setStatus('爪子回家中…', 'default', true);
  audio?.motor(true, .8);
}

function finishWinModal() {
  closeModal(winModal);
  returnClawHome();
  if (game.coins <= 0) setTimeout(() => { if (!game.modalOpen) openModal(emptyModal); }, 1300);
}

/* ------------------------------------------------------------------ *
 *  Interaction wiring
 * ------------------------------------------------------------------ */
function bindUI() {
  $('#startBtn').addEventListener('click', startGame);
  grabBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio?.init();
    if (game.phase === 'struggling') {
      mash();
      return;
    }
    grabBtn.classList.add('is-grabbing');
    setTimeout(() => grabBtn.classList.remove('is-grabbing'), 300);
    beginDrop();
  });
  $('#collectionBtn').addEventListener('click', () => { audio?.click(); openCollection(); });
  $('#helpBtn').addEventListener('click', () => { audio?.click(); openModal(helpModal); });
  $('#helpClose').addEventListener('click', () => closeModal(helpModal));
  $('#helpDone').addEventListener('click', () => closeModal(helpModal));
  helpModal.querySelector('.modal-backdrop').addEventListener('click', () => closeModal(helpModal));
  $('#collectionClose').addEventListener('click', () => { audio?.click(); closeModal(collectionModal); });
  $('#collectionContinue').addEventListener('click', () => { audio?.click(); closeModal(collectionModal); });
  collectionModal.querySelector('.modal-backdrop').addEventListener('click', () => closeModal(collectionModal));
  $('#winContinue').addEventListener('click', () => {
    audio?.click();
    finishWinModal();
  });
  $('#winCollection').addEventListener('click', () => {
    audio?.click();
    closeModal(winModal);
    returnClawHome();
    openCollection();
  });
  $('#refillBtn').addEventListener('click', () => {
    audio?.click();
    game.coins = 5;
    updateCoinUI();
    closeModal(emptyModal);
    setStatus('补满 5 枚游戏币，继续抓吧！', 'good', true);
    toast('✦ 游戏币已补充');
    if (game.phase === 'ready' || game.phase === 'win') { /* ready to play */ }
  });
  $('#emptyClose').addEventListener('click', () => {
    audio?.click();
    closeModal(emptyModal);
    openCollection();
  });
  emptyModal.querySelector('.modal-backdrop').addEventListener('click', () => closeModal(emptyModal));
  $('#soundBtn').addEventListener('click', toggleSound);
  $('#orientationContinue')?.addEventListener('click', () => $('#orientationOverlay')?.classList.remove('is-open'));

  // Joystick pointer control
  let joyPointer = null;
  const moveJoy = (e) => {
    if (joyPointer !== e.pointerId) return;
    const r = joystickEl.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const max = r.width * .255;
    const d = Math.hypot(dx, dy);
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    const nx = dx / max;
    const ny = -dy / max;
    const dead = .1;
    game.input.x = Math.abs(nx) < dead ? 0 : (nx - Math.sign(nx) * dead) / (1 - dead);
    game.input.y = Math.abs(ny) < dead ? 0 : (ny - Math.sign(ny) * dead) / (1 - dead);
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const endJoy = (e) => {
    if (joyPointer !== e.pointerId) return;
    joyPointer = null;
    game.input.x = 0; game.input.y = 0;
    joyKnob.style.transform = 'translate(0px, 0px)';
    try { joystickEl.releasePointerCapture(e.pointerId); } catch (err) {}
  };
  joystickEl.addEventListener('pointerdown', (e) => {
    if (game.phase !== 'ready' || game.modalOpen) return;
    e.preventDefault();
    audio?.init();
    joyPointer = e.pointerId;
    joystickEl.setPointerCapture(e.pointerId);
    moveJoy(e);
  });
  joystickEl.addEventListener('pointermove', moveJoy);
  joystickEl.addEventListener('pointerup', endJoy);
  joystickEl.addEventListener('pointercancel', endJoy);

  // Keyboard
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (winModal.classList.contains('is-open')) { finishWinModal(); return; }
      closeAllModals();
      return;
    }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(e.code)) {
      e.preventDefault();
      if (e.code === 'Space' || e.code === 'Enter') {
        audio?.init();
        if (!e.repeat) {
          if (game.phase === 'struggling') mash();
          else beginDrop();
        }
      } else {
        game.keys.add(e.code);
      }
    }
  });
  window.addEventListener('keyup', (e) => game.keys.delete(e.code));
  window.addEventListener('blur', () => game.keys.clear());
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      audio?.motor(false);
      game.keys.clear();
      game.input.x = 0; game.input.y = 0;
    }
  });
  window.addEventListener('pointermove', (e) => {
    pointerParallax.x = (e.clientX / window.innerWidth - .5) * 2;
    pointerParallax.y = (e.clientY / window.innerHeight - .5) * 2;
  });
  window.addEventListener('pointerleave', () => { pointerParallax.set(0, 0); });

  // phone pairing QR uses the LAN address injected by serve.mjs
  const phoneQr = $('#phoneQr');
  const phoneUrl = $('#phoneUrl');
  const publicGameUrl = location.origin + location.pathname.replace(/index\.html$/, '');
  const lanUrl = window.__CLAW_LAN_URL__
    || ((location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') ? publicGameUrl : '');
  if (lanUrl) {
    if (phoneUrl) phoneUrl.textContent = lanUrl;
    if (phoneQr && window.qrcode) {
      try {
        const qr = window.qrcode(0, 'M');
        qr.addData(lanUrl);
        qr.make();
        phoneQr.innerHTML = qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
      } catch (err) { phoneQr.textContent = '扫码地址见终端'; }
    }
  } else {
    if (phoneUrl) phoneUrl.textContent = '运行 npm start 时，终端会打印手机地址';
    if (phoneQr) phoneQr.textContent = '';
  }

  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches || navigator.maxTouchPoints > 0;
  if (gripHint) gripHint.innerHTML = coarse
    ? '快速连点「抓」！抓力掉光会滑落'
    : '疯狂按 <kbd>空格</kbd> 或连点「抓」！';

  // a gentle, simulated live audience
  setInterval(() => {
    const el = $('#liveCount');
    if (!el) return;
    const n = 1260 + Math.floor(Math.random() * 80);
    el.textContent = `${n.toLocaleString('en-US')} 人正在抓`;
  }, 7000);
}

function startGame() {
  if (game.started) return;
  game.started = true;
  game.startedAt = performance.now();
  notifyParent('started', { coins: game.coins });
  audio?.init();
  audio?.click();
  introScreen.classList.remove('is-open');
  introScreen.classList.add('is-closing');
  introScreen.setAttribute('aria-hidden', 'true');
  introScreen.style.pointerEvents = 'none';
  setTimeout(() => { introScreen.style.display = 'none'; }, 650);
  game.cameraProgress = 0;
  setPhase('ready');
  updateCoinUI();
  setStatus('拖动摇杆，瞄准喜欢的娃娃', 'default', true);
  setTimeout(() => $('#aimNote')?.classList.add('is-visible'), 900);
  setTimeout(() => $('#aimNote')?.classList.remove('is-visible'), 9000);
  setTimeout(() => hideStatus(), 12000);
  setTimeout(() => {
    if (!game.modalOpen) setStatus('小秘诀：从正上方对准娃娃的中心', 'default', true);
  }, 11000);
}

function openCollection() {
  renderCollection();
  openModal(collectionModal);
}
function toggleSound() {
  audio?.init();
  const next = !(audio?.muted || false);
  if (audio) audio.setMuted(next);
  document.body.classList.toggle('is-muted', next);
  safeSet(SETTINGS_KEY, next ? '1' : '0');
  const btn = $('#soundBtn');
  btn.setAttribute('aria-pressed', String(!next));
  btn.setAttribute('aria-label', next ? '打开声音' : '关闭声音');
  if (!next) { audio?.click(); toast('声音已打开'); } else { toast('声音已关闭'); }
}

function safeGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function safeSet(key, val) { try { localStorage.setItem(key, val); } catch (e) {} }

/* ------------------------------------------------------------------ *
 *  Confetti & win card bits
 * ------------------------------------------------------------------ */
function spawnConfetti() {
  const colors = ['#ff8d80', '#ffd45e', '#8edfd1', '#ffb6c9', '#9dd4f2', '#fff3cf'];
  const make = (layer, count, baseTop) => {
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'confetti-piece';
      p.style.left = `${rand(2, 98)}%`;
      p.style.top = baseTop ? `${rand(2, 55)}%` : '-18px';
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--dur', `${rand(1.5, 2.5)}s`);
      p.style.setProperty('--delay', `${rand(0, .45)}s`);
      p.style.setProperty('--drift', `${rand(-90, 90)}px`);
      p.style.setProperty('--rot', `${rand(240, 980)}deg`);
      p.style.borderRadius = i % 3 === 0 ? '50%' : '2px';
      layer.appendChild(p);
      setTimeout(() => p.remove(), 3400);
    }
  };
  make(confettiLayer, 34, false);
  if (winConfetti) make(winConfetti, 14, false);
}

/* ------------------------------------------------------------------ *
 *  Animation
 * ------------------------------------------------------------------ */
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), .05);
  const t = clock.elapsedTime;
  frame++;

  // camera easing toward the machine after the intro
  if (game.started) {
    game.cameraProgress = damp(game.cameraProgress, 1, 1.4, dt);
  } else {
    game.cameraProgress = damp(game.cameraProgress, 0, 1.2, dt);
  }
  const cp = game.cameraProgress;
  const introOffset = (1 - cp) * 2.8;
  const introLift = (1 - cp) * .55;
  const bob = Math.sin(t * .22) * .035;
  const parallaxX = pointerParallax.x * .16;
  const parallaxY = pointerParallax.y * .06;
  const shakeX = game.shake ? (Math.random() - .5) * game.shake : 0;
  const shakeY = game.shake ? (Math.random() - .5) * game.shake : 0;
  game.shake = Math.max(0, game.shake - dt * .12);
  const desired = new THREE.Vector3(
    cameraBase.x + parallaxX + shakeX,
    cameraBase.y + introLift + parallaxY + bob + shakeY,
    cameraBase.z + introOffset
  );
  camera.position.lerp(desired, 1 - Math.exp(-3.4 * dt));
  const look = cameraLook.clone();
  look.y += Math.sin(t * .17) * .02;
  look.x += pointerParallax.x * .04;
  camera.lookAt(look);
  camera.updateProjectionMatrix();

  machine.update(t, dt);
  env.update(t, dt);
  updateFalling(dt);
  if (game.started) updatePhase(dt);
  updateIdleToys(t, dt);
  updateToyShadows();

  // bob the hovering claw a hair
  if (game.phase === 'ready') {
    // claw stays at high, breathe a little
  }

  // make sure reticle stays over the claw in ready
  if (game.phase === 'ready') {
    // movement update already handles it
  }
  renderer.render(scene, camera);
}

function updateToyShadows() {
  for (const toy of toys) {
    const sh = toy.userData.shadow;
    if (!sh) continue;
    if (toy.userData.captured || !toy.visible) { sh.visible = false; continue; }
    sh.visible = true;
    sh.position.x = toy.position.x;
    sh.position.z = toy.position.z;
    const lift = Math.max(0, toy.position.y - (toy.userData.groundY ?? MACHINE.floorY));
    sh.material.opacity = .28 * clamp(1 - lift * .8, .08, 1);
    const scale = 1 + lift * .55;
    sh.scale.x = toy.userData.width * toy.userData.layout.scale * 1.55 * scale;
    sh.scale.y = toy.userData.depth * toy.userData.layout.scale * 1.3 * scale;
  }
}

function haptic(pattern) {
  try { navigator.vibrate?.(pattern); } catch (e) {}
}

function updateIdleToys(t, dt) {
  for (const toy of toys) {
    if (toy.userData.captured || toy.userData.grabbed || toy.userData.falling) continue;
    const seed = toy.userData.seed;
    const gy = toy.userData.groundY ?? MACHINE.floorY;
    if (toy.position.y > gy + .002) {
      toy.position.y = Math.max(gy, toy.position.y - dt * .06);
    }
    toy.position.y = gy + Math.sin(t * .9 + seed) * .0035;
    if (!game.grabbedToy || game.grabbedToy !== toy) {
      toy.rotation.y = toy.userData.home.rot + Math.sin(t * .6 + seed) * .012;
    }
  }
}

/* ------------------------------------------------------------------ *
 *  Debug / QA hooks
 * ------------------------------------------------------------------ */
function setupDebug() {
  window.__claw = {
    game, machine, toys, scene, camera, renderer,
    setCoins(n) { game.coins = n; updateCoinUI(); },
    forceWin(id) { triggerWin(id || 'nailong'); },
    forceReady() {
      closeAllModals();
      game.phase = 'ready';
      game.claw.x = MACHINE.home.x;
      game.claw.z = MACHINE.home.z;
      game.claw.y = MACHINE.clawHigh;
      machine.setClaw(game.claw.x, game.claw.y, game.claw.z);
    },
    drop() { beginDrop(); },
    start() { startGame(); },
    openCollection,
    openWin(id) { triggerWin(id || 'kitty'); },
  };
}

/* ------------------------------------------------------------------ */
boot();
