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
    // A level central span, with the bank ends pitched up the grade.
    // The top clears the original triangle mesh under the entire plank.
    const taper=Math.max(0,Math.abs(u)-.82);
    const top=lamps?Math.max(1.96+taper*.515,bed):bed;
    return [px,.104+up+top,pz];
  };
  at();
  const n=Math.ceil(2*halfLength/.42);
  const du=2*halfLength/n;
  const slices=lamps?8:6,dv=2*halfWidth/slices;
  const corners=new Float32Array(n*slices*4);
  for(let i=0;i<n;i++){
    const u=-halfLength+i*du,end=u+du-.021;
    for(let j=0;j<slices;j++){
      const v=-halfWidth+j*dv;
      const plank=[path(u,v),path(end,v),path(end,v+dv),path(u,v+dv)];
      for(let corner=0;corner<4;corner++)corners[4*(i*slices+j)+corner]=plank[corner][1];
      polygon(i%3===0?0xbd6d3e:i%3===1?0xd28448:0xd99255,plank);
      const drop=lamps&&i===n-1?-1.16:-.15;
      polygon(timber,[plank[1],path(end,v,drop),path(end,v+dv,drop),plank[2]]);
      if(lamps&&i===0)polygon(timber,[plank[0],path(u,v,-1.16),path(u,v+dv,-1.16),plank[3]]);
    }
  }
  if(lamps)for(const s of sides){
    const u=halfLength*s;
    const lip=v=>{
      const p=path(u+.73*s,v);
      p[1]=groundY(hAt,p[0],p[2])+.046;
      return p;
    };
    for(let j=0;j<slices;j++){
      const v=-halfWidth+j*dv;
      polygon(board,[path(u,v),path(u,v+dv),lip(v+dv),lip(v)]);
    }
  }
  for(const s of sides){
    const v=(halfWidth-.08)*s;
    for(let i=0;i<n;i++){
      const u=-halfLength+i*du;
      pole(timber,path(u,v),path(u+du,v),.096,.096,4);
      if(lamps)polygon(timber,[path(u,v),path(u+du,v),path(u+du,v,-.79),path(u,v,-.79)]);
    }
    if(!lamps)continue;
    for(const u of [-halfLength,halfLength]){
      pole(timber,path(u,v,-1.13),path(u,v,.58),.175,.131,6);
      pole(gold,path(u,v,.54),path(u,v,.64),.184,.206);
      pole(ivory,path(u,v,.64),path(u,v,.96),.147,.182,6,true);
      pole(teal,path(u,v,.96),path(u,v,1.16),.243,.046);
      pole(gold,path(u,v,1.15),path(u,v,1.25),.081,.028);
    }
    // A continuous brass handhold and carved spindles. These stay low
    // enough for a clear view of the river from the saddle.
    const rim=halfLength-.32,rail=(u,h)=>{
      const p=path(u,v);
      p[1]=2.89+.43*(u/rim)**2+h;
      return p;
    };
    for(let i=0;i<=10;i++){
      const u=-rim+2*rim*i/10;
      pole(i%2?timber:teal,path(u,v,-.06),rail(u,0),.063,.072,5);
      if(i===10)continue;
      const to=u+2*rim/10;
      pole(board,rail(u,0),rail(to,0),.094,.094,6);
      pole(gold,rail(u,.078),rail(to,.078),.028,.028,5,true);
    }
  }
  // A render-only height query. Interpolate the actual plank triangles
  // under a hoof, and fade the board thickness at the transition to soil.
  return (px,pz,ground)=>{
    const u=(px-x)*cos(yaw)-(pz-z)*sin(yaw);
    const v=(px-x)*sin(yaw)+(pz-z)*cos(yaw);
    const margin=Math.min(halfLength-Math.abs(u),halfWidth-Math.abs(v));
    if(margin<-.85)return ground;
    const s=Math.max(0,Math.min(n,(u+halfLength)/du));
    const t=Math.max(0,Math.min(slices,(v+halfWidth)/dv));
    const i=Math.min(n-1,Math.floor(s)),j=Math.min(slices-1,Math.floor(t));
    const a=Math.min(1,(s-i)*du/(du-.021)),d=t-j,m=(i*slices+j)*4;
    const y=corners[m]*(1-Math.max(a,d))+corners[m+2]*Math.min(a,d)
      +corners[m+1]*Math.max(0,a-d)+corners[m+3]*Math.max(0,d-a);
    return ground+Math.max(0,y-ground)*Math.min(1,1+margin/.85);
  };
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
  const parts=[],platforms=[];
  const add=(name,when,build)=>{
    at();
    const start=indexCount();
    const height=build();
    parts.push({name,when,height,start,end:indexCount()});
  };
  add('wire',(_,c)=>c.news===1||c.storm===1,()=>{
    // The repaired telegraph runs to the siding, above the parked engine.
    const start=hAt(50,25)+7.06,end=hAt(50,49)+7.06;
    const cable=(s,f)=>[50+s*.83,start+(end-start)*f-3.18*f*(1-f),25+24*f];
    for(const s of sides)for(let i=0;i<9;i++)
      pole(timber,cable(s,i/9),cable(s,(i+1)/9),.031,.031,4);
  });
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
  add('chalk',(_,c)=>c.mail===0,()=>{
    for(let i=0;i<8;i++){
      const z=-29-1.4*i,x=-59+.33*sin(i);
      at(x,hAt(x,z),z,i);
      pole(ivory,[0,-.23,0],[0,.29,0],.43,.17,5);
    }
  });
  add('switch',(_,c)=>c.mail===1,()=>{
    at(41.3,hAt(41.3,52),52);
    box(timber,0,.18,0,.56,.71,.62);
    pole(gold,[0,.52,0],[.51,1.49,0],.091,.058,6);
    box(0x269660,.51,1.57,0,.82,.36,.28);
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
  add('windows',(_,c)=>c.storm===0,()=>{
    for(const x of [14.73,29.27])for(const z of [-32.35,-16.3,-10.4]){
      at(x,hAt(x,z),z);
      pole(timber,[0,-.27,0],[0,1.43,0],.084,.071,5);
      pole(gold,[0,1.43,0],[0,1.95,0],.24,.27,5,true);
      pole(red,[0,1.93,0],[0,2.13,0],.34,.07,5);
    }
  });
  add('fragment',s=>s.index===49,()=>jump(b,-57,-43.8,'fragment'));
  add('bridge',s=>s.index>=53,()=>deck(b,riverX?.(-6)??-10.8,-6,.71,2.16,3.85,true));
  add('cart',(_,c)=>c.span===1,()=>{
    at(44,hAt(44,62),62);
    for(const s of sides)for(const q of sides)
      pole(0x3c3a42,[s*.92,.72,q*1.39],[s*1.28,.72,q*1.39],.423,.423,8);
    box(teal,0,1.1,0,2.76,.42,4.23);
    for(let j=-2;j<=2;j++){
      box(board,j*.42,1.55,0,.403,.48,4.67);
      box(j%2?ivory:timber,j*.42,1.55,2.347,.21,.27,.02);
    }
  });
  add('bellSignal',(_,c)=>c.test===1,()=>{
    at(-3,hAt(-3,-3),-3,-1.94);
    box(teal,.19,1.52,.12,.73,.86,.34);
    for(let j=0;j<2;j++)pole(j?gold:ivory,[.19,1.34+j*.34,.29],[.19,1.34+j*.34,.41],.127,.127,7,true);
  });
  add('whistle',(_,c)=>c.call===1,()=>{
    at(44,hAt(44,37)+5.19,34);
    for(const side of sides){
      pole(gold,[side*.72,-.7,0],[side*.72,.71,0],.125,.114,6);
      pole(gold,[side*.72,.72,-.12],[side*.72,.72,.66],.079,.286,8);
      pole(timber,[side*.72,.72,.66],[side*.72,.72,.68],.245,.245,8);
    }
  });
  add('carvingRock',(_,c)=>c.gift===0,()=>carving(b,-51,-50,0));
  add('carvingTown',(_,c)=>c.gift===1,()=>carving(b,28.6,-16.5,-PI*.59));
  add('parade',s=>s.chapter===10||s.ending==='town',()=>parade(b));
  add('trainName',s=>s.ending==='rail',()=>nameplate(b));
  add('ring',s=>s.ending==='wild',()=>poppies(b,true));
  const mesh=flush('StoryPlaces');
  const index=mesh.geometry.index,source=index.array.slice();
  const empty={};
  let previous=-1;
  function heightAt(x,z){
    let y=b.groundHeight(x,z);
    for(const platform of platforms)y=platform(x,z,y);
    return y;
  }
  function update(t,state=empty){
    const choices=state.choices||empty;
    turn(t,choices.wheel);
    let mask=0;
    for(let i=0;i<parts.length;i++)if(parts[i].when(state,choices))mask|=1<<i;
    if(mask===previous)return;
    previous=mask;
    const shown=[];
    platforms.length=0;
    let count=0;
    for(let i=0;i<parts.length;i++){
      if(!(mask&(1<<i)))continue;
      const part=parts[i];
      shown.push(part.name);
      if(part.height)platforms.push(part.height);
      index.array.set(source.subarray(part.start,part.end),count);
      count+=part.end-part.start;
    }
    mesh.userData.shown=shown;
    mesh.visible=count>0;
    index.needsUpdate=true;
    mesh.geometry.setDrawRange(0,count);
  }
  return {update,heightAt};
}
