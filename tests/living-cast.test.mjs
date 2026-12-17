import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import * as THREE from 'three';
import {createCast} from '../src/living/cast.js';
import {createPlaces} from '../src/living/places.js';
import * as book from '../src/living/book.js';

const people='ray mira lev alex captain dan joe rose ben nell tom june sam may eli'.split(' ');
const horses='dawn spark cloud bell ash riverhorse'.split(' ');
const locations={town:[22,-22],meadow:[-48,12]};
const hAt=(x,z)=>.03*x-.02*z;

function setup(ids,obstacles){
  const scene=new THREE.Scene();
  const cast=createCast({THREE,scene,hAt,obstacles,locations,loadModels:false,
    people:Object.fromEntries(ids.map(id=>[id,{name:id,role:id,home:horses.includes(id)?'meadow':'town'}])),
    makeHorse(scale,coat){
      const g=new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(),coat));
      g.scale.setScalar(scale);
      return g;
    }
  });
  return {scene,cast};
}

test('21 cast members, local fallback, skinned residents, height, culling and cleanup',async()=>{
  const ids=[...people,...horses];
  const {cast,scene}=setup(ids);
  await cast.ready;
  assert.equal(cast.group.parent,scene);
  assert.deepEqual(cast.actors.map(a=>a.userData.id),ids);
  assert.equal(cast.position('absent'),null);
  cast.update(0,0,{x:22,z:-22});
  for(const actor of cast.actors){
    const {id}=actor.userData,{x,y,z}=actor.position;
    assert.deepEqual(cast.position(id),[x,z]);
    assert.equal(y,hAt(x,z));
    assert.equal(actor.visible,!horses.includes(id));
    if(id==='alex')assert.ok(actor.getObjectByName('AlexOriginalRig'));
    else if(people.includes(id)){
      const body=actor.getObjectByName('ResidentSkin');
      assert.ok(body.isSkinnedMesh);
      assert.equal(actor.children.filter(a=>a.isMesh).length,1);
      const {position,skinIndex,skinWeight}=body.geometry.attributes;
      assert.equal(position.count,skinIndex.count);
      assert.equal(position.count,skinWeight.count);
      const {geometry}=body;
      assert.ok(geometry.drawRange.count<20000);
      const close=geometry.drawRange.count,camera=new THREE.PerspectiveCamera();
      camera.position.z=70;camera.updateMatrixWorld();
      body.onBeforeRender(null,scene,camera);
      assert.equal(geometry.drawRange.start,close);
      assert.ok(geometry.drawRange.count<close*.65);
      assert.ok(geometry.attributes.normal.array.every(Number.isFinite));
      assert.ok(skinIndex.array.every(v=>v<body.skeleton.bones.length));
      assert.ok(position.array.every(Number.isFinite));
    }
  }
  cast.update(1,.05,{x:-48,z:12});
  assert.deepEqual(cast.actors.filter(a=>a.visible).map(a=>a.userData.id),horses);
  assert.equal(cast.group.getObjectByName('ResidentShadows').count,horses.length);
  cast.dispose();cast.dispose();
  assert.equal(scene.children.length,0);
});

test('Residents keep local rounds, avoid obstacles and pause to recognise Wind',()=>{
  const obstacle={x:18,z:-17,r:1.1};
  const {cast}=setup(['ray'],[obstacle]);
  const ray=cast.actors[0],away={x:22,z:-10};
  cast.update(0,0,away);
  const [x,z]=cast.position('ray');
  let far=0;
  for(let i=1;i<=300;i++){
    cast.update(i/20,.05,away);
    assert.ok(Math.hypot(ray.position.x-obstacle.x,ray.position.z-obstacle.z)>=obstacle.r);
    far=Math.max(far,Math.hypot(ray.position.x-x,ray.position.z-z));
  }
  assert.ok(far>1);
  const stop=cast.position('ray'),player={x:stop[0]+1,z:stop[1]+2};
  for(let i=0;i<10;i++)cast.update(20+i/20,.05,player,{friendship:{ray:2}});
  assert.deepEqual(cast.position('ray'),stop);
  assert.equal(ray.userData.activity,'greet');
  assert.equal(ray.userData.friend,true);
  assert.ok(Math.abs(ray.getObjectByName('RightArm').rotation.z)>1);
  cast.dispose();
});

test('Moving focus for several actors, no jump into or out of a nearby scene',()=>{
  const {cast}=setup(['mira','spark','bell']);
  const player={x:2,z:1};
  const targets=[{id:'mira',mode:'follow',x:0,z:0},{id:'spark',mode:'race',x:2,z:4},
    {id:'bell',mode:'herd',x:4,z:8}];
  cast.update(0,.05,player,{},targets);
  for(const f of targets)assert.deepEqual(cast.position(f.id),[f.x,f.z]);
  for(let i=1;i<=140;i++){
    for(const f of targets)f.x+=.18;
    const before=targets.map(f=>cast.position(f.id));
    cast.update(i/20,.05,player,{},targets);
    for(const [index,f] of targets.entries()){
      const [x,z]=cast.position(f.id);
      assert.ok(Math.hypot(x-before[index][0],z-before[index][1])<=.85+1e-8);
      assert.ok(Math.abs(x-f.x)<.5);
    }
  }
  const before=cast.position('bell');
  cast.update(8,.05,player,{},null);
  assert.ok(Math.abs(cast.position('bell')[0]-before[0])<=.85);
  cast.dispose();
});

test('Scene cuts place only listed actors, including before the first frame',()=>{
  const {cast}=setup(['mira','lev','ray','dawn']);
  const [mira,lev,ray,dawn]=cast.actors;
  const others=[lev,ray].map(a=>a.position.clone());
  const marks=[{id:'mira',x:-28,z:12,heading:.55},{id:'dawn',x:-23,z:16}];
  cast.stage(marks);
  assert.deepEqual([lev.position,ray.position],others);
  assert.deepEqual(cast.position('mira'),[-28,12]);
  assert.equal(mira.rotation.y,.55);
  assert.equal(dawn.position.y,hAt(-23,16));
  assert.equal(dawn.visible,true);
  cast.update(0,0,{x:-26,z:14},{},marks);
  assert.deepEqual(cast.position('mira'),[-28,12]);
  const before=cast.actors.map(a=>a.position.clone());
  cast.stage([{id:'mira',x:NaN,z:7},{id:'absent',x:12,z:5},null]);
  assert.deepEqual(cast.actors.map(a=>a.position),before);
  cast.stage({id:'ray',x:11,z:-2,heading:0});
  assert.deepEqual(cast.position('ray'),[11,-2]);
  assert.equal(ray.rotation.y,0);
  assert.deepEqual([mira.position,lev.position,dawn.position],[before[0],before[1],before[3]]);
  cast.dispose();
});

test('Choosing the hoofbeat lets Bell lead her mother on the following rounds',()=>{
  const {cast}=setup(['bell','riverhorse']);
  const player={x:-26,z:14};
  cast.update(0,0,player);
  const bell=cast.position('bell'),mother=cast.position('riverhorse');
  cast.update(12,.1,player,{choices:{call:1}});
  assert.deepEqual(cast.position('bell'),bell);
  cast.update(12.1,.1,player,{choices:{call:0}});
  assert.notDeepEqual(cast.position('bell'),bell);
  assert.deepEqual(cast.position('riverhorse'),mother);
  cast.dispose();
});

test('All cross-district story appearances can be reached on foot without entering deep water',()=>{
  // As in living-path.test, use the existing terrain without booting the DOM.
  const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
  const text=game.slice(game.indexOf('const WATER_Y ='),game.indexOf('function normalAt'));
  const size=Number(game.match(/\bGSIZE\s*=\s*(\d+)/)[1]);
  const terrain=compileFunction(text+'\nreturn {hAt,riverX,riverWidth};',['GSIZE','lerp'])(size,(a,b,t)=>a+(b-a)*t);
  const scene=new THREE.Scene(),{obstacles}=createPlaces({THREE,scene,...terrain});
  const routes=new Set();
  for(const step of book.steps.flatMap(s=>s.routes||[s])){
    const {actor:id,place}=step,person=book.people[id],key=id+' to '+place;
    if(person.home===place||routes.has(key))continue;
    routes.add(key);
    const cast=createCast({THREE,scene,locations:book.locations,people:{[id]:person},obstacles,
      hAt:terrain.hAt,makeHorse:()=>new THREE.Group(),loadModels:false});
    const [x,z]=book.locations[place],player={x,z:z+4},p=cast.actors[0].position;
    cast.update(0,0,player);
    let minY=Infinity;
    for(let i=1;i<=600&&Math.hypot(x-p.x,z-p.z)>1;i++){
      cast.update(i/20,.05,player,{},{id,x,z,mode:'talk'});
      minY=Math.min(minY,terrain.hAt(p.x,p.z));
    }
    assert.ok(Math.hypot(x-p.x,z-p.z)<=1,key+' did not arrive');
    assert.ok(minY>.6,key+' walked through deep water');
    cast.dispose();
  }
  assert.ok(routes.size>0);
});
