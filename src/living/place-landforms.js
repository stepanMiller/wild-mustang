import { crownGeometry, foliageMaterial, prairiePatches } from '../prairie-plants.js';
const {PI,sin,cos}=Math;
const side=[-1,1];
const stem=0x556b43,oak=0x623f3e, golden=0xffb73b;
function tree(b,x,z,s,season,canopies){
  const {at,hAt,pole,rand,point}=b;
  const shades=season?[0x927148,0xad8050,0xb49459,0xd2a757,0xc4a365]:[0x586747,0x667a51,0x74825a,0x8f9a61,0x9ba56d];
  at(x,hAt(x,z),z,rand()*6);
  pole(oak,[0,-.38,0],[.37*s,s*4.9,0],s*.42,s*.17);
  for(let j=0;j<6;j++){
    const u=j*2.4;
    const cx=s*cos(u)*(j===5?0:1.52),cz=s*sin(u)*(j===5?0:1.52);
    const cy=s*(4.62+.39*j);
    pole(oak,[.22*s,2.38*s,0],[cx,cy,cz],s*.17,s*.085,5);
    canopies.push({p:point(cx,cy,cz),a:u,s:[2.15*s,1.8*s,1.95*s],color:shades[j%3]},
      {p:point(cx-s*.4,cy+s*.75,cz+s*.19),a:u+1.5,s:[1.85*s,1.51*s,1.73*s],color:shades[j%2+3]});
  }
}
// The meadow and canyon occupy large districts. The workshop bakes their
// opaque geometry once; small index lists give each sector a tight frustum
// bound while sharing the same vertex positions and colours.
function splitLandform(T,mesh,cellSize) {
  const geometry=mesh.geometry,p=geometry.attributes.position,idx=geometry.index.array;
  const cells=new Map(),point=new T.Vector3();
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2];
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
    const key=Math.floor(x/cellSize)+','+Math.floor(z/cellSize);
    if(!cells.has(key))cells.set(key,{indices:[],bounds:new T.Box3()});
    const cell=cells.get(key);
    cell.indices.push(a,b,c);
    for(const vertex of [a,b,c])cell.bounds.expandByPoint(point.fromBufferAttribute(p,vertex));
  }
  let first=true;
  for(const cell of cells.values()){
    const local=new T.BufferGeometry();
    for(const [name,attr] of Object.entries(geometry.attributes))local.setAttribute(name,attr);
    local.setIndex(cell.indices);
    local.boundingSphere=cell.bounds.getBoundingSphere(new T.Sphere());
    if(first){mesh.geometry=local;first=false;}
    else {const sector=new T.Mesh(local,mesh.material);sector.name=mesh.name+'Sector';mesh.add(sector);}
  }
  geometry.dispose();
  return mesh;
}
function addCanopies(T, parent, canopies) {
  const leaves=new T.InstancedMesh(crownGeometry(),foliageMaterial(),canopies.length);
  leaves.name='CottonwoodBoughs';
  const pose=new T.Object3D(), tint=new T.Color();
  canopies.forEach(({p,a,s,color},i)=>{
    pose.position.fromArray(p);pose.rotation.set(.04,a,.08);
    pose.scale.fromArray(s);pose.updateMatrix();
    leaves.setMatrixAt(i,pose.matrix);
    leaves.setColorAt(i,tint.setHex(color).convertSRGBToLinear());
  });
  parent.add(prairiePatches(leaves,14));
}
export function meadow(b){
  const canopies=[];
  const {hAt,at,rand,rock,polygon,pole,flush}=b;
  for(const [x,z,s] of [[-66,5,1.44],[-60,2,.9],[-63,23,1.12],[-34,28,1.36],[-38,-2,1.13]])tree(b,x,z,s,true,canopies);
  // Wildflowers in drifts, with folded petals and a narrow colour accent.
  for(let k=0;k<36;k++){
    const angle=k*2.4,r=9+rand()*14;
    const cx=-48+r*sin(angle),cz=12+r*cos(angle);
    const colour=[0xee5347,0xffedbb,0xc795eb,0xf2a23e,0xf4c736][k%5];
    for(let i=0;i<15;i++){
      const x=cx+rand()*5-2.5,z=cz+rand()*4-2;
      const s=.58+rand()*.77,w=s*(k%2?.188:.125),h=s*(.52+rand()*.37);
      at(x,hAt(x,z),z,rand()*6.28);
      polygon(stem,[[-.034,0,0],[.018,0,0],[.123,h,0],[.075,h,0]]);
      polygon(0x8c913f,[[.04,.15,0],[.04,.35,.33],[.12,.3,.08]]);
      for(let j=0;j<4;j++){
        const a=j*PI*.5;
        polygon(colour,[[.1,h,0],[.1+sin(a-.7)*w,h+w*.39,cos(a-.7)*w],
          [.1+sin(a)*w*1.22,h+w*.76,cos(a)*w*1.22],[.1+sin(a+.7)*w,h+w*.39,cos(a+.7)*w]]);
      }
      polygon(golden,[[.1-w*.54,h+.039,0],[.1,h+w*.97,0],[.1+w*.54,h+.039,0]]);
    }
  }
  // A surviving split-rail fence gives way to open ground half way up the hill.
  for(let i=0;i<7;i++){
    const x=-57-i*1.82,z=23+2.15*i,ground=hAt(x,z);
    at(x,ground,z);
    pole(oak,[0,-.18,0],[.11,1.46,0],.132,.114,5);
    if(i!==6){
      const dy=hAt(x-1.82,z+2.15)-ground;
      for(const y of [.58,1.14])pole(0xae7a54,[0,y,0],[-1.82,y+dy,2.15],.117,.134,4);
    }
  }
  // Salt lick under a rocky red outcrop.
  for(let i=0;i<6;i++){
    const x=-58-i*1.23,z=2.28;
    at(x,hAt(x,z),z);
    rock(i%2?0xe4c299:0x908798,0,.33,0,1.31,.84+rand(),1.17,[0,i,.4]);
  }
  addCanopies(b.T,splitLandform(b.T,flush('Wildflowers'),13),canopies);
}

export function canyon(b){
  const {at,pole,hAt,rock,block,flush,rand}=b;
  const bands=[0x854344,0xa94e39,0xc85a3b,0xe8965b,0xaa4c39,0xc6623e,0xf1a766];
  function hoodoo(x,z,r,top){
    const level=hAt(x,z);
    const height=top-level;
    const steps=[[-Math.max(.2,1.32*r/Math.max(1,height)),1.27],[.175,1.32],[.31,.98],[.339,1.01],[.76,.67],[.829,.77],[.94,.76],[1,.93]];
    at(x,level,z,rand()*PI);
    for(let k=0;k<steps.length-1;k++){
      const [a,ra]=steps[k],[d,rd]=steps[k+1];
      pole(bands[k],[0,height*a,0],[0,height*d,0],r*ra,r*rd,8);
    }
    block(x,z,r*1.14,height);
  }
  // Pillars meet a single tilted, weather-worn arch over a rideable tunnel.
  hoodoo(-66,-55,3.39,35.5);
  hoodoo(-48,-55,3.6,31.8);
  at();
  const ridge=t=>[-66+18*t,33.66-3.6*t+4.2*Math.sin(t*PI),-55+.7*Math.sin(t*PI)];
  for(let i=0;i<12;i++){
    const p=ridge(i/11);
    rock(i%2?0xc9643b:0xd47543,...p,2.24,1.96,2.11,[.04,i*.7,.16]);
    rock(i%2?0xef9c58:0xeb9754,p[0],p[1]+1.1,p[2],2.16,1.34,2.12,[.04,i*.7,.16]);
  }
  for(const [x,z,w,h] of [[-70,-30,4,10],[-73,-38,3,14],[-75,-61,2.68,10],[-38,-64,5,24],
    [-49,-70,3,14],[-77,-75,5,14],[-45,-31,3,10],[-42,-35,2,13],[-37,-26,2,9],[-81,-49,3,16]]){
    hoodoo(x,z,w,hAt(x,z)+h);
  }
  for(let i=0;i<34;i++){
    const x=-57+side[i%2]*(11+rand()*13),z=-72+rand()*46;
    if(Math.abs(z+45)<4)continue;
    at(x,hAt(x,z),z,rand()*6.27);
    const s=.45+rand()*.69;
    rock(bands[i%7],0,0,0,s,s*.92,s*1.45,[0,i,.27]);
    // Forked columnar cacti with a small crimson flower.
    if(i%3===0){
      pole(0x296960,[0,0,0],[0,2.86,0],.26,.189);
      for(const a of side){
        const h=1.39+.33*a;
        pole(0x357762,[0,h,0],[a*.635,h+.23,0],.18,.15);
        pole(0x38876a,[a*.635,h+.19,0],[a*.68,h+.97,0],.16,.13);
      }
      rock(0xfc5347,0,2.84,0,.235,.275,.21);
    }
  }
  splitLandform(b.T,flush('RedArch'),18);
}

export function spring(b){
  const canopies=[];
  const {at,hAt,rock,box,pole,polygon,flush,rand}=b;
  for(const [x,z,s] of [[-50,38,1.28],[-52,41,1.04],[-50,56,1.22],[-55,59,1.46],[-45,66,1.64],
    [-26,64,1.27],[-22,59,1.12],[-26,38,1.43],[-24,34,1.03]])tree(b,x,z,s,false,canopies);
  const x=-30,z=59,y=hAt(x,z)+.36;
  at(x,y,z);
  // Low pool with amber stones, falling ribbons and spray at the foot.
  pole(0x36888a,[0,-.41,0],[0,0,0],4.35,4.1,24);
  pole(0x4bb1a5,[0,-.09,.03],[0,.013,.03],3.3,3.17,24);
  for(let i=0;i<30;i++){
    const a=i*PI/15;
    const dx=4.16*sin(a),dz=4.13*cos(a);
    const h=cos(a)>.62?(i%2?3.6:2.94):(.21+rand()*.31);
    rock([0x65778a,0x8c9a94,0xb0a089][i%3],dx,-.16,dz,1.3,h+.45,1.41,[0,a,.11]);
    if(h>1)rock(0x789453,dx,h-.37,dz,1.16,.74,1.35,[.22,a,.11]);
  }
  for(let i=-2;i<=2;i++){
    const h=3.72-.187*Math.abs(i);
    box(i%2?0x9cdcf2:0x81cae5,i*.395,h*.5,2.22,.42,h,.27,[.21,0,0],true);
    rock(0xc0edeb,i*.45,.15,1.67,.559,.27,.58);
  }
  for(let i=0;i<8;i++){
    const dx=2.22*cos(i*1.71),dz=1.53*sin(i*1.74)-.73;
    pole(0x62985b,[dx,.016,dz],[dx,.059,dz],.45,.39);
    if(i%3===1)rock(0xffbdbe,dx,.136,dz,.18,.23,.17);
  }
  addCanopies(b.T,splitLandform(b.T,flush('SpringPool'),15),canopies);
  at();
  for(let i=0;i<19;i++){
    const dx=sin(i*1.8)*(i%3+1)*.54,dz=cos(i*1.67)*.49;
    const h=.12+rand()*.34;
    polygon(0xd1fff8,[[dx,h,dz],[dx+.1,h+.2,dz],[dx-.093,h+.09,dz+.1]]);
  }
  const spray=flush('SpringSpray');
  return t=>spray.position.set(x,y+.1+.1*sin(t*5),z+1.33+.14*sin(t*4));
}

export function ford(b){
  const {at,hAt,box,pole,polygon,block,flush,label}=b;
  const x=-22,z=3;
  const h=hAt(x,z);
  at(x,h,z,PI);
  pole(0xc88a57,[0,-1,0],[0,6.42,0],2.08,1.09,12);
  pole(0x8a3935,[0,6.38,0],[0,8.17,0],1.82,.16,12);
  pole(0x693934,[0,5.95,0],[0,6.47,0],1.39,1.39,12);
  box(oak,0,.84,2,.98,2.41,.33);
  box(golden,0,3.11,1.74,.76,.88,.17,null,true);
  for(const y of [2.17,4.84])pole(oak,[0,y,0],[0,y+.1,0],2.13-y*.15);
  block(x,z,1.89,7.98);
  for(const [px,pz,angle] of [[-19,-9,1.13],[-3,-3,-1.94]]){
    at(px,hAt(px,pz),pz,angle);
    box(oak,0,1.23,0,.21,3.46,.21);
    box(0x86503b,0,2.55,0,2.68,.846,.2,[0,0,.038]);
    for(const back of [false,true])label('БРОД',0,2.55,.126,2.29,.69,back);
    pole(golden,[0,2.97,0],[0,3.26,0],.142,.154,8,true);
  }
  flush('Ford');
  at();
  for(let i=0;i<4;i++){
    const a=i*PI*.5;
    const offset=(r,d)=>[r*sin(a)+d*cos(a),r*cos(a)-d*sin(a),0];
    pole(oak,[0,0,0],offset(4.61,0),.091,.064,6);
    polygon(0xffdd9f,[offset(.89,.09),offset(4.52,.09),offset(4.52,1.06),offset(1.15,.72)]);
    for(let j=0;j<5;j++)pole(0xa96c42,offset(1.11+j*.78,0),offset(1.11+j*.78,.7+j*.098),.037,.026,4);
  }
  pole(golden,[0,0,-.45],[0,0,.25],.33);
  const blades=flush('Windmill');
  blades.position.set(x,h+6.19,z-2.21);
  return t=>{blades.rotation.z=.26*t+.42};
}
