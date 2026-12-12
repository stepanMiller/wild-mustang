import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdventureAudio } from '../src/audio.js';

const settle = () => new Promise(resolve => setImmediate(resolve));
function setup(block) {
  const sources = [], requested = [], panners = [];
  class Node {
    gain = { value: 1 };
    playbackRate = { value: 1 };
    pan = { value: 0 };
    connect() {}
    disconnect() {}
    start(at, offset) { this.offset = offset; }
    stop() { this.stopped = true; }
  }
  class Context {
    currentTime = 0;
    state = 'suspended';
    createGain() { return new Node(); }
    createMediaElementSource() { return new Node(); }
    createStereoPanner() { const n = new Node(); panners.push(n); return n; }
    createBufferSource() { const n = new Node(); sources.push(n); return n; }
    decodeAudioData(bytes, done) { done({ duration: 40, numberOfChannels: 1, length: 480 }); }
    resume() { this.state = 'running'; }
    suspend() { this.state = 'suspended'; }
  }
  const audio = createAdventureAudio({
    AudioContextClass: Context,
    createMedia: () => ({ addEventListener() {}, play() { this.paused = false; }, pause() { this.paused = true; } }),
    fetchAudio: async path => {
      if (path.includes('/score/')) requested.push(path.split('/').pop());
      await block?.(path);
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(16) };
    }
  });
  return { audio, requested, sources, panners };
}

test('score starts only for an unlocked adventure and rests during the duet', async () => {
  const { audio, requested, sources, panners } = setup();
  await audio.unlock(); await settle();
  assert.deepEqual(requested, []);
  audio.setScore('echo'); await settle();
  assert.deepEqual(requested.sort(), ['evening.mp3','foal.mp3','trail.mp3']);
  assert.equal(audio.status().streams.music.playing, false);
  assert.equal(audio.status().score.music, 'trail');
  assert.equal(await audio.playAccent('foal', -.9, 0, 27), true);
  assert.ok(panners.at(-1).pan.value < 0);
  audio.setScore('bells'); await settle();
  assert.equal(audio.status().score.music, 'ride');
  audio.setScore('song');
  for (const [note, offset] of [0,5,2].entries()) {
    for (const id of ['echo','call']) {
      assert.equal(await audio.playAccent(id, 0, note), true);
      assert.equal(sources.at(-1).playbackRate.value, 2 ** (offset / 12));
    }
  }
  audio.setScore('reunion');
  assert.equal(await audio.playAccent('herd'), true);
  assert.equal(await audio.playAccent('finale'), true);
  assert.equal(await audio.playAccent('finale'), false);
  assert.equal(audio.status().score.music, null);
  audio.pause();
  assert.ok(sources.every(source => source.stopped));
  await audio.resume(); await settle();
  assert.equal(audio.status().score.music, null);
  assert.equal(audio.status().score.evening, true);
  audio.reset();
  assert.equal(audio.status().score.cacheBytes, 0);
  assert.equal(audio.status().streams.music.playing, true);
});

test('music and effect channels are independent with a callback-only decoder', async () => {
  const { audio, requested } = setup();
  audio.setScore('rescue');
  audio.setSettings({ sfx: 0 });
  assert.equal(requested.length, 0);
  await audio.unlock(); await settle();
  assert.deepEqual(requested, ['rescue-win.mp3']);
  assert.equal(await audio.playAccent('gate'), false);
  audio.setSettings({ sfx: 1, music: 0 });
  for (const id of ['gate','lasso']) assert.equal(await audio.playAccent(id), true);
  assert.equal(await audio.playAccent('rescue-win'), false);
  audio.setSettings({ sfx: 0, music: 1 });
  assert.equal(audio.status().score.active, 0);
  assert.equal(await audio.playAccent('rescue-win'), true);
  assert.equal(audio.status().score.lastAccent, 'rescue-win');
});

test('an aborted load can neither fill a reset cache nor play in a different adventure', async () => {
  let release;
  const blocked = new Promise(resolve => { release = resolve; });
  const { audio } = setup(path => path.includes('/score/') ? blocked : null);
  audio.setScore('echo'); await audio.unlock();
  const old = audio.playAccent('foal');
  audio.reset(); release(); await settle();
  assert.equal(await old, false);
  assert.equal(audio.status().score.active, 0);
  assert.equal(audio.status().score.pending, 0);
  assert.equal(audio.status().score.cacheBytes, 0);
  assert.deepEqual(audio.status().unavailable, []);
});

test('The night ride keeps one loop up to the star and releases it after the reunion', async () => {
  const { audio, requested } = setup();
  audio.setScore('starlight');
  await audio.unlock(); await settle();
  assert.equal(audio.status().score.music, 'starlight');
  audio.setScore('lanterns'); await settle();
  audio.setScore('starlitHome'); await settle();
  assert.equal(requested.filter(path=>path==='starlight.mp3').length,1);
  assert.equal(await audio.playAccent('finale'), true);
  assert.equal(audio.status().score.music, null);
  audio.reset();
  assert.equal(audio.status().score.cacheBytes,0);
});
