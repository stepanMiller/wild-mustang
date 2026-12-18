import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { compileFunction } from 'node:vm';
import { createCreek, creekHeight } from '../src/creek.js';
import { hoofPan } from '../src/audio-foley.js';

test('the raised ford mesh and each hoof use the same water level in both campaigns',async()=>{
  const waterY=1.15,ground=1.31,riverX=()=>0,riverWidth=()=>5;
  const creek=createCreek({size:240,waterY,riverX,riverWidth,heightAt:()=>ground,clock:{value:0},sky:{}});
  const pos=creek.geometry.attributes.position;
  for(let i=0;i<pos.count;i+=9){
    const z=pos.getZ(i);
    assert.ok(Math.abs(creek.position.y+pos.getY(i)-creekHeight(z,waterY))<1e-6);
  }
  const source=await readFile(new URL('../src/game.js',import.meta.url),'utf8');
  const mark=source.match(/function markFoot\(contact,[\s\S]*?\n}/)[0];
  const G={phase:'living'},P={x:12,z:8,heading:0,speed:4};
  let floor=ground, heard=[], seen=[];
  const bind=compileFunction(mark+'\nreturn markFoot;',[
    'G','P','ridingHeight','terrainSurface','creekHeight','water','riverX','riverWidth',
    'hoofSurface','living','A','hoofEffects','normalAt','camera','hoofPan'
  ]);
  const strike=bind(G,P,()=>floor,()=>ground,creekHeight,creek,riverX,riverWidth,()=>'sand',
    {step:s=>heard.push(s)},{playStep:s=>heard.push(s)},{strike:(...args)=>seen.push(args)},()=>null,
    {matrixWorld:{elements:[1,0,0]}},hoofPan);
  for(const phase of ['living','quests']){
    G.phase=phase;
    for(const z of [-6,60]){
      const hoof={x:0,z,front:true,side:-1};
      strike(hoof);
      assert.equal(hoof.pan,-.32);
      assert.equal(heard.pop(),'water');
      assert.equal(seen.at(-1)[1],1.46);
      assert.equal(seen.pop().at(-1),true);
      strike({x:5.3,z,front:false,side:1});
      assert.equal(heard.pop(),'sand');
      assert.equal(seen.pop().at(-1),false);
    }
  }
  G.phase='living';floor=1.92;
  strike({x:0,z:-6,front:true,side:1});
  assert.equal(heard.pop(),'hard');
  assert.equal(seen.length,0);
});
