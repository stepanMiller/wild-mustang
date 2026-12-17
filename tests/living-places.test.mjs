import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createPlaces} from '../src/living/places.js';

const hAt=(x,z)=>12+.12*x+.15*z+Math.sin(x/3);
const scene=new THREE.Scene();
const {obstacles,group,update}=createPlaces({THREE,scene,hAt,riverX:()=>-10,riverWidth:()=>5});
const get=name=>group.getObjectByName(name);

test('seven districts share one removable group with bounded mesh and triangle counts',()=>{
  assert.deepEqual(scene.children,[group]);
  for(const name of ['Town','Fort','Railway','Wildflowers','RedArch','SpringPool','Ford','Wayposts']){
    assert.ok(get(name)?.isMesh,name);
  }
  let triangles=0;
  for(const mesh of group.children){
    const g=mesh.geometry;
    for(const {array} of Object.values(g.attributes))assert.ok(array.every(Number.isFinite),mesh.name);
    if(g.index)assert.ok(g.index.array.every(i=>i<g.attributes.position.count),mesh.name);
    triangles+=(g.index?.count??g.attributes.position.count)*(mesh.isInstancedMesh?mesh.count:1)/3;
  }
  assert.ok(triangles<75000,triangles);
  assert.ok(group.children.length<=16,group.children.length);
});

test('all seven gathering places, the arch, fort gates and starting stretch are rideable',()=>{
  const clear=(x,z,r)=>{
    for(const wall of obstacles){
      assert.ok(wall.top>hAt(wall.x,wall.z)&&wall.r>0);
      assert.ok(Math.hypot(x-wall.x,z-wall.z)>r+wall.r,
        'blocked at '+[x,z]+' by '+[wall.x,wall.z]);
    }
  };
  for(const [x,z] of [[22,-22],[58,12],[34,45],[-48,12],[-57,-45],[-39,49],[-10,-6]])clear(x,z,6);
  for(let i=-16;i<=16;i++){
    clear(22,-22+i,2.5);
    clear(58,12+i,2.5);
    clear(58+i,12,2.5);
    clear(-57,-45+i,2.5);
  }
  assert.ok(obstacles.some(o=>Math.hypot(o.x-44,o.z-37)<1.5),'locomotive has a collider');
});

test('steam, wheel and spring animate in place and survive a hidden/reopened campaign',()=>{
  const steam=get('Steam'),mill=get('Windmill'),spray=get('SpringSpray');
  const first=[steam.instanceMatrix.array.slice(),mill.rotation.z,spray.position.y];
  group.visible=false;
  update(8,{x:-57,z:-46},{chapter:5});
  assert.equal(steam.visible,false);
  assert.equal(group.visible,false);
  group.visible=true;
  update(12,{x:34,z:45},{chapter:10,ending:'wild'});
  assert.equal(steam.visible,true);
  assert.notDeepEqual(steam.instanceMatrix.array,first[0]);
  assert.notEqual(mill.rotation.z,first[1]);
  assert.notEqual(spray.position.y,first[2]);
  assert.ok(steam.instanceMatrix.array.every(Number.isFinite));
});

test('jump landmarks match the selected mission and disappear after each landing',()=>{
  const art=get('StoryPlaces');
  const before=structuredClone(obstacles);
  for(const [index,choices,name] of [
    [17,{gate:0},'fortBar'],[31,{pass:0},'ridgeStep'],[49,{},'fragment']
  ]){
    const active={index,choices};
    update(48,{x:58,z:12},active);
    assert.ok(art.userData.shown.includes(name));
    const version=art.geometry.index.version;
    update(49,{x:58,z:12},active);
    assert.equal(art.geometry.index.version,version,'no buffer churn on idle frames');
    update(50,{x:58,z:12},{index:index+1,choices});
    assert.equal(art.visible,false);
    if(index!==49){
      update(51,{x:58,z:12},{index,choices:{gate:1,pass:1}});
      assert.equal(art.userData.shown.includes(name),false);
    }
  }
  assert.deepEqual(obstacles,before,'props do not obstruct paths');
});

test('world remembers the bridge, alternative deliveries, gift and ending without leaking to replay',()=>{
  const p={x:-10,z:-6};
  const art=get('StoryPlaces'),wheel=get('LevsWheel');
  const shown=()=>new Set(art.userData.shown);
  update(15,p,{index:52,chapter:8,choices:{wheel:1,load:0,water:1,pass:1}});
  assert.equal(wheel.position.x,-19.75);
  assert.deepEqual(shown(),new Set(['poppies','ridgeDeck','bell']));
  update(16,p,{index:53,chapter:8,choices:{wheel:0,load:1,water:0,pass:0}});
  assert.equal(wheel.position.x,42.16);
  assert.deepEqual(shown(),new Set(['timber','bridge']));
  for(const [ending,gift,extra] of [['wild',0,['ring']],['rail',1,['trainName']],['town',1,[]]]){
    update(17,p,{index:70,chapter:10,ending,choices:{gift}});
    assert.deepEqual(shown(),new Set(['bridge','parade',gift===0?'carvingRock':'carvingTown',...extra]));
    assert.ok(art.geometry.drawRange.count>0);
    assert.ok(art.geometry.drawRange.count<=art.geometry.index.count);
  }
  update(18,p,{index:0,chapter:1,choices:{}});
  assert.equal(art.visible,false);
  assert.equal(wheel.visible,false);
  assert.equal(art.geometry.drawRange.count,0);
});
