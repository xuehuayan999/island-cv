'use strict';

const billboardOutline=[[-.49,.15],[-.45,.39],[-.23,.46],[-.10,.43],[.12,.50],[.38,.42],
    [.49,.26],[.47,.06],[.49,-.19],[.34,-.41],[.12,-.47],[-.08,-.42],
    [-.32,-.48],[-.47,-.31],[-.50,-.09]];

function coasterBillboard() {
  const frame=modelBuilder(), face=[], lettering=[];
  const w=2.36,h=1.09;
  const y=groundAt(coaster.x,coaster.z)+1.94;
  const angle=-.12,c=Math.cos(angle),s=Math.sin(angle);
  const front=[-s,0,c];
  const mint=[.34,.69,.62], blue=[.27,.53,.73], cream=[1,.88,.60];
  function world(x,b,z) {
    return [coaster.x+x*c-z*s,y+b,coaster.z+x*s+z*c];
  }
  const panelDepth=.067, outerDepth=.036, backDepth=-.068;
  const rimScale=.952;
  for(let i=0;i<billboardOutline.length;i++) {
    const [x,b]=billboardOutline[i],[u,v]=billboardOutline[(i+1)%billboardOutline.length];
    const outerA=world(x*w,b*h,outerDepth),outerB=world(u*w,v*h,outerDepth);
    const backA=world(x*w,b*h,backDepth),backB=world(u*w,v*h,backDepth);
    const A=world(x*w*rimScale,b*h*rimScale,panelDepth);
    const B=world(u*w*rimScale,v*h*rimScale,panelDepth);
    frame.quad(outerA,outerB,backB,backA,blue);
    frame.quad(A,B,outerB,outerA,cream);
    frame.triangle(world(0,0,backDepth),backA,backB,mint);
    vertex(face,world(0,0,panelDepth),front,[1,1,1],[.5,.5]);
    vertex(face,B,front,[1,1,1],[u*rimScale+.5,.5-v*rimScale]);
    vertex(face,A,front,[1,1,1],[x*rimScale+.5,.5-b*rimScale]);
  }
  function post(x,z,bottom,top,half,color) {
    const corners=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([a,b])=>[x+a*half,z+b*half]);
    const cap=[];
    for(let i=0;i<4;i++) {
      const [a,b]=corners[i],[d,e]=corners[(i+1)%4];
      frame.quad(world(a,bottom,b),world(d,bottom,e),world(d,top,e),world(a,top,b),color);
      cap.push(world(a,top,b));
    }
    frame.quad(...cap,color);
  }
  for(const x of [-.67,.67]) {
    const [wx,,wz]=world(x,0,-.055);
    const ground=groundAt(wx,wz)-y;
    post(x,-.055,ground-.09,ground+.075,.105,blue);
    post(x,-.055,ground+.025,-.32,.060,mint);
    post(x,-.057,-.56,-.34,.082,blue);
  }
  // Successive alpha-cut letter layers form short raised sides above the sign face.
  for(let layer=0;layer<=10;layer++){
    const depth=panelDepth-.001+layer*.0042;
    const tint=layer===10?[1,1,1]:[.38,.26,.23];
    const points=[
      [world(-w/2,-h/2,depth),[0,1]],[world(w/2,-h/2,depth),[1,1]],
      [world(w/2,h/2,depth),[1,0]],[world(-w/2,h/2,depth),[0,0]]
    ];
    for(const i of [0,1,2,0,2,3]) vertex(lettering,points[i][0],front,tint,points[i][1]);
  }
  return {frame:frame.vertices,face,lettering};
}

function coasterBillboardArtwork() {
  const canvases=[document.createElement('canvas'),document.createElement('canvas')];
  for(const canvas of canvases) {canvas.width=1024;canvas.height=512;}
  const base=canvases[0].getContext('2d'), type=canvases[1].getContext('2d');
  const enamel=base.createLinearGradient(100,40,960,480);
  enamel.addColorStop(0,'#fff1b7');
  enamel.addColorStop(.59,'#ffdb69');
  enamel.addColorStop(1,'#f6bd55');
  base.fillStyle=enamel;
  base.fillRect(0,0,1024,512);
  function sparkle(x,y,r,color) {
    base.fillStyle=color;
    base.beginPath();
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,d=i%2?r*.27:r;
      base.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d);
    }
    base.closePath();base.fill();
  }
  sparkle(130,115,31,'#39a4b5');sparkle(871,106,34,'#f48c64');
  sparkle(890,394,36,'#3caeaf');sparkle(145,382,26,'#fff5d5');
  base.strokeStyle='#38a8b2';base.lineWidth=15;base.lineCap='round';
  base.beginPath();base.moveTo(346,394);base.quadraticCurveTo(543,427,730,364);base.stroke();
  const letters=[['飞',193,266,168,-.13,'#34b3ce'],['跃',373,283,180,.07,'#53b99b'],
    ['奶',547,272,177,-.07,'#fff5bf'],['蛙',728,276,181,.10,'#fff3aa'],['！',903,259,128,.16,'#ec7a61']];
  type.textAlign='center';type.textBaseline='middle';type.lineJoin='round';
  for(const [character,x,y,size,tilt,color] of letters) {
    type.save();type.translate(x,y);type.rotate(tilt);
    type.font='900 '+size+'px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
    type.strokeStyle='#244662';type.lineWidth=22;
    type.strokeText(character,0,0);type.fillStyle=color;type.fillText(character,0,0);
    type.restore();
  }
  return canvases;
}
