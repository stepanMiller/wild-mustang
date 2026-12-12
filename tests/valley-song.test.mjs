import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createValleySave, validateValleySave, VALLEY_LAYOUT as L, VALLEY_LINES } from '../src/adventures/valley-state.js';
import { createValleySong } from '../src/adventures/valley-song.js';

function episode(saved) {
  const events = [], scene = new THREE.Scene();
  const game = createValleySong({ THREE, scene, hAt: (x, z) => 4 + x * .02 + z * .04,
    normalAt: () => new THREE.Vector3(-.02, 1, -.04).normalize(), makeHorse: () => new THREE.Group(),
    loadModels: false, onEvent(e) {
      events.push(e);
      if (e.type === 'progress') assert.ok(game.snapshot(), 'progress event must always contain a valid checkpoint');
    } });
  const player = { ...game.start(saved), speed: 0 };
  function step() {
    game.update(.05, player);
    game.pose(.05);
    const state = game.snapshot();
    assert.ok(state, 'every frame must be resumable');
    return state;
  }
  function wait(seconds) {
    player.speed = 0;
    for (let i = 0; i < Math.round(20 * seconds); i++) step();
    return game.snapshot();
  }
  function walk([x, z], speed = 6, onStep) {
    let d;
    player.speed = speed;
    player.heading = Math.atan2(x - player.x, z - player.z);
    while ((d = Math.hypot(player.x - x, player.z - z)) > .001) {
      const rate = Math.min(1, speed * .05 / d);
      player.x += (x - player.x) * rate;
      player.z += (z - player.z) * rate;
      onStep?.(step());
      if (!onStep) step();
    }
    player.speed = 0;
  }
  const act = () => {
    const action = game.action(player);
    assert.ok(action, 'action available in ' + game.stage);
    action.fn();
    return action;
  };
  return { game, player, step, walk, wait, act, events, scene };
}

function trust(e) {
  e.wait(.5);
  e.act();
  assert.equal(e.game.stage, 'trust');
  e.walk(L.foal);
  assert.equal(e.game.action(e.player), null, 'the foal first needs a quiet moment');
  e.wait(2.5);
  assert.ok(e.game.portrait()?.weight > .9);
  e.act();
  assert.equal(e.game.stage, 'bells');
}

function arrive(e) {
  trust(e);
  for (const [i, bell] of L.bells.entries()) {
    assert.deepEqual(e.game.target(), bell);
    e.walk(bell);
    e.wait(1.5);
    assert.equal(e.game.snapshot().bellIndex, i + 1);
    assert.equal(e.game.portrait(), null);
  }
  e.walk(L.home);
  e.wait(2);
  assert.equal(e.game.stage, 'song');
}

test('valley save validates ordered stages, isolated positions and the two voices of a pending bell', () => {
  const s = createValleySave(), restored = validateValleySave(s);
  assert.deepEqual(restored, s);
  restored.herd[0].x += 10;
  restored.foal.heading += 1;
  restored.player.x += 8;
  assert.deepEqual(s, createValleySave());
  for (const bad of [null, [], {}, ...[
    { version: 3 }, { stage: 'other' }, { stage: 'song' }, { stage: 'complete' }, { stage: 'bells', bellIndex: 4 },
    { stage: 'bells', bellIndex: 3, pending: true }, { calm: Infinity }, { recall: 1 }, { beatTime: NaN },
    { stage: 'song', bellIndex: 3, noteIndex: 3 }, { player: { x: 110, z: 0, heading: 1 } }, { herd: [null, null, null] },
    { herd: new Array(3) }, { pending: true }, { stageTime: 9 }, { foal: { x: 0, z: -5, heading: Infinity } },
  ].map(p => ({ ...s, ...p }))]) assert.equal(validateValleySave(bad), null);
});

test('valley keeps the search interactive and gives every unanswered call a visible cue', () => {
  const e = episode();
  assert.equal(e.game.guideId(), 'valley-intro');
  e.wait(18);
  assert.equal(e.game.stage, 'echo');
  assert.equal(e.events.filter(q => q.id === 'valley-intro').length, 2);
  assert.ok(e.game.group.getObjectByName('ValleyFireflies').visible);
  const old = e.act();
  e.wait(.9);
  assert.ok(e.events.some(q => q.cue === 'foal' && q.stage === 'trust'));
  assert.ok(e.game.group.children.some(o => o.name === 'ValleyEcho' && o.visible));
  assert.equal(e.game.action(e.player), null);
  e.game.stop();
  const paused = e.game.snapshot();
  e.wait(2);
  assert.deepEqual(e.game.snapshot(), paused);
  assert.ok(e.game.obstacles.every(o => o.active === false));
  e.game.start();
  old.fn();
  assert.equal(e.game.stage, 'echo', 'old input from a previous run cannot act on replay');
  e.game.dispose();
  assert.equal(e.scene.children.length, 0);
});

test('one continuous ride rings the three bells in order and the child answers each before moving on', () => {
  const e = episode();
  trust(e);
  let before = e.game.snapshot();
  for (const next of [...L.bells, L.home]) {
    e.walk(next, 6, state => {
      assert.ok(Math.hypot(state.foal.x - before.foal.x, state.foal.z - before.foal.z) < .61, 'no instant catch-up');
      before = state;
    });
  }
  e.wait(3);
  assert.equal(e.game.stage, 'song');
  assert.deepEqual(e.events.filter(q => q.type === 'sound' && q.stage === 'bells' && ['bell', 'echo'].includes(q.cue))
    .map(q => q.cue + q.note), ['bell0', 'echo0', 'bell1', 'echo1', 'bell2', 'echo2']);
});

test('a detour, a missed cue, a reload and a recall cannot strand a foal at the first arch', () => {
  const e = episode();
  trust(e);
  e.wait(3);
  e.walk([-70, 50], 12);
  assert.equal(e.game.snapshot().bellIndex, 0);
  assert.ok(e.game.snapshot().foal.x > 40);
  Object.assign(e.player, { x: L.bells[0][0], z: L.bells[0][1] });
  const saved = e.step();
  assert.equal(saved.pending, true);
  assert.ok(saved.lag > 0);
  const resumed = episode(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(resumed.game.snapshot(), saved);
  assert.equal(resumed.game.guideId(), 'valley-wait');
  resumed.act();
  assert.equal(resumed.game.action(resumed.player), null);
  assert.equal(resumed.wait(5).bellIndex, 1);
  assert.equal(e.wait(14).bellIndex, 1, 'patient players also succeed without pressing a button');
});

test('the duet has no timeout, survives leaving the meadow and resumes on the exact unanswered note', () => {
  const e = episode();
  arrive(e);
  for (let note = 0; note < 3; note++) {
    e.wait(13);
    const s = e.game.snapshot();
    assert.equal(s.noteIndex, note);
    assert.equal(s.listening, true);
    assert.ok(e.game.group.getObjectByName('ValleyNote' + note).visible);
    if (note === 1) {
      e.walk(L.bells[2]);
      assert.equal(e.game.action(e.player), null);
      e.game.start(e.game.snapshot());
      e.walk(L.home);
    }
    const before = e.game.snapshot();
    e.game.start(JSON.parse(JSON.stringify(before)));
    assert.deepEqual(e.game.snapshot(), before);
    const answered = e.act();
    answered.fn();
    assert.equal(e.game.snapshot().noteIndex, note + 1);
    assert.equal(e.game.action(e.player), null);
  }
  assert.equal(e.game.stage, 'reunion');
  const save = e.wait(2);
  const other = episode(save);
  other.wait(4);
  e.wait(4);
  assert.deepEqual(other.game.snapshot(), e.game.snapshot());
  assert.ok(e.game.portrait()?.weight > .9);
  e.wait(8);
  assert.equal(e.game.isComplete(), true);
  assert.equal(e.events.filter(q => q.type === 'complete').length, 1);
  assert.deepEqual(e.events.filter(q => q.cue === 'call' && q.stage === 'song').map(q => q.note), [0, 1, 2]);
  assert.ok(e.events.some(q => q.id === 'valley-finale'));
  assert.ok(e.events.filter(q => q.type === 'dialog').every(q => VALLEY_LINES[q.id].text === q.text));
  e.act();
  e.wait(5);
  assert.deepEqual(e.events.filter(q => q.stage === 'complete' && q.type === 'sound').map(q => q.cue), ['call', 'foal', 'herd']);
  e.game.start();
  assert.deepEqual(e.game.snapshot(), createValleySave());
});

test('the actual horse rigs meet muzzle to muzzle and release the hero pose when leaving', async t => {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { attachCharacters } = await import('../src/characters/characters.js');
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile(new URL('../public/assets/characters/horse.glb', import.meta.url));
  // Exercise the shipping skin, animations and proportions without a web server.
  t.mock.method(GLTFLoader.prototype, 'load', function (_url, success, _progress, failure) {
    this.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '', success, failure);
  });
  const scene = new THREE.Scene(), hero = new THREE.Group();
  scene.add(hero);
  const own = attachCharacters({ THREE, horse: hero });
  const game = createValleySong({ THREE, scene, hAt: () => 0, hero, makeHorse(scale) {
    const horse = new THREE.Group();
    horse.scale.setScalar(scale);
    return horse;
  } });
  const player = { x: 49, z: 62.35, heading: 0 };
  hero.position.set(player.x, 0, player.z);
  game.start({ ...createValleySave(), stage: 'trust', player });
  assert.equal((await own.ready).horse, 'rigged');
  assert.equal((await game.ready).foal, 'rigged');
  const neck = hero.getObjectByName('Neck1');
  let original;
  for (let i = 0; i < 80; i++) {
    game.update(.05, player);
    own.update(.05, { speed: 0, grounded: true });
    original = neck.quaternion.clone();
    game.pose(.05);
    if (i < 30) continue;
    scene.updateMatrixWorld(true);
    const muzzle = horse => horse.getObjectByName('Head').localToWorld(new THREE.Vector3(0, 1.099, .062));
    const gap = muzzle(hero).distanceTo(muzzle(game.actors[0]));
    assert.ok(gap < .18, 'muzzles separated by ' + gap);
  }
  assert.ok(original.angleTo(neck.quaternion) > .3);
  game.stop();
  assert.ok(original.angleTo(neck.quaternion) < 1e-5);
  game.dispose();
  own.dispose();
});
