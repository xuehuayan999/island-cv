import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  Tiny procedural texture / material toolkit for the seaside claw.
 *  Everything is generated in canvas so the game has no binary assets.
 * ------------------------------------------------------------------ */

export const IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const easeInOutCubic = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutBack = (t) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function canvasTexture(canvas, {
  repeat = [1, 1],
  srgb = true,
  wrap = THREE.RepeatWrapping,
  anisotropy = 2,
  mipmaps = false,
} = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = wrap;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = mipmaps;
  tex.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function starPath(ctx, cx, cy, outer, inner, points = 5, rotation = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = rotation + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function makeFabricBump() {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - .5) * 30;
    d[i] = clamp(128 + n, 0, 255);
    d[i + 1] = clamp(128 + n, 0, 255);
    d[i + 2] = clamp(128 + n, 0, 255);
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = .15;
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    ctx.strokeStyle = Math.random() > .5 ? '#b9b9b9' : '#555';
    ctx.lineWidth = Math.random() * 1.1 + .3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - .5) * 3, y + Math.random() * 4);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return canvasTexture(c, { srgb: false, repeat: [4, 4], wrap: THREE.RepeatWrapping });
}

export const FABRIC_BUMP = makeFabricBump();

export const WHITE_TEX = (() => {
  const c = makeCanvas(2, 2);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 2, 2);
  return canvasTexture(c, { srgb: true, repeat: [1, 1] });
})();

export const FLAT_BUMP = (() => {
  const c = makeCanvas(2, 2);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 2, 2);
  return canvasTexture(c, { srgb: false, repeat: [1, 1] });
})();

export const PLUSH_FABRIC_MAP = (() => {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fbf8f2';
  ctx.fillRect(0, 0, size, size);
  // woven threads
  for (let i = 0; i < size; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,.24)' : 'rgba(180,170,155,.045)';
    ctx.fillRect(0, i, size, 1);
    ctx.fillRect(i, 0, 1, size);
  }
  // tiny fiber flecks
  for (let i = 0; i < 1100; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    ctx.fillStyle = Math.random() > .55 ? 'rgba(255,255,255,.16)' : 'rgba(177,165,150,.055)';
    ctx.fillRect(x, y, Math.random() * 2 + .5, Math.random() * 1.5 + .4);
  }
  return canvasTexture(c, { repeat: [5, 5], anisotropy: 4, mipmaps: true });
})();

const matCache = new Map();

export const FABRIC_NORMAL = (() => {
  const size = 192;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const weave = Math.sin(x * .58) * .22 + Math.cos(y * .58) * .22;
      const fiber = (Math.random() - .5) * .7;
      heights[y * size + x] = weave + fiber;
    }
  }
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const strength = 1.45;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const xl = heights[y * size + ((x - 1 + size) % size)];
      const xr = heights[y * size + ((x + 1) % size)];
      const yu = heights[((y - 1 + size) % size) * size + x];
      const yd = heights[((y + 1) % size) * size + x];
      let nx = -(xr - xl) * strength;
      let ny = -(yd - yu) * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      d[i] = (nx / len * .5 + .5) * 255;
      d[i + 1] = (ny / len * .5 + .5) * 255;
      d[i + 2] = (nz / len * .5 + .5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvasTexture(c, { srgb: false, repeat: [6, 6], mipmaps: true, anisotropy: 4 });
})();

export function plushMaterial(color, opts = {}) {
  const key = `${color}-${JSON.stringify(opts)}`;
  if (matCache.has(key)) return matCache.get(key);
  const base = new THREE.Color(color);
  const sheen = base.clone().lerp(new THREE.Color(0xffffff), .62);
  const mat = new THREE.MeshLambertMaterial({
    color: base,
    map: PLUSH_FABRIC_MAP,
    normalMap: FABRIC_NORMAL,
    normalScale: new THREE.Vector2(opts.normalScale ?? .62, opts.normalScale ?? .62),
    bumpMap: FABRIC_BUMP,
    bumpScale: opts.bumpScale ?? .018,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
  matCache.set(key, mat);
  return mat;
}

export function plasticMaterial(color, opts = {}) {
  const key = `plastic-${color}-${JSON.stringify(opts)}`;
  if (matCache.has(key)) return matCache.get(key);
  const mat = new THREE.MeshPhongMaterial({
    color,
    specular: opts.specular ?? 0x7c7c72,
    shininess: opts.shininess ?? 48,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
  matCache.set(key, mat);
  return mat;
}

export function chromeMaterial(color = 0xcfd8dc, opts = {}) {
  return new THREE.MeshPhongMaterial({
    color,
    specular: 0xffffff,
    shininess: opts.shininess ?? 180,
  });
}

/* Shared geometry (unit-sized, scale/position on meshes) */
export const GEO = {
  sphere: new THREE.SphereGeometry(1, 36, 26),
  sphereLo: new THREE.SphereGeometry(1, 20, 14),
  sphereHi: new THREE.SphereGeometry(1, 48, 32),
  circle: new THREE.CircleGeometry(1, 48),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 24),
  cylinderLo: new THREE.CylinderGeometry(1, 1, 1, 10),
  cone: new THREE.ConeGeometry(1, 1, 24),
  box: new THREE.BoxGeometry(1, 1, 1),
  capsule: new THREE.CapsuleGeometry(.5, 1, 8, 20),
  torus: new THREE.TorusGeometry(1, .16, 12, 44),
};

export function mesh(geo, mat, parent, {
  p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0], cast = true, receive = true, name,
} = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p);
  m.scale.set(...s);
  m.rotation.set(...r);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (name) m.name = name;
  if (parent) parent.add(m);
  return m;
}

export function ellipsoid(parent, mat, p, s, r = [0, 0, 0], opts = {}) {
  return mesh(opts.geo || GEO.sphere, mat, parent, { p, s, r, ...opts });
}

export function roundedBox(w, h, d, radius = .1) {
  radius = Math.min(radius, w / 2, h / 2, d / 2);
  const geo = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  // A tiny bevel illusion: a box with normal-mapped edges looks flat, so use
  // segments and a shader-free vertex pull toward a rounded hull.
  const pos = geo.attributes.position;
  const half = new THREE.Vector3(w / 2, h / 2, d / 2);
  const inner = new THREE.Vector3(
    Math.max(0, w / 2 - radius),
    Math.max(0, h / 2 - radius),
    Math.max(0, d / 2 - radius)
  );
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    c.set(
      clamp(v.x, -inner.x, inner.x),
      clamp(v.y, -inner.y, inner.y),
      clamp(v.z, -inner.z, inner.z)
    );
    const dir = v.clone().sub(c);
    if (dir.lengthSq() > 1e-6) {
      dir.normalize().multiplyScalar(radius);
      v.copy(c).add(dir);
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function roundedRectMesh(w, h, radius, depth, mat, parent, opts = {}) {
  return mesh(roundedBox(w, h, depth, radius), mat, parent, opts);
}

/* ---------------- plushie facial helpers ---------------- */
export function addEye(parent, {
  x = 0, y = 0, z = 1, scale = 1, color = 0x342c2d, iris = null, pupil = true, glints = true, flatten = .45,
} = {}) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const dark = plasticMaterial(color, { roughness: .15, clearcoat: 1, envMapIntensity: 1.4 });
  ellipsoid(g, dark, [0, 0, 0], [scale * .85, scale * 1.18, scale * flatten]);
  if (iris) {
    const irisMat = plasticMaterial(iris, { roughness: .2, clearcoat: 1 });
    ellipsoid(g, irisMat, [0, -.01, scale * flatten * .75], [scale * .62, scale * .82, scale * .18]);
    if (pupil) {
      const pMat = plasticMaterial(0x1e1a1a, { roughness: .1, clearcoat: 1 });
      ellipsoid(g, pMat, [0, -.02, scale * flatten * .9], [scale * .34, scale * .55, scale * .12]);
    }
  }
  if (glints) {
    const glint = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    ellipsoid(g, glint, [-scale * .24, scale * .38, scale * flatten * 1.02], [scale * .2, scale * .25, scale * .08], [0, 0, 0], { cast: false, receive: false });
    ellipsoid(g, glint, [scale * .22, -.2 * scale, scale * flatten * 1.02], [scale * .09, scale * .12, scale * .06], [0, 0, 0], { cast: false, receive: false });
  }
  parent.add(g);
  return g;
}

export function addBlush(parent, { x = 0, y = 0, z = 1, sx = .1, sy = .05, color = 0xff9c99, opacity = .56 } = {}) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const m = mesh(GEO.circle, mat, parent, { p: [x, y, z], s: [sx, sy, 1], cast: false, receive: false });
  m.renderOrder = 2;
  return m;
}

export function addSmile(parent, { x = 0, y = 0, z = 1, w = .12, h = .07, color = 0x6b3b38, thick = .012, flipped = false } = {}) {
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-w, h * (flipped ? .45 : .2), 0),
    new THREE.Vector3(0, h * (flipped ? -1 : -1.3), 0),
    new THREE.Vector3(w, h * (flipped ? .45 : .2), 0)
  );
  const geo = new THREE.TubeGeometry(curve, 12, thick, 5, false);
  const mat = plasticMaterial(color, { roughness: .5 });
  return mesh(geo, mat, parent, { p: [x, y, z], cast: false, receive: false });
}

export function addMouth(parent, { x = 0, y = 0, z = 1, w = .1, h = .08, color = 0x6c3537 } = {}) {
  const mat = plasticMaterial(color, { roughness: .55 });
  const g = new THREE.Group();
  g.position.set(x, y, z);
  ellipsoid(g, mat, [0, 0, 0], [w, h, .025]);
  const tongue = plasticMaterial(0xff8b8d, { roughness: .55 });
  ellipsoid(g, tongue, [0, -h * .42, .012], [w * .55, h * .32, .018]);
  parent.add(g);
  return g;
}

export function addBow(parent, {
  x = 0, y = 0, z = 1, scale = 1, color = 0xff746f, dotColor = 0xffd66a, rotate = 0,
} = {}) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.z = rotate;
  const mat = plushMaterial(color, { bumpScale: .004, roughness: .72 });
  ellipsoid(g, mat, [-.075 * scale, 0, 0], [.09 * scale, .065 * scale, .045 * scale], [0, 0, .35]);
  ellipsoid(g, mat, [.075 * scale, 0, 0], [.09 * scale, .065 * scale, .045 * scale], [0, 0, -.35]);
  ellipsoid(g, mat, [0, 0, .012 * scale], [.045 * scale, .045 * scale, .04 * scale]);
  const dotMat = plasticMaterial(dotColor, { roughness: .4 });
  for (const sx of [-1, 1]) {
    ellipsoid(g, dotMat, [sx * .075 * scale, .01 * scale, .038 * scale], [.018 * scale, .018 * scale, .01 * scale], [0, 0, 0], { cast: false });
  }
  parent.add(g);
  return g;
}

export function makeStarGeometry(outer = 1, inner = .45, depth = .2, bevel = .05) {
  const shape = new THREE.Shape();
  const pts = 5;
  for (let i = 0; i < pts * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = -Math.PI / 2 + i * Math.PI / pts;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: bevel, bevelThickness: bevel, curveSegments: 24,
  });
  geo.center();
  return geo;
}

export function makeHeartGeometry(size = 1, depth = .2) {
  const s = new THREE.Shape();
  s.moveTo(0, -.32 * size);
  s.bezierCurveTo(.65 * size, .1 * size, .68 * size, .7 * size, .28 * size, .72 * size);
  s.bezierCurveTo(.1 * size, .73 * size, 0, .6 * size, 0, .5 * size);
  s.bezierCurveTo(0, .6 * size, -.1 * size, .73 * size, -.28 * size, .72 * size);
  s.bezierCurveTo(-.68 * size, .7 * size, -.65 * size, .1 * size, 0, -.32 * size);
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .03, bevelThickness: .03, curveSegments: 16 });
  geo.center();
  return geo;
}

export function makeTag(parent, x, y, z, rotate = 0) {
  const mat = plasticMaterial(0xfff7e4, { roughness: .75 });
  const tag = mesh(roundedBox(.08, .12, .012, .015), mat, parent, { p: [x, y, z], r: [0, 0, rotate] });
  const dot = plasticMaterial(0xffb3ae);
  ellipsoid(tag, dot, [0, .025, .008], [.018, .018, .006], [0, 0, 0], { cast: false });
  return tag;
}

/* ---------------- larger procedural textures ---------------- */
export function makeSandTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#f8e6c2');
  grad.addColorStop(.5, '#f3d9a9');
  grad.addColorStop(1, '#f8e3bb');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 15000; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const light = Math.random() > .5;
    ctx.fillStyle = light ? `rgba(255,248,222,${rand(.1, .5)})` : `rgba(176,127,72,${rand(.04, .18)})`;
    ctx.fillRect(x, y, rand(.5, 1.8), rand(.5, 1.6));
  }
  ctx.strokeStyle = 'rgba(255,246,222,.24)';
  ctx.lineWidth = 2;
  for (let y = -40; y < size + 40; y += 46) {
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const yy = y + Math.sin(x * .035 + y) * 5;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  return canvasTexture(c, { repeat: [13, 13], mipmaps: true, anisotropy: 4 });
}

export function makeWoodTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dfb27e';
  ctx.fillRect(0, 0, size, size);
  const boards = 8;
  const bh = size / boards;
  for (let i = 0; i < boards; i++) {
    const y = i * bh;
    const tone = rand(-12, 12);
    ctx.fillStyle = `rgb(${226 + tone}, ${181 + tone}, ${129 + tone})`;
    ctx.fillRect(0, y, size, bh - 2);
    ctx.strokeStyle = 'rgba(123,81,43,.16)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 9; k++) {
      ctx.beginPath();
      const yy = y + rand(4, bh - 4);
      for (let x = 0; x <= size; x += 14) {
        const y2 = yy + Math.sin(x * .02 + k) * 1.4;
        if (x === 0) ctx.moveTo(x, y2); else ctx.lineTo(x, y2);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(110,71,39,.2)';
    ctx.fillRect(0, y + bh - 2, size, 2);
    ctx.fillStyle = 'rgba(255,242,214,.3)';
    ctx.fillRect(0, y + 1, size, 1);
    const offset = (i % 2 ? 130 : 380);
    ctx.fillStyle = 'rgba(112,74,41,.22)';
    ctx.fillRect(offset, y + 2, 2, bh - 4);
  }
  return canvasTexture(c, { repeat: [3, 3], mipmaps: true, anisotropy: 4 });
}

export function makeTileTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2f7ef';
  ctx.fillRect(0, 0, size, size);
  const n = 6;
  const cell = size / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const tint = Math.random() * 8;
      ctx.fillStyle = `rgb(${240 - tint}, ${247 - tint * .4}, ${241 - tint * .7})`;
      ctx.fillRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4);
      const g = ctx.createLinearGradient(x * cell, y * cell, x * cell, y * cell + cell);
      g.addColorStop(0, 'rgba(255,255,255,.55)');
      g.addColorStop(.55, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(131,184,176,.1)');
      ctx.fillStyle = g;
      ctx.fillRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4);
    }
  }
  return canvasTexture(c, { repeat: [2.1, 1.4], mipmaps: true, anisotropy: 4 });
}

export function makePosterTexture(fontReady = false) {
  const w = 512, h = 700;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff6dd';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffd984';
  ctx.beginPath();
  ctx.arc(w * .72, 190, 104, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#f7c15c';
  ctx.lineWidth = 6;
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU;
    ctx.beginPath();
    ctx.moveTo(w * .72 + Math.cos(a) * 120, 190 + Math.sin(a) * 120);
    ctx.lineTo(w * .72 + Math.cos(a) * 145, 190 + Math.sin(a) * 145);
    ctx.stroke();
  }
  ctx.fillStyle = '#85d8d2';
  ctx.beginPath();
  ctx.moveTo(0, 470);
  ctx.bezierCurveTo(120, 420, 180, 510, 300, 456);
  ctx.bezierCurveTo(390, 415, 460, 470, 512, 438);
  ctx.lineTo(512, 700);
  ctx.lineTo(0, 700);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4caab4';
  ctx.beginPath();
  ctx.moveTo(0, 540);
  ctx.bezierCurveTo(120, 490, 220, 590, 340, 520);
  ctx.bezierCurveTo(420, 475, 480, 530, 512, 516);
  ctx.lineTo(512, 700);
  ctx.lineTo(0, 700);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff9e6';
  ctx.font = `44px ${fontReady ? '"ZCOOL KuaiLe"' : 'sans-serif'}`;
  ctx.textAlign = 'center';
  ctx.fillText('夏日限定', 256, 100);
  ctx.font = `82px ${fontReady ? '"ZCOOL KuaiLe"' : 'sans-serif'}`;
  ctx.fillStyle = '#236d79';
  ctx.fillText('抓娃娃', 256, 185);
  ctx.font = `24px ${fontReady ? '"Baloo 2"' : 'sans-serif'}`;
  ctx.fillStyle = '#e07162';
  ctx.fillText('SUMMER CATCH', 256, 230);
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(130 + i * 120, 610, 32, 0, TAU);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  ctx.font = `20px ${fontReady ? '"ZCOOL KuaiLe"' : 'sans-serif'}`;
  ctx.fillText('软乎乎 · 带回家', 256, 673);
  return canvasTexture(c, { anisotropy: 8 });
}

export function makeStickerTexture(text = '1 PLAY · 1 PRIZE', color = '#ed6d62') {
  const w = 512, h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-.035);
  ctx.fillStyle = '#fff8e8';
  roundedRect(ctx, -w * .43, -h * .32, w * .86, h * .64, 28);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = '700 42px "Baloo 2", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 0, 3);
  ctx.font = '700 26px "Baloo 2", sans-serif';
  ctx.fillStyle = '#75a7a4';
  ctx.fillText('WAVE CATCH', 0, 42);
  starPath(ctx, -w * .34, 0, 24, 10);
  ctx.fillStyle = '#ffd05c';
  ctx.fill();
  starPath(ctx, w * .34, 0, 24, 10);
  ctx.fill();
  return canvasTexture(c, { anisotropy: 8 });
}

export function makeEnvTexture(sunAzimuth = .8) {
  const w = 1024, h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, h * .55);
  sky.addColorStop(0, '#68c5ee');
  sky.addColorStop(.55, '#b9e8f5');
  sky.addColorStop(1, '#fff2d0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * .55);
  const sea = ctx.createLinearGradient(0, h * .55, 0, h);
  sea.addColorStop(0, '#2aa8c7');
  sea.addColorStop(.35, '#4dc0cf');
  sea.addColorStop(1, '#9be2d8');
  ctx.fillStyle = sea;
  ctx.fillRect(0, h * .55, w, h * .45);
  const sx = w * (sunAzimuth * .5 + .5), sy = h * .2;
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 180);
  glow.addColorStop(0, 'rgba(255,252,218,1)');
  glow.addColorStop(.18, 'rgba(255,239,165,.95)');
  glow.addColorStop(.5, 'rgba(255,221,144,.28)');
  glow.addColorStop(1, 'rgba(255,221,144,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff9d9';
  ctx.beginPath();
  ctx.arc(sx, sy, 27, 0, TAU);
  ctx.fill();
  // soft clouds
  for (let i = 0; i < 5; i++) {
    const x = rand(0, w), y = rand(40, h * .33), r = rand(25, 55);
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
    cloud.addColorStop(0, 'rgba(255,255,255,.55)');
    cloud.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cloud;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 2, r * .6, 0, 0, TAU);
    ctx.fill();
  }
  return canvasTexture(c, { anisotropy: 8, wrap: THREE.ClampToEdgeWrapping });
}

const glowTexCache = new Map();
export function makeGlowTexture(inner = 'rgba(255,250,214,1)', outer = 'rgba(255,206,91,0)') {
  const key = inner + '|' + outer;
  if (glowTexCache.has(key)) return glowTexCache.get(key);
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(.3, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = canvasTexture(c, { anisotropy: 1 });
  glowTexCache.set(key, tex);
  return tex;
}

export function makeCloudTexture() {
  const w = 256, h = 128;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  for (let i = 0; i < 16; i++) {
    const x = rand(30, w - 30), y = rand(45, h - 22), r = rand(15, 38);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  return canvasTexture(c, { anisotropy: 2, wrap: THREE.ClampToEdgeWrapping });
}

export function makeFoamTexture() {
  const w = 512, h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  for (let layer = 0; layer < 4; layer++) {
    ctx.strokeStyle = `rgba(255,255,255,${.5 - layer * .09})`;
    ctx.lineWidth = 5 - layer;
    ctx.beginPath();
    for (let x = -10; x <= w + 10; x += 6) {
      const y = h * .3 + layer * 17 + Math.sin(x * .018 + layer * 2) * 14 + Math.sin(x * .043) * 5;
      if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 360; i++) {
    const x = rand(0, w), y = rand(h * .15, h * .8);
    ctx.fillStyle = `rgba(255,255,255,${rand(.1, .65)})`;
    ctx.beginPath();
    ctx.arc(x, y, rand(.5, 2.8), 0, TAU);
    ctx.fill();
  }
  return canvasTexture(c, { anisotropy: 4, wrap: THREE.RepeatWrapping });
}

export function makeGlassReflectionTexture() {
  const w = 512, h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-.42);
  const g = ctx.createLinearGradient(-w, 0, w, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(.38, 'rgba(255,255,255,.16)');
  g.addColorStop(.46, 'rgba(255,255,255,.46)');
  g.addColorStop(.5, 'rgba(255,255,255,.06)');
  g.addColorStop(.62, 'rgba(255,255,255,.22)');
  g.addColorStop(.7, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-w, -h, w * 2, h * 2);
  ctx.restore();
  return canvasTexture(c, { anisotropy: 4, wrap: THREE.ClampToEdgeWrapping });
}

export function makeSparkleTexture() {
  const s = 64;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,240,1)');
  g.addColorStop(.2, 'rgba(255,245,190,.85)');
  g.addColorStop(.5, 'rgba(255,221,130,.2)');
  g.addColorStop(1, 'rgba(255,221,130,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return canvasTexture(c, { anisotropy: 1 });
}

export function textTexture(lines, {
  w = 1024, h = 256, bg = null, color = '#236d79', font = 'ZCOOL KuaiLe', size = 110,
  sub = null, subSize = 34, subColor = '#f07867', align = 'center', padding = 40,
} = {}) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  if (bg) {
    ctx.fillStyle = bg;
    roundedRect(ctx, 4, 4, w - 8, h - 8, h * .3);
    ctx.fill();
  }
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const x = align === 'center' ? w / 2 : padding;
  ctx.fillStyle = color;
  ctx.font = `400 ${size}px "${font}", "Yuanti SC", sans-serif`;
  const arr = Array.isArray(lines) ? lines : [lines];
  arr.forEach((line, i) => {
    const yy = h * .5 + (i - (arr.length - 1) / 2) * size * 1.05 - (sub ? subSize * .35 : 0);
    ctx.fillText(line, x, yy);
  });
  if (sub) {
    ctx.fillStyle = subColor;
    ctx.font = `700 ${subSize}px "Baloo 2", "ZCOOL KuaiLe", sans-serif`;
    ctx.fillText(sub, x, h * .82);
  }
  return canvasTexture(c, { anisotropy: 8, wrap: THREE.ClampToEdgeWrapping });
}

export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry && o.geometry !== GEO.sphere) o.geometry.dispose?.();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => m.dispose?.());
    }
  });
}


export function makeSoftShadowTexture() {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(66, 65, 52, .7)');
  g.addColorStop(.35, 'rgba(77, 73, 56, .38)');
  g.addColorStop(.7, 'rgba(86, 80, 60, .12)');
  g.addColorStop(1, 'rgba(90, 84, 64, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvasTexture(c, { anisotropy: 2, wrap: THREE.ClampToEdgeWrapping });
}
