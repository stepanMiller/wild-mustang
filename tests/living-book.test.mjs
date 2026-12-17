import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chapters,locations,people,steps,endings} from '../src/living/book.js';
import {advance,task,restore,writeLiving,readLiving,direct,completeSide,remember,actions} from '../src/living/state.js';

test('All 4096 campaign routes terminate, survive reload and award all three distinct endings across routes',()=>{
  const found=new Set(),visits=new Set();
  assert.equal(chapters.length,10);assert.equal(Object.keys(people).length,21);
  for(let bits=0;bits<4096;bits++){
    const s=restore();let i=0;
    for(const raw of steps){
      const t=task(s);
      assert.ok(t&&people[t.actor]&&locations[t.place]&&actions[t.kind]);visits.add(t.title);
      if(raw.fork)assert.equal(t,raw.routes[s.choices[raw.fork]]);
      assert.ok(advance(s,raw.id?(bits>>i++)&1:undefined));
    }
    assert.equal(s.index,70);assert.equal(i,12);assert.ok(endings[s.ending]);found.add(s.ending);
    assert.deepEqual(restore(JSON.parse(JSON.stringify(s))),s);assert.equal(advance(s),false);
  }
  assert.equal(found.size,3);assert.equal(visits.size,82);
});
test('Persistence rejects corrupt data, isolates v3 and restores every intermediate step',()=>{
  const map=new Map([['veter-save','unchanged']]), storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
  let s=readLiving(storage);
  for(const raw of steps){
    if(raw.id)assert.equal(advance(s,2),false);
    advance(s,1);
    const extra=direct(s,'town');
    if(extra)completeSide(s,extra);
    assert.ok(writeLiving(storage,s));
    const loaded=readLiving(storage);assert.deepEqual(loaded,s);s=loaded;
  }
  assert.ok(direct(s,'meadow'));assert.equal(map.get('veter-save'),'unchanged');
  assert.equal(restore({...s,choices:{}}).index,3);
  assert.deepEqual(restore({...s,pos:[NaN,1000,0]}).pos,[22,-32,0]);
  assert.equal(writeLiving(null,s),false);assert.equal(readLiving(null).index,0);
  assert.match(remember('ray',s,{adventures:{bellFord:{}}}),/колокольчик/);
});
