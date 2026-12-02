import * as THREE from 'three';
import {
  GEO, plushMaterial, plasticMaterial, mesh, ellipsoid, roundedBox, addEye, addBlush,
  addSmile, addMouth, addBow, makeStarGeometry, makeHeartGeometry, makeTag,
} from './utils.js';

/* ------------------------------------------------------------------ *
 *  Plushie cast — original low-poly interpretations of the requested
 *  collectible families, built entirely from Three.js primitives.
 * ------------------------------------------------------------------ */

export const PLUSH_CATALOG = {
  nailong: {
    id: 'nailong', name: '奶龙', series: '奶龙系列', emoji: '🐲', tint: '#ffe7a3',
    accent: '#ffc94c', desc: '一只软乎乎的黄色小奶龙，抱住就不想撒手。',
  },
  naiwa: {
    id: 'naiwa', name: '奶娃', series: '奶娃系列', emoji: '🧸', tint: '#d8eefb',
    accent: '#8ac6e8', desc: '抱着奶瓶的乖乖小熊，身上有阳光晒过的味道。',
  },
  xiaoyu: {
    id: 'xiaoyu', name: '小玉', series: '小玉系列', emoji: '🐰', tint: '#dff3dd',
    accent: '#9bd49a', desc: '戴着小玉坠的白兔兔，耳朵里藏着薄荷味的风。',
  },
  girl: {
    id: 'girl', name: '小酷', series: '夏日限定 · 隐藏款', emoji: '🖤', tint: '#dcecf7',
    accent: '#8ccce4', desc: '黑发、蓝发夹、黑色小裙子，有点酷又有点可爱的隐藏款。',
  },
  kitty: {
    id: 'kitty', name: '白猫 Kitty', series: '三丽鸥家族', emoji: '🐱', tint: '#ffe0df',
    accent: '#ff8f88', desc: '红色蝴蝶结白猫猫，笑起来眼睛弯弯的。',
  },
  melody: {
    id: 'melody', name: '粉兔美乐蒂', series: '三丽鸥家族', emoji: '🐰', tint: '#ffdce9',
    accent: '#ff9dbb', desc: '粉色小 hood 兔兔，软软一团像草莓棉花糖。',
  },
  cinnamoroll: {
    id: 'cinnamoroll', name: '玉桂狗', series: '三丽鸥家族', emoji: '🐶', tint: '#dcecfb',
    accent: '#8ebce9', desc: '有云朵耳朵的小白狗，闻起来像刚烤好的面包。',
  },
  sponge: {
    id: 'sponge', name: '海绵宝宝', series: '比奇堡居民', emoji: '🧽', tint: '#fff0a8',
    accent: '#f7d44c', desc: '比奇堡最乐观的黄色小海绵，随时准备抓水母。',
  },
  patrick: {
    id: 'patrick', name: '派大星', series: '比奇堡居民', emoji: '⭐', tint: '#ffd8de',
    accent: '#ff9fab', desc: '粉色海星好朋友，最大的烦恼是今天吃什么。',
  },
  squidward: {
    id: 'squidward', name: '章鱼哥', series: '比奇堡居民', emoji: '🐙', tint: '#cfefe4',
    accent: '#72c9b8', desc: '看起来不太高兴，其实毛绒绒的很好抱。',
  },
  crab: {
    id: 'crab', name: '蟹老板', series: '比奇堡居民', emoji: '🦀', tint: '#ffd8cf',
    accent: '#f38172', desc: '比奇堡的老板，今天也把蟹堡秘方抱得紧紧的。',
  },
};

const C = {
  white: 0xfffbf1,
  cream: 0xfff1cf,
  pink: 0xffb9c6,
  pinkDeep: 0xff8fa8,
  yellow: 0xffd84f,
  yellowDeep: 0xffc33c,
  mint: 0x9edfcb,
  jade: 0x75c3a7,
  blue: 0x9dd4f2,
  denim: 0x75a9c4,
  brown: 0xa9774d,
  dark: 0x3a3032,
  red: 0xe9655e,
  teal: 0x77c7b5,
  orange: 0xffa05d,
};

const G = () => new THREE.Group();

function body(parent, cx, cy, cz, sx, sy, sz, color, opts = {}) {
  return ellipsoid(parent, plushMaterial(color, opts), [cx, cy, cz], [sx, sy, sz], [opts.rx || 0, opts.ry || 0, opts.rz || 0]);
}

function limb(parent, x, y, z, sx, sy, sz, color, rot = [0, 0, 0], opts = {}) {
  return mesh(GEO.capsule, plushMaterial(color, opts), parent, {
    p: [x, y, z], s: [sx * 2, sy, sz * 2], r: rot,
  });
}

function tinyCylinder(parent, p, r, h, color, rot = [0, 0, 0], opts = {}) {
  return mesh(GEO.cylinder, plasticMaterial(color, { roughness: .45, ...opts }), parent, { p, s: [r, h, r], r });
}

function whiskers(parent, y, z, spread, color = 0x5e4d47) {
  const mat = plasticMaterial(color, { roughness: .5 });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const len = .16;
      const m = mesh(GEO.cylinder, mat, parent, {
        p: [side * (spread + .055), y + (i - 1) * .028, z],
        s: [.0028, len, .0028],
        r: [0, 0, Math.PI / 2 + side * (i - 1) * .15],
        cast: false,
      });
      m.position.x += side * .03;
    }
  }
}

function addEyelashes(parent, x, y, z, scale, color = 0x342c2d) {
  const mat = plasticMaterial(color, { roughness: .4 });
  for (let i = 0; i < 3; i++) {
    const a = -1.9 + i * .28;
    mesh(GEO.cylinder, mat, parent, {
      p: [x + Math.cos(a) * scale * .85, y + Math.sin(a) * scale * .95, z],
      s: [.004, .035, .004], r: [0, 0, a - Math.PI / 2], cast: false,
    });
  }
}

/* ---------------------------------------------------------------- */
function buildNailong() {
  const g = G();
  const yellow = plushMaterial(C.yellow, { bumpScale: .015 });
  const cream = plushMaterial(0xfff2c9);
  // legs & feet
  ellipsoid(g, yellow, [-.16, .085, .1], [.135, .085, .18]);
  ellipsoid(g, yellow, [.16, .085, .1], [.135, .085, .18]);
  ellipsoid(g, cream, [-.16, .075, .26], [.115, .07, .06]);
  ellipsoid(g, cream, [.16, .075, .26], [.115, .07, .06]);
  // pear body / head
  ellipsoid(g, yellow, [0, .57, -0.01], [.39, .47, .35]);
  ellipsoid(g, yellow, [0, .34, 0], [.31, .23, .28]);
  // tail and little dragon details
  ellipsoid(g, yellow, [0, .34, -.34], [.1, .11, .14], [.6, 0, 0]);
  for (const [y, s] of [[.55, .055], [.68, .07], [.8, .06]]) {
    mesh(GEO.cone, cream, g, { p: [0, y, -.33], s: [s, .12, s], r: [-Math.PI / 2, 0, 0], cast: false });
  }
  for (const sx of [-1, 1]) {
    ellipsoid(g, plushMaterial(0xffe58a), [sx * .31, .55, -.26], [.17, .11, .045], [.1, sx * .35, sx * .55], { cast: false });
    ellipsoid(g, cream, [sx * .35, .5, -.27], [.09, .06, .03], [0, sx * .3, sx * .55], { cast: false });
  }
  // belly + stitched edge
  ellipsoid(g, cream, [0, .48, .31], [.255, .3, .07]);
  mesh(GEO.torus, plushMaterial(0xf0d9a5), g, { p: [0, .48, .375], s: [.25, .29, .05], r: [0, 0, 0], cast: false });
  // arms
  limb(g, -.38, .53, .06, .075, .22, .075, C.yellow, [0, 0, .72]);
  limb(g, .38, .53, .06, .075, .22, .075, C.yellow, [0, 0, -.72]);
  ellipsoid(g, cream, [-.5, .41, .08], [.075, .07, .07]);
  ellipsoid(g, cream, [.5, .41, .08], [.075, .07, .07]);
  // horns + little top tuft
  mesh(GEO.cone, plushMaterial(0xfff0ba), g, { p: [-.2, 1.04, -.01], s: [.065, .16, .065], r: [0, 0, -.18] });
  mesh(GEO.cone, plushMaterial(0xfff0ba), g, { p: [.2, 1.04, -.01], s: [.065, .16, .065], r: [0, 0, .18] });
  ellipsoid(g, yellow, [0, .99, .02], [.08, .06, .06]);
  // face
  addEye(g, { x: -.145, y: .66, z: .335, scale: .068 });
  addEye(g, { x: .145, y: .66, z: .335, scale: .068 });
  addBlush(g, { x: -.22, y: .52, z: .333, sx: .062, sy: .032 });
  addBlush(g, { x: .22, y: .52, z: .333, sx: .062, sy: .032 });
  addMouth(g, { x: 0, y: .53, z: .348, w: .055, h: .045 });
  // tiny fangs
  const fangMat = plasticMaterial(0xffffff, { roughness: .4 });
  ellipsoid(g, fangMat, [-.035, .565, .365], [.012, .021, .008]);
  ellipsoid(g, fangMat, [.035, .565, .365], [.012, .021, .008]);
  makeTag(g, .28, .2, .2, -.1);
  return g;
}

function buildNaiwa() {
  const g = G();
  const fur = plushMaterial(0xfff2dc);
  const blue = plushMaterial(0xa9d7e8);
  // legs
  ellipsoid(g, fur, [-.14, .08, .1], [.12, .085, .15]);
  ellipsoid(g, fur, [.14, .08, .1], [.12, .085, .15]);
  ellipsoid(g, blue, [-.14, .16, .02], [.14, .12, .16]);
  ellipsoid(g, blue, [.14, .16, .02], [.14, .12, .16]);
  // body + head
  ellipsoid(g, fur, [0, .5, 0], [.31, .38, .28]);
  ellipsoid(g, fur, [0, .83, 0], [.34, .31, .3]);
  // overall bib
  ellipsoid(g, blue, [0, .37, .255], [.22, .21, .065]);
  roundedBox(.2, .12, .02, .02);
  const bib = mesh(roundedBox(.24, .13, .03, .02), blue, g, { p: [0, .4, .295] });
  for (const sx of [-1, 1]) {
    mesh(roundedBox(.04, .28, .02, .012), blue, g, { p: [sx * .14, .53, .27], r: [0, 0, sx * -.08] });
    ellipsoid(g, plasticMaterial(0xffcf5b), [sx * .14, .47, .29], [.022, .022, .012]);
  }
  // ears
  for (const sx of [-1, 1]) {
    ellipsoid(g, fur, [sx * .255, 1.01, -.01], [.105, .095, .06]);
    ellipsoid(g, plushMaterial(0xf6c9ad), [sx * .255, 1.01, .04], [.06, .055, .02], [0, 0, 0], { cast: false });
  }
  // arms holding bottle
  limb(g, -.29, .47, .12, .065, .19, .065, 0xfff2dc, [0, .15, .55]);
  limb(g, .29, .47, .12, .065, .19, .065, 0xfff2dc, [0, -.15, -.55]);
  // milk bottle
  const bottle = G();
  bottle.position.set(.02, .43, .36);
  bottle.rotation.z = -.12;
  mesh(GEO.cylinder, plasticMaterial(0xfffdf4, { roughness: .15 }), bottle, { p: [0, 0, 0], s: [.08, .2, .08] });
  mesh(GEO.cylinder, plasticMaterial(0xffffff, { roughness: .2 }), bottle, { p: [0, .12, 0], s: [.055, .05, .055] });
  mesh(GEO.cone, plasticMaterial(0xffb26b, { roughness: .5 }), bottle, { p: [0, .17, 0], s: [.06, .08, .06] });
  mesh(GEO.cylinder, plasticMaterial(0xf5a65c, { roughness: .35 }), bottle, { p: [0, .015, 0], s: [.082, .035, .082] });
  g.add(bottle);
  // face
  addEye(g, { x: -.13, y: .87, z: .29, scale: .066 });
  addEye(g, { x: .13, y: .87, z: .29, scale: .066 });
  addBlush(g, { x: -.21, y: .74, z: .275, sx: .062, sy: .032 });
  addBlush(g, { x: .21, y: .74, z: .275, sx: .062, sy: .032 });
  ellipsoid(g, plushMaterial(0x8c6151), [0, .79, .302], [.05, .035, .025]);
  addSmile(g, { x: 0, y: .745, z: .307, w: .055, h: .04, thick: .01 });
  makeTag(g, -.26, .25, .16, .15);
  return g;
}

function buildXiaoyu() {
  const g = G();
  const fur = plushMaterial(0xfffdf4);
  const mint = plushMaterial(0xa5dfc3);
  const jade = plasticMaterial(0x7fc9a8, { roughness: .25, clearcoat: .8 });
  ellipsoid(g, fur, [-.14, .09, .1], [.13, .09, .16]);
  ellipsoid(g, fur, [.14, .09, .1], [.13, .09, .16]);
  ellipsoid(g, fur, [0, .38, 0], [.28, .3, .25]);
  ellipsoid(g, fur, [0, .71, 0], [.37, .34, .3]);
  // little dress
  ellipsoid(g, plushMaterial(0xcdebd8), [0, .33, .01], [.28, .19, .25]);
  ellipsoid(g, plushMaterial(0xffffff), [0, .37, .22], [.18, .15, .05]);
  // ears
  for (const sx of [-1, 1]) {
    const ear = G();
    ear.position.set(sx * .17, 1.03, -.01);
    ear.rotation.z = sx * .15;
    ellipsoid(ear, fur, [0, .17, 0], [.085, .26, .06]);
    ellipsoid(ear, plushMaterial(0xcdebd8), [0, .17, .035], [.046, .19, .022], [0, 0, 0], { cast: false });
    g.add(ear);
  }
  // arms
  limb(g, -.29, .44, .09, .062, .19, .062, 0xfffdf4, [0, 0, .55]);
  limb(g, .29, .44, .09, .062, .19, .062, 0xfffdf4, [0, 0, -.55]);
  // jade bow
  addBow(g, { x: .26, y: 1.02, z: .01, scale: .72, color: 0x9bd9bd, dotColor: 0xfffaf0, rotate: .35 });
  // pendant
  const pendant = mesh(GEO.torus, jade, g, { p: [0, .29, .26], s: [.04, .04, .04], r: [Math.PI / 2, 0, 0], cast: false });
  ellipsoid(g, plasticMaterial(0x7fc9a8), [0, .34, .26], [.035, .045, .02]);
  // face
  addEye(g, { x: -.145, y: .75, z: .28, scale: .063 });
  addEye(g, { x: .145, y: .75, z: .28, scale: .063 });
  addBlush(g, { x: -.21, y: .65, z: .265, sx: .06, sy: .032 });
  addBlush(g, { x: .21, y: .65, z: .265, sx: .06, sy: .032 });
  ellipsoid(g, plasticMaterial(0xf49aaa, { roughness: .35 }), [0, .665, .293], [.036, .028, .02]);
  addSmile(g, { x: 0, y: .63, z: .287, w: .045, h: .035, thick: .009 });
  makeTag(g, -.26, .24, .18, .18);
  return g;
}

function buildKitty() {
  const g = G();
  const fur = plushMaterial(0xfffdf6);
  // body / overalls
  ellipsoid(g, fur, [0, .36, 0], [.27, .28, .22]);
  ellipsoid(g, fur, [-.22, .45, .06], [.08, .13, .08], [0, 0, .6]);
  ellipsoid(g, fur, [.22, .45, .06], [.08, .13, .08], [0, 0, -.6]);
  ellipsoid(g, plushMaterial(0x90bdd2), [0, .27, 0], [.245, .19, .22]);
  for (const sx of [-1, 1]) {
    mesh(roundedBox(.055, .28, .025, .02), plushMaterial(0x90bdd2), g, { p: [sx * .12, .44, .22] });
    ellipsoid(g, plasticMaterial(0xffd35c), [sx * .12, .33, .235], [.025, .025, .012]);
  }
  // legs
  ellipsoid(g, fur, [-.13, .09, .08], [.115, .085, .13]);
  ellipsoid(g, fur, [.13, .09, .08], [.115, .085, .13]);
  ellipsoid(g, plasticMaterial(0xffd35c, { roughness: .45 }), [-.13, .07, .19], [.07, .04, .04]);
  ellipsoid(g, plasticMaterial(0xffd35c, { roughness: .45 }), [.13, .07, .19], [.07, .04, .04]);
  // head
  ellipsoid(g, fur, [0, .72, 0], [.39, .345, .31]);
  // ears
  for (const sx of [-1, 1]) {
    const ear = mesh(GEO.cone, fur, g, { p: [sx * .24, .99, .01], s: [.11, .19, .09], r: [0, 0, sx * -.16] });
    ellipsoid(g, plushMaterial(0xffd3cf), [sx * .24, .98, .075], [.045, .085, .012], [0, 0, sx * -.16], { cast: false });
  }
  // bow
  addBow(g, { x: .26, y: .94, z: .09, scale: .95, color: 0xf45f61, dotColor: 0xfff1c8, rotate: -.18 });
  // face
  addEye(g, { x: -.15, y: .73, z: .295, scale: .062 });
  addEye(g, { x: .15, y: .73, z: .295, scale: .062 });
  ellipsoid(g, plasticMaterial(0xffc84d, { roughness: .35 }), [0, .67, .31], [.042, .028, .02]);
  addBlush(g, { x: -.22, y: .65, z: .28, sx: .055, sy: .028 });
  addBlush(g, { x: .22, y: .65, z: .28, sx: .055, sy: .028 });
  whiskers(g, .67, .29, .2);
  makeTag(g, .25, .18, .18, -.12);
  return g;
}

function buildMelody() {
  const g = G();
  const pink = plushMaterial(0xffb4c8);
  const cream = plushMaterial(0xfff7e4);
  // legs/body
  ellipsoid(g, cream, [-.14, .08, .1], [.12, .08, .14]);
  ellipsoid(g, cream, [.14, .08, .1], [.12, .08, .14]);
  ellipsoid(g, pink, [0, .36, 0], [.27, .28, .23]);
  ellipsoid(g, cream, [0, .13, .13], [.2, .13, .1]);
  // hood/head
  ellipsoid(g, pink, [0, .73, -.01], [.38, .35, .31]);
  ellipsoid(g, cream, [0, .71, .235], [.265, .245, .075]);
  // ears
  for (const sx of [-1, 1]) {
    const ear = G();
    ear.position.set(sx * .17, 1.03, -.03);
    ear.rotation.z = sx * .24;
    ellipsoid(ear, pink, [0, .17, 0], [.085, .27, .06]);
    ellipsoid(ear, cream, [0, .17, .035], [.045, .19, .022], [0, 0, 0], { cast: false });
    g.add(ear);
  }
  // hood bow
  addBow(g, { x: -.26, y: 1.04, z: .03, scale: .78, color: 0xfff0dd, dotColor: 0xffb2c1, rotate: .2 });
  addBow(g, { x: .27, y: 1.01, z: .02, scale: .6, color: 0xff98ae, dotColor: 0xfff0dd, rotate: -.2 });
  // arms
  limb(g, -.29, .42, .1, .06, .17, .06, 0xfff7e4, [0, 0, .5]);
  limb(g, .29, .42, .1, .06, .17, .06, 0xfff7e4, [0, 0, -.5]);
  ellipsoid(g, pink, [-.31, .28, .11], [.07, .06, .06]);
  ellipsoid(g, pink, [.31, .28, .11], [.07, .06, .06]);
  // face on cream panel
  addEye(g, { x: -.13, y: .76, z: .31, scale: .06 });
  addEye(g, { x: .13, y: .76, z: .31, scale: .06 });
  addBlush(g, { x: -.2, y: .67, z: .3, sx: .055, sy: .028 });
  addBlush(g, { x: .2, y: .67, z: .3, sx: .055, sy: .028 });
  ellipsoid(g, plasticMaterial(0xe88fa1, { roughness: .35 }), [0, .7, .32], [.032, .025, .018]);
  addSmile(g, { x: 0, y: .66, z: .318, w: .04, h: .033, thick: .008 });
  makeTag(g, -.25, .22, .19, .2);
  return g;
}

function buildCinnamoroll() {
  const g = G();
  const fur = plushMaterial(0xfffefa);
  const blue = plushMaterial(0xb9dcf3);
  ellipsoid(g, fur, [-.13, .08, .09], [.12, .08, .14]);
  ellipsoid(g, fur, [.13, .08, .09], [.12, .08, .14]);
  ellipsoid(g, fur, [0, .35, 0], [.26, .28, .22]);
  // blue collar
  ellipsoid(g, blue, [0, .48, .01], [.25, .06, .22]);
  ellipsoid(g, plasticMaterial(0xffd462), [0, .47, .21], [.035, .035, .018]);
  // head
  ellipsoid(g, fur, [0, .7, 0], [.36, .32, .3]);
  // long ears
  for (const sx of [-1, 1]) {
    const ear = G();
    ear.position.set(sx * .27, .87, -.01);
    ear.rotation.z = sx * 1.08;
    ellipsoid(ear, fur, [0, .2, 0], [.095, .27, .06]);
    ellipsoid(ear, plushMaterial(0xffdbe5), [0, .21, .035], [.045, .17, .02], [0, 0, 0], { cast: false });
    g.add(ear);
  }
  // beret
  const hat = mesh(GEO.sphere, plasticMaterial(0x9fcfee, { roughness: .35 }), g, { p: [.02, .96, 0], s: [.21, .08, .2], r: [0, 0, -.12] });
  ellipsoid(g, plasticMaterial(0xffffff), [.02, 1.025, 0], [.018, .028, .018]);
  // arms
  limb(g, -.26, .42, .08, .055, .16, .055, 0xfffefa, [0, 0, .6]);
  limb(g, .26, .42, .08, .055, .16, .055, 0xfffefa, [0, 0, -.6]);
  // face
  addEye(g, { x: -.13, y: .73, z: .285, scale: .06, iris: 0x6db4db });
  addEye(g, { x: .13, y: .73, z: .285, scale: .06, iris: 0x6db4db });
  addBlush(g, { x: -.21, y: .64, z: .275, sx: .055, sy: .026 });
  addBlush(g, { x: .21, y: .64, z: .275, sx: .055, sy: .026 });
  ellipsoid(g, plasticMaterial(0xe8a0ad), [0, .66, .293], [.03, .022, .018]);
  addSmile(g, { x: 0, y: .625, z: .29, w: .038, h: .03, thick: .008 });
  // curly tail
  const tail = mesh(GEO.torus, fur, g, { p: [0, .3, -.25], s: [.1, .1, .1], r: [.2, .3, 0] });
  makeTag(g, .24, .21, .18, -.18);
  return g;
}

function buildSponge() {
  const g = G();
  const yellow = plushMaterial(0xffe05a, { bumpScale: .02, roughness: .9 });
  const shirt = plushMaterial(0xfffdf2);
  const brown = plushMaterial(0xb98243);
  // legs / shoes
  for (const sx of [-1, 1]) {
    limb(g, sx * .13, .13, .01, .033, .1, .033, C.yellow, [0, 0, sx * .05]);
    ellipsoid(g, plasticMaterial(0x3c3436, { roughness: .55 }), [sx * .14, .03, .06], [.09, .055, .13]);
  }
  // body
  mesh(roundedBox(.52, .68, .24, .1), yellow, g, { p: [0, .56, 0] });
  // porous holes (front + side)
  const holeMat = plushMaterial(0xefbf37, { bumpScale: .02 });
  const holePositions = [
    [-.18, .82, .127], [.18, .88, .128], [-.21, .58, .13], [.23, .58, .132],
    [.02, .42, .132], [-.06, .93, .129], [.24, .76, .127],
  ];
  for (const [x, y, z] of holePositions) {
    const h = ellipsoid(g, holeMat, [x, y, z], [.038, .032, .012], [0, 0, 0], { cast: false });
    const rim = mesh(GEO.torus, plushMaterial(0xf6c941), g, { p: [x, y, z + .008], s: [.038, .03, .03], r: [0, 0, 0], cast: false });
  }
  // shirt and pants
  mesh(roundedBox(.53, .18, .25, .06), shirt, g, { p: [0, .24, .005] });
  mesh(roundedBox(.53, .17, .26, .05), brown, g, { p: [0, .14, .005] });
  // tie
  const red = plushMaterial(0xd9564d);
  const tie = mesh(roundedBox(.07, .16, .02, .015), red, g, { p: [0, .27, .137], r: [0, 0, .02] });
  mesh(roundedBox(.09, .06, .025, .015), red, g, { p: [0, .35, .138] });
  // arms
  limb(g, -.32, .52, .02, .032, .1, .032, C.yellow, [0, 0, .8]);
  limb(g, .32, .52, .02, .032, .1, .032, C.yellow, [0, 0, -.8]);
  // big face
  for (const sx of [-1, 1]) {
    ellipsoid(g, plushMaterial(0xfffdf5), [sx * .115, .72, .138], [.115, .12, .04], [0, 0, 0], { bumpScale: 0 });
    ellipsoid(g, plasticMaterial(0x4b9fd1, { roughness: .2, clearcoat: 1 }), [sx * .115, .72, .174], [.07, .075, .022]);
    ellipsoid(g, plasticMaterial(0x1f1c1d, { roughness: .15, clearcoat: 1 }), [sx * .115, .72, .191], [.035, .045, .012]);
    ellipsoid(g, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), [sx * .115 - .018, .75, .2], [.016, .02, .006], [0, 0, 0], { cast: false });
    addEyelashes(g, sx * .115, .78, .195, .055);
  }
  addSmile(g, { x: 0, y: .61, z: .14, w: .1, h: .07, thick: .014 });
  // teeth
  for (const sx of [-1, 1]) {
    mesh(roundedBox(.05, .07, .025, .012), plasticMaterial(0xffffff, { roughness: .3 }), g, { p: [sx * .027, .575, .151] });
  }
  addBlush(g, { x: -.21, y: .6, z: .137, sx: .045, sy: .026 });
  addBlush(g, { x: .21, y: .6, z: .137, sx: .045, sy: .026 });
  // freckles
  const freckle = plasticMaterial(0xdca33a, { roughness: .5 });
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) ellipsoid(g, freckle, [sx * .23, .66 + i * .022, .139], [.009, .009, .004], [0, 0, 0], { cast: false });
  makeTag(g, -.29, .2, .14, .2);
  return g;
}

function buildPatrick() {
  const g = G();
  const pink = plushMaterial(0xffa7b5, { bumpScale: .015 });
  const star = mesh(makeStarGeometry(.64, .29, .2, .055), pink, g, { p: [0, .68, 0] });
  // shorts
  const shorts = plushMaterial(0xb4d667);
  mesh(roundedBox(.43, .2, .22, .08), shorts, g, { p: [0, .36, .06] });
  // flowers
  const flower = plasticMaterial(0xfff3d3, { roughness: .4 });
  const flowerCenter = plasticMaterial(0xffcf5c, { roughness: .4 });
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      ellipsoid(g, flower, [sx * .12 + Math.cos(a) * .03, .37 + Math.sin(a) * .03, .175], [.018, .018, .008], [0, 0, 0], { cast: false });
    }
    ellipsoid(g, flowerCenter, [sx * .12, .37, .181], [.018, .018, .008], [0, 0, 0], { cast: false });
  }
  // feet (little points)
  ellipsoid(g, pink, [-.22, .08, .05], [.12, .06, .14]);
  ellipsoid(g, pink, [.22, .08, .05], [.12, .06, .14]);
  // face
  for (const sx of [-1, 1]) {
    ellipsoid(g, plushMaterial(0xfffdf5), [sx * .14, .78, .112], [.105, .11, .035], [0, 0, 0], { bumpScale: 0 });
    ellipsoid(g, plasticMaterial(0x2e2829, { roughness: .15, clearcoat: 1 }), [sx * .14, .78, .142], [.045, .055, .014]);
    ellipsoid(g, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), [sx * .14 - .015, .805, .153], [.014, .018, .006], [0, 0, 0], { cast: false });
  }
  // eyebrows
  const browMat = plushMaterial(0xc77882);
  for (const sx of [-1, 1]) mesh(GEO.capsule, browMat, g, { p: [sx * .14, .89, .12], s: [.018, .055, .018], r: [0, 0, sx * 1.35] });
  addSmile(g, { x: 0, y: .63, z: .122, w: .09, h: .06, thick: .013 });
  addBlush(g, { x: -.22, y: .67, z: .115, sx: .045, sy: .026 });
  addBlush(g, { x: .22, y: .67, z: .115, sx: .045, sy: .026 });
  makeTag(g, .31, .25, .12, -.2);
  return g;
}

function buildSquidward() {
  const g = G();
  const teal = plushMaterial(0x82cbb9);
  const shirt = plushMaterial(0xb98e61);
  // tentacle legs
  for (const [x, z] of [[-.16, .1], [0, .18], [.16, .1], [-.06, -.12], [.08, -.1]]) {
    limb(g, x, .1, z, .055, .14, .055, 0x82cbb9, [0, 0, x * 1.4]);
    ellipsoid(g, teal, [x * 1.2, .025, z + .02], [.07, .04, .09]);
  }
  // body + head
  ellipsoid(g, teal, [0, .56, 0], [.27, .47, .24]);
  ellipsoid(g, shirt, [0, .34, .02], [.27, .14, .235]);
  // shirt collar
  const collarMat = plushMaterial(0xfff8e3);
  for (const sx of [-1, 1]) {
    mesh(roundedBox(.13, .07, .03, .02), collarMat, g, { p: [sx * .08, .44, .22], r: [0, 0, sx * .22] });
  }
  // arms
  limb(g, -.29, .46, .04, .045, .16, .045, 0x82cbb9, [0, 0, .45]);
  limb(g, .29, .46, .04, .045, .16, .045, 0x82cbb9, [0, 0, -.45]);
  // big nose
  ellipsoid(g, teal, [0, .64, .3], [.085, .21, .11], [.45, 0, 0]);
  // eyes
  for (const sx of [-1, 1]) {
    ellipsoid(g, plushMaterial(0xfffdf2), [sx * .12, .84, .21], [.1, .12, .055], [0, 0, 0], { bumpScale: 0 });
    ellipsoid(g, plasticMaterial(0xc16c61, { roughness: .3 }), [sx * .12, .84, .265], [.05, .062, .018]);
    ellipsoid(g, plasticMaterial(0x302927, { roughness: .15 }), [sx * .12, .84, .28], [.026, .035, .01]);
    // heavy eyelids
    ellipsoid(g, teal, [sx * .12, .92, .245], [.105, .035, .03], [0, 0, sx * .14]);
  }
  addSmile(g, { x: 0, y: .55, z: .245, w: .07, h: .04, thick: .011, flipped: true });
  makeTag(g, .24, .23, .17, -.15);
  return g;
}

function buildCrab() {
  const g = G();
  const red = plushMaterial(0xef7b6c);
  const blue = plushMaterial(0x9dcbe2);
  // legs
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const z = -.08 + i * .12;
      limb(g, sx * .27, .16, z, .035, .13, .035, 0xef7b6c, [0, 0, sx * .8]);
      ellipsoid(g, red, [sx * .39, .04, z], [.055, .035, .07]);
    }
  }
  // body
  ellipsoid(g, red, [0, .42, 0], [.34, .28, .27]);
  ellipsoid(g, blue, [0, .3, .01], [.33, .12, .265]);
  // claws
  for (const sx of [-1, 1]) {
    const arm = limb(g, sx * .34, .46, .06, .045, .18, .045, 0xef7b6c, [0, 0, sx * .85]);
    const claw = G();
    claw.position.set(sx * .46, .5, .12);
    claw.rotation.z = sx * -.4;
    ellipsoid(claw, red, [0, 0, 0], [.15, .11, .1]);
    ellipsoid(claw, red, [sx * .08, .1, 0], [.09, .06, .08], [0, 0, sx * -.4]);
    ellipsoid(claw, plushMaterial(0xffd2c8), [sx * .08, .06, .075], [.055, .03, .02]);
    g.add(claw);
  }
  // eye stalks
  for (const sx of [-1, 1]) {
    mesh(GEO.cylinder, red, g, { p: [sx * .12, .78, .03], s: [.035, .18, .035], r: [0, 0, sx * -.14] });
    ellipsoid(g, plushMaterial(0xfffdf5), [sx * .1, .9, .04], [.08, .09, .07], [0, 0, 0], { bumpScale: 0 });
    ellipsoid(g, plasticMaterial(0x2f292a, { roughness: .15 }), [sx * .1, .9, .115], [.032, .045, .012]);
    ellipsoid(g, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), [sx * .1 - .01, .918, .124], [.01, .012, .005], [0, 0, 0], { cast: false });
  }
  // eyebrows / grumpy mouth
  const brow = plushMaterial(0xad5147);
  for (const sx of [-1, 1]) mesh(GEO.capsule, brow, g, { p: [sx * .11, .97, .1], s: [.012, .04, .012], r: [0, 0, sx * 1.3] });
  addSmile(g, { x: 0, y: .52, z: .252, w: .08, h: .04, thick: .012, flipped: true });
  addBlush(g, { x: -.23, y: .49, z: .235, sx: .04, sy: .024 });
  addBlush(g, { x: .23, y: .49, z: .235, sx: .04, sy: .024 });
  makeTag(g, -.25, .2, .18, .2);
  return g;
}


// Stylized plush interpretation inspired by "Girl" by NumerousFly1160 on Sketchfab.
// The original model is not downloadable; this is an original Three.js build, not the source asset.
function buildGirl() {
  const g = G();
  const skin = plushMaterial(0xffe9e2, { bumpScale: .008 });
  const hair = plushMaterial(0x27252e, { bumpScale: .012 });
  const dress = plushMaterial(0x2d2a35, { bumpScale: .011 });
  const blue = plushMaterial(0x8fd6eb, { bumpScale: .006 });
  const blackGloss = new THREE.MeshPhongMaterial({ color: 0x17161a, specular: 0xffffff, shininess: 110 });
  const white = plasticMaterial(0xfffdf8, { roughness: .25 });
  const iris = plasticMaterial(0x6f7e89, { roughness: .25 });
  const pupil = plasticMaterial(0x1c1b21, { roughness: .12 });
  const lash = plasticMaterial(0x17151a, { roughness: .45 });

  // legs + Mary Janes
  for (const sx of [-1, 1]) {
    ellipsoid(g, skin, [sx * .105, .14, .04], [.052, .125, .055]);
    ellipsoid(g, blackGloss, [sx * .105, .035, .085], [.078, .052, .115]);
    mesh(roundedBox(.08, .014, .06, .006), blackGloss, g, { p: [sx * .105, .085, .085] });
    ellipsoid(g, plasticMaterial(0xd9c9c8, { roughness: .35 }), [sx * .105, .025, .185], [.028, .012, .015], [0, 0, 0], { cast: false });
  }
  // flared black dress
  mesh(new THREE.CylinderGeometry(.17, .34, .27, 28, 1, false), dress, g, { p: [0, .3, 0] });
  ellipsoid(g, dress, [0, .168, 0], [.335, .032, .255]);
  ellipsoid(g, dress, [0, .44, 0], [.185, .17, .16]);
  for (const sx of [-1, 1]) {
    ellipsoid(g, dress, [sx * .205, .48, .015], [.105, .085, .1]);
  }
  // pale arms held out like the reference
  limb(g, -.29, .44, .03, .043, .15, .043, 0xffe9e2, [0, 0, 1.08]);
  limb(g, .29, .44, .03, .043, .15, .043, 0xffe9e2, [0, 0, -1.08]);
  ellipsoid(g, skin, [-.41, .45, .03], [.065, .06, .06]);
  ellipsoid(g, skin, [.41, .45, .03], [.065, .06, .06]);
  // tiny blue heart at the chest and a soft peter-pan collar
  mesh(makeHeartGeometry(.045, .012), plasticMaterial(0x8fd6eb, { roughness: .25 }), g, { p: [0, .43, .165], cast: false });
  mesh(GEO.torus, plushMaterial(0xfff7e8, { bumpScale: .006 }), g, { p: [0, .535, .02], s: [.155, .155, .155], r: [Math.PI / 2, 0, 0], cast: false });

  // blue ribbon at the back of the waist
  addBow(g, { x: 0, y: .37, z: -.17, scale: .42, color: 0x85cfe5, dotColor: 0xfff8ec, rotate: .1 });

  // hair helmet and pale face
  ellipsoid(g, hair, [0, .78, -.02], [.405, .36, .32]);
  ellipsoid(g, skin, [0, .75, .175], [.3, .295, .155]);
  // side locks of the bob
  for (const sx of [-1, 1]) {
    ellipsoid(g, hair, [sx * .31, .64, .08], [.105, .25, .145], [0, 0, sx * .06]);
    ellipsoid(g, hair, [sx * .3, .49, .1], [.095, .12, .12], [0, 0, sx * .22]);
  }
  // blunt fringe
  const fringe = [
    [0, .925, .287, .125, .065, .035, -.02],
    [-.135, .91, .282, .095, .06, .03, .1],
    [.135, .91, .282, .095, .06, .03, -.1],
    [-.235, .875, .265, .06, .08, .025, .25],
    [.24, .875, .265, .06, .08, .025, -.25],
  ];
  for (const [x, y, z, sx, sy, sz, rz] of fringe) {
    ellipsoid(g, hair, [x, y, z], [sx, sy, sz], [0, 0, rz]);
  }
  // blue clips
  for (const sx of [-1, 1]) {
    ellipsoid(g, blue, [sx * .235, 1.055, .255], [.062, .105, .035], [0, 0, sx * -.52]);
    ellipsoid(g, blue, [sx * .18, 1.015, .275], [.032, .055, .022], [0, 0, sx * .2]);
    ellipsoid(g, white, [sx * .235, 1.075, .292], [.014, .014, .008], [0, 0, 0], { cast: false });
    for (let k = 0; k < 2; k++) {
      mesh(roundedBox(.014, .09, .008, .004), plasticMaterial(0x62b8d3, { roughness: .4 }), g, {
        p: [sx * (.21 + k * .03), 1.045, .288], r: [0, 0, sx * -.52], cast: false,
      });
    }
  }
  // huge, slightly moody eyes
  for (const sx of [-1, 1]) {
    const ex = sx * .112;
    ellipsoid(g, lash, [ex, .755, .315], [.104, .116, .018]);
    ellipsoid(g, white, [ex, .752, .322], [.091, .101, .02]);
    ellipsoid(g, iris, [ex, .747, .331], [.063, .077, .012]);
    ellipsoid(g, pupil, [ex, .742, .336], [.043, .058, .01]);
    ellipsoid(g, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), [ex - .026, .787, .348], [.026, .032, .007], [0, 0, 0], { cast: false });
    ellipsoid(g, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), [ex + .025, .715, .346], [.011, .014, .006], [0, 0, 0], { cast: false });
    // top lash line
    const c = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(ex - .085, .81, .33),
      new THREE.Vector3(ex, .855, .34),
      new THREE.Vector3(ex + .085, .81, .33)
    );
    mesh(new THREE.TubeGeometry(c, 10, .012, 5, false), lash, g, { cast: false });
    // outer corner lashes
    for (let k = 0; k < 2; k++) {
      mesh(GEO.cylinder, lash, g, { p: [ex + sx * (.085 + k * .025), .835 + k * .012, .335], s: [.005, .034, .005], r: [0, 0, sx * (.9 + k * .25)], cast: false });
    }
  }
  // small nose, pout and freckles
  ellipsoid(g, plasticMaterial(0xdca9a4, { roughness: .4 }), [0, .686, .332], [.014, .011, .008], [0, 0, 0], { cast: false });
  ellipsoid(g, plasticMaterial(0x804c58, { roughness: .35 }), [0, .635, .329], [.032, .018, .009]);
  ellipsoid(g, plasticMaterial(0xb76f78, { roughness: .35 }), [0, .628, .334], [.02, .009, .006], [0, 0, 0], { cast: false });
  addBlush(g, { x: -.205, y: .66, z: .324, sx: .058, sy: .031, opacity: .5 });
  addBlush(g, { x: .205, y: .66, z: .324, sx: .058, sy: .031, opacity: .5 });
  const freckleMat = plasticMaterial(0xb98a78, { roughness: .55 });
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
    ellipsoid(g, freckleMat, [sx * (.17 + i * .025), .685 - i * .012, .329], [.006, .006, .004], [0, 0, 0], { cast: false });
  }
  // silky hair highlights
  const shineMat = new THREE.MeshBasicMaterial({ color: 0x4b475d, transparent: true, opacity: .8, toneMapped: false });
  for (const sx of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * .13, 1.095, .2),
      new THREE.Vector3(sx * .25, 1.02, .255),
      new THREE.Vector3(sx * .315, .86, .23),
      new THREE.Vector3(sx * .32, .72, .2),
    ]);
    mesh(new THREE.TubeGeometry(c, 14, .008, 5, false), shineMat, g, { cast: false });
  }
  // gently ruffled hem
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    ellipsoid(g, dress, [Math.cos(a) * .335, .158, Math.sin(a) * .25], [.04, .025, .038], [0, 0, a], { cast: false });
  }
  // shoe buckles
  for (const sx of [-1, 1]) {
    ellipsoid(g, plasticMaterial(0xfff5e4, { roughness: .3 }), [sx * .105, .088, .19], [.017, .012, .007], [0, 0, 0], { cast: false });
  }
  // a dashed stitch line above the ruffle
  const stitchMat = plasticMaterial(0x777181, { roughness: .5 });
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2;
    mesh(roundedBox(.026, .009, .008, .003), stitchMat, g, {
      p: [Math.cos(a) * .315, .205, Math.sin(a) * .235], r: [0, -a, 0], cast: false,
    });
  }
  makeTag(g, .25, .17, .16, -.15);
  return g;
}

const BUILDERS = {
  nailong: buildNailong,
  naiwa: buildNaiwa,
  xiaoyu: buildXiaoyu,
  kitty: buildKitty,
  melody: buildMelody,
  cinnamoroll: buildCinnamoroll,
  sponge: buildSponge,
  patrick: buildPatrick,
  squidward: buildSquidward,
  crab: buildCrab,
  girl: buildGirl,
};

export const PLUSH_ORDER = ['nailong', 'sponge', 'kitty', 'melody', 'patrick', 'squidward', 'xiaoyu', 'cinnamoroll', 'naiwa', 'crab', 'girl'];

export function createPlush(id) {
  const build = BUILDERS[id];
  if (!build) throw new Error('Unknown plush: ' + id);
  const g = build();
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const shift = -box.min.y;
  g.children.forEach((c) => { c.position.y += shift; });
  g.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(g);
  const meta = PLUSH_CATALOG[id];
  g.userData = {
    ...meta,
    plushId: id,
    height: box2.max.y - box2.min.y,
    width: box2.max.x - box2.min.x,
    depth: box2.max.z - box2.min.z,
    seed: Math.random() * 20,
  };
  const ws = new THREE.Vector3();
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.receiveShadow = true;
    o.getWorldScale(ws);
    const r = o.geometry.boundingSphere?.radius || .1;
    const approx = r * Math.max(ws.x, ws.y, ws.z);
    o.castShadow = approx > .055;
  });
  return g;
}
