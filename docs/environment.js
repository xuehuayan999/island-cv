'use strict';

// Shared dimensions for the excavated basin, stone rim and level walking apron.
const centralPlaza={radius:2.20,grade:.73,bed:.47,apron:2.81,blendEnd:3.22};

// WebGL port of the optical interface and specular BRDF in Ponlai
// packages/render/lighting/{OpticalInterface,SurfaceBRDF}.ts (5dfb7eb, MIT).
const islandLightGLSL=`
vec3 islandSun() {
  vec3 solar=mix(vec3(-.61,.61,-.51),vec3(-.93,.11,-.35),weather.x);
  return normalize(mix(solar,vec3(.29,.65,-.71),weather.y));
}
vec3 keyColor() {
  vec3 solar=mix(vec3(1.07,1.01,.92),vec3(1.34,.87,.61),weather.x);
  return mix(solar,vec3(.67,.85,1.07),weather.y)*(1.0-.18*weather.z);
}
vec3 skyIrradiance(vec3 direction) {
  float dome=pow(clamp(direction.y,0.0,1.0),.44);
  float sunsetSide=pow(max(dot(direction,islandSun()),0.0),3.0);
  vec3 sunset=mix(vec3(.68,.76,.89),vec3(1.0,.76,.51),sunsetSide);
  vec3 horizon=mix(vec3(.72,.86,.92),sunset,weather.x);
  vec3 zenith=mix(vec3(.27,.53,.76),vec3(.39,.51,.76),weather.x);
  vec3 ambient=mix(horizon,zenith,dome);
  return mix(ambient,mix(vec3(.63,.75,.89),vec3(.31,.49,.72),dome),weather.y);
}
float waterFresnel(float cosine) {
  float base=(1.333-1.0)/(1.333+1.0);
  base*=base;
  return base+(1.0-base)*pow(1.0-clamp(cosine,0.0,1.0),5.0);
}
float islandGGX(vec3 N,vec3 V,vec3 L,float alpha,float f0) {
  vec3 H=normalize(V+L);
  float nl=max(dot(N,L),0.0),nv=max(dot(N,V),.002);
  float nh=max(dot(N,H),0.0),vh=max(dot(V,H),0.0);
  float a2=alpha*alpha,k=alpha*.5;
  float d=nh*nh*(a2-1.0)+1.0;
  float D=a2/(3.141593*max(d*d,.000001));
  float visibility=.25/max((nl*(1.0-k)+k)*(nv*(1.0-k)+k),.0001);
  float F=f0+(1.0-f0)*pow(1.0-vh,5.0);
  return nl*D*visibility*F;
}
vec3 waterTransmission(float meters) {
  return exp(-vec3(.76,.31,.16)*meters);
}
`;

// Port of canopyLight and plantLean from Ponlai's MIT-licensed rendering package.
const meadowLightGLSL=`
float meadowCanopyLight(float depth,vec3 key,float density,float openness) {
  float reach=min(max(depth,0.0)/max(key.y,.12),2.5);
  return mix(exp(-density*reach),1.0,openness);
}
float meadowCover(vec2 q) {
  return smoothstep(.32,.73,noise(q*vec2(.43,.57))*.75+noise(q*1.31)*.25);
}
`;
const meadowWindGLSL=`
vec2 meadowBend(vec2 root,float time,float height,float stiffness) {
  vec2 direction=vec2(.88,.475);
  float gust=.50+.50*sin(dot(root,direction)*.77-time*1.24);
  gust=gust*gust;
  float speed=.75+1.18*gust+.13*sin(dot(root,vec2(.71,-1.12))-time*.86);
  float load=max(stiffness,.4)*speed*speed;
  float lean=1.043*load/(load+2.84);
  float flutter=.15*sin(dot(root,vec2(9.7,4.7))-time*4.1-height*6.0);
  return direction*lean*height*height*.20+vec2(-direction.y,direction.x)*flutter*height*height*.055;
}
`;

// Each headland follows the shoreline tangent. The gaps leave sandy coves and a
// clear channel at the dock (about 2.2 radians). Small fall blocks collect at
// the seaward foot of a taller, fractured ledge.
const coastalShelves=[
  [-3.10,-2.80,.86],[-2.63,-2.12,1.02],[-1.96,-1.47,.76],
  [-1.19,-.83,.82],[-.66,-.13,1.05],[.04,.55,.98],
  [.73,.98,.72],[1.22,1.72,1.08],[1.84,1.97,.68],[2.47,2.94,.92]
];

function islandRockMesh() {
  const vertices=[];
  let seed=84932;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  function shore(angle) {
    const radius=coast(angle);
    return [9.6*Math.cos(angle)*radius,7*Math.sin(angle)*radius];
  }
  function boulder(x,z,length,width,relief,heading) {
    const elevation=groundAt(x,z);
    const top=elevation+relief;
    const bottom=Math.min(elevation-.18,-.14);
    // Two fracture outlines with re-entrant corners. The tall end of a block
    // shears across a low bedding plane instead of tapering to a rounded crown.
    const profiles=[
      [[-.99,-.32],[-.67,-.83],[.05,-.91],[.39,-.68],[.50,-.93],[.79,-.65],
       [.93,-.10],[.70,.03],[.58,.27],[.76,.41],[.44,.78],[-.19,.87],[-.89,.51]],
      [[-.84,-.62],[-.19,-.89],[.65,-.70],[.93,-.19],[.75,.46],[.14,.68],
       [-.05,.49],[-.36,.50],[-.57,.82],[-.96,.51],[-.79,.04]]
    ];
    const outline=profiles[Math.floor(random()*profiles.length)], count=outline.length;
    const cp=Math.cos(heading),sp=Math.sin(heading);
    const cut=random()<.5?-1:1, leanX=(random()-.5)*.38, leanZ=(random()-.5)*.26;
    const dip=cut*(.26+.34*random()), roll=(random()-.5)*.52;
    const stoneTone=random(), warmth=random(), pattern=random()*19;
    const stone=[.54+.23*stoneTone+.06*warmth,.52+.22*stoneTone,.47+.185*stoneTone-.026*warmth];
    const perimeter=outline.map(([x,z])=>[x*(.90+.19*random()),z*(.87+.23*random()),random()-.5]);
    const capWidth=.48+.40*random();
    const bands=[[0,.80],[.29,1.0],[.65,.95],[.86,.85],[1.,capWidth]];
    const positions=[], faces=[];
    const surfaceColor=perimeter.map(()=>.93+.15*random());
    bands.forEach(([level,radius],j)=>{
      for(const [u,v,chip] of perimeter){
        const joint=(j===2||j===3)?chip*.16:0;
        const r=radius*(1+joint);
        const a=(r*u+leanX*level)*length,b=(r*v+leanZ*level)*width;
        const wedge=relief*(dip*u+roll*v+chip*.22);
        const height=bottom+(top-bottom)*level+level*wedge;
        positions.push([x+cp*a-sp*b,height,z+sp*a+cp*b]);
      }
    });
    positions.push([x+leanX*length*cp-leanZ*width*sp,top+.03*relief,z+leanX*length*sp+leanZ*width*cp]);
    // Keep every fragment out of the island walking boundary and animal lanes.
    for(const [px,,pz] of positions) {
      const rx=px/9.6,rz=pz/7, r=Math.hypot(rx,rz)/coast(Math.atan2(rz,rx));
      if(r<.852 || r>1.082) return;
    }
    for(let j=0;j<bands.length-1;j++) for(let i=0;i<count;i++){
      const a=j*count+i,b=j*count+(i+1)%count;
      faces.push([a,a+count,b],[b,a+count,b+count]);
    }
    for(let i=0;i<count;i++) faces.push([(bands.length-1)*count+i,positions.length-1,(bands.length-1)*count+(i+1)%count]);
    const adjacency=positions.map(()=>[]);
    const normals=faces.map((ids,f)=>{
      const [a,b,c]=ids.map(i=>positions[i]);
      const u=b.map((v,i)=>v-a[i]),v=c.map((w,i)=>w-a[i]);
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const size=Math.hypot(...n);
      ids.forEach(i=>adjacency[i].push(f));
      return n.map(w=>w/size);
    });
    faces.forEach((ids,f)=>{
      const face=normals[f];
      const sideTint=surfaceColor[Math.floor(f/2)%count];
      const tint=stone.map(value=>value*(.76+sideTint*.24+(1.-Math.abs(face[1]))*(sideTint-1.)*.95));
      for(const i of ids) {
        const n=[0,0,0];
        for(const k of adjacency[i]) {
          const m=normals[k];
          if(face[0]*m[0]+face[1]*m[1]+face[2]*m[2]>.78) for(let axis=0;axis<3;axis++) n[axis]+=m[axis];
        }
        const size=Math.hypot(...n);
        vertex(vertices,positions[i],n.map((v,axis)=>v/size*.40+face[axis]*.60),tint,[pattern,0]);
      }
    });
  }
  for(const [start,end,size] of coastalShelves) {
    const mid=(start+end)*.5;
    const [ax,az]=shore(mid-.005),[bx,bz]=shore(mid+.005);
    const arcLength=(end-start)*Math.hypot(bx-ax,bz-az)*100;
    const ledges=Math.max(2,Math.ceil(arcLength/(.80*size)));
    for(let i=0;i<ledges;i++) {
      const u=(i+.40+.20*random())/ledges,angle=start+(end-start)*u;
      const [sx,sz]=shore(angle),[prevX,prevZ]=shore(angle-.008),[nextX,nextZ]=shore(angle+.008);
      const heading=Math.atan2(nextZ-prevZ,nextX-prevX),tx=Math.cos(heading),tz=Math.sin(heading);
      const nx=tz,nz=-tx;
      const prominence=size*(.70+.30*Math.sin(Math.PI*u))*(.81+random()*.42);
      const setback=.18+random()*.43;
      const x=sx-setback*nx,z=sz-setback*nz;
      // A few beds break through the upper beach. Worn saddles are lower,
      // and a second plate occasionally emerges inland at a different angle.
      const gap=random(), primary=gap>.17;
      if(primary) {
        const length=(.38+.29*random())*prominence;
        const width=(.23+.21*random())*prominence;
        const high=(gap>.69?.40+.24*random():.15+.19*random())*prominence;
        const strike=heading+(random()-.5)*1.12;
        boulder(x,z,length,width,high,strike);
        if(gap>.56) {
          const split=length*(.41+.37*random());
          boulder(x+tx*split-nx*width*.62,z+tz*split-nz*width*.62,
            length*.78,width*.81,high*(.61+.30*random()),strike+(random()-.5)*.94);
        }
      }
      const talus=2+Math.floor(random()*5);
      for(let j=0;j<talus;j++) {
        const seaward=(random()*.77-.15)*prominence;
        const along=(random()-.5)*1.42*prominence;
        const scale=prominence*(.075+.25*random()**2);
        boulder(x+nx*seaward+tx*along,z+nz*seaward+tz*along,scale*(1.15+.57*random()),
          scale*(.65+.42*random()),scale*(.30+.76*random()),heading+(random()-.5)*2.9);
      }
    }
  }
  return vertices;
}
