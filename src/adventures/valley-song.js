import { attachCharacters } from '../characters/characters.js';
import { createGreeting } from './valley-greeting.js';
import { createValleyArt } from './valley-art.js';
import { createValleySave, validateValleySave, VALLEY_LAYOUT as L, VALLEY_LINES } from './valley-state.js';

const clamp = (n, low, high) => Math.max(low, Math.min(n, high));
const distance = (a, [x, z]) => Math.hypot(a.x - x, a.z - z);
const point = p => [p.x, p.z];
const songPlace = [20.8, -58.6];
const muzzleSpacing = 4.65;
const meetingPlace = p => [clamp(p.x + muzzleSpacing * Math.sin(p.heading), -105, 105),
  clamp(p.z + muzzleSpacing * Math.cos(p.heading), -105, 105)];
const songDelay = [2.4, 1.15, 1.85];
const bellLines = ['valley-bells', 'valley-first', 'valley-second', 'valley-home'];
const nearby = (player, foal) => distance(player, point(foal)) < 8;
const waiting = s => s.lag > 0 && !s.recall;
const besideSong = p => distance(p, L.home) < 11;
const mission = stage => stage === 'echo' || stage === 'trust' ? 1 : stage === 'bells' ? 2 : 3;

function turn(actor, dx, dz, dt) {
  if (Math.hypot(dx, dz) < .05) return;
  const delta = Math.atan2(dx, dz) - actor.heading;
  actor.heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * 7);
}

function move(actor, [x, z], speed, dt) {
  const dx = x - actor.x, dz = z - actor.z, length = Math.hypot(dx, dz);
  if (length < .08) return true;
  turn(actor, dx, dz, dt);
  const fraction = Math.min(1, speed * dt / length, dt * 5);
  actor.x += dx * fraction;
  actor.z += dz * fraction;
  return false;
}

// Only the known clear corridor between two arches is safe to follow. A
// detour by the rider cannot drag the foal through a tree or into the creek.
function escort(s) {
  const p = s.player, start = L.route[s.bellIndex + 1], end = L.route[s.bellIndex + 2];
  const dx = end[0] - start[0], dz = end[1] - start[1], length = Math.hypot(dx, dz);
  const along = ((p.x - start[0]) * dx + (p.z - start[1]) * dz) / length;
  const across = ((p.x - start[0]) * dz - (p.z - start[1]) * dx) / length;
  const lead = clamp(along - 2, 0, length - 5);
  const side = clamp(across + 2.5, -2.6, 2.6);
  return [start[0] + (lead * dx + side * dz) / length, start[1] + (lead * dz - side * dx) / length];
}

export function createValleySong({ THREE, scene, hAt, normalAt, makeHorse, hero, onEvent = () => {}, loadModels = true }) {
  const group = new THREE.Group();
  group.name = 'ValleySong';
  group.visible = false;
  scene.add(group);
  const art = createValleyArt(THREE, group, hAt);
  const foal = makeHorse(.56), herd = [.95, .88, .91].map(scale => makeHorse(scale));
  const actors = [foal, ...herd];
  actors.forEach((actor, i) => {
    actor.name = ['ValleyFoal', 'ValleyMother', 'ValleyBay', 'ValleyChestnut'][i];
    group.add(actor);
  });
  const up = new THREE.Vector3(0, 1, 0), yaw = new THREE.Quaternion();
  const greeting = createGreeting(THREE);
  let embrace = 0;
  let s = createValleySave(), active = false, cast, ready = Promise.resolve();
  let intro, quiet, pendingLine, hintTime, lastDistance, calls, run = 0;
  const emit = (type, detail = {}) => onEvent({ type, stage: s.stage, ...detail });
  function progress() {
    hintTime = 0;
    lastDistance = Infinity;
    emit('progress');
  }
  function speak(id) {
    if (!id) return;
    if (quiet > 0) { pendingLine = id; return; }
    quiet = 3.65;
    pendingLine = null;
    emit('dialog', { id, ...VALLEY_LINES[id] });
  }
  function sound(cue, [x, z], note = 0) {
    art.signal(cue, x, z, note);
    emit('sound', { cue, x, z, note });
  }
  function guideId() {
    if (s.stage === 'echo') return 'valley-intro';
    if (s.stage === 'trust') return nearby(s.player, s.foal) ? 'valley-trust' : 'valley-echo';
    if (s.stage === 'bells') return waiting(s) ? 'valley-wait' : bellLines[s.bellIndex];
    if (s.stage === 'song') return !besideSong(s.player) ? 'valley-home' : s.noteIndex === 2 ? 'valley-again' : 'valley-song';
    return s.stage === 'reunion' && s.stageTime < 5 ? 'valley-herd' : 'valley-finale';
  }
  function stage(next) {
    s.stage = next;
    s.stageTime = 0;
    progress();
    if (next !== 'complete') speak(guideId());
  }
  function target() {
    if (!active) return null;
    if (s.stage === 'echo' || s.stage === 'trust') return point(s.foal);
    if (s.stage === 'bells') return (L.bells[s.bellIndex] || L.home).slice();
    if (s.stage === 'song') return L.home.slice();
    return null;
  }

  function tracker() {
    let title, subtitle;
    switch (s.stage) {
      case 'echo':
        title = 'Кто зовёт в долине?';
        subtitle = 'Позови малыша. Смотри, откуда вернётся эхо.';
        break;
      case 'trust':
        title = 'Подружись с жеребёнком';
        subtitle = s.calm === 1 ? 'Позови малыша с собой.' : 'Подойди к огонькам и постой рядом с малышом.';
        break;
      case 'bells':
        title = s.bellIndex === 3 ? 'Поляна светлячков' : 'Звон арок · ' + s.bellIndex + ' из 3';
        subtitle = waiting(s) ? 'Малыш отстал. Позови его!' : s.pending ? 'Послушай, как малыш ответит своим звоном.'
          : s.bellIndex === 3 ? 'Беги с малышом на светлую поляну.' : 'Пробеги с малышом под светящейся аркой.';
        break;
      case 'song':
        title = 'Ответь малышу · ' + s.noteIndex + ' из 3';
        subtitle = !besideSong(s.player) ? 'Вернись на поляну.' : s.listening ? 'Зажглась нота! Теперь твой голос.' : 'Дождись светящейся ноты.';
        break;
      case 'reunion':
        title = 'Мама услышала!';
        subtitle = 'Смотри, как она спешит к малышу.';
        break;
      default:
        title = 'Семья снова вместе';
        subtitle = 'Позови табун, и он тебе ответит.';
    }
    return { title, subtitle, mission: mission(s.stage) };
  }

  function actionLabel(player) {
    if (!active) return null;
    if (s.stage === 'echo') return 'Позвать';
    if (s.stage === 'trust' && nearby(player, s.foal) && s.calm === 1) return 'Идём со мной';
    if (s.stage === 'bells' && waiting(s)) return 'Позвать малыша';
    if (s.stage === 'song' && besideSong(player) && s.listening) return 'Ответить';
    if (s.stage === 'complete' && calls <= 0) return 'Позвать табун';
    return null;
  }
  function action(player) {
    const label = actionLabel(player);
    if (!label) return null;
    const token = run, checkpoint = s.noteIndex;
    return { label, fn() {
      if (token !== run || s.noteIndex !== checkpoint || actionLabel(player) !== label) return;
      s.player = { x: player.x, z: player.z, heading: player.heading ?? s.player.heading };
      sound('call', point(player), s.noteIndex % 3);
      if (s.stage === 'echo') stage('trust');
      else if (s.stage === 'trust') stage('bells');
      else if (s.stage === 'bells') {
        s.lag = 0;
        s.recall = 6;
        if (pendingLine === 'valley-wait') pendingLine = null;
        progress();
      } else if (s.stage === 'song') {
        s.listening = false;
        s.beatTime = 0;
        s.noteIndex++;
        if (s.noteIndex === 3) stage('reunion');
        else {
          progress();
          if (s.noteIndex === 2) speak('valley-again');
        }
      } else calls = 4;
    } };
  }

  function updateTrust(dt) {
    const p = s.player, f = s.foal;
    turn(f, p.x - f.x, p.z - f.z, dt);
    if (s.stageTime >= .8 && s.stageTime - dt < .8) sound('foal', point(f));
    if (nearby(p, f) && (p.speed || 0) < 1.6) {
      const dx = Math.sin(p.heading), dz = Math.cos(p.heading);
      const greetingPoint = meetingPlace(p);
      if (distance(f, greetingPoint) > .12) {
        move(f, greetingPoint, 5, dt);
        if (distance(f, greetingPoint) < 1.7) turn(f, -dx, -dz, dt * 2);
      }
      if (s.calm === 1) return;
      if (!s.calm) speak('valley-trust');
      s.calm = Math.min(1, s.calm + dt);
      if (s.calm === 1) {
        sound('echo', point(f));
        progress();
      }
    }
  }

  function updateBells(dt) {
    const player = s.player, f = s.foal, bell = L.bells[s.bellIndex], home = !bell && distance(player, L.home) < 8;
    if (s.stageTime >= .7 && s.stageTime - dt < .7) sound('foal', point(f));
    if (embrace > 0) return;
    if (bell && !s.pending && distance(player, bell) < 5.2) {
      s.pending = true;
      sound('bell', bell, s.bellIndex);
      progress();
    }
    if (s.pending) s.bellTime += dt;
    const goal = s.pending ? [bell[0] + 1.8, bell[1]] : home ? songPlace : escort(s);
    const gap = distance(f, goal);
    s.recall = Math.max(0, s.recall - dt);
    if (!s.recall && (gap > 14 || (waiting(s) && gap > 8))) {
      // The foal can always catch up even if the player misses the call button.
      if (!s.lag) {
        sound('foal', point(f));
        speak('valley-wait');
      }
      s.lag += dt;
      if (s.lag === dt) progress();
      if (s.lag >= 8) { s.recall = 6; s.lag = 0; progress(); }
    } else if (s.lag) { s.lag = 0; progress(); }
    if (waiting(s)) return;
    if (s.recall < 5.25 && s.recall + dt >= 5.25) sound('foal', point(f));
    const arrived = move(f, goal, s.recall ? 12 : gap > 6 ? 8.6 : 6.4, dt);
    if (s.pending && s.bellTime >= .65 && distance(f, bell) <= 3.4) {
      sound('echo', bell, s.bellIndex);
      s.bellIndex++;
      s.pending = false;
      s.bellTime = 0;
      progress();
      speak(guideId());
    } else if (home && (arrived || distance(f, songPlace) < .9)) {
      s.recall = 0;
      stage('song');
    }
  }

  function updateSong(dt) {
    const f = s.foal, p = s.player;
    turn(f, p.x - f.x, p.z - f.z, dt);
    if (!besideSong(p)) return;
    s.beatTime += dt;
    if (s.beatTime >= (s.listening ? 5 : songDelay[s.noteIndex])) {
      sound('echo', point(f), s.noteIndex);
      s.beatTime = 0;
      if (!s.listening) { s.listening = true; progress(); }
    }
  }

  function updateFamily(dt) {
    const t = s.stageTime, f = s.foal;
    const cross = when => t >= when && t - dt < when;
    if (cross(.8)) sound('herd', point(s.herd[0]));
    if (cross(1.7)) sound('foal', point(f));
    if (t > .8) {
      s.herd.forEach((h, i) => {
        if (t < .8 + i * .36) return;
        if (move(h, L.greeting[i], i ? 7.7 : 9.8, dt)) {
          if (i === 2) turn(h, 1, -.4, dt);
          else turn(h, f.x - h.x, f.z - h.z, dt);
        }
      });
      if (t > 1.7 && move(f, L.child, 5.8, dt)) turn(f, s.herd[0].x - f.x, s.herd[0].z - f.z, dt);
    }
    if (cross(4.5)) sound('finale', L.child);
    if (cross(5)) speak('valley-finale');
    if (t >= 10.1) { stage('complete'); emit('complete'); }
  }

  // A hint repeats only after genuine lack of progress, independent of FPS.
  function guide(dt) {
    const goal = target();
    if (!goal || s.stage === 'reunion') return;
    const d = distance(s.player, goal);
    if (d < lastDistance - 2.5) { lastDistance = d; hintTime = 0; }
    hintTime += dt;
    if (hintTime < 15) return;
    hintTime = 0;
    speak(guideId());
    if (s.stage === 'echo' || s.stage === 'trust') sound('foal', point(s.foal));
    if (s.stage === 'bells' && L.bells[s.bellIndex]) sound('bell', goal, s.bellIndex);
  }

  function visuals(dt) {
    actors.forEach((actor, i) => {
      const pose = i === 0 ? s.foal : s.herd[i - 1];
      actor.visible = !i || s.stage === 'reunion' || s.stage === 'complete';
      if (!actor.visible) return;
      const moving = dt && distance(pose, [actor.position.x, actor.position.z]) / dt > .18;
      actor.position.set(pose.x, hAt(pose.x, pose.z), pose.z);
      yaw.setFromAxisAngle(up, pose.heading);
      if (normalAt) actor.quaternion.setFromUnitVectors(up, normalAt(pose.x, pose.z)).multiply(yaw);
      else actor.quaternion.copy(yaw);
      actor.userData.travelHeading = pose.heading;
      if (!actor.userData.riggedVisual) actor.userData.legs?.forEach((leg, n) => {
        leg.hip.rotation.x = moving ? Math.sin(s.elapsed * 7 + n * Math.PI) * .32 : 0;
      });
    });
    const reunited = (s.stage === 'reunion' && s.stageTime >= 4) || s.stage === 'complete';
    cast?.update(dt, { phase: 'quests', foalFreed: s.calm > 0 || mission(s.stage) > 1,
      parentGesture: reunited ? 'sniff' : 'graze', herdGesture: 'graze' });
    art.update(dt, s, actors);
  }

  function update(dt, player) {
    if (!active || !(dt > 0) || !Number.isFinite(dt) || !Number.isFinite(player?.x) || !Number.isFinite(player?.z)) return;
    dt = Math.min(dt, .1);
    s.elapsed += dt;
    s.stageTime += dt;
    Object.assign(s.player, { x: player.x, z: player.z, heading: player.heading ?? s.player.heading, speed: player.speed || 0 });
    quiet -= dt;
    if (intro) {
      intro = false;
      speak(guideId());
      if (s.stage === 'echo') sound('foal', point(s.foal));
      if (s.stage === 'song' && s.listening) sound('echo', point(s.foal), s.noteIndex);
    } else if (pendingLine && quiet <= 0) speak(pendingLine);
    if (s.stage === 'trust') {
      updateTrust(dt);
      const close = distance(s.foal, meetingPlace(s.player)) < .75;
      embrace = clamp(embrace + dt * (close && s.player.speed < 1 ? 1 : -2), 0, 1);
    }
    else if (s.stage === 'bells') {
      if (s.player.speed > 1 || s.stageTime > 1.8 || distance(s.player, point(s.foal)) > 6) {
        embrace = Math.max(0, embrace - dt * 2.2);
      } else if (embrace > 0) {
        embrace = Math.min(1, embrace + dt);
      }
      updateBells(dt);
    }
    else if (s.stage === 'song') updateSong(dt);
    else if (s.stage === 'reunion') updateFamily(dt);
    else if (s.stage === 'complete' && calls > 0) {
      calls -= dt;
      if (calls <= 3 && calls + dt > 3) sound('foal', point(s.foal));
      if (calls <= 2 && calls + dt > 2) sound('herd', point(s.herd[0]));
    }
    guide(dt);
    visuals(dt);
  }

  function start(saved) {
    greeting.restore();
    embrace = 0;
    s = validateValleySave(saved) || createValleySave();
    active = group.visible = true;
    run++;
    intro = true;
    quiet = calls = hintTime = 0;
    lastDistance = Infinity;
    pendingLine = null;
    art.reset(true);
    if (loadModels && !cast) {
      cast = attachCharacters({ THREE, foal, herd });
      ready = cast.ready;
    }
    visuals(0);
    return { ...s.player, stage: s.stage };
  }
  function stop() {
    active = group.visible = false;
    art.reset(false);
    greeting.restore();
  }
  function portrait() {
    if (!active) return null;
    const family = s.stage === 'reunion';
    const weight = family ? clamp((s.stageTime - 3.9) * .85, 0, 1) : embrace;
    if (weight <= 0 || (family && distance(s.player, L.home) > 14)) return null;
    const a = family ? s.herd[0] : s.player, f = s.foal;
    return {
      x: a.x * .43 + f.x * .57, z: a.z * .43 + f.z * .57,
      y: hAt(f.x, f.z) + 1.88,
      yaw: Math.atan2(f.x - a.x, f.z - a.z) + Math.PI / 2,
      weight: weight * weight * (3 - 2 * weight),
    };
  }
  function pose(dt) {
    if (!active || !(dt > 0)) return;
    const close = portrait();
    greeting.pose(s.stage === 'reunion' ? herd[0] : hero, foal, close?.weight || 0);
  }
  function focus() {
    if (!active) return null;
    const d = distance(s.player, point(s.foal));
    if (s.stage === 'reunion' && d < 20) {
      const mom = s.herd[0], t = clamp(s.stageTime / 3, 0, 1);
      return { x: s.foal.x * .6 + mom.x * .4, z: s.foal.z * .6 + mom.z * .4, weight: .24 + t * .38 };
    }
    if (s.stage === 'song' && d < 15) return { x: s.foal.x, z: s.foal.z, weight: .24 };
    if (s.stage === 'trust' && s.stageTime < 3) {
      return { x: s.foal.x, z: s.foal.z, weight: Math.min(.25, 4 / Math.max(1, d)) * Math.sin(s.stageTime * Math.PI / 3) };
    }
    return null;
  }
  return {
    group, actors, start, stop, update, action, guideId, target, tracker, focus, portrait, pose,
    get ready() { return ready; }, get stage() { return s.stage; },
    snapshot: () => validateValleySave(s),
    isComplete: () => s.stage === 'complete',
    obstacles: art.obstacles, cameraObstacles: art.cameraObstacles,
    dispose() { stop(); cast?.dispose(); art.dispose(); group.parent?.remove(group); },
  };
}
