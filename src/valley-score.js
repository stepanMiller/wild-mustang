/** Original local score and Foley. Source and credits in docs/VALLEY_SCORE.md.
 * Web Audio buffers share the already unlocked context, even on iOS. */
export const SCORE_ASSETS = Object.freeze(Object.fromEntries([
  'trail', 'ride', 'starlight', 'evening', 'bell', 'echo', 'foal', 'herd', 'finale', 'lasso', 'gate', 'rescue-win'
].map(id => [id, `assets/audio/score/${id}.mp3`])));

const phrases = {
  starlight: { theme: 'starlight', level: .80, effects: ['foal', 'bell', 'echo'] },
  lanterns: { theme: 'starlight', level: .48, effects: ['bell', 'foal', 'echo'] },
  starlitHome: { theme: 'starlight', level: .90, effects: ['herd','foal'] },
  echo:     { theme: 'trail', level: .87, effects: ['foal'] },
  trust:    { theme: 'trail', level: .67, effects: ['foal', 'echo'] },
  bells:    { theme: 'ride', level: .8, effects: ['foal', 'bell', 'echo'] },
  song:     { theme: 'ride', level: .18, effects: ['bell', 'echo'] },
  reunion:  { theme: 'ride', level: 1, effects: ['foal', 'herd'] },
  complete: { effects: ['foal', 'herd'] },
  rescue:   { effects: ['lasso', 'gate'] }
};
const gains = { call: .7, foal: .54, herd: .53, bell: .58, echo: .56, lasso: .58, gate: .57, finale: 1, 'rescue-win': 1 };
const isMusic = id => ['trail', 'ride', 'starlight', 'finale', 'rescue-win'].includes(id);
const notes = [1, 2 ** (5 / 12), 2 ** (2 / 12)]; // A4 D5 B4
const bound = (x, low, high) => Number.isFinite(x) ? Math.min(high, Math.max(low, x)) : 0;

export function createValleyScore({ fetchBytes, decode, loadEffect, audible, levels, unavailable, failures, fade }) {
  let ctx, musicBus, ambienceBus, accentsBus;
  let scene = null, ending = false, accentStarts = 0, lastAccent = null, generation = 0;
  let wantedTheme = null, wantedAmbience = false;
  const clips = new Map(), pending = new Map(), active = new Set(), loops = new Map(), offsets = new Map();
  const valley = () => scene !== null && scene !== 'rescue';
  const enabled = id => audible() && (isMusic(id) ? levels.music > 0 : levels.sfx > 0);

  function attach(context, music, ambience, effects) {
    ctx = context;
    musicBus = music;
    ambienceBus = ambience;
    accentsBus = ctx.createGain();
    accentsBus.connect(effects);
  }

  function duck(speaking) {
    fade(accentsBus?.gain, speaking ? .52 : 1, speaking ? .06 : .26);
  }

  function load(id) {
    if (clips.has(id)) return Promise.resolve(clips.get(id));
    if (pending.has(id)) return pending.get(id).promise;
    if (failures.has(id)) return Promise.resolve(null);
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const entry = { controller };
    pending.set(id, entry);
    entry.promise = (async () => {
      try {
        const bytes = await fetchBytes(SCORE_ASSETS[id], id, controller?.signal);
        if (!bytes || pending.get(id) !== entry) return null;
        const buffer = await decode(bytes);
        if (pending.get(id) !== entry) return null;
        clips.set(id, buffer);
        return buffer;
      } catch {
        return pending.get(id) === entry ? unavailable(id) : null;
      } finally {
        if (pending.get(id) === entry) pending.delete(id);
      }
    })();
    return entry.promise;
  }

  function retain(ids) {
    for (const [id, request] of pending) {
      if (ids.has(id)) continue;
      pending.delete(id);
      request.controller?.abort();
    }
    for (const id of clips.keys()) if (!ids.has(id)) clips.delete(id);
  }

  function disconnect(track) {
    active.delete(track);
    if (loops.get(track.id) === track) loops.delete(track.id);
    track.source.onended = null;
    for (const node of track.nodes) {
      try { node.disconnect(); } catch {}
    }
  }

  function stop(track, seconds = 0) {
    if (loops.get(track.id) === track) loops.delete(track.id);
    if (seconds) fade(track.gain.gain, 0, seconds);
    try { track.source.stop(ctx.currentTime + seconds); } catch { seconds = 0; }
    if (!seconds) disconnect(track);
  }

  function start(id, buffer, bus, volume, { loop = false, rate = 1, pan = 0, distance = 0 } = {}) {
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    const track = { id, source, gain, nodes: [source, gain], loop };
    try {
      source.buffer = buffer;
      source.loop = loop;
      // Some WebKit MP3 decoders expose encoder priming and trailing
      // padding. Repeat exactly 32 bars, with no silent seam or phase drift.
      if (loop && id === 'starlight' && Math.abs(buffer.duration - 51.264) < .001) {
        source.loopStart = 1105 / 32000;
        source.loopEnd = source.loopStart + 51.2;
      }
      source.playbackRate.value = rate;
      source.connect(gain);
      let tail = gain;
      if (distance > 6 && ctx.createBiquadFilter) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = Math.max(2400, 11500 / (1 + distance / 16));
        tail.connect(filter); tail = filter; track.nodes.push(filter);
      }
      if (pan && ctx.createStereoPanner) {
        const spatial = ctx.createStereoPanner();
        spatial.pan.value = pan * .78;
        tail.connect(spatial); tail = spatial; track.nodes.push(spatial);
      }
      tail.connect(bus);
      gain.gain.value = loop ? 0 : volume;
      if (loop) fade(gain.gain, volume, id === 'evening' ? 1.5 : .25);
      source.onended = () => disconnect(track);
      const offset = loop ? offsets.get(id) || 0 : 0;
      track.startTime = ctx.currentTime - offset;
      source.start(0, offset + (source.loopStart || 0));
      active.add(track);
      if (loop) loops.set(id, track);
      return true;
    } catch {
      disconnect(track);
      return Boolean(unavailable(id));
    }
  }

  async function loop(id) {
    const buffer = await load(id);
    if (!buffer || loops.has(id) || !enabled(id)) return;
    if (id === 'evening' && wantedAmbience) start(id, buffer, ambienceBus, .29, { loop: true });
    if (id === wantedTheme) start(id, buffer, musicBus, phrases[scene].level, { loop: true });
  }

  // A single scene owns the cache. An outgoing bed only lives through its fade.
  // Never start or retain a muted channel, including work queued before a mute.
  function sync() {
    const phrase = phrases[scene];
    wantedTheme = phrase?.theme && !ending && levels.music > 0 ? phrase.theme : null;
    wantedAmbience = valley() && levels.sfx > 0;
    for (const track of active) {
      if (!(isMusic(track.id) ? levels.music > 0 : levels.sfx > 0)) stop(track);
    }
    for (const [id, track] of loops) {
      if (id === wantedTheme) fade(track.gain.gain, phrase.level, .55);
      else if (id !== 'evening' || !wantedAmbience) stop(track, .42);
    }
    const ids = new Set();
    if (wantedTheme) ids.add(wantedTheme);
    if (wantedAmbience) ids.add('evening');
    if (phrase && levels.sfx > 0) for (const id of phrase.effects) ids.add(id);
    if (levels.music > 0 && scene === 'rescue') ids.add('rescue-win');
    if (levels.music > 0 && (scene === 'reunion' || scene === 'starlitHome' || scene === 'complete')) ids.add('finale');
    retain(ids);
    if (!audible()) return;
    for (const id of ids) {
      if (id === wantedTheme || id === 'evening') void loop(id);
      else void load(id);
    }
  }

  function pause() {
    ++generation;
    for (const track of active) {
      if (loops.get(track.id) === track) {
        const cycle = track.source.loopEnd - track.source.loopStart || track.source.buffer.duration;
        offsets.set(track.id, (ctx.currentTime - track.startTime) % cycle);
      }
      stop(track);
    }
  }

  function reset() {
    pause();
    retain(new Set());
    offsets.clear();
    scene = wantedTheme = lastAccent = null;
    wantedAmbience = ending = false;
  }

  function setScore(next) {
    if (next === scene || (next !== null && !Object.prototype.hasOwnProperty.call(phrases, next))) return false;
    if (next === null || next === 'rescue' || scene === 'rescue') reset();
    if (next === 'reunion') {
      const ride = loops.get('ride');
      if (ride) stop(ride, .22);
      offsets.delete('ride');
    }
    scene = next;
    ending = false;
    sync();
    return true;
  }

  async function playAccent(id, pan = 0, note = 0, distance = 0) {
    if (!scene || !Object.prototype.hasOwnProperty.call(gains, id) || !enabled(id)) return false;
    if (['rescue-win', 'lasso', 'gate'].includes(id) !== (scene === 'rescue')) return false;
    const ticket = generation;
    // In the duet, Veter answers the foal's soft note with the bronze bell.
    const clip = id === 'call' && scene === 'song' ? 'bell' : id;
    const music = isMusic(id);
    if (music) {
      if (ending) return false;
      ending = true;
      sync();
    }
    const buffer = await (clip === 'call' ? loadEffect('horse-call') : load(clip));
    if (!buffer || ticket !== generation || !enabled(id)) return false;
    const space = music ? 0 : bound(distance, 0, 150);
    const volume = gains[id] / (1 + Math.max(0, space - 4) * .017);
    const rate = ['bell', 'echo'].includes(clip) ? notes[Math.round(bound(note, 0, 2))] : 1;
    const accents = [...active].filter(track => !track.loop);
    if (accents.length >= 5) stop(accents[0]);
    if (!start(id, buffer, music ? musicBus : accentsBus, volume,
      { rate, pan: music ? 0 : bound(pan, -1, 1), distance: space })) return false;
    ++accentStarts; lastAccent = id;
    return true;
  }

  function resume() {
    for (const id of Object.keys(SCORE_ASSETS)) failures.delete(id);
    sync();
  }

  function status() {
    return Object.freeze({
      scene, lastAccent, accentStarts,
      music: loops.has(wantedTheme) ? wantedTheme : null,
      evening: loops.has('evening'), active: active.size, pending: pending.size,
      cacheBytes: [...clips.values()].reduce((sum, buffer) => sum + buffer.length * buffer.numberOfChannels * 4, 0)
    });
  }

  return { attach, duck, valley, pause, reset, resume, sync, setScore, playAccent, status };
}
