import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBell } from '../src/adventures/bell.js';
import { createBellSave, validateBellSave, BELL_LAYOUT as L, BELL_LINES, dist, reply } from '../src/adventures/bell-state.js';

function ride(saved, loadModels = false) {
  const scene = new THREE.Scene(), events = [];
  scene.fog = new THREE.FogExp2(0x847585, .004);
  const hAt = (x, z) => 5 + x * .02 + z * .04;
  const episode = createBell({ THREE, scene, hAt, normalAt: () => new THREE.Vector3(-.02, 1, -.04).normalize(),
    makeHorse(scale) { const obj = new THREE.Group(); obj.scale.setScalar(scale); return obj; },
    loadModels, onEvent(e) {
      assert.ok(episode.snapshot(), 'save during ' + JSON.stringify(e));
      if (e.type === 'dialog') assert.equal(e.text, BELL_LINES[e.id]?.text);
      events.push(e);
    } });
  const p = { ...episode.start(saved), speed: 0, grounded: true };
  const snap = () => episode.snapshot();
  function tick() {
    const before = snap();
    episode.update(.05, p);
    episode.pose(.05);
    const after = snap();
    assert.ok(after, 'valid save every simulation frame');
    assert.ok(dist(after.foal, [before.foal.x, before.foal.z]) <= .45, 'no foal teleport');
    return after;
  }
  function rest(seconds) {
    p.speed = 0;
    for (let i = 0; i < Math.round(seconds * 20); i++) tick();
    return snap();
  }
  function walk([x, z], speed = 5.2) {
    p.speed = speed;
    p.heading = Math.atan2(x - p.x, z - p.z);
    while (dist(p, [x,z]) > .001) {
      const rate = Math.min(1, .05 * speed / dist(p, [x,z]));
      p.x += (x - p.x) * rate;
      p.z += (z - p.z) * rate;
      tick();
    }
    p.speed = 0;
    return snap();
  }
  function restart() {
    const before = snap();
    episode.stop();
    assert.deepEqual(episode.choices(), []);
    assert.equal(episode.action(), null);
    assert.equal(episode.target(), null);
    assert.equal(scene.fog.density, .004);
    assert.ok(episode.obstacles.every(o => !o.active));
    episode.start(JSON.parse(JSON.stringify(before)));
    assert.deepEqual(snap(), before);
  }
  function choose(id) {
    const choice = episode.choices(p).find(c => c.id === id);
    assert.ok(choice, 'choice ' + id + ' during ' + episode.stage);
    choice.fn();
    return choice;
  }
  function checkpoint(goal) {
    assert.deepEqual(episode.target(), goal, 'expected waypoint during ' + episode.stage);
    walk(goal);
    rest(.55);
  }
  return { scene, episode, p, rest, walk, restart, choose, checkpoint, snap, events };
}

function depart(e, route) {
  e.rest(.2);
  assert.deepEqual(e.episode.choices(e.p).map(c => c.id), ['yes', 'later']);
  e.choose('yes');
  assert.equal(e.episode.tracker().mission, 1);
  e.checkpoint(L.reeds);
  assert.equal(e.episode.stage, 'choose');
  assert.equal(e.episode.tracker().mission, 2);
  const old = e.choose(route);
  old.fn();
  assert.equal(e.snap().route, route);
  assert.equal(e.episode.stage, 'escort');
  assert.equal(validateBellSave({...e.snap(), foal:{x:L.home[0], z:L.home[1], heading:0}}), null);
}
function homeward(e, route) {
  const path = route === 'ford' ? L.water : L.bank;
  assert.equal(e.episode.stage, 'guide');
  assert.equal(e.episode.tracker().mission, 3);
  e.rest(3);
  assert.ok(e.scene.fog.density > .02, 'fog settles');
  const guide = e.snap();
  assert.ok(dist(guide.foal, path[path.length-1]) > 6, 'foal takes lead');
  e.restart();
  assert.ok(e.scene.fog.density > .02, 'fog survives a reload');
  for (const goal of path.slice(0, -1).reverse()) e.checkpoint(goal);
  e.checkpoint(L.reeds);
  assert.equal(e.episode.stage, 'return');
  e.checkpoint(L.home);
  assert.equal(e.episode.stage, 'reunion');
  assert.equal(e.episode.guideId(), 'bell-' + route + '-home');
  assert.equal(e.snap().lantern, true);
  assert.equal(e.episode.group.getObjectByName('LanternHalo').visible, true);
  e.restart();
  e.rest(4.5);
  const [foal, mother] = e.episode.actors;
  if (foal.userData.riggedVisual) {
    e.scene.updateMatrixWorld(true);
    const nose = horse => horse.getObjectByName('Head').localToWorld(new THREE.Vector3(0, 1.099, .062));
    assert.ok(nose(foal).distanceTo(nose(mother)) < .2, 'the two muzzles meet in the reunion');
  }
  e.rest(6.5);
  assert.ok(e.episode.isComplete());
  assert.equal(e.snap().trust, 100);
  assert.equal(e.scene.fog.density, .004);
  assert.equal(e.episode.target(), null);
  assert.equal(e.episode.action(e.p).label, 'Поговорить с Рэем');
}
test('Bell: corrupt, fabricated, unbounded or contradictory saves rejected, snapshots independent', () => {
  const s = createBellSave(), copy = validateBellSave(s);
  assert.deepEqual(copy, s);
  copy.player.z = -3;
  copy.foal.x = 6;
  copy.herd[0].heading++;
  copy.completedRoutes.push('bank');
  assert.deepEqual(s, createBellSave());
  assert.equal(reply(s, 'grant-reward'), false);
  assert.equal(reply(s, 'ford'), false);
  for (const patch of [
    {version: 5}, {stage:'complete'}, {stage:'other'}, {stage:'guide'}, {lantern:true}, {completedRoutes:['bank']},
    {completedRoutes:['bank', 'bank'], trust:100, lantern:true}, {completedRoutes:new Array(1), trust:100, lantern:true},
    {route:'ford'}, {stageTime:.01}, {elapsed:NaN}, {step:2}, {wait:.4}, {waiting:true}, {trust:99},
    {player:{x:106,z:-20,heading:0}}, {foal:{x:0,z:0,heading:0}}, {herd:[null,null,null]}, {herd:new Array(3)},
  ]) assert.equal(validateBellSave({...s, ...patch}), null, JSON.stringify(patch));
  const privateFields = validateBellSave({...s, text:'untrusted', identity:'untrusted', player:{...s.player, extra: 4}});
  assert.deepEqual(privateFields, s);
});
test('Bell: decline, departure, return to Ray, stale replies, help and a silent marker', () => {
  const e = ride();
  e.rest(.1);
  assert.equal(e.events[0].id, 'bell-intro');
  const stale = e.episode.choices(e.p)[0];
  e.choose('later');
  e.walk(L.reeds);
  assert.equal(e.episode.stage, 'later');
  assert.equal(e.episode.action(e.p), null);
  assert.deepEqual(e.episode.target(), L.ray);
  e.restart();
  e.walk(L.home);
  const talk = e.episode.action(e.p);
  assert.equal(talk.label, 'Поговорить с Рэем');
  talk.fn();
  stale.fn();
  assert.equal(e.episode.stage, 'greet');
  const second = e.episode.choices(e.p)[0];
  e.walk([0, -21]);
  second.fn();
  assert.equal(e.episode.stage, 'greet', 'cannot answer from afar');
  e.walk(L.home);
  e.choose('yes');
  e.rest(4.5);
  assert.equal(e.episode.group.getObjectByName('BellEcho').visible, true);
  assert.equal(e.episode.action(e.p).label, 'Спросить Рэя');
  e.episode.action(e.p).fn();
  assert.equal(e.episode.guideId(), 'bell-find');
  assert.equal(e.snap().lantern, false);
  e.checkpoint(L.reeds);
  const choose = e.episode.choices(e.p)[0];
  e.restart();
  choose.fn();
  assert.equal(e.snap().route, null, 'old callback cannot confirm a fresh checkpoint');
  e.episode.dispose();
  assert.equal(e.scene.children.length, 0);
});
test('Bell: a real stop in the water, reloading in fog, one permanent reward across both routes', () => {
  const e = ride();
  depart(e, 'ford');
  e.walk(L.ford);
  e.p.grounded = false;
  assert.equal(e.rest(2.5).wait, 0);
  e.p.grounded = true;
  const partial = e.rest(.65);
  assert.ok(partial.wait > 0 && partial.wait < 1);
  e.restart();
  e.rest(1.2);
  assert.equal(e.snap().step, 1);
  for (const goal of L.water.slice(1)) e.checkpoint(goal);
  homeward(e, 'ford');
  const rewards = () => e.events.filter(x => x.type === 'reward' && x.id === 'lantern');
  assert.equal(rewards().length, 1);
  assert.deepEqual(e.snap().completedRoutes, ['ford']);
  e.restart();
  e.episode.action(e.p).fn();
  e.rest(14);
  assert.equal(rewards().length, 1);
  assert.equal(e.events.filter(x => x.type === 'complete').length, 1);
  Object.assign(e.p, e.episode.start(e.snap(), true));
  assert.equal(e.snap().lantern, true);
  assert.equal(e.snap().route, null);
  depart(e, 'bank');
  for (const goal of L.bank) e.checkpoint(goal);
  homeward(e, 'bank');
  assert.deepEqual(e.snap().completedRoutes, ['ford','bank']);
  assert.equal(e.events.filter(x => x.type === 'complete').length, 2);
  assert.equal(rewards().length, 1);
  assert.equal(e.snap().route, 'bank');
  e.episode.dispose();
});
test('Bell: the foal calls and waits after a galloping shortcut, including across reload', () => {
  const e = ride();
  depart(e, 'bank');
  e.walk([34, -7], 12);
  const waiting = e.rest(5);
  assert.equal(waiting.waiting, true);
  assert.equal(waiting.step, 0);
  assert.equal(e.episode.guideId(), 'bell-wait');
  assert.deepEqual(e.episode.target(), [waiting.foal.x, waiting.foal.z]);
  e.restart();
  const after = e.rest(2.5);
  assert.equal(after.foal.x, waiting.foal.x);
  assert.equal(after.foal.z, waiting.foal.z);
  e.walk(e.episode.target());
  assert.equal(e.snap().waiting, false);
  for (const goal of L.bank.slice(e.snap().step)) e.checkpoint(goal);
  homeward(e, 'bank');
  assert.ok(e.events.some(x => x.cue === 'foal' && x.stage === 'escort'));
  e.episode.dispose();
});
test('Bell: an invalid side quest cannot reset the main chapters or the other two evening journeys', async () => {
  const { decodeSave } = await import('../src/persistence.js');
  const { createTrailsSave } = await import('../src/adventures/trails-state.js');
  const { createValleySave } = await import('../src/adventures/valley-state.js');
  const main = { chapter: 2, x:10, z:21, heading:0, phase:'quests', trust:76, apples:0, quest:2, taken:[false,false,false] };
  const legacy = decodeSave({ version:2, checkpoint:main, completedChapters:[1] });
  const original = decodeSave({ ...legacy, adventures:{ starTrails:createTrailsSave(), valleySong:createValleySave() } });
  const active = decodeSave({ ...original, activeAdventure:'bell-ford', adventures:{...original.adventures, bellFord:createBellSave()} });
  assert.equal(active.activeAdventure, 'bell-ford');
  assert.deepEqual(active.checkpoint, legacy.checkpoint);
  active.adventures.bellFord.route = 'unknown';
  assert.deepEqual(decodeSave(JSON.stringify(active)), original);
});

test('Bell: the bronze bell follows the animated neck and the family gathers at the post', async t => {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile(new URL('../public/assets/characters/horse.glb', import.meta.url));
  t.mock.method(GLTFLoader.prototype, 'load', function (_url, success, _progress, failure) {
    this.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '', success, failure);
  });
  const e = ride(undefined, true);
  assert.equal((await e.episode.ready).foal, 'rigged');
  e.rest(.25);
  const [baby, ...family] = e.episode.actors;
  const bell = baby.getObjectByName('FoalBell');
  assert.equal(bell.parent.parent.name, 'Neck2');
  const first = bell.getWorldPosition(new THREE.Vector3());
  depart(e, 'ford');
  for (const goal of L.water) { e.checkpoint(goal); if (goal === L.ford) e.rest(1.6); }
  assert.ok(bell.getWorldPosition(new THREE.Vector3()).distanceTo(first) > 20);
  homeward(e, 'ford');
  assert.ok(family.every((actor, i) => actor.visible && dist(actor.position, L.family[i]) < .1));
  e.episode.dispose();
});

test('Director: both routes, fresh game and returning traveller choose different valid errands', async()=>{
  const {nextErrand}=await import('../src/adventures/bell-state.js');
  const e=ride();
  assert.equal(nextErrand(e.snap()),null);
  const offer=(route,completedRoutes)=>nextErrand({...e.snap(),route,stage:'complete',lantern:true,completedRoutes});
  assert.equal(offer('ford',['ford']),'track');
  assert.equal(offer('bank',['bank']),'shop');
  assert.equal(offer('bank',['ford','bank']),'ray');
  assert.equal(offer('ford',['bank','ford']),'ray');
  const s={...e.snap(),route:'ford',stage:'complete',lantern:true,completedRoutes:['ford'],errands:{active:null,done:['track','ray','shop'],step:0}};
  assert.equal(nextErrand(s),null);
});
