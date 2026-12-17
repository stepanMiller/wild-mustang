// The ground is sampled on the original game's 2.625 m grid. Follow the
// rendered triangles, including their diagonal, so boards do not disappear
// under a steep bank. The walkable ford and the horse physics stay intact.
function groundY(hAt,x,z){
  const cell=420/160;
  const a=Math.floor(x/cell)*cell,d=Math.floor(z/cell)*cell;
  const u=(x-a)/cell,v=(z-d)/cell;
  return u+v<1?hAt(a,d)*(1-u-v)+hAt(a+cell,d)*u+hAt(a,d+cell)*v:
    hAt(a+cell,d+cell)*(u+v-1)+hAt(a+cell,d)*(1-v)+hAt(a,d+cell)*(1-u);
}

const {PI,cos,sin}=Math;
const timber=0x7b4738,board=0xdb8a4e,ivory=0xffebb2,gold=0xf9ae37,teal=0x167074,red=0xd74535;
const sides=[-1,1];
function deck(b,x,z,yaw,halfLength,halfWidth,lamps){
  const {hAt,at,polygon,pole}=b;
  const path=(u,v,up=0)=>{
    const px=x+u*cos(yaw)+v*sin(yaw),pz=z-u*sin(yaw)+v*cos(yaw);
    const bed=groundY(hAt,px,pz);
    // The crossing has a short span and a deck rising gently at the banks.
    // Ease the difference between the curved bed and the straight planks.
    const taper=Math.max(0,Math.abs(u)-.51);
    const top=lamps?Math.max(1.49+taper*.47,bed):bed;
    return [px,.094+up+top,pz];
  };
  at();
  const n=Math.ceil(2*halfLength/.42);
  const du=2*halfLength/n;
  const slices=lamps?16:6,dv=2*halfWidth/slices;
  for(let i=0;i<n;i++){
    const u=-halfLength+i*du,end=u+du-.021;
    for(let j=0;j<slices;j++){
      const v=-halfWidth+j*dv;
      polygon(i%3===0?0xbd6d3e:i%3===1?0xd28448:0xd99255,
        [path(u,v),path(end,v),path(end,v+dv),path(u,v+dv)]);
      polygon(timber,[path(end,v),path(end,v,-.098),path(end,v+dv,-.098),path(end,v+dv)]);
    }
  }
  for(const s of sides){
    const v=(halfWidth-.08)*s;
    for(let i=0;i<n;i++){
      const u=-halfLength+i*du;
      pole(timber,path(u,v),path(u+du,v),.096,.096,4);
    }
    if(!lamps)continue;
    for(const u of [-halfLength,halfLength]){
      pole(timber,path(u,v,-.86),path(u,v,1.68),.192,.153,6);
      pole(gold,path(u,v,1.62),path(u,v,1.76),.24,.26);
      pole(ivory,path(u,v,1.76),path(u,v,2.22),.19,.25,6,true);
      pole(teal,path(u,v,2.22),path(u,v,2.56),.37,.053);
      pole(gold,path(u,v,2.53),path(u,v,2.73),.105,.04);
    }
    // A continuous brass handhold and carved spindles. These stay low
    // enough for a clear view of the river from the saddle.
    const rim=halfLength-.32,rail=(u,h)=>{
      const p=path(u,v);
      p[1]=2.43+.41*(u/rim)**2+h;
      return p;
    };
    for(let i=0;i<=10;i++){
      const u=-rim+2*rim*i/10;
      pole(i%2?timber:teal,path(u,v,-.14),rail(u,0),.063,.072,5);
      if(i===10)continue;
      const to=u+2*rim/10;
      pole(board,rail(u,0),rail(to,0),.094,.094,6);
      pole(gold,rail(u,.078),rail(to,.078),.028,.028,5,true);
    }
  }
}

function poppies(b,circle){
  const {at,polygon,rand,hAt}=b;
  for(let i=0;i<104;i++){
    const a=i*2.4,r=8.1+rand()*1.14;
    const x=circle?-48+cos(a)*r:-39+cos(a)*1.32+sides[i%2]*2.46;
    const z=circle?12+sin(a)*r:26+rand()*19;
    const h=.47+rand()*.51;
    at(x,hAt(x,z),z,a);
    polygon(0x478448,[[-.04,-.1,0],[.047,-.1,0],[.089,h,0]]);
    polygon(0x648840,[[.015,h*.12,0],[.04,h*.76,.32],[.085,h*.52,0]]);
    for(const s of sides){
      polygon(i%3?0xe6433b:0xff8063,
        [[.08,h-.11,0],[s*.15,h+.12,-.196],[s*.29,h+.165,0],[s*.17,h+.145,.18]]);
    }
    polygon(gold,[[-.05,h,0],[.05,h+.16,0],[.15,h,.04]]);
  }
}

// A tiny carved horse appears where Alex and Veter agree to meet.
function carving(b,x,z,angle){
  const {at,pole,rock,box,hAt}=b;
  at(x,hAt(x,z),z,angle);
  box(timber,0,.65,0,.49,2.3,.47);
  box(teal,0,1.72,0,2.35,.31,.77);
  box(gold,0,1.92,0,2.5,.124,.87);
  for(const s of sides){
    for(const q of sides){
      pole(board,[s*.48,2.46,q*.14],[s*.63,1.96,q*.14],.082,.052);
    }
    pole(board,[.89,3.24,s*.09],[.91,3.56,s*.13],.078,.015);
    rock(timber,.91,3.25,s*.175,.046,.049,.034);
  }
  rock(0xe8a960,0,2.6,0,.86,.36,.274);
  pole(board,[.48,2.62,0],[.81,3.25,0],.269,.164);
  pole(board,[.77,3.26,0],[1.24,3.04,0],.211,.129);
  pole(timber,[.31,2.76,0],[.76,3.33,0],.119,.137);
  pole(timber,[-.66,2.74,0],[-1.16,2.3,0],.151,.074);
}

function parade(b){
  const {at,pole,hAt,polygon}=b;
  // Pairs of festival lanterns flank the street, outside the riding line.
  for(const s of sides)for(const z of [-32.5,-25,-19,-11.5]){
    const x=22+s*6.75;
    at(x,hAt(x,z),z);
    pole(timber,[0,-.25,0],[0,4.92,0],.115,.068,6);
    for(let j=0;j<3;j++){
      const h=2.67+j*.82;
      pole(j%2?red:gold,[0,h,0],[0,h+.5,0],.289,.31,7,true);
      pole(timber,[0,h+.47,0],[0,h+.61,0],.323,.268,7);
      polygon(j%2?teal:red,[[0,h+.6,0],[s*1.36,h+.55,.31],[s*1.12,h+.19,.24],[s*1.31,h-.02,.22],[0,h,0]]);
    }
  }
}

function nameplate(b){
  const {at,hAt,box,pole}=b;
  // Five engraved wooden letters on each side of the cab.
  const letters=[
    [[0,0,0,1],[0,1,.8,1],[.8,1,.8,.5],[0,.5,1,.5],[1,.5,1,0],[1,0,0,0]],
    [[0,0,0,1],[0,1,1,1],[0,.5,.8,.5],[0,0,1,0]],
    [[0,1,1,1],[.5,1,.5,0]],
    [[0,0,0,1],[0,1,1,1],[0,.5,.8,.5],[0,0,1,0]],
    [[0,0,0,1],[0,1,1,1],[1,1,1,.5],[1,.5,0,.5]]
  ];
  for(const s of sides){
    at(44+s*1.446,hAt(44,37)+2.94,34,s*PI/2);
    box(gold,0,0,0,2.33,.796,.102);
    box(red,0,0,.055,2.22,.71,.049);
    letters.forEach((glyph,i)=>{
      const p=(u,v)=>[(i-2)*.42+(u-.5)*.261,(v-.5)*.52,.102];
      for(const [u,v,r,t] of glyph)pole(ivory,p(u,v),p(r,t),.031,.031,5,true);
    });
  }
}

function jump(b,x,z,kind){
  const {at,hAt,pole,rock}=b;
  if(kind==='bar'){
    at();
    const ends=sides.map(s=>[x+s*2.26,hAt(x+s*2.26,z)+.54,z]);
    for(const [px,h,pz] of ends)pole(timber,[px,h-.91,pz],[px,h+.36,pz],.11);
    const point=f=>[x+(f-.5)*4.52,ends[0][1]*(1-f)+ends[1][1]*f,z];
    for(let j=0;j<9;j++)pole(j%2?ivory:red,point(j/9),point((j+1)/9),.115);
  }else{
    for(let i=-3;i<=3;i++){
      const px=x+i*.59;
      at(px,hAt(px,z),z,i*.37);
      rock(kind==='step'?0xd57349:0x9a6b62,0,.064,0,.68,.34+.25*cos(i*.7)**2,.45);
      if(i%2===0)rock(0xffce75,0,.463,0,.24,.177,.215);
    }
  }
}

function wheel(b){
  const {at,pole,box,flush,hAt}=b;
  at();
  for(let j=0;j<12;j++){
    const a=j*PI/6;
    const pos=u=>[1.18*sin(u),1.18*cos(u),0];
    pole(timber,pos(a),pos(a+PI/6),.092);
    pole(board,[0,0,0],pos(a),.081,.062,4);
    box(board,...pos(a),.19,.235,.65,[0,0,-a]);
  }
  pole(gold,[0,0,-.31],[0,0,.31],.34,.34,10);
  pole(timber,[0,0,.31],[0,0,.345],.097,.097,10);
  const mesh=flush('LevsWheel');
  return (t,choice)=>{
    mesh.visible=choice===0||choice===1;
    if(!mesh.visible)return;
    const river=choice===1;
    if(mesh.userData.positionChoice!==choice){
      const x=river?-19.75:42.16,z=river?3:30;
      mesh.position.set(x,hAt(x,z)+1.2,z);
      mesh.rotation.y=river?2.69:-PI*.5;
      mesh.userData.positionChoice=choice;
    }
    mesh.rotation.z=(river ? .52 : 1.17)*t;
  };
}

// All static story consequences share one mesh. Selecting an alternative
// rewrites only its small index buffer, never the vertices or the materials.
export function storyPlaces(b){
  const {at,box,pole,hAt,polygon,flush,indexCount,riverX}=b;
  const turn=wheel(b);
  const parts=[];
  const add=(name,when,build)=>{
    at();
    const start=indexCount();
    build();
    parts.push({name,when,start,end:indexCount()});
  };
  add('poppies',(_,c)=>c.water===1,()=>poppies(b,false));
  add('fortBar',(s,c)=>s.index===17&&c.gate===0,()=>jump(b,58,13.2,'bar'));
  add('signal',(_,c)=>c.gate===1,()=>{
    at(58,hAt(58,0),0);
    for(const side of sides){
      const x=4.17*side;
      pole(timber,[x,5.6,0],[x,8.09,0],.079);
      polygon(0x1fa681,[[x,8.09,0],[x+1.55*side,7.87,.22],[x,6.85,0]]);
      pole(gold,[x,8.08,0],[x,8.29,0],.143);
    }
  });
  add('ridgeStep',(s,c)=>s.index===31&&c.pass===0,()=>jump(b,-57,-43.8,'step'));
  add('ridgeDeck',(_,c)=>c.pass===1,()=>deck(b,-57,-54,-PI/2,5.1,1.31,false));
  add('bell',(_,c)=>c.load===0,()=>{
    at(26.7,hAt(26.7,41.6),41.6,PI/4);
    for(const side of sides)box(timber,1.12*side,1.61,0,.23,4.12,.23);
    box(board,0,3.72,0,2.98,.29,.38);
    pole(gold,[0,2.11,0],[0,2.43,0],.843,.56,14);
    pole(gold,[0,2.42,0],[0,3.24,0],.57,.38,14);
    pole(timber,[0,1.89,0],[0,3.76,0],.118);
    pole(gold,[0,1.81,0],[0,1.99,0],.195);
  });
  add('timber',(_,c)=>c.load===1,()=>{
    at(29,hAt(29,30),30,.41);
    for(let k=0;k<4;k++)for(let j=k;j<4;j++){
      const y=.298+.425*k,z=(j-1.5-.5*k)*.51;
      pole(board,[-2,y,z],[2,y,z],.256,.256,8);
      for(const s of sides)pole(ivory,[s*2,y,z],[s*2.02,y,z],.18);
    }
  });
  add('fragment',s=>s.index===49,()=>jump(b,-57,-43.8,'fragment'));
  add('bridge',s=>s.index>=53,()=>deck(b,riverX?.(-6)??-10.8,-6,.71,2.16,3.85,true));
  add('carvingRock',(_,c)=>c.gift===0,()=>carving(b,-51,-50,0));
  add('carvingTown',(_,c)=>c.gift===1,()=>carving(b,28.6,-16.5,-PI*.59));
  add('parade',s=>s.chapter===10||s.ending==='town',()=>parade(b));
  add('trainName',s=>s.ending==='rail',()=>nameplate(b));
  add('ring',s=>s.ending==='wild',()=>poppies(b,true));
  const mesh=flush('StoryPlaces');
  const index=mesh.geometry.index,source=index.array.slice();
  const empty={};
  let previous=-1;
  return (t,state=empty)=>{
    const choices=state.choices||empty;
    turn(t,choices.wheel);
    let mask=0;
    for(let i=0;i<parts.length;i++)if(parts[i].when(state,choices))mask|=1<<i;
    if(mask===previous)return;
    previous=mask;
    const shown=[];
    let count=0;
    for(let i=0;i<parts.length;i++){
      if(!(mask&(1<<i)))continue;
      const part=parts[i];
      shown.push(part.name);
      index.array.set(source.subarray(part.start,part.end),count);
      count+=part.end-part.start;
    }
    mesh.userData.shown=shown;
    mesh.visible=count>0;
    index.needsUpdate=true;
    mesh.geometry.setDrawRange(0,count);
  };
}
