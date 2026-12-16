import { createErrands } from './bell-errands.js';
import { nextErrand, ERRAND_LABELS } from './bell-state.js';
import { attachCharacters } from '../characters/characters.js';
import { createGreeting } from './valley-greeting.js';
import { createBellArt } from './bell-art.js';
import {
  BELL_LAYOUT as L, BELL_TASKS, BELL_LINES,
  createBellSave, validateBellSave, nearRay, availableReplies, reply, talk, advance, guideLine, stops, dist, walkingPace,
} from './bell-state.js';

const labels = { yes: 'Посмотрим', later: 'Я вернусь', ford: 'Через брод', bank: 'По берегу' };
// Reading time follows the lengths of the local Russian clips. The audio
// director separately waits for the actual recording to finish on slow devices.
const readingTime = {
  'bell-intro': 5.05, 'bell-ford-home': 5.3, 'bell-bank-home': 5.05,
  'bell-guide': 4.45, 'bell-route': 4.3, 'bell-return': 3, 'bell-later': 3.2,
  'bell-wait': 3.25, 'bell-ford': 3.3, 'bell-bank': 3.65, 'bell-herd': 3.15,
};
const missions = { greet: 1, later: 1, reeds: 1, choose: 2, escort: 2, guide: 3, return: 3, reunion: 3, complete: 3 };
const clamp = x => Math.min(1, Math.max(0, x));
const point = p => [p.x, p.z];
const between = (a, b, t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];

function turn(p, [x, z], dt) {
  if (Math.hypot(x - p.x, z - p.z) < .02) return;
  const angle = Math.atan2(x - p.x, z - p.z) - p.heading;
  p.heading += Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, dt * 7);
}
function move(p, goal, speed, dt) {
  const d = dist(p, goal);
  if (!d) return true;
  turn(p, goal, dt);
  const amount = Math.min(1, speed * dt / d);
  p.x += amount * (goal[0] - p.x);
  p.z += amount * (goal[1] - p.z);
  return amount === 1;
}
function projection(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  return clamp(((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (dx * dx + dz * dz));
}

// A second track keeps both horses in view. Its corners run clear of the
// mill and above the ford. Neither a detour nor a reload shortcuts the bends.
const lanes = {
  ford: [L.reeds, [-10, -3.15], [-23, .95], [-35, 4]],
  bank: [L.reeds, [12, -1.8], [22, 13], [22, 25], [14, 34]],
};
const back = Object.fromEntries(Object.entries(lanes).map(([route, lane]) =>
  [route, [...lane.slice().reverse(), [-2.4, -32.6]]]));

function escort(s, dt) {
  const f = s.foal, p = s.player, lane = lanes[s.route], i = s.step;
  if (s.waiting) { turn(f, point(p), dt); return; }
  const goals = stops(s), a = goals[i - 1] || L.reeds, b = goals[i];
  // Ease up beside Veter when he stops. If he circles back, wait at the
  // last point reached rather than reversing through the river.
  const t = dist(p, b) <= 5 ? 1 : Math.max(projection(f, lane[i], lane[i+1]), projection(p, a, b) - .08);
  const next = between(lane[i], lane[i+1], t);
  if (move(f, next, 6.8, dt)) turn(f, point(p), dt);
}

// Measure each follower's trailing distance *along* the path, even across a
// bend. Early arrivals wait at the next stop; there's no race or time limit.
function behind(lane, i, t, gap, side) {
  for (; i >= 0; i--, t = 1) {
    const a = lane[i], b = lane[i+1], dx = b[0] - a[0], dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    if (gap <= t * length || !i) {
      const [x, z] = between(a, b, t - gap / length);
      return [x + side * dz / length, z - side * dx / length];
    }
    gap -= t * length;
  }
}
function lead(s, dt) {
  const lane = back[s.route], i = s.stage === 'return' ? lane.length - 2 : s.step;
  const f = s.foal, p = s.player, goal = lane[i+1];
  const ahead = dist(p, point(f)) > 10.5 && dist(f, goal) < dist(p, goal);
  if (ahead || move(f, goal, 8.9, dt)) turn(f, point(p), dt);
  const t = projection(f, lane[i], goal);
  s.herd.forEach((h, j) => {
    const slot = behind(lane, i, t, 5 + j * 4.7, [1.5, .3, 1.4][j]);
    if (move(h, slot, 9.7, dt)) turn(h, point(f), dt);
  });
}

export function createBell({ THREE, scene, hAt, normalAt, makeHorse, onEvent = () => {}, loadModels = true }) {
  const group = new THREE.Group();
  group.name = 'BellFord';
  group.visible = false;
  scene.add(group);
  const art = createBellArt(THREE, group, hAt);
  const errands = createErrands({ THREE, group, hAt });
  const actors = [.56, .95, .88, .91].map(scale => makeHorse(scale));
  const [foal, ...herd] = actors;
  actors.forEach((obj, i) => {
    obj.name = ['BellFoal', 'BellMother', 'BellBay', 'BellChestnut'][i];
    group.add(obj);
  });
  const up = new THREE.Vector3(0, 1, 0), yaw = new THREE.Quaternion();
  const greeting = createGreeting(THREE);
  const mist = new THREE.Color(0xb8b7d0).convertSRGBToLinear();
  let baseFog, cast, ready = Promise.resolve(), s = createBellSave();
  let active = false, generation = 0, intro, quiet, pending, signalTimer, hintTimer, lastDistance, calls;
  const emit = (type, detail) => onEvent({ type, stage: s.stage, ...detail });
  const guideId = () => guideLine(s);
  function speak(id = guideId(), hint = false) {
    if (quiet > 0) {
      if (!hint || !pending) pending = { id, hint };
      return;
    }
    quiet = readingTime[id] || 4.1;
    pending = null;
    emit('dialog', { id, hint, ...BELL_LINES[id] });
  }
  function sound(cue, [x, z], note = 0) {
    art.signal(cue, x, z, note);
    emit('sound', { cue, x, z, note });
  }
  function progress(announce = true) {
    intro = false;
    lastDistance = Infinity;
    hintTimer = 0;
    signalTimer = 2.6;
    generation++;
    if (pending && pending.id !== guideId()) pending = null;
    emit('progress');
    if (announce) speak();
  }
  function target() {
    if (!active) return null;
    if (s.stage === 'complete') return errands.target(s);
    if (s.waiting) return point(s.foal);
    switch (s.stage) {
      case 'greet': return nearRay(s.player) ? null : L.ray.slice();
      case 'later': return L.ray.slice();
      case 'reeds': return L.reeds.slice();
      case 'choose': return dist(s.player, L.reeds) <= 7 ? null : L.reeds.slice();
      case 'escort':
      case 'guide': return stops(s)[s.step].slice();
      case 'return': return L.home.slice();
      default: return null;
    }
  }
  function tracker() {
    if(errands.target(s)) return errands.tracker(s);
    const mission = missions[s.stage];
    let [title, subtitle] = BELL_TASKS[mission-1];
    switch (s.stage) {
      case 'greet': title = 'Шериф Рэй'; subtitle = 'Подойди к Рэю и выбери ответ.'; break;
      case 'later': title = 'Рэй ждёт у фонаря'; subtitle = 'Погуляй. Когда будешь готов, поговори с Рэем.'; break;
      case 'choose': title = 'Малышка нашлась!'; subtitle = 'Подойди к ней и выбери дорогу к табуну.'; break;
      case 'escort':
        if (s.waiting) { title = 'Малышка зовёт!'; subtitle = 'Вернись к ней, и она снова пойдёт за тобой.'; }
        else if (s.route === 'ford' && !s.step) subtitle = s.wait ? 'Постой в круге. Подожди малышку.' : 'Остановись в воде, в светлом круге.';
        else if (s.route === 'bank' && s.step < 3) { title = 'По берегу'; subtitle = 'Обойди мельницу по светлым меткам.'; }
        else subtitle = 'Идите вместе к табуну.';
        break;
      case 'return': title = 'Вон наш фонарь!'; subtitle = 'Приведи табун к шерифу.'; break;
      case 'reunion': title = 'Все дома!'; subtitle = 'Смотри, как светится фонарь.'; break;
      case 'complete':
        if(s.errands.done.length){
          title = 'Помощь друзьям · '+s.errands.done.length+' из 3';
          subtitle = nextErrand(s)?'У фонаря тебя ждёт новое поручение.':'Все поручения выполнены. Теперь можно погулять.';
          break;
        }
        title = 'Фонарь горит';
        subtitle = s.route === 'ford' ? 'Вы перешли брод. Рэй помнит ваш путь.' : 'Вы обошли мельницу. Рэй помнит ваш путь.';
        break;
    }
    return { title, subtitle, mission, trust: s.trust };
  }

  const canUse = (token, p) => active && token === generation && Number.isFinite(p.x) && Number.isFinite(p.z);
  function recordPlayer(p) {
    s.player.x = p.x; s.player.z = p.z;
    if (Number.isFinite(p.heading)) s.player.heading = p.heading;
  }
  function choices(p = s.player) {
    if (!active) return [];
    const token = generation;
    const id=nextErrand(s);
    if(id && (nearRay(p) || dist(p,L.home)<=5.8))return [{id,label:ERRAND_LABELS[id],fn(){
      if(!canUse(token,p) || (!nearRay(p)&&dist(p,L.home)>5.8) || nextErrand(s)!==id)return;
      recordPlayer(p);
      if(errands.start(s,id)){progress(); sound('bell',L.post);}
    }}];
    return availableReplies(s, p).map(id => ({ id, label: labels[id], fn() {
      if (!canUse(token, p)) return;
      recordPlayer(p);
      if (!reply(s, id)) return;
      progress();
      if (id === 'yes') sound('bell', L.reeds);
      if (id === 'ford' || id === 'bank') sound('foal', point(s.foal));
    } }));
  }
  function action(p = s.player) {
    if (!active || calls > 0 || s.stage === 'greet' || s.stage === 'reunion') return null;
    const token = generation;
    if (nearRay(p)) {
      const label = s.errands.active ? 'Повторить поручение' : s.stage === 'later' || s.stage === 'complete' ? 'Поговорить с Рэем' : 'Спросить Рэя';
      return { label, fn() {
        if (!canUse(token, p) || !nearRay(p) || calls > 0) return;
        recordPlayer(p);
        if (talk(s)) progress();
        else { speak(); calls = 3.8; }
      } };
    }
    if (s.stage === 'complete') return { label: 'Позвать табун', fn() {
      if (!canUse(token, p) || nearRay(p) || calls > 0) return;
      sound('call', point(p));
      calls = 4.5;
    } };
    return null;
  }
  function guidance(dt) {
    if (s.stage === 'reunion' || s.stage === 'complete' || s.stage === 'later') return;
    const goal = target();
    if (!goal) return;
    const d = dist(s.player, goal);
    if (d < lastDistance - 2) { lastDistance = d; hintTimer = 0; }
    if ((hintTimer += dt) > 18) { hintTimer = 0; speak(guideId(), true); }
    if ((signalTimer -= dt) <= 0) {
      signalTimer = s.waiting ? 3.8 : 2.75;
      if (['reeds', 'choose', 'guide', 'return'].includes(s.stage) || s.waiting) sound('bell', point(s.foal), s.step % 3);
      else if (s.stage === 'escort' && s.route === 'bank' && s.step < 3) sound('rustle', L.mill);
    }
  }
  function reunion(dt) {
    s.herd.forEach((h, i) => {
      if (move(h, L.family[i], 6.8 - .35 * i, dt)) turn(h, L.child, dt);
    });
    if (move(s.foal, L.child, 3.8, dt)) turn(s.foal, L.family[0], dt);
    const cross = t => s.stageTime >= t && s.stageTime - dt < t;
    if (cross(1.3)) sound('herd', point(s.herd[0]));
    if (cross(3.2)) sound('foal', point(s.foal));
    if (cross(5.4)) { sound('finale', L.post); speak('bell-lamp'); }
  }
  function visuals(dt) {
    if (baseFog) {
      const amount = s.stage === 'guide' ? clamp(s.stageTime / 2.6) : s.stage === 'return' ? 1 :
        s.stage === 'reunion' ? 1 - clamp(s.stageTime / 3.2) : 0;
      scene.fog.density = baseFog.density + (.033 - baseFog.density) * amount;
      scene.fog.color.copy(baseFog.color).lerp(mist, amount * .82);
    }
    actors.forEach((actor, i) => {
      const pose = i ? s.herd[i-1] : s.foal;
      actor.visible = !i || !!s.route;
      if (!actor.visible) return;
      const moving = dt && dist(pose, [actor.position.x, actor.position.z]) / dt > .18;
      actor.position.set(pose.x, hAt(pose.x, pose.z), pose.z);
      yaw.setFromAxisAngle(up, pose.heading);
      if (normalAt) actor.quaternion.setFromUnitVectors(up, normalAt(pose.x, pose.z)).multiply(yaw);
      else actor.quaternion.copy(yaw);
      actor.userData.travelHeading = pose.heading;
      if (!actor.userData.riggedVisual) actor.userData.legs?.forEach((leg, n) => {
        leg.hip.rotation.x = moving ? Math.sin(s.elapsed * 7 + n * Math.PI) * .32 : 0;
      });
    });
    cast?.update(dt, { phase:'quests', foalFreed:true, foalGesture:s.stage === 'reeds' ? 'sniff' : null,
      parentGesture:s.stage === 'reunion' ? 'sniff' : 'graze' });
    art.update(dt, s, actors, target());
  }
  function update(dt, p) {
    if (!active || !(dt > 0) || !Number.isFinite(dt) || !p || !canUse(generation, p)) return;
    dt = Math.min(dt, .1);
    s.elapsed += dt;
    s.stageTime += dt;
    recordPlayer(p);
    quiet -= dt;
    if (calls > 0) {
      calls -= dt;
      if (s.stage === 'complete' && !nearRay(p) && calls <= 3 && calls + dt > 3) sound('herd', point(s.herd[0]));
    }
    if (intro) {
      intro = false;
      if (s.stage !== 'reunion' || s.stageTime < 1.5) speak();
      else if (s.stageTime >= 5.4 && s.stageTime < 6.3) speak('bell-lamp');
    }
    else if (pending && quiet <= 0) speak(pending.id, pending.hint);

    if(s.stage==='complete' && s.errands.active){
      const id=s.errands.active;
      const result=errands.update(s,dt);
      if(result){
        progress(false);
        sound('bell',point(s.player),s.errands.step%3);
        if(result==='finish')speak('bell-'+id+'-end');
      }
    }
    if (s.stage === 'escort') escort(s, dt);
    else if (s.stage === 'guide' || s.stage === 'return') lead(s, dt);
    else if (s.stage === 'reunion') reunion(dt);
    else if (s.stage === 'choose') turn(s.foal, point(p), dt);

    const transition = advance(s, dt, (p.speed ?? 0) <= walkingPace && p.grounded !== false);
    if (transition) {
      if (s.stage === 'complete') { progress(false); emit('complete'); }
      else if (transition === 'wait') { progress(); sound('foal', point(s.foal)); }
      else if (transition === 'still') { progress(false); sound('bell', L.ford); }
      else if (transition === 'turn' || transition === 'found') {
        progress(s.stage === 'escort' && s.step === (s.route === 'bank' ? 3 : 1) && transition === 'turn');
        sound('bell', point(s.foal), s.step % 3);
      } else {
        progress();
        if (transition === 'reward') emit('reward', { id: 'lantern' });
        sound(s.stage === 'choose' ? 'foal' : 'bell', s.lantern && s.stage === 'reunion' ? L.post : point(s.foal), 2);
      }
    }
    guidance(dt);
    visuals(dt);
  }
  function start(saved, replay = false) {
    if (active) stop();
    s = replay ? createBellSave(saved) : validateBellSave(saved) || createBellSave();
    active = group.visible = true;
    generation++;
    intro = s.stage !== 'complete' || !!s.errands.active;
    quiet = calls = hintTimer = 0;
    signalTimer = .6;
    lastDistance = Infinity;
    pending = null;
    baseFog = scene.fog?.isFogExp2 ? scene.fog.clone() : null;
    art.reset(true);errands.update(s,0);
    if (loadModels && !cast) {
      cast = attachCharacters({ THREE, foal, herd });
      ready = cast.ready;
    }
    visuals(0);
    return { ...s.player, stage: s.stage };
  }
  function stop() {
    generation++;
    active = group.visible = false;
    if (baseFog) { scene.fog.color.copy(baseFog.color); scene.fog.density = baseFog.density; baseFog = null; }
    art.reset(false);errands.stop();
    greeting.restore();
  }
  function focus() {
    if (!active || (!s.waiting && !['choose', 'guide', 'return'].includes(s.stage))) return null;
    const d = dist(s.player, point(s.foal));
    return { x: s.foal.x, z: s.foal.z, height: 1.8, weight: .33 * clamp((18 - d) / 8) };
  }
  function pose(dt) {
    if (active && dt > 0) greeting.pose(herd[0], foal, s.stage === 'reunion' ? clamp(s.stageTime - 3) : 0);
  }
  return {
    group, actors, start, stop, update, action, choices, guideId, target, tracker, focus, portrait: () => null, pose,
    get ready() { return ready; }, get stage() { return s.stage; },
    snapshot: () => validateBellSave(s), isComplete: () => s.stage === 'complete',
    obstacles: art.obstacles, cameraObstacles: art.cameraObstacles,
    dispose() { stop(); cast?.dispose(); errands.dispose(); art.dispose(); group.parent?.remove(group); },
  };
}
