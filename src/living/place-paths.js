import {prairieMap} from '../prairie-maps.js';

const routes=[
  // Junctions stay on the axes of the fort gates. The two river crossings
  // coincide with the shallow fords in game.js, at z = -6 and z = 60.
  [7,[[22,-40],[22,-22],[22,-5]]],
  [5,[[4,-22],[22,-22],[41,-22]]],
  [3.8,[[41,-22],[55,-20],[58,-14],[58,12],[58,31],[54,44],[34,45]]],
  [3.3,[[22,-5],[23,4],[34,12],[58,12],[76,12]]],
  [3.6,[[34,12],[35,21],[34,29],[34,45],[32,52],[22,60],[3,60],[-13,60],[-22,55],[-39,49]]],
  [3.6,[[4,-22],[2,-16],[1,-6],[-10,-6],[-28,-6],[-39,4],[-48,12]]],
  [3,[[-48,12],[-45,23],[-39,34],[-39,49]]],
  [2.75,[[-28,-6],[-33,-15],[-47,-21],[-57,-28],[-57,-45],[-57,-62],[-62,-72]]],
  [2.5,[[-48,12],[-55,3],[-56,-13],[-57,-28]]],
  [2.7,[[27,36],[34,36],[40,32]]],
  [2.2,[[-39,49],[-34,51],[-30,55]]],
];

function signs(b,cameraBounds){
  const {at,point,box,pole,polygon,label,hAt,flush}=b;
  // Leave the western shoulder clear where riders turn from town to the ford.
  // Each painted arrow points along the local horizontal.
  for(const [x,z,yaw,left,right] of [
    [3,-27,.21,'БРОД','ГОРОД'],[37,15,Math.PI,'ФОРТ','ВОКЗАЛ'],
    [-31,-9,Math.PI*.5,'ДОЛИНА','АРКА'],[-43,25,Math.PI*.5,'РОЩА','ДОЛИНА'],
    [29,59,Math.PI,'ВОКЗАЛ','РОЩА'],[-53,-26,-Math.PI*.5,'АРКА','ДОЛИНА']
  ]){
    at(x,hAt(x,z),z,yaw);
    pole(0x653f36,[0,-.55,0],[0,3.31,0],.139,.117);
    pole(0xffc052,[0,3.28,0],[0,3.58,0],.182,.08,7,true);
    const ground=hAt(x,z);
    cameraBounds.push({x,z,r:.19,top:ground+3.58});
    for(const s of [-1,1]){
      const y=2.36+.45*s, color=s<0?0x90392f:0x276168;
      box(color,s*.45,y,0,3.38,.84,.24);
      polygon(color,[[s*2.13,y+.59,.123],[s*2.13,y-.59,.123],[s*2.73,y,.123]]);
      for(const back of [false,true])label(s<0?left:right,s*.45,y,.137,3.04,.73,back);
      // A row of overlapping camera cylinders follows the entire arrow (its
      // back extends across the post). There is no rideable-camera clearance
      // below these low boards; the rider and quest route keep their old path.
      const near=.45-3.38/2,far=2.73,span=(far-near)/5;
      for(let i=0;i<5;i++){
        const [px,,pz]=point(s*(near+(i+.5)*span),y,0);
        cameraBounds.push({x:px,z:pz,r:Math.hypot(span*.5,.14),top:ground+y+.59});
      }
    }
  }
  flush('Wayposts');
}

export function paths(b,obstacles,cameraBounds){
  signs(b,cameraBounds);
  if(typeof document==='undefined')return;
  const {T,hAt,group,rand}=b;
  // The overlay shares all its vertices with the central 64 x 64 terrain
  // cells. Wheel ruts and shadows follow hills without thousands of decals.
  const size=168,segments=64;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d');
  c.translate(512,512);c.scale(1024/size,1024/size);
  c.lineJoin='round';c.lineCap='round';
  for(const [w,points] of routes){
    for(const [width,ink] of [[1.54,'#8a77622c'],[1.36,'#a88e7355'],[1.14,'#a98c70a8'],[.91,'#b59c7ac2']]){
      c.beginPath();c.moveTo(...points[0]);
      for(let j=1;j<points.length-1;j++){
        const [x,z]=points[j],next=points[j+1];
        c.quadraticCurveTo(x,z,(x+next[0])*.5,(z+next[1])*.5);
      }
      c.lineTo(...points[points.length-1]);
      c.lineWidth=w*width;c.strokeStyle=ink;c.stroke();
    }
    c.lineWidth=w*.67;c.strokeStyle='#806c5840';c.stroke();
    c.lineWidth=w*.5;c.strokeStyle='#c4ad8c60';c.stroke();
  }
  // Follow the carriage, not the canvas axes. A few uneven turns and paired
  // wheel impressions give the town street a scale reference from the saddle.
  for(const lane of [-1,1]){
    for(let pass=0;pass<3;pass++){
      const side=22+lane*(1.06+pass*.15);
      c.beginPath();c.moveTo(side-.14,-39);
      c.bezierCurveTo(side+1,-29,side+.1,-23,side-.42,-14);
      c.quadraticCurveTo(side-.83,-8,side+.58,-2);
      c.lineWidth=pass===0?.18:.10;
      c.strokeStyle=pass===0?'#67564060':'#ddc6a435';c.stroke();
    }
  }
  // Dust and crushed stone are clipped to the tracks.
  c.globalCompositeOperation='source-atop';
  for(let i=0;i<26000;i++){
    c.fillStyle=i%2?'#74383023':'#ffedb935';
    c.fillRect(rand()*size-size*.5,rand()*size-size*.5,.22+rand()*.4,.12+rand()*.21);
  }
  c.globalCompositeOperation='source-over';
  const shadow=c.createRadialGradient(0,0,0,0,0,1);
  shadow.addColorStop(0,'#372f28ac');shadow.addColorStop(.53,'#51443573');shadow.addColorStop(1,'#51463700');
  c.fillStyle=shadow;
  function contact(x,z,w,h){
    c.save();c.translate(x,z);c.scale(w,h);
    c.fillRect(-1,-1,2,2);c.restore();
  }
  for(const {x,z,r} of obstacles)contact(x+r*.18,z-r*.23,2.17*r,2.12*r);
  for(const x of [15.9,28.1]){
    for(const z of [-36,-7])contact(x,z,.63,.88);
  }
  for(const x of [15.35,28.65]){
    for(const z of [-27,-10.35])contact(x,z,.48,.65);
  }
  contact(44,35,2.77,10.11);
  contact(-30,59,7,6.4);
  const map=new T.CanvasTexture(canvas);map.encoding=T.sRGBEncoding;map.anisotropy=4;
  const geo=new T.PlaneGeometry(size,size,segments,segments);geo.rotateX(-Math.PI/2);
  // Outside painted tracks, shadows and junctions the decal has no pixels.
  // One mask texel per ground cell keeps the pre-existing terrain diagonals.
  const mask=c.getImageData(0,0,canvas.width,canvas.height).data;
  const occupied=new Uint8Array(segments*segments),pixels=canvas.width/segments;
  for(let row=0;row<segments;row++)for(let col=0;col<segments;col++){
    let visible=false;
    for(let y=row*pixels;y<(row+1)*pixels&&!visible;y++){
      for(let x=col*pixels;x<(col+1)*pixels;x++){
        if(mask[(y*canvas.width+x)*4+3]){visible=true;break;}
      }
    }
    occupied[row*segments+col]=visible;
  }
  const indices=[],fullIndex=geo.index.array;
  for(let row=0;row<segments;row++)for(let col=0;col<segments;col++){
    // A guard cell covers bilinear edge filtering and distant mip levels.
    let visible=false;
    for(let y=Math.max(0,row-1);y<=Math.min(segments-1,row+1);y++)
      for(let x=Math.max(0,col-1);x<=Math.min(segments-1,col+1);x++)visible ||= !!occupied[y*segments+x];
    if(visible){
      const first=(row*segments+col)*6;
      for(let i=first;i<first+6;i++)indices.push(fullIndex[i]);
    }
  }
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setY(i,hAt(pos.getX(i),pos.getZ(i)));
  geo.computeVertexNormals();
  geo.setIndex(indices);
  const material=new T.MeshLambertMaterial({map,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,alphaTest:.02});
  const grit=prairieMap(T,'mill-road-grit');
  material.onBeforeCompile=shader=>{
    shader.uniforms.roadGrit={value:grit};
    shader.fragmentShader='uniform sampler2D roadGrit;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb *= .28 + .98 * texture2D(roadGrit, vUv * 74.).r;');
  };
  const mesh=new T.Mesh(geo,material);
  mesh.receiveShadow=true;mesh.name='DirtTrails';mesh.renderOrder=-1;group.add(mesh);
}

// Sample the same quadratic centreline used by the paint brush above.
// Four chords cover each gentle bend to well within one hoof width.
const trailStrokes=routes.flatMap(([width,points])=>{
  const segments=[];
  let [x,z]=points[0];
  function line(tx,tz){
    const dx=tx-x,dz=tz-z;
    segments.push({x,z,dx,dz,lengthSq:dx*dx+dz*dz,radiusSq:width*width*.25});
    x=tx;z=tz;
  }
  for(let i=1;i<points.length-1;i++){
    const ax=x,az=z,[cx,cz]=points[i],next=points[i+1];
    const bx=(cx+next[0])*.5,bz=(cz+next[1])*.5;
    for(let j=1;j<=4;j++){
      const t=j/4,u=1-t;
      line(u*u*ax+2*u*t*cx+t*t*bx,u*u*az+2*u*t*cz+t*t*bz);
    }
  }
  line(...points[points.length-1]);
  return segments;
});

export function isDirtTrail(x,z){
  return trailStrokes.some(stroke=>{
    const rx=x-stroke.x,rz=z-stroke.z;
    const t=Math.max(0,Math.min(1,(rx*stroke.dx+rz*stroke.dz)/stroke.lengthSq));
    return (rx-t*stroke.dx)**2+(rz-t*stroke.dz)**2 < stroke.radiusSq;
  });
}
