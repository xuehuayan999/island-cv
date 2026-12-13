// A distant cloud layer for eye-level views. Its projection follows the camera rotation only.
export function createIslandSky(THREE, time, weather) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const material = new THREE.RawShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {time, weather},
    vertexShader: `
      attribute vec3 position;
      uniform mat4 viewMatrix, projectionMatrix;
      varying vec3 ray;
      void main(){
        ray = vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.) * mat3(viewMatrix);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader: `
      precision highp float;
      varying vec3 ray;
      uniform float time;
      uniform vec3 weather;
      float hash(vec2 p) {return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p) {
        vec2 i=floor(p),u=fract(p); u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
      }
      float clouds(vec2 p) {
        mat2 m=mat2(1.71,1.07,-1.07,1.71);
        float f=.53*noise(p);
        p=m*p+9.31; f+=.26*noise(p);
        p=m*p+4.19; f+=.13*noise(p);
        p=m*p+1.63; return f+.065*noise(p);
      }
      void main() {
        vec3 d=normalize(ray);
        float h=max(d.y,0.);
        float dusk=weather.x, night=weather.y, cloudiness=weather.z;
        vec3 solar=normalize(mix(vec3(-.61,.61,-.51),vec3(-.93,.11,-.35),dusk));
        vec3 moon=normalize(vec3(.29,.65,-.71));
        float facing=max(0.,dot(d,solar));
        float moonFacing=max(0.,dot(d,moon));
        vec3 horizon=mix(vec3(.82,.89,.94),mix(vec3(.74,.65,.70),vec3(.99,.71,.47),pow(facing,3.)),dusk);
        horizon=mix(horizon,vec3(.27,.36,.48),night);
        vec3 zenith=mix(mix(vec3(.29,.54,.80),vec3(.27,.37,.60),dusk),vec3(.048,.10,.21),night);
        vec3 sky=mix(horizon,zenith,pow(h,.50));
        sky+=mix(vec3(.94,.74,.48),vec3(1.,.46,.22),dusk)*pow(facing,20.)*.27*(1.-night);
        sky+=vec3(.49,.64,1.)*pow(moonFacing,24.)*.09*night;
        float cloudShadow=0.;
        if(h>.015) {
          vec2 ground=d.xz/(.20+h)*2.9 + vec2(time*.009,time*.0025);
          float field=clouds(ground);
          float threshold=mix(.53,.40,cloudiness);
          float cover=smoothstep(threshold,threshold+.19,field)*smoothstep(.015,.12,h);
          vec3 key=mix(solar,moon,night);
          float relief=clamp(.60+(field-clouds(ground+key.xz*.13))*4.2,0.,1.);
          vec3 shade=mix(mix(vec3(.68,.75,.84),vec3(.54,.44,.54),dusk),vec3(.16,.22,.35),night);
          vec3 lit=mix(mix(vec3(1.,.97,.90),vec3(1.,.79,.60),dusk),vec3(.43,.50,.60),night);
          sky=mix(sky,mix(shade,lit,relief),cover*mix(.94,.56,night));
          cloudShadow=cover;
        }
        sky+=vec3(1.,.90,.67)*smoothstep(.99955,.99995,facing)*.80*(1.-night)*(1.-cloudShadow);
        sky+=vec3(.78,.87,1.)*smoothstep(.99970,.99985,moonFacing)*.61*night*(1.-cloudShadow*.8);
        gl_FragColor=vec4(sky,1.);
      }`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2000;
  return mesh;
}
