import test from 'node:test';
import assert from 'node:assert/strict';
import {reunionStride, ridingStride, steerOnGround, balanceHorse, grazingContact} from '../src/locomotion.js';

test('reunion accelerates, gathers and stops at the same point at every frame rate', () => {
  for (const distance of [3, 16, 20, 24]) {
    for (const hz of [24, 60, 120]) {
      let previous = reunionStride(distance, 0);
      assert.deepEqual(previous, { progress: 0, speed: 0 });
      for (let frame = 1; frame <= 4*hz; frame++) {
        const next = reunionStride(distance, frame/hz);
        assert.ok(next.progress >= previous.progress && next.progress <= 1);
        assert.ok(next.speed >= 0 && next.speed <= 10.001);
        assert.ok(Math.abs(next.speed - previous.speed) <= 19/hz);
        previous = next;
      }
      assert.deepEqual(previous, { progress: 1, speed: 0 });
    }
  }
});

test('flat run-up and braking cover the same distance at different simulation rates', () => {
  function run(dt) {
    let speed=0, distance=0;
    for (let i=0;i<Math.round(4/dt);i++) {
      speed=ridingStride(speed,i*dt<2 ? 12 : 0,0,0,dt);
      distance+=speed*dt;
    }
    assert.equal(speed,0);
    return distance;
  }
  assert.ok(Math.abs(run(1/30)-run(1/120))<.15);
});
test('turn radius and terrain moderate a gallop, and balance recovers at rest', () => {
  assert.ok(ridingStride(10,12,.9,0,.05)<ridingStride(10,12,0,0,.05));
  assert.ok(ridingStride(10,12,0,Math.PI,.05)<10);
  assert.ok(steerOnGround(0,0,1,0,.05)>steerOnGround(0,0,1,12,.05));
  const b={roll:0,pitch:0};
  for(let i=0;i<30;i++)balanceHorse(b,-8,1.2,10,true,1/30);
  assert.ok(b.roll<-.1 && b.pitch>.05);
  for(let i=0;i<60;i++)balanceHorse(b,0,0,0,true,1/30);
  assert.ok(Math.hypot(b.pitch,b.roll)<.001);
});

test('the natural approach to Alex skims the end of the log; a head-on hit stops', () => {
  const dx=16.310253813-14,dz=15.194412121-14,d=Math.hypot(dx,dz);
  assert.ok(grazingContact(17-16.310253813,12.5-15.194412121,dx/d,dz/d));
  assert.equal(grazingContact(-dx,-dz,dx/d,dz/d),false);
});

test('ordinary grades are preserved, steep inclines cap cross-bank lean independently of pitch', async () => {
  const {Vector3} = await import('three');
  const {ridingUp} = await import('../src/locomotion.js');
  const mild = new Vector3(.11,1,-.13).normalize();
  assert.ok(ridingUp(mild.clone(),0).distanceTo(mild)<1e-9);
  const steep = new Vector3(1.3,1,0).normalize();
  const across = ridingUp(steep.clone(),0), along = ridingUp(steep.clone(),Math.PI/2);
  assert.ok(Math.atan2(across.x,across.y) < .29);
  assert.ok(Math.atan2(along.x,along.y) > .48);
  assert.ok(Math.atan2(along.x,along.y) < .54);
});
