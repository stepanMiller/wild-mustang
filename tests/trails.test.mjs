import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTrails } from '../src/adventures/trails.js';
import { createTrailsSave, validateTrailsSave, TRAILS_LAYOUT as L, TRAILS_LINES } from '../src/adventures/trails-state.js';

function episode(saved, loadModels = false) {
  const events = [], scene = new THREE.Scene();
  const game = createTrails({ THREE, scene, hAt: (x, z) => 4 + x * .02 + z * .04,
    normalAt: () => new THREE.Vector3(-.02, 1, -.04).normalize(), makeHorse(scale) {
      const obj = new THREE.Group();
      obj.scale.setScalar(scale);
      return obj;
    }, loadModels, onEvent(e) {
      events.push(e);
      assert.ok(game.snapshot(), 'all event handlers see coherent saves: ' + JSON.stringify(e));
    } });
  const player = { ...game.start(saved), grounded: true, speed: 0 };
  const act = () => {
    const action = game.action(player);
    assert.ok(action, 'available action in ' + game.stage);
    action.fn();
    return action;
  };
  function step() {
    const before = game.snapshot().foal;
    game.update(.05, player);
    game.pose(.05);
    const after = game.snapshot();
    assert.ok(after, 'checkpoint after every frame');
    assert.ok(Math.hypot(after.foal.x - before.x, after.foal.z - before.z) <= .601, 'continuous foal motion');
    return after;
  }
  function wait(seconds) {
    player.speed = 0;
    for (let i = 0; i < Math.round(20 * seconds); i++) step();
    return game.snapshot();
  }
  function walk([x, z], speed = 6, visit) {
    player.heading = Math.atan2(x - player.x, z - player.z);
    player.speed = speed;
    let d;
    while ((d = Math.hypot(player.x - x, player.z - z)) > .001) {
      const rate = Math.min(1, speed * .05 / d);
      player.x += (x - player.x) * rate;
      player.z += (z - player.z) * rate;
      const frame = step();
      if (visit) visit(frame);
    }
    player.speed = 0;
  }
  const restart = () => {
    const state = game.snapshot();
    game.stop();
    assert.equal(game.action(player), null);
    game.start(JSON.parse(JSON.stringify(state)));
    assert.deepEqual(game.snapshot(), state);
  };
  return { game, player, step, wait, walk, act, restart, events, scene };
}

function approach(e) {
  e.wait(2);
  e.act();
  for (const point of [...L.prints, ...L.flowers]) {
    assert.deepEqual(e.game.target(), point);
    e.walk(point);
  }
  assert.equal(e.game.stage, 'branch');
  assert.equal(e.game.action(e.player), null);
  e.walk([74,40]);
  assert.ok(e.game.obstacles.every(o => o.active));
  assert.equal(e.game.action(e.player).label, 'Сдвинуть ветку');
}

test('Star Trails: checkpoints reject scrambled counts, invalid coordinates and broken branch choices', () => {
  const saved = createTrailsSave(), copy = validateTrailsSave(saved);
  assert.deepEqual(copy, saved);
  copy.butterfly.x++;
  copy.foal.z++;
  copy.herd[0].heading++;
  copy.player.x++;
  assert.deepEqual(saved, createTrailsSave());
  for (const overrides of [
    { version: 3 }, { stage: 'other' }, { stage: 'flowers' }, { trackIndex: 1 }, { flowerIndex: -1 },
    { guideIndex: 1.5 }, { stage: 'complete' }, { stage: 'branch', trackIndex: 3, flowerIndex: 3, choice: 'jump' },
    { stageTime: 9 }, { herd: new Array(3) }, { herd: [null, null, null] }, { playTime: 1, player: null },
    { butterfly: { x: 1, z: 2, heading: Infinity } }, { bloom: NaN }, { charge: .2 }, { pathIndex: 10 },
    { stage: 'tracks', pathIndex: 6 },
    { stage: 'beacon', trackIndex: 3, flowerIndex: 3, guideIndex: 3, choice: 'jump', pathIndex: 11 },
    { player: { x: -110, z: 3, heading: 1 } }, { foal: { x: 3, z: 4, heading: NaN } },
  ]) assert.equal(validateTrailsSave({ ...saved, ...overrides }), null, JSON.stringify(overrides));
  assert.equal(validateTrailsSave(null), null);
  assert.equal(validateTrailsSave([]), null);
});

test('Star Trails: first listen, ordered tracks, flower responses and no score for skipping a target', () => {
  const e = episode();
  assert.equal(e.game.action(e.player).label, 'Прислушаться');
  e.wait(20);
  assert.equal(e.game.stage, 'listen');
  assert.equal(e.events.filter(q => q.id === 'trails-intro').length, 2);
  assert.ok(e.events.filter(q => q.cue === 'hoof').length >= 4);
  const old = e.act();
  e.wait(1);
  assert.ok(e.game.group.getObjectByName('Hoofprints0').visible);
  e.walk([-35, -20]);
  assert.equal(e.game.snapshot().trackIndex, 0);
  assert.deepEqual(e.game.target(), L.prints[0]);
  e.restart();
  for (const p of L.prints) e.walk(p);
  assert.equal(e.game.tracker().mission, 2);
  e.walk(L.flowers[0]);
  const frame = e.game.snapshot();
  assert.ok(frame.bloom > 0 && frame.bloom < 1);
  e.restart();
  assert.equal(e.wait(2).bloom, 1);
  assert.deepEqual(e.game.target(), L.flowers[1]);
  e.walk(L.flowers[1]);
  e.walk(L.flowers[2]);
  assert.deepEqual(e.events.filter(q => q.cue === 'bell').map(q => q.note), [0,1,2]);
  e.game.stop();
  const saved = e.game.snapshot();
  e.wait(10);
  assert.deepEqual(e.game.snapshot(), saved);
  assert.ok(e.game.obstacles.every(o => !o.active));
  e.game.start();
  old.fn();
  assert.deepEqual(e.game.snapshot(), createTrailsSave());
  e.game.dispose();
  assert.equal(e.scene.children.length, 0);
});

test('Star Trails: jump and push both work, the foal copies a jump, and the guide waits for a lost rider', () => {
  for (const choice of ['jump', 'push']) {
    const e = episode();
    approach(e);
    e.restart();
    const stale = e.game.action(e.player);
    if (choice === 'jump') {
      e.player.grounded = false;
      e.step();
      e.player.grounded = true;
    } else e.act();
    stale.fn();
    assert.equal(e.game.snapshot().choice, choice);
    assert.equal(e.game.tracker().mission, 4);
    assert.ok(e.game.obstacles.every(o => !o.active));
    e.wait(.35);
    const before = e.game.snapshot().butterfly;
    assert.ok(before.z > L.branch[1] && before.z < L.stops[0][1]);
    e.restart();
    let height = 0;
    e.walk(L.stops[0], 4, frame => {
      height = Math.max(height, e.game.actors[0].position.y - (4 + frame.foal.x * .02 + frame.foal.z * .04));
    });
    if (choice === 'jump') assert.ok(height > 1.3);
    else assert.equal(height, 0);
    assert.equal(e.wait(1).guideIndex, 1);
    e.walk([84,64]);
    assert.equal(e.wait(22).guideIndex, 1);
    assert.ok(e.events.some(q => q.id === 'trails-wait'));
    for (const p of L.stops.slice(1)) {
      assert.deepEqual(e.game.target(), p);
      e.walk(p);
      e.wait(.5);
    }
    assert.equal(e.game.stage, 'beacon');
    e.game.dispose();
  }
});

test('Star Trails: a partly lit star waits, even if the player leaves or reloads. Finale and free roaming are repeatable', () => {
  const e = episode();
  approach(e);
  e.act();
  for (const p of L.stops) e.walk(p);
  e.walk(L.home);
  const star = e.wait(1.3);
  assert.ok(star.charge > 0 && star.charge < 1);
  assert.ok(e.game.group.getObjectByName('HerdStar').visible);
  const butterfly = e.game.group.getObjectByName('BlueButterfly');
  const lights = e.game.group.getObjectByName('TrailFireflies').geometry;
  assert.ok(butterfly.visible);
  assert.ok(Math.hypot(butterfly.position.x - L.home[0], butterfly.position.z - L.home[1]) < 5);
  assert.ok(lights.drawRange.count <= lights.attributes.position.count);
  assert.equal(e.game.action(e.player), null);
  e.walk(L.stops[2]);
  assert.equal(e.wait(12).charge, star.charge);
  e.restart();
  e.walk(L.home);
  assert.equal(e.wait(3).charge, 1);
  assert.equal(e.game.action(e.player).label, 'Позвать табун');
  e.act();
  const saved = e.wait(2);
  const resumed = episode(saved);
  assert.deepEqual(resumed.wait(4), e.wait(4));
  assert.equal(e.game.portrait().weight, 1);
  assert.equal(butterfly.visible, false);
  assert.ok(e.game.actors.every(a => a.visible));
  e.wait(12);
  assert.ok(e.game.isComplete());
  assert.equal(e.game.target(), null);
  assert.equal(e.events.filter(q => q.type === 'complete').length, 1);
  assert.ok(e.events.some(q => q.id === 'trails-finale'));
  assert.ok(e.events.filter(q => q.type === 'dialog').every(q => TRAILS_LINES[q.id].text === q.text));
  e.act();
  assert.equal(e.game.action(e.player), null);
  e.wait(6);
  assert.deepEqual(e.events.filter(q => q.stage === 'complete' && q.type === 'sound').map(q => q.cue), ['call','foal','herd']);
  e.game.start();
  assert.deepEqual(e.game.snapshot(), createTrailsSave());
});

test('Star Trails: a galloping shortcut cannot trap the foal behind the branch or strand the lanterns', () => {
  const e = episode();
  const visit = ([x,z]) => { Object.assign(e.player, { x,z }); e.step(); };
  e.act();
  for (const point of [...L.prints, ...L.flowers, L.branch]) visit(point);
  e.act();
  for (const p of L.stops) { visit(p); e.wait(2.6); }
  visit(L.home);
  assert.equal(e.wait(.5).charge, 0, 'wait for the foal');
  e.restart();
  assert.equal(e.wait(18).charge, 1);
});

test('Star Trails: real foal rig jumps and greets its mother with their muzzles together', async t => {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile(new URL('../public/assets/characters/horse.glb', import.meta.url));
  t.mock.method(GLTFLoader.prototype, 'load', function (_url, success, _progress, failure) {
    this.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '', success, failure);
  });
  const e = episode(undefined, true);
  assert.equal((await e.game.ready).foal, 'rigged');
  const [foal, mom] = e.game.actors;
  approach(e);
  e.player.grounded = false;
  e.step();
  e.player.grounded = true;
  const gaits = new Set();
  for (const p of L.stops) e.walk(p, 6, () => gaits.add(foal.userData.animationState));
  assert.ok(gaits.has('Gallop_Jump'));
  e.walk(L.home);
  e.wait(4);
  e.act();
  e.wait(5.5);
  const muzzle = horse => horse.getObjectByName('Head').localToWorld(new THREE.Vector3(0, 1.099, .062));
  for (let i = 0; i < 65; i++) {
    e.step();
    e.scene.updateMatrixWorld(true);
    const gap = muzzle(mom).distanceTo(muzzle(foal));
    assert.ok(gap < .2, 'muzzle spacing ' + gap);
  }
  e.game.dispose();
});
