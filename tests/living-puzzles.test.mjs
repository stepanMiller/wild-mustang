import {test} from 'node:test';
import assert from 'node:assert/strict';
import { puzzlePlan,traceRail } from '../src/living/puzzles.js';

const seeds=Array.from({length:100},(_,i)=>i);
test('Every trail has one matching sample and distinct decoys',()=>{
  const samples=new Set(),lanes=new Set();
  for(const v of seeds){
    const s=puzzlePlan('tracks',v);
    assert.equal(new Set(s.lanes).size,3);
    assert.equal(s.lanes.filter(k=>k===s.target).length,1);
    samples.add(s.target);lanes.add(s.lanes.indexOf(s.target));
  }
  assert.equal(samples.size,5);assert.equal(lanes.size,3);
});
test('Each railway starts broken and admits a clockwise repair without touching a blocked square',()=>{
  for(const variant of seeds){
    const p=puzzlePlan('wire',variant);
    assert(!traceRail(p).won);
    const {route,solved,tiles}=p;
    assert.equal(new Set(route).size,route.length);
    assert.equal(route[0]%4,0);assert.equal(route.at(-1)%4,3);
    for (let i=0;i<tiles.length;i++) {
      if(route.includes(i)){
        assert.notEqual(tiles[i],null);
        assert.equal(tiles[i]>=4,solved[i]>=4);
      }else assert.equal(tiles[i],null);
    }
    for(const cell of route){
      for(let turns=0;tiles[cell]!==solved[cell];turns++){
        assert(turns<3);
        const r=tiles[cell];
        tiles[cell]=r<4?(r+1)%4:4+(r+1)%2;
      }
    }
    assert.deepEqual(traceRail(p),{connected:route,won:true});
  }
});
test('Matching tasks never need two copies of one item or give a duplicate recipient',()=>{
  for (const variant of seeds) for (const kind of ['cargo','bridge']) {
    const {slots,order}=puzzlePlan(kind,variant);
    assert.equal(new Set(order).size,order.length);
    assert.notDeepEqual(order,slots);
    assert.deepEqual(new Set(order),new Set(slots));
  }
});
test('Melodies are playable with five bells, reproducible, short and varied',()=>{
  const patterns=new Set();
  for(const v of seeds){
    const {notes}=puzzlePlan('song',v);
    assert(notes.length>=3&&notes.length<=5);
    assert(notes.every(i=>Number.isInteger(i)&&i>=0&&i<=4));
    assert.deepEqual(notes,puzzlePlan('song',v).notes);
    patterns.add(notes.join(''));
  }
  assert(patterns.size>=30);
});
test('The foal’s two-beat call reaches the station and Alex reprises it at sunset',()=>{
  const call=puzzlePlan('song',7);
  assert.equal(call.pairs,true);
  assert.equal(call.notes[0],call.notes[1]);
  assert.deepEqual(puzzlePlan('song',60).notes,call.notes);
  assert.deepEqual(puzzlePlan('song',68).notes.slice(0,4),call.notes);
  for(const index of [37,54])assert.equal(new Set(puzzlePlan('song',index).notes).size,3);
});
test('The herd leaves hoof marks at the ford, the springs and on the sand',()=>{
  for(const index of [2,9,51])assert.equal(puzzlePlan('tracks',index).target,0);
});
