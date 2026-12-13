// The island and the monument use metres in the same Y-up world.
const asset = name => new URL('./assets/liberty-frog/' + name, import.meta.url).href;
const grade = 0.73;
const waterY = 0.765;
const innerRadius = 1.32;
const outerRadius = 2.20;

async function readStatue(THREE) {
  const response = await fetch(asset('statue.mesh'));
  if (!response.ok) throw new Error('自由奶蛙像加载失败');
  const bytes = await response.arrayBuffer();
  const [vertexCount, indexCount] = new Uint32Array(bytes, 0, 2);
  if (bytes.byteLength !== 8 + indexCount * 4 + vertexCount * 22) {
    throw new Error('自由奶蛙像模型不完整');
  }
  const geometry = new THREE.BufferGeometry();
  let offset = 8;
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(bytes, offset, indexCount), 1));
  offset += indexCount * 4;
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bytes, offset, vertexCount * 3), 3));
  offset += vertexCount * 12;
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Int16Array(bytes, offset, vertexCount * 3), 3, true));
  offset += vertexCount * 6;
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes, offset, vertexCount * 2), 2, true));
  geometry.computeBoundingSphere();
  return geometry;
}

// Each coping course is a single draw, including the tiny chamfers between stones.
function stoneCourse(THREE, inner, outer, top, bottom, count) {
  const position = [], color = [], uv = [], index = [];
  const bevel = .009;
  const profile = [
    [inner + bevel, bottom], [inner, bottom + bevel], [inner, top - bevel],
    [inner + bevel, top], [outer - bevel, top], [outer, top - bevel],
    [outer, bottom + bevel], [outer - bevel, bottom],
  ];
  function addVertex(r, h, a, brightness, isTread) {
    const x = r * Math.cos(a), z = r * Math.sin(a);
    position.push(x, h, z);
    color.push(brightness, brightness * .994, brightness * .988);
    uv.push(isTread ? x * 2.1 : r * a * 2.1, isTread ? z * 2.1 : h * 2.1);
  }
  for (let block = 0; block < count; block++) {
    const start = (block + .011) / count * 2 * Math.PI;
    const end = (block + .989) / count * 2 * Math.PI;
    const brightness = .92 + .065 * (.5 + .5 * Math.sin(block * 73.73 + inner * 37));
    for (let p = 1; p < profile.length; p++) {
      const first = position.length / 3;
      const isTread = Math.abs(profile[p][1] - profile[p - 1][1]) < .012;
      for (let slice = 0; slice <= 4; slice++) {
        const a = start + (end - start) * slice / 4;
        addVertex(...profile[p - 1], a, brightness, isTread);
        addVertex(...profile[p], a, brightness, isTread);
        if (slice < 4) {
          const k = first + slice * 2;
          index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function annulus(THREE, inner, outer, y) {
  const geometry = new THREE.RingGeometry(inner, outer, 160);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, y, 0);
  return geometry;
}

// A small sky probe models the bright horizon that catches on the copper and torch.
function skyProbe(THREE) {
  const w = 128, h = 64;
  const pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const altitude = Math.sin(((y + .5) / h - .5) * Math.PI);
    for (let x = 0; x < w; x++) {
      const az = x * Math.PI * 2 / w, at = 4 * (y * w + x);
      const t = Math.sqrt(Math.abs(altitude));
      const horizon = [.92, .88, .72];
      const pole = altitude > 0 ? [.22, .48, .81] : [.26, .31, .20];
      const glint = Math.max(0, Math.cos(az - .52) * Math.cos(Math.asin(altitude) - .30)) ** 60;
      for (let c = 0; c < 3; c++) {
        pixels[at + c] = 255 * Math.min(1, horizon[c] * (1 - t) + pole[c] * t + glint * .48);
      }
      pixels[at + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, w, h);
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const waterVertex = `
uniform mat4 reflectionVP;
varying vec3 worldPoint;
varying vec4 reflectedPosition;
void main() {
  worldPoint = (modelMatrix * vec4(position, 1.0)).xyz;
  reflectedPosition = reflectionVP * vec4(worldPoint, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPoint, 1.0);
}`;

const waterFragment = `
precision highp float;
varying vec3 worldPoint;
varying vec4 reflectedPosition;
uniform sampler2D mirrorImage;
uniform float seconds;
uniform vec3 skyTint, waterTint, sunTint, sunDirection, toViewer;
uniform bool parallelView;
vec2 featurePoint(vec2 c) {
  return fract(sin(vec2(dot(c, vec2(127.1,311.7)), dot(c, vec2(269.5,183.3)))) * 43758.5453);
}
float caustics(vec2 p) {
  vec2 base = floor(p), f = fract(p);
  float closest = 8.0, next = 8.0;
  for (int j=-1; j<=1; ++j) {
    for (int i=-1; i<=1; ++i) {
      vec2 cell = vec2(float(i), float(j));
      vec2 seed = featurePoint(cell+base);
      vec2 v = cell + .5 + .30 * sin(6.28318 * seed + seconds * .26) - f;
      float d = dot(v, v);
      if (d < closest) {next = closest; closest = d;} else {next = min(next, d);}
    }
  }
  float width = max(.024, fwidth(p.x)+fwidth(p.y));
  return 1.0 - smoothstep(.008, .022 + width * .65, next - closest);
}
void main() {
  vec2 p = worldPoint.xz;
  vec2 slope = vec2(
    sin(19.3*p.x + 14.6*p.y + seconds*.86) + .56*sin(p.y*39.4 - seconds*.69),
    cos(17.1*p.y - 16.5*p.x + seconds*.78) + .49*cos(p.x*37.8 + seconds*.95));
  vec3 n = normalize(vec3(slope.x*.027, 1.0, slope.y*.027));
  vec3 view = parallelView ? toViewer : normalize(cameraPosition-worldPoint);
  float facing = clamp(dot(n,view),0.,1.);
  float fresnel = .045 + .955*pow(1.-facing,4.3);
  float edge = smoothstep(1.30,1.48,length(p))*(1.-smoothstep(1.96,2.09,length(p)));
  vec2 bed = p - view.xz * .085 + slope * .012;
  float seams = caustics(bed*4.7 + .12*vec2(sin(bed.y*7.0),cos(bed.x*6.4)));
  float glints = pow(max(dot(n,normalize(view+sunDirection)),0.),175.);
  vec3 below = waterTint * (.79 + .21*edge)
    + sunTint*(.018 + .36*seams)*(.76+.24*edge);
  vec2 projection = reflectedPosition.xy / reflectedPosition.w * .5 + .5;
  projection += slope*.0038;
  vec4 reflected = texture2D(mirrorImage, clamp(projection,0.0,1.0));
  vec3 mirror = mix(skyTint, reflected.rgb / max(reflected.a,.001), reflected.a);
  float glaze = mix(fresnel,1.,.075 + reflected.a*.17);
  gl_FragColor = vec4(mix(below,mirror,glaze) + sunTint*glints*.79,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function poolSurface(THREE, reflectedScene) {
  const target = new THREE.WebGLRenderTarget(440, 336, {depthBuffer:true, stencilBuffer:false});
  const uniforms = {
    mirrorImage:{value:target.texture}, reflectionVP:{value:new THREE.Matrix4()},
    seconds:{value:0}, skyTint:{value:new THREE.Color()}, waterTint:{value:new THREE.Color()},
    sunTint:{value:new THREE.Color()}, sunDirection:{value:new THREE.Vector3()},
    toViewer:{value:new THREE.Vector3()}, parallelView:{value:false},
  };
  const material = new THREE.ShaderMaterial({uniforms, vertexShader:waterVertex, fragmentShader:waterFragment, extensions:{derivatives:true}});
  const water = new THREE.Mesh(annulus(THREE, innerRadius-.015, outerRadius-.104, waterY), material);
  water.name = '环池水面';
  const oldWorld = new THREE.Matrix4(), oldProjection = new THREE.Matrix4();
  const mirrored = new THREE.Camera(), reflectAim = new THREE.Vector3(), oldClear = new THREE.Color();
  let changed = true;
  water.onBeforeRender = function(renderer, scene, camera) {
    camera.getWorldDirection(uniforms.toViewer.value).negate();
    uniforms.parallelView.value = Boolean(camera.isOrthographicCamera);
    if (!changed && oldWorld.equals(camera.matrixWorld) && oldProjection.equals(camera.projectionMatrix)) return;
    oldWorld.copy(camera.matrixWorld);
    oldProjection.copy(camera.projectionMatrix);
    changed = false;
    mirrored.position.setFromMatrixPosition(camera.matrixWorld);
    mirrored.position.y = 2*waterY - mirrored.position.y;
    camera.getWorldDirection(reflectAim);
    reflectAim.y *= -1;
    reflectAim.add(mirrored.position);
    mirrored.up.setFromMatrixColumn(camera.matrixWorld,1);
    mirrored.up.y *= -1;
    mirrored.lookAt(reflectAim);
    mirrored.updateMatrixWorld();
    mirrored.projectionMatrix.copy(camera.projectionMatrix);
    mirrored.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mirrored.isOrthographicCamera = Boolean(camera.isOrthographicCamera);
    uniforms.reflectionVP.value.multiplyMatrices(mirrored.projectionMatrix,mirrored.matrixWorldInverse);
    const previousTarget = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    const oldAlpha = renderer.getClearAlpha(), oldShadows = renderer.shadowMap.enabled;
    renderer.getClearColor(oldClear);
    try {
      renderer.shadowMap.enabled = false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0,0);
      renderer.clear();
      renderer.render(reflectedScene,mirrored);
    } finally {
      renderer.setRenderTarget(previousTarget,face,mip);
      renderer.shadowMap.enabled = oldShadows;
      renderer.setClearColor(oldClear,oldAlpha);
    }
  };
  return {water, uniforms, invalidate(){ changed = true; }};
}

const lighting = [
  {sun:0xfff1ce, sky:0xe3f2ff, soil:0xaabc87, direction:[-.61,.61,-.51], lux:2.18, skylight:1.52, env:.49, pool:0x54b6a4, reflection:0xbce7ef, caustic:0xf0dfad},
  {sun:0xffb477, sky:0xf8d6c5, soil:0xaf947c, direction:[-.86,.25,-.44], lux:2.04, skylight:1.37, env:.40, pool:0x519e92, reflection:0xe2bbc4, caustic:0xe6af79},
  {sun:0xb9d9ff, sky:0x8597c8, soil:0x686681, direction:[.29,.65,-.71], lux:.75, skylight:.71, env:.17, pool:0x244e60, reflection:0x5b678c, caustic:0x6b82a7},
];

export async function createMonument(THREE) {
  const loader = new THREE.TextureLoader();
  const [geometry, patina, metalRough, normalMap, limestone] = await Promise.all([
    readStatue(THREE), ...['patina.jpg','metal-rough.jpg','hammered-normal.jpg','limestone.jpg']
      .map(name => loader.loadAsync(asset(name))),
  ]);
  for (const texture of [patina,metalRough,normalMap]) {
    texture.flipY = false; // The mesh retains the source glTF's top-left UV origin.
    texture.anisotropy = 4;
  }
  patina.colorSpace = limestone.colorSpace = THREE.SRGBColorSpace;
  limestone.wrapS = limestone.wrapT = THREE.RepeatWrapping;
  limestone.anisotropy = 4;
  const scene = new THREE.Scene(), reflectedScene = new THREE.Scene();
  reflectedScene.environment = scene.environment = skyProbe(THREE);
  const statueMaterial = new THREE.MeshStandardMaterial({
    map:patina, metalnessMap:metalRough, roughnessMap:metalRough, normalMap,
    metalness:.84, roughness:.90, normalScale:new THREE.Vector2(.77,.77),
    side:THREE.DoubleSide,
  });
  // The crown and torch are in the same source mesh. Only the gold flame gets a warm emission.
  const flameStrength = {value:.55};
  statueMaterial.onBeforeCompile = shader => {
    shader.uniforms.flameStrength = flameStrength;
    shader.vertexShader = 'varying float libertyHeight;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n libertyHeight = position.y;'
    );
    shader.fragmentShader = 'varying float libertyHeight; uniform float flameStrength;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float gold = smoothstep(.015,.14,diffuseColor.r-diffuseColor.b) * smoothstep(1.66,1.75,libertyHeight);
      totalEmissiveRadiance += gold * flameStrength * vec3(1.0,.43,.065);`
    );
  };
  const statue = new THREE.Mesh(geometry,statueMaterial);
  statue.name = '自由奶蛙像';
  statue.scale.setScalar(3.02);
  statue.rotation.y = -.10;
  statue.position.set(-.035,grade+.154,.012);
  statue.castShadow = statue.receiveShadow = true;
  const glowPixels = new Uint8Array(32*32*4);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x-15.5,y-15.5)/15.5, i = 4*(y*32+x);
      glowPixels.set([255,199,111,Math.round(220*Math.max(0,1-d)**3)],i);
    }
  }
  const glowTexture = new THREE.DataTexture(glowPixels,32,32);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  glowTexture.magFilter = glowTexture.minFilter = THREE.LinearFilter;
  glowTexture.needsUpdate = true;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map:glowTexture, blending:THREE.AdditiveBlending, transparent:true, depthWrite:false,
  }));
  glow.position.set(-.331,1.827,.025);
  glow.scale.set(.20,.20,1);
  statue.add(glow);

  const limestoneMat = new THREE.MeshStandardMaterial({
    map:limestone, bumpMap:limestone, bumpScale:.009, color:0xfff9e9, roughness:.85, vertexColors:true,
  });
  const mortar = new THREE.MeshStandardMaterial({color:0xb49773,roughness:.96});
  function ringMesh(geometry, material) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.receiveShadow = true;
    return mesh;
  }
  const dry = new THREE.Group();
  const core = ringMesh(new THREE.CylinderGeometry(innerRadius-.006,innerRadius-.006,.334,144),mortar);
  core.position.y = grade-.025;
  dry.add(core);
  // Cut-limestone rings meet under the rectangular base included in the original model.
  dry.add(ringMesh(stoneCourse(THREE,.69,1.035,grade+.154,grade+.104,21),limestoneMat));
  dry.add(ringMesh(stoneCourse(THREE,1.038,innerRadius,grade+.154,grade-.17,28),limestoneMat));
  // Use a continuous grout bed beneath the articulated top course.
  const groutGeometry = new THREE.LatheGeometry([
    new THREE.Vector2(2.061,grade-.26),new THREE.Vector2(2.061,grade+.081),
    new THREE.Vector2(2.196,grade+.081),new THREE.Vector2(2.196,grade-.26),
  ],160);
  mortar.side = THREE.DoubleSide;
  const copingBody = ringMesh(groutGeometry,mortar);
  const coping = ringMesh(stoneCourse(THREE,2.055,outerRadius,grade+.095,grade-.19,52),limestoneMat);
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  Object.assign(sun.shadow.camera,{left:-5.1,right:5.1,top:5.5,bottom:-4.6,near:.1,far:24});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.bias = -.00015;
  sun.shadow.normalBias = .013;
  const sky = new THREE.HemisphereLight();
  // Light reflected by the pale limestone and pool lifts the face against the backlit sky.
  const bounce = new THREE.DirectionalLight(), mirrorBounce = new THREE.DirectionalLight();
  const mirrorSky = sky.clone(), mirrorSun = new THREE.DirectionalLight();
  for (const fill of [bounce,mirrorBounce]) fill.position.set(-2.0,3.6,4.8);
  scene.add(sun,sun.target,sky,bounce,dry,statue,copingBody,coping);
  reflectedScene.add(mirrorSky,mirrorSun,mirrorSun.target,mirrorBounce,dry.clone(),statue.clone());
  const pool = poolSurface(THREE,reflectedScene);
  scene.add(pool.water);
  const shade = ringMesh(annulus(THREE,innerRadius,2.059,waterY+.0008),new THREE.ShadowMaterial({
    color:0x193e39,opacity:.20,depthWrite:false,
  }));
  scene.add(shade);
  const previousWeather=new THREE.Vector3(-1,-1,-1);
  const paletteColor=new THREE.Color();
  const endpoint=new THREE.Color();
  function update(time, weather) {
    pool.uniforms.seconds.value = time % 8192;
    if (weather.distanceToSquared(previousWeather)<.00020) return false;
    previousWeather.copy(weather);
    const {x:dusk,y:night,z:cloud}=weather;
    const [day,evening,late]=lighting;
    const blend=(a,b,c)=>THREE.MathUtils.lerp(THREE.MathUtils.lerp(a,b,dusk),c,night);
    const intensity=name=>blend(day[name],evening[name],late[name]);
    function color(target,name) {
      target.setHex(day[name]).lerp(paletteColor.setHex(evening[name]),dusk);
      target.lerp(paletteColor.setHex(late[name]),night);
    }
    const direction=pool.uniforms.sunDirection.value;
    direction.fromArray(day.direction).lerp(endpointVector.set(-.93,.11,-.35),dusk)
      .lerp(endpointVector.fromArray(late.direction),night).normalize();
    flameStrength.value=blend(.60,.81,1.3);
    glow.material.opacity=blend(.18,.42,.84);
    const handoff=1-.52*Math.sin(night*Math.PI);
    for (const key of [sun,mirrorSun]) {
      color(key.color,'sun');
      key.intensity=intensity('lux')*handoff*(1-.17*cloud);
      key.target.position.set(0,grade+1.,0);
      key.position.copy(direction).multiplyScalar(10).add(key.target.position);
    }
    for (const fill of [sky,mirrorSky]) {
      color(fill.color,'sky');
      color(fill.groundColor,'soil');
      fill.intensity=intensity('skylight');
    }
    for (const fill of [bounce,mirrorBounce]) {
      fill.color.setHex(0xffecc7).lerp(endpoint.setHex(0xffc894),night);
      fill.intensity=blend(1.12,.95,.46);
    }
    for (const mat of [statueMaterial,limestoneMat,mortar]) mat.envMapIntensity=intensity('env');
    color(pool.uniforms.waterTint.value,'pool');
    color(pool.uniforms.skyTint.value,'reflection');
    color(pool.uniforms.sunTint.value,'caustic');
    sun.shadow.needsUpdate=true;
    pool.invalidate();
    return true;
  }
  const endpointVector=new THREE.Vector3();
  update(0,new THREE.Vector3());
  return {scene,update,highlight(amount){statueMaterial.emissive.setRGB(.19*amount,.16*amount,.08*amount);},invalidate(){previousWeather.set(-1,-1,-1); pool.invalidate();}};
}
