import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ERRAND_PATHS as paths, createErrands, freshErrands, validateErrands } from '../src/adventures/bell-errands.js';
import { BELL_LAYOUT as L } from '../src/adventures/bell-state.js';

function setup() {
  const group = new THREE.Group();
  const s = {
    stage:'complete', player:{x:L.home[0], z:L.home[1], heading:0},
    route:'ford', lantern:true, completedRoutes:['ford'], trust:100, errands:freshErrands(),
  };
  const episode = createErrands({ THREE, group, hAt:(x,z)=>5+.2*x+.07*z });
  const visual = name => group.getObjectByName(name);
  const tick = dt => episode.update(s,dt);
  function ride([x,z]) {
    const p=s.player, length=Math.hypot(x-p.x,z-p.z), steps=Math.ceil(length/.25);
    const dx=(x-p.x)/steps, dz=(z-p.z)/steps;
    p.heading=Math.atan2(dx,dz);
    const events=[];
    for (let i=0;i<steps;i++) {
      p.x+=dx; p.z+=dz;
      const event=tick(.05);
      if (event) events.push(event);
    }
    return events;
  }
  return {s, episode, group, visual, tick, ride};
}

test('Errands: unlocked by a real completed route and started only by a valid explicit choice', () => {
  const {s, episode, visual, tick}=setup();
  assert.deepEqual(s.errands, freshErrands());
  for (const stage of ['greet','reeds','guide','reunion']) {
    s.stage=stage;
    assert.equal(episode.start(s,'shop'),false);
  }
  s.stage='complete';
  s.completedRoutes=[];
  assert.equal(episode.start(s,'ray'),false);
  s.completedRoutes=['bank'];
  for (const id of ['',null,'toString','constructor','reward']) assert.equal(episode.start(s,id),false);
  assert.equal(tick(50),null);
  assert.equal(visual('BellErrands').visible,false);
  assert.equal(episode.tracker(s),null);
  assert.equal(episode.target(s),null);
  assert.equal(episode.start(s,'track'),true);
  assert.equal(episode.start(s,'shop'),false);
  assert.equal(episode.start(s,'track'),false);
  assert.equal(s.errands.active,'track');
  s.stage='greet';
  assert.equal(tick(.05),null);
  assert.equal(visual('BellErrands').visible,false);
  episode.dispose();
});

test('Errands: discard contradictory steps and preserve independent memory without accepting extra fields', () => {
  const raw={active:'track',step:2,done:['ray'],nonGameText:'ignored'};
  const clean=validateErrands(raw,['ford']);
  assert.deepEqual(clean,{active:'track',step:2,done:['ray']});
  clean.done.push('shop');
  assert.deepEqual(raw.done,['ray']);
  assert.deepEqual(validateErrands(raw,[]),freshErrands());
  assert.deepEqual(validateErrands(raw,['farm']),freshErrands());
  for (const patch of [{step:-1},{step:4},{step:1.4},{active:'ray'},{active:'other'},{active:'shop',step:2}]) {
    assert.deepEqual(validateErrands({...raw,...patch},['bank']),{active:null,step:0,done:['ray']});
  }
  assert.deepEqual(validateErrands({active:null,step:0,done:['track','track','invented']},['ford']),{
    active:null,step:0,done:['track'],
  });
});

test('Errands: all three rides with actual movement, visible pickups, saves, return and no duplicate credit', () => {
  const {s, episode, group, visual, tick, ride}=setup();
  const completed=[];
  const events=[];
  for (const id of ['shop','track','ray']) {
    assert.equal(episode.start(s,id),true);
    assert.ok(visual('BellErrands').visible);
    assert.ok(episode.tracker(s).subtitle);
    const gate=visual('ErrandGate'), glints=gate.children[0];
    const start=glints.rotation.z;
    tick(.05);
    assert.notEqual(start,glints.rotation.z);
    assert.deepEqual(paths[id][paths[id].length-1],L.home);
    for (let step=0;step<paths[id].length;step++) {
      const goal=paths[id][step], last=step===paths[id].length-1;
      assert.deepEqual(episode.target(s),goal);
      assert.equal(s.errands.step,step);
      assert.equal(episode.tracker(s).mission,3);
      if (id==='shop') {
        const parcel=visual('ErrandParcel');
        assert.ok(parcel.visible);
        if (step===0) assert.deepEqual([parcel.position.x, parcel.position.z],goal);
        else assert.ok(Math.hypot(parcel.position.x-s.player.x, parcel.position.z-s.player.z)<1.1);
      } else if (id==='track') {
        assert.equal(visual('ErrandHoofprints').count,last ? 0 : 8*(step+1));
      } else {
        for (let i=0;i<3;i++) assert.equal(visual('ErrandLantern'+i).children[4].visible,i<step);
      }
      const signals=ride(goal);
      assert.deepEqual(signals,[last?'finish':'step']);
      events.push(...signals);
      const copy=JSON.parse(JSON.stringify(s.errands));
      episode.stop();
      assert.equal(visual('BellErrands').visible,false);
      s.errands=validateErrands(copy,s.completedRoutes);
      assert.equal(tick(0),null);
      assert.deepEqual(s.errands,copy);
      assert.equal(visual('BellErrands').visible,!last);
    }
    completed.push(id);
    assert.deepEqual(s.errands,{active:null,step:0,done:completed});
    assert.ok(!episode.start(s,id));
    assert.equal(tick(.1),null);
    assert.deepEqual(s.completedRoutes,['ford']);
    assert.equal(s.lantern,true);
    assert.equal(s.trust,100);
  }
  assert.equal(events.filter(x=>x==='finish').length,3);
  assert.equal(events.filter(x=>x==='step').length,7);
  episode.dispose();
  assert.equal(group.children.length,0);
});

test('Errands: reaching the post or an out-of-order light cannot complete the ride', () => {
  const {s, episode, ride, tick}=setup();
  episode.start(s,'ray');
  assert.deepEqual(ride(paths.ray[2]),[]);
  assert.deepEqual(ride(L.home),[]);
  assert.equal(s.errands.step,0);
  Object.assign(s.player,{x:paths.ray[0][0], z:paths.ray[0][1]});
  assert.equal(tick(0),null);
  assert.equal(tick(NaN),null);
  assert.equal(tick(.05),'step');
  assert.equal(tick(.05),null);
  assert.deepEqual(s.errands.done,[]);
  episode.dispose();
});
