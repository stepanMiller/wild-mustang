import {attachAlex} from '../characters/alex.js';
import {attachCharacters} from '../characters/characters.js';
import {dress} from './cast-art.js';
import {planPath} from './path.js';

const horses={
  dawn:[.99,0xc77837],spark:[.89,0xb05427],cloud:[.96,0xe5d8ca],
  bell:[.56,0xc27d45],ash:[1.02,0x64576a],riverhorse:[.95,0x985335],
};
// Local work rounds, relative to each one's district. Ray and Lev start at
// the office and shop corners. Tom walks the platform beside the engine.
const rounds={
  ray:[[-4,5],[-2,1],[3,3],[0,6]],lev:[[4,-6],[4,-2],[1,-2],[4,-3]],
  rose:[[4,5],[3,-1],[-3,-3],[4,1]],sam:[[-5,-5],[-4,-1],[0,-4],[-3,-7]],
  ben:[[-1,-4],[3,-3],[2,-5],[-2,-6]],may:[[5,2],[2,5],[-3,1],[0,3]],
  captain:[[-3,0],[0,4],[4,0],[0,-5]],dan:[[3,-3],[2,0],[-2,4],[4,2]],
  joe:[[-4,4],[-2,1],[1,-4],[-3,-2]],tom:[[5,-4],[5,0],[4,4],[6,-1]],
  nell:[[-4,-5],[-1,-2],[-3,1],[-4,-2]],june:[[2,1],[1,4],[4,3],[3,-2]],
  mira:[[-2,-3],[4,-1],[1,4],[-4,1]],eli:[[4,4],[-1,4],[-5,0],[2,-3]],
  alex:[[0,2],[3,1],[3,-4],[-2,-1]],
  dawn:[[-4,-4],[-1,-6],[4,-4],[0,-1]],spark:[[4,3],[2,-2],[6,-3],[6,2]],
  cloud:[[5,-5],[-2,-4],[-6,-1],[-3,2]],ash:[[-6,0],[-4,4],[2,4],[2,-2]],
  riverhorse:[[-3,3],[-5,1],[0,2],[4,2]],bell:[[0,5],[-2,4],[3,5],[6,5]],
};
const travelModes=new Set(['follow','race','herd']);
const distance=(p,x,z)=>Math.hypot(p.x-x,p.z-z);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Soft contact under every visible character in one transparent draw.
function shadows(T,group,count){
  const g=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const data=new Uint8Array(32*32*4);
  for(let i=0;i<32*32;i++){
    const u=(i%32-15.5)/16,v=((i>>5)-15.5)/16;
    data.set([255,255,255,Math.round(141*Math.max(0,1-u*u-v*v)**2)],i*4);
  }
  const tex=new T.DataTexture(data,32,32,T.RGBAFormat);
  tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;
  const m=new T.MeshBasicMaterial({map:tex,color:0x402131,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const mesh=new T.InstancedMesh(g,m,count);
  mesh.name='ResidentShadows';mesh.frustumCulled=false;mesh.renderOrder=2;
  group.add(mesh);
  const matrix=new T.Matrix4(),scale=new T.Vector3();
  return {
    reset(){mesh.count=0;},
    add(actor,horse,slope){
      const w=actor.scale.y;
      scale.set(horse?3.8*w:1.85*w,1,horse?6.2*w:1.55*w);
      matrix.compose(actor.position,slope,scale); matrix.elements[13]+=.043;
      mesh.setMatrixAt(mesh.count++,matrix);
    },
    flush(){mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=true;},
    dispose(){mesh.dispose?.();tex.dispose();m.dispose();g.dispose();},
  };
}

// Preserve the painted blaze, grain, lashes and mane when applying the two
// cool-coloured coats. Colours are linear, as in horse-surface.
function recolor(entry){
  const {id}=entry.actor.userData;
  if(id!=='ash'&&id!=='cloud')return;
  const {color,motion}=entry.rig.getObjectByName('HorseSkin').geometry.attributes;
  for(let i=0;i<color.count;i++){
    const r=color.getX(i),g=color.getY(i),b=color.getZ(i);
    if(motion.getW(i)!==0||r<.061||r<1.28*g||r<b)continue;
    const shade=id==='ash'?Math.min(.29,.36*r):Math.min(.92,.99*Math.sqrt(r));
    if(id==='ash')color.setXYZ(i,shade*.77,shade*.75,shade);
    else color.setXYZ(i,shade,shade*.941,shade*.894);
  }
  color.needsUpdate=true;
}

function fallbackMotion(actor,phase,t,pace){
  const {legs,tail,neck}=actor.userData;
  for(const leg of legs||[]){
    const a=phase+leg.phase*Math.PI*2;
    leg.hip.rotation.x=Math.sin(a)*.49*pace;
    leg.knee.rotation.x=-Math.max(0,Math.cos(a))*.58*pace;
  }
  if(tail)tail.rotation.z=Math.sin(t*2.19)*.19;
  if(neck)neck.rotation.x=Math.sin(t*1.8)*.055+(1-pace)*.25;
}

export function createCast({THREE:T,scene,hAt,makeHorse,obstacles=[],people,locations,loadModels=true}){
  const group=new T.Group(),list=[],byId=new Map(),herd=[],materials=[];
  group.name='LivingCast';scene.add(group);
  const up=new T.Vector3(0,1,0),normal=new T.Vector3();
  const yaw=new T.Quaternion(),slope=new T.Quaternion();
  let first=true,disposed=false,foal;

  function clear(x,z,r){
    return !obstacles.some(o=>o.active!==false&&(x-o.x)**2+(z-o.z)**2<(r+o.r)**2);
  }
  function post(x,z,r){
    if(clear(x,z,r))return [x,z];
    for(let k=1;k<6;k++)for(let i=0;i<12;i++){
      const u=x+k*Math.sin(i*Math.PI/6),v=z+k*Math.cos(i*Math.PI/6);
      if(clear(u,v,r))return [u,v];
    }
    return [x,z];
  }
  for(const [id,person] of Object.entries(people)){
    const index=list.length,horse=horses[id],offset=index*2.377;
    let actor,rig;
    if(horse){
      const coat=new T.MeshLambertMaterial({color:horse[1]});
      materials.push(coat);
      actor=makeHorse(horse[0],coat);
      if(id==='bell')foal=actor;
      else herd.push(actor);
    }else{
      actor=new T.Group();
      rig=id==='alex'?attachAlex({THREE:T,alex:actor}):dress(T,actor,id,offset);
    }
    const [x,z]=locations[person.home]||[0,0],radius=horse?1.06:.48;
    const route=(rounds[id]||rounds.alex).map(([u,v])=>post(x+u,z+v,radius));
    const [a,b]=route[0],heading=Math.atan2(x-a,z-b);
    actor.position.set(a,hAt(a,b),b);actor.rotation.y=heading;
    actor.visible=false;
    actor.name=person.name;
    Object.assign(actor.userData,{id,home:person.home,role:person.role});
    group.add(actor);
    const member={id,actor,rig,horse,route,radius,offset,heading,phase:offset,speed:0,
      room:horse?(id==='bell'?.96:1.51):.61,
      stride:horse?(id==='ash'?3.98:2.56):id==='rose'?2.87:1.61+(index%5)*.139,
      interval:id==='riverhorse'||id==='bell'?14:10+(index%6)*1.655,
      facing:false,greeting:0,detour:null,via:[],goal:null};
    byId.set(id,member);list.push(member);
  }
  const shade=shadows(T,group,list.length);
  const models=loadModels&&(foal||herd.length)&&typeof window!=='undefined'
    ?attachCharacters({THREE:T,foal,herd}):null;
  const ready=models?models.ready.then(status=>{
    if(!disposed)for(const entry of models.horses){
      byId.get(entry.actor.userData.id).rig=entry;recolor(entry);
    }
    return status;
  }):Promise.resolve({herd:'fallback',foal:'fallback'});

  // An actor in a scene has right of way. Other residents walk around them
  // and one another. If a scene starts on their spot they can step away.
  function freeLane(m,p,x,z){
    if(m.focus)return true;
    for(const other of list){
      if(other===m)continue;
      const q=other.actor.position,r=m.room+other.room;
      const next=(x-q.x)**2+(z-q.z)**2;
      if(next<r*r&&next<=(p.x-q.x)**2+(p.z-q.z)**2)return false;
    }
    return true;
  }
  function makeRoom(m,p,player){
    if(m.focus)return null;
    let near=player,r=m.room+1.34;
    if(distance(p,player.x,player.z)>=r){
      const other=list.find(o=>o.focus&&distance(p,o.actor.position.x,o.actor.position.z)<o.room+m.room);
      if(!other)return null;
      near=other.actor.position;r=other.room+m.room;
    }
    const a=p.x===near.x&&p.z===near.z?m.heading:Math.atan2(p.x-near.x,p.z-near.z);
    return [near.x+Math.sin(a)*(r+.3),near.z+Math.cos(a)*(r+.3)];
  }

  // Give a nearby obstacle a wide berth. Remember which side was chosen
  // through the turn so a pedestrian cannot oscillate at a doorway.
  function steer(m,p,x,z,stride){
    const desired=Math.atan2(x-p.x,z-p.z);
    const look=Math.min(distance(p,x,z),Math.max(.73,stride));
    for(let i=0;i<=14;i++){
      const side=m.detour||1;
      const delta=side*(i%2?1:-1)*Math.ceil(i/2)*.37;
      const a=desired+delta,dx=Math.sin(a),dz=Math.cos(a);
      if(!clear(p.x+dx*look,p.z+dz*look,m.radius))continue;
      if(!freeLane(m,p,p.x+dx*stride,p.z+dz*stride))continue;
      m.detour=i?Math.sign(delta):null;
      p.x+=dx*stride;p.z+=dz*stride;
      return a;
    }
    return null;
  }

  // Called only behind the chapter/map transition. Exact marks for the
  // named actors, with no simulation tick or changes to the rest of town.
  function stage(focus){
    if(disposed)return;
    for(const f of Array.isArray(focus)?focus:[focus]){
      const m=byId.get(f?.id);
      if(!m||!Number.isFinite(f.x)||!Number.isFinite(f.z))continue;
      if(Number.isFinite(f.heading))m.heading=f.heading;
      m.actor.position.set(f.x,hAt(f.x,f.z),f.z);
      m.actor.rotation.set(0,m.heading,0);
      m.actor.userData.travelHeading=m.heading;
      m.actor.visible=true;
      m.speed=0;m.detour=null;m.greeting=0;m.facing=false;
      m.goal={x:f.x,z:f.z};m.via.length=0;m.staged=true;m.journey=false;
    }
  }

  function update(t,dt,player,state={},focus=null){
    if(disposed)return;
    dt=Math.max(0,Math.min(.12,dt));
    shade.reset();
    for(const m of list){
      const f=Array.isArray(focus)?focus.find(item=>item?.id===m.id):focus?.id===m.id?focus:null;
      m.focus=Number.isFinite(f?.x)&&Number.isFinite(f?.z)?f:null;
    }
    for(const m of list){
      const {actor,id,route,interval,horse}=m,p=actor.position;
      const f=m.focus;
      const travel=f&&travelModes.has(f.mode);
      // After Wind chooses the herd's rhythm, Bell leaves each watering
      // stop first. Before then she moves on her mother's cue.
      const lead=id==='bell'&&state.choices?.call===0;
      const delay=id==='riverhorse'||id==='bell'?(lead?2.5:0):m.offset%interval;
      const slot=Math.floor((t+delay)/interval)%route.length;
      const aside=first?null:makeRoom(m,p,player);
      let [x,z]=f?[f.x,f.z]:aside||route[slot];
      const near=distance(player,p.x,p.z);
      const remaining=distance(p,x,z);
      // A cut is only possible during setup, or with BOTH ends offstage.
      // Never pop a rider into a conversation or race beside the player.
      const cut=!m.staged&&(first||(remaining>16&&near>48&&distance(player,x,z)>48));
      m.staged=false;
      // A single plan for a change of district. Moving race and escort
      // marks are already authored by the route controller each frame.
      const changed=f?(!m.goal||distance(m.goal,x,z)>18):!!m.goal;
      if(cut||travel)m.via.length=0;
      if(changed&&!aside){
        m.goal=f?{x,z}:null;
        m.journey=!cut&&!travel&&remaining>12;
        m.via=m.journey
          ?planPath({from:[p.x,p.z],to:[x,z],obstacles,hAt}).slice(0,-1):[];
      }
      if(cut||travel||remaining<=5)m.journey=false;
      if(!aside&&m.via.length){
        while(m.via.length&&distance(p,...m.via[0])<.29)m.via.shift();
        if(m.via.length)[x,z]=m.via[0];
      }
      const gap=distance(p,x,z);
      const attention=near<(horse?6.6:5.8)&&!travel;
      const knows=(state.friendship?.[id]||0)>0;
      if(attention&&!m.facing)m.greeting=knows?2.59:1.39;
      m.facing=attention;
      m.greeting=Math.max(0,m.greeting-dt);
      const hold=attention&&!f&&!aside;
      let bearing=m.heading,speed=0;
      if(cut){
        p.x=x;p.z=z;m.detour=null;
      }else if(!hold&&dt&&gap>(travel?.025:.125)){
        const max=travel?(horse?17:8.5):m.journey?(horse?9:5.9):m.stride;
        const pace=Math.min(max,m.speed+(travel?36:14)*dt,gap/dt);
        const turn=steer(m,p,x,z,pace*dt);
        if(turn!==null){bearing=turn;speed=pace;}
      }
      if(attention&&speed<.2)bearing=Math.atan2(player.x-p.x,player.z-p.z);
      m.heading+=wrap(bearing-m.heading)*Math.min(1,dt*(travel?12:7));
      m.speed=speed;
      const range=distance(player,p.x,p.z);
      actor.visible=range<46;
      actor.userData.activity=travel?f.mode:speed>.16?'walk':attention?'greet':horse?'graze':'rest';
      actor.userData.friend=knows;
      actor.userData.travelHeading=m.heading;
      if(!actor.visible)continue;
      p.y=hAt(p.x,p.z);
      normal.set(hAt(p.x-.65,p.z)-hAt(p.x+.65,p.z),1.3,hAt(p.x,p.z-.65)-hAt(p.x,p.z+.65)).normalize();
      yaw.setFromAxisAngle(up,m.heading);
      slope.setFromUnitVectors(up,normal).multiply(yaw);
      actor.quaternion.copy(horse?slope:yaw);
      if(range<35)shade.add(actor,horse,slope);
      const wave=attention&&m.greeting>0&&speed<.2;
      if(m.rig){
        m.rig.update(dt,{speed,clock:t,wave,attention,freed:true,
          gesture:horse?(attention?'sniff':undefined):wave?'wave':undefined});
      }else{
        m.phase+=speed*dt*1.69;
        fallbackMotion(actor,m.phase,t+m.offset,Math.min(1,speed/2.47));
      }
    }
    first=false;
    shade.flush();
  }
  function position(id){
    const p=byId.get(id)?.actor.position;
    return p?[p.x,p.z]:null;
  }
  function dispose(){
    if(disposed)return;
    disposed=true;group.removeFromParent?.();
    scene.remove(group);
    models?.dispose();shade.dispose();
    for(const m of list){
      if(!m.horse)m.rig.dispose();
      else m.actor.traverse(o=>o.geometry?.dispose());
    }
    materials.forEach(m=>m.dispose());
  }
  return {group,actors:list.map(m=>m.actor),position,stage,update,dispose,ready};
}
