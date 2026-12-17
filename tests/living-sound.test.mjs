import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { CLIPS, createLivingSound } from '../src/living/sound.js';

test('Living World ships local speech matching captions, levels and the rendered takes', async () => {
  const manifest = JSON.parse(await readFile(new URL('../docs/living-voices.json', import.meta.url)));
  assert.deepEqual(Object.keys(CLIPS).sort(), manifest.assets.map(c => c.id).sort());
  assert.equal(new Set(Object.values(CLIPS).map(c => c.who)).size, 15);
  assert.equal(manifest.assets.length, 25);
  assert.equal(manifest.assets.reduce((n, r) => n + r.bytes, 0), manifest.totalBytes);
  for (const row of manifest.assets) {
    const { id, path, text, who, durationSeconds, integratedLUFS, truePeakDBTP } = row;
    assert.match(path, /^assets\/living\/[a-z-]+\.mp3$/);
    assert.deepEqual(CLIPS[id], { path, who, text, duration: Number(durationSeconds.toFixed(2)) });
    assert.equal(row.take.prompt.replaceAll('+', ''), text.replaceAll('…', '.'));
    assert.ok(durationSeconds > 1 && durationSeconds < 6);
    assert.ok(Math.abs(integratedLUFS + 19) < .25 && truePeakDBTP <= -2);
    const bytes = await readFile(new URL('../public/' + path, import.meta.url));
    assert.equal(bytes.length, row.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), row.sha256);
  }
});

test('The soundtrack is optional before a gesture and without Web Audio', async () => {
  const sound = createLivingSound({ AudioContextClass: null });
  assert.equal(await sound.play('ray'), false);
  sound.update('mystery');
  sound.start();
  assert.equal(await sound.play('success'), false);
  assert.equal(sound.tone(1), false);
  sound.pause();
  sound.resume();
  sound.stop();
});

// Keep the browser-independent test clock stationary to inspect fades,
// pending decoding, and cancellations without waiting for an audio device.
function harness(t, receive = async () => new ArrayBuffer(24)) {
  const paths = [], sources = [], gains = [], contexts = [];
  const settings = { music: .5, voice: true, sfx: .7 };
  class Param {
    value = 1;
    cancelScheduledValues() {}
    setValueAtTime(v) { this.value = v; }
    linearRampToValueAtTime(v) { this.value = v; }
    exponentialRampToValueAtTime(v) { this.value = v; }
    setTargetAtTime(v) { this.value = v; }
  }
  class Node {
    gain = new Param(); delayTime = new Param(); playbackRate = new Param();
    frequency = new Param(); Q = new Param();
    connect() {}
    disconnect() {}
    start(when) { this.startTime = when; }
    stop(when) { this.stopped = when === undefined; }
    setPeriodicWave() {}
  }
  class Context {
    currentTime = 1; state = 'suspended'; destination = {};
    constructor() { contexts.push(this); }
    createBuffer(_, n) { return { getChannelData: () => new Float32Array(n) }; }
    createPeriodicWave() { return {}; }
    createBufferSource() { const node = new Node(); sources.push(node); return node; }
    createOscillator() { return this.createBufferSource(); }
    createGain() { const gain = new Node(); gains.push(gain); return gain; }
    createDelay() { return new Node(); }
    createBiquadFilter() { return new Node(); }
    async decodeAudioData() { return { speech: true }; }
    async suspend() { this.state = 'suspended'; }
    async resume() { this.state = 'running'; }
    async close() { this.state = 'closed'; }
  }
  const sound = createLivingSound({
    AudioContextClass: Context,
    settings,
    asset: p => '/wild-mustang/' + p,
    fetchAudio: async (url, options) => {
      paths.push([url, options.signal]);
      return { ok: true, arrayBuffer: () => receive(url) };
    }
  });
  t.after(sound.stop);
  return { sound, paths, settings, contexts, gains, sources };
}

test('Speech ducks music and effects, reuses local clips, and observes live preferences', async t => {
  const { sound, paths, settings, contexts, gains, sources } = harness(t);
  assert.equal(await sound.play('ray'), false);
  assert.equal(contexts.length, 0);
  sound.start(); sound.start();
  assert.equal(contexts.length, 1);
  const [music, effects] = gains.map(g => g.gain);
  const full = [music.value, effects.value];
  assert.equal(await sound.play('ray'), true);
  assert.equal(paths[0][0], '/wild-mustang/assets/living/ray.mp3');
  assert.ok(music.value < full[0] / 4 && effects.value < full[1] / 2);
  sources.find(n => n.buffer?.speech).onended();
  assert.deepEqual([music.value, effects.value], full);
  assert.equal(await sound.play('ray'), true);
  assert.equal(paths.length, 1);
  settings.voice = false;
  sound.update('storm');
  assert.ok(sources.at(-1).stopped);
  assert.equal(await sound.play('mira'), false);
  assert.equal(await sound.play('constructor'), false);
  assert.equal(paths.length, 1);
  assert.ok([0, 1, 2, 3, 4].every(sound.tone));
  assert.ok([-1, 5, 1.5, NaN].every(i => !sound.tone(i)));
  for (const id of ['train', 'success', 'wind']) assert.equal(await sound.play(id), true);
  settings.sfx = settings.music = 0;
  sound.update('ride');
  assert.deepEqual([music.value, effects.value], [0, 0]);
  assert.equal(sound.tone(1), false);
  assert.equal(await sound.play('train'), false);
  sound.pause();
  assert.equal(contexts[0].state, 'suspended');
  sound.resume();
  assert.equal(contexts[0].state, 'running');
  sound.stop();
  assert.equal(contexts[0].state, 'closed');
});

test('A late response cannot start after replacement, pause, or a failed request', async t => {
  let finish;
  const waiting = new Promise(resolve => { finish = resolve; });
  const { sound, paths, sources } = harness(t, url => {
    if (url.endsWith('tom.mp3')) throw new Error('missing clip');
    return url.endsWith('ray.mp3') ? waiting : new ArrayBuffer(12);
  });
  sound.start();
  const old = sound.play('ray');
  await Promise.resolve();
  assert.equal(await sound.play('mira'), true);
  assert.equal(paths[0][1].aborted, true);
  const newer = sound.play('ray');
  await Promise.resolve();
  sound.pause();
  assert.equal(paths[2][1].aborted, true);
  sound.resume();
  finish(new ArrayBuffer(24));
  assert.equal(await old, false);
  assert.equal(await newer, false);
  assert.equal(await sound.play('tom'), false);
  assert.equal(sources.filter(n => n.buffer?.speech).length, 1);
  assert.equal(await sound.play('intro'), true);
});
