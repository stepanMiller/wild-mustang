import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import * as THREE from 'three';
import {createPlaces} from '../src/living/places.js';
import {planPath} from '../src/living/path.js';

// The original height field lives inside game.js's DOM bootstrap. Exercise
// those exact functions in Node without maintaining a second terrain model.
function readTerrain(){
  const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
  const start=game.indexOf('const WATER_Y =');
  const end=game.indexOf('function normalAt');
  const size=game.match(/\bGSIZE\s*=\s*(\d+)/);
  assert.ok(start>=0 && end>start && size);
  const create=compileFunction(game.slice(start,end)+'\nreturn {hAt,riverX,riverWidth,WATER_Y};',['GSIZE','lerp']);
  return create(Number(size[1]),(a,b,t)=>a+(b-a)*t);
}

function checkRoute(from,to,path,obstacles,hAt,depth){
  const name=from.join(',')+' to '+to.join(',');
  assert.deepEqual(path.at(-1),to,name);
  let a=from;
  let low=Infinity,clearance=Infinity;
  for(const b of path){
    assert.notDeepEqual(a,b,name);
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    for(const o of obstacles)if(o.active!==false){
      const t=Math.max(0,Math.min(1,((o.x-a[0])*dx+(o.z-a[1])*dz)/(len*len)));
      clearance=Math.min(clearance,Math.hypot(o.x-a[0]-dx*t,o.z-a[1]-dz*t)-o.r);
    }
    const steps=Math.ceil(len*10);
    for(let j=0;j<=steps;j++)low=Math.min(low,hAt(a[0]+dx*j/steps,a[1]+dz*j/steps));
    a=b;
  }
  assert.ok(clearance>=1.1-1e-7,name+' hit an obstacle, clearance '+clearance);
  assert.ok(low>depth,name+' crossed deep water, elevation '+low);
}

test('all 56 directed routes between spawn and the seven districts clear real scenery and water',()=>{
  const terrain=readTerrain();
  const {hAt,WATER_Y}=terrain;
  const {obstacles}=createPlaces({...terrain,THREE,scene:new THREE.Scene()});
  assert.ok(obstacles.length>0);
  const points=[[22,-32],[22,-22],[58,12],[34,45],[-48,12],[-57,-45],[-39,49],[-10,-6]];
  for(const from of points)for(const to of points){
    if(from===to)continue;
    const path=planPath({from,to,hAt,obstacles});
    checkRoute(from,to,path,obstacles,hAt,WATER_Y-.55);
  }
});

test('a close start can turn around a wall and an inactive wall is passable',()=>{
  const hAt=()=>3;
  const obstacles=[{x:.3,z:.5,r:2}],from=[.3,-2.6],to=[.33,8.4];
  const path=planPath({from,to,hAt,obstacles});
  checkRoute(from,to,path,obstacles,hAt,.6);
  assert.ok(path.length>1);
  obstacles[0].active=false;
  assert.deepEqual(planPath({from,to,hAt,obstacles}),[to]);
});

test('a flooded crossing, occupied destination and out-of-bounds goals do not produce a straight fallback',()=>{
  const from=[0,-7],to=[0,7];
  assert.deepEqual(planPath({from,to,hAt:(_,z)=>Math.abs(z)<2?.1:4}),[]);
  assert.deepEqual(planPath({from,to,hAt:()=>5,obstacles:[{x:0,z:7,r:3}]}),[]);
  assert.deepEqual(planPath({from,to:[0,108],hAt:()=>5}),[]);
});
