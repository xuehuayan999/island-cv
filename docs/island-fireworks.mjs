// Spherical bursts and layered pistils inspired by Firework Simulator's
// simulation.js and shells.js. Adapted for the island's Three.js world space.
// https://github.com/xuehuayan999/Firework_Simulator- (Apache-2.0)
export function createIslandFireworks(THREE) {
  const palette=[
    ['#ff347f','#ffce70'], ['#399aff','#ac78ff'],
    ['#ffa32e','#ffdf86'], ['#9346ff','#ff55ad'], ['#26e4c5','#ffe26b']
  ];
  const acts=[
    [1.7,-2.65,5.3,-8,.96,0], [3.2,1.1,6.6,-9,1.14,1], [4.65,4.25,5.4,-8.1,1.0,2,'willow'],
    [6.4,-4.8,5.5,-9.2,1.14,3], [7.35,-.6,7.1,-9.8,1.24,4], [8.8,3.15,6.4,-9.0,.93,0,'ring'],
    [10.6,-2.1,6.45,-9.2,1.25,2,'willow'], [12.0,2.75,5.8,-8.3,1.12,1],
    [14.1,-4.2,5.9,-10.1,1.12,4,'ring'], [15.35,.1,7.55,-10.8,1.14,3],
    [17.1,-3.05,6.55,-8.5,1.25,0], [17.58,3.25,6.4,-8.8,1.24,1],
    [18.1,.05,7.85,-9.8,1.48,2,'willow'], [19.08,4.85,5.8,-9.8,.83,4],
    [19.6,-4.85,6.0,-9.8,.84,3],
    [20.8,-3.9,6.7,-9.2,1.25,3,'ring'], [21.25,2.8,7.4,-10.2,1.23,4,'ring'],
    [23.4,-1.4,7.35,-10.5,1.48,0], [24.35,3.9,6.8,-9.4,1.18,1],
    [25.65,-4.5,6.6,-10.4,1.25,2,'willow'], [26.35,3.8,7.25,-11.1,1.36,3],
    [27.25,-.5,8.35,-10.8,1.65,2,'willow'], [28.3,-3.5,6.25,-8.7,1.04,4,'ring'],
    [28.65,3.55,6.4,-9.2,1.04,0,'ring']
  ];
  const tau=2*Math.PI;
  let seed=801731;
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function buildShell([launch,x,y,z,scale,tone,shape='peony']) {
    const sparks=[];
    const colors=palette[tone].map(color=>new THREE.Color(color));
    const willow=shape==='willow';
    function add(angle,latitude,speed,pistil=false) {
      const speedFactor=speed*scale*1.55*(.87+random()*.23);
      const planar=Math.cos(latitude)*speedFactor;
      const color=colors[pistil || (tone!==2 && Math.sin(angle*2+latitude*3)>.5) ? 1 : 0];
      sparks.push({
        vx:Math.cos(angle)*planar, vy:Math.sin(latitude)*speedFactor,
        vz:Math.sin(angle)*planar,
        life:(willow?2.28:1.53)+random()*.82, phase:random()*tau, color
      });
    }
    if(shape==='ring') {
      for(let i=0;i<88;i++) {
        const angle=i*tau/88;
        const speed=2.10+Math.sin(angle*2)*.13;
        // Tilt the circular crown toward the beach so it reads as a ring from ground level.
        const dx=Math.cos(angle), dy=.84*Math.sin(angle), dz=.543*Math.sin(angle);
        add(Math.atan2(dz,dx),Math.asin(dy),speed);
      }
    } else {
      // Adapt the source simulator's circumference-weighted burst rings to a full 3D sphere.
      for(let band=0;band<=12;band++) {
        const latitude=-Math.PI/2+Math.PI*band/12;
        const count=Math.max(1,Math.round(30*Math.cos(latitude)));
        const offset=random()*tau;
        for(let i=0;i<count;i++) add((i+random()*.28)*tau/count+offset,latitude,willow?1.81:2.25);
      }
    }
    for(let i=0;i<36;i++) {
      const y=1-(i+.5)*2/36;
      add(i*2.399,Math.asin(y),1.0,true);
    }
    return {launch,x,y,z,scale,colors,sparks,willow,burst:launch+1.04};
  }
  const shells=acts.map(buildShell);
  const maxParticles=16384;
  const position=new Float32Array(maxParticles*3), tint=new Float32Array(maxParticles*3);
  const strength=new Float32Array(maxParticles), radius=new Float32Array(maxParticles);
  const geometry=new THREE.BufferGeometry();
  function track(name,array,width) {
    geometry.setAttribute(name,new THREE.BufferAttribute(array,width).setUsage(THREE.DynamicDrawUsage));
  }
  track('position',position,3);track('tint',tint,3);track('strength',strength,1);track('radius',radius,1);
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{pixel:{value:1}},
    vertexShader:`
      attribute vec3 tint; attribute float strength; attribute float radius; uniform float pixel;
      varying vec3 glowColor; varying float glowStrength;
      void main(){
        glowColor=tint; glowStrength=strength;
        vec4 view=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*view;
        float perspective=mix(1.,clamp(13./max(4.,-view.z),.68,1.4),step(.5,abs(projectionMatrix[2][3])));
        gl_PointSize=clamp(radius*pixel*perspective,1.,21.);
      }
    `,
    fragmentShader:`
      varying vec3 glowColor; varying float glowStrength;
      void main(){
        float r=length(gl_PointCoord*2.-1.);
        float outer=exp(-5.8*r*r)*(1.-smoothstep(.73,1.,r));
        float core=exp(-20.*r*r);
        gl_FragColor=vec4(mix(glowColor,vec3(1.,.95,.83),core*.32),(outer+core*.57)*glowStrength);
        #include <colorspace_fragment>
      }
    `
  });
  const points=new THREE.Points(geometry,material);
  points.frustumCulled=false;points.visible=false;points.renderOrder=60;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  function draw(age, pixelScale) {
    points.visible=age>=0;
    if(!points.visible) return;
    material.uniforms.pixel.value=pixelScale;
    let count=0;
    function spark(x,y,z,color,size,alpha) {
      if(count>=maxParticles) return;
      const i=count*3;
      position[i]=x;position[i+1]=y;position[i+2]=z;
      tint[i]=color.r;tint[i+1]=color.g;tint[i+2]=color.b;
      strength[count]=alpha;radius[count++]=size;
    }
    for(const shell of shells) {
      const {x,y,z,colors,willow}=shell;
      const t=age-shell.burst;
      if(age<shell.launch || t>3.25) continue;
      if(t<0) {
        for(let i=0;i<17;i++) {
          const phase=Math.max(0,1+t/1.04-i*.020);
          spark(x-.73*(1-phase),.3+(y-.3)*(phase*(2-phase)),z,colors[1],i?3.6:11,.95*Math.exp(-i*.14));
        }
        continue;
      }
      if(t<.16 && !reduce.matches) spark(x,y,z,colors[1],22,.7*(1-t/.16));
      const step=reduce.matches?2:1;
      for(let i=0;i<shell.sparks.length;i+=step) {
        const p=shell.sparks[i];
        for(let trail=0;trail<(reduce.matches?3:willow?12:8);trail++) {
          const time=t-trail*(willow?.038:.027);
          if(time<0 || time>p.life) continue;
          const drag=willow?.79:1.06;
          const distance=(1-Math.exp(-time*drag))/drag;
          const fade=Math.pow(1-time/p.life,.74);
          const twinkle=reduce.matches?1:.82+.18*Math.sin(time*17+p.phase);
          const gravity=willow?.68:.55;
          spark(x+p.vx*distance,y+p.vy*distance-gravity*time*time*.5,z+p.vz*distance,
            p.color,trail?5.8:9.0,fade*twinkle*(trail?.54*Math.exp(-trail*.18):.95));
        }
      }
    }
    geometry.setDrawRange(0,count);
    if(!count) return;
    for(const attr of Object.values(geometry.attributes)) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,count*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
  return {points,draw};
}
