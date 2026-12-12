import { attachCharacters } from '../characters/characters.js';
import { createGreeting } from './valley-greeting.js';
import { createTrailsArt } from './trails-art.js';
import {
  createTrailsSave, validateTrailsSave, nextLandmark, TRAILS_LAYOUT as L, TRAILS_LINES, TRAILS_TASKS,
} from './trails-state.js';

const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(n, hi));
const mix = (a, b, t) => a + (b - a) * t;
const distance = (a, [x, z]) => Math.hypot(a.x - x, a.z - z);
const point = p => [p.x, p.z];
const together = p => distance(p, L.home) < 7;
const nearBranch = p => distance(p, L.branch) < 7.5;
const missions = { listen: 1, tracks: 1, flowers: 2, branch: 3, butterfly: 4, beacon: 5, reunion: 5, complete: 5 };
const flowers = ['trails-lights', 'trails-bloom', 'trails-last'];
const goal = [L.spawn, ...L.prints, ...L.flowers, L.branch, ...L.stops, L.home];
// The foal has its own clear lane beside the rider, above the rock at 67,-4.
// Even on a detour it follows the bends instead of cutting through scenery.
const lane = [L.foal, [26,-46], [30,-34], [36,-23], [53,-8], [71,5], [71,19],
  [75,38], [71,55], [51,69], [37,80], [23,93]];

function turn(p, x, z, dt) {
  if (Math.hypot(x, z) < .02) return;
  const delta = Math.atan2(x, z) - p.heading;
  p.heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * 7);
}

function move(p, [x, z], speed, dt) {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  if (!d) return true;
  turn(p, dx, dz, dt);
  const a = Math.min(1, speed * dt / d);
  p.x += dx * a;
  p.z += dz * a;
  return a === 1;
}

// A saved waypoint index prevents a fast turn, reload or shortcut by the
// rider from snapping the foal through an obstacle, especially the bough.
function escort(s, dt) {
  const next = nextLandmark(s);
  const p = s.player, f = s.foal, i = s.pathIndex;
  if (i >= next) {
    turn(f, p.x - f.x, p.z - f.z, dt);
    return;
  }
  const [x, z] = goal[i], dx = goal[i + 1][0] - x, dz = goal[i + 1][1] - z;
  const length = Math.hypot(dx, dz);
  const along = ((p.x - x) * dx + (p.z - z) * dz) / length;
  const wait = i === 7 && s.stageTime < .8 && s.stage === 'butterfly';
  const advance = i + 1 < next || i === 7 || (i === 10 && together(p));
  const t = wait ? 0 : advance ? 1 : clamp((along + 2.4) / length);
  const dest = [mix(lane[i][0], lane[i+1][0], t), mix(lane[i][1], lane[i+1][1], t)];
  const gap = distance(f, dest);
  const crossing = s.choice === 'jump' && i === 7 && f.z < L.branch[1] + 4;
  const speed = crossing ? 9 : i + 1 < next || gap > 9 ? 12 : clamp(gap * 3, .7, 8.6);
  if (move(f, dest, speed, dt)) {
    if (t === 1) s.pathIndex++;
    else turn(f, p.x - f.x, p.z - f.z, dt);
  }
}

export function createTrails({ THREE, scene, hAt, normalAt, makeHorse, onEvent = () => {}, loadModels = true }) {
  const group = new THREE.Group();
  group.name = 'StarTrails';
  group.visible = false;
  scene.add(group);
  const art = createTrailsArt(THREE, group, hAt);
  const greeting = createGreeting(THREE);
  const actors = [.56, .95, .88, .91].map(scale => makeHorse(scale));
  const [foal, ...herd] = actors;
  actors.forEach((obj, i) => {
    obj.name = ['TrailsFoal', 'TrailsMother', 'TrailsBay', 'TrailsChestnut'][i];
    group.add(obj);
  });
  const obstacles = Array.from({ length: 9 }, (_, i) => {
    const x = L.branch[0] + (i - 4) * 1.2, z = L.branch[1];
    return { x, z, r: .6 - i * .035, top: hAt(x,z) + 1.1 - i * .075, active: false };
  });
  const up = new THREE.Vector3(0, 1, 0), yaw = new THREE.Quaternion();
  let cast, ready = Promise.resolve(), active = false, s = createTrailsSave();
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
    quiet = 3.75;
    pendingLine = null;
    emit('dialog', { id, ...TRAILS_LINES[id] });
  }
  function sound(cue, [x, z], note = 0) {
    if (cue !== 'hoof' && cue !== 'rustle') art.signal(cue, x, z, note);
    emit('sound', { cue, x, z, note });
  }
  function guideId() {
    switch (s.stage) {
      case 'listen': return 'trails-intro';
      case 'tracks': return 'trails-tracks';
      case 'flowers': return flowers[s.flowerIndex];
      case 'branch': return 'trails-branch';
      case 'butterfly': return s.guideIndex || s.stageTime > 5 ? 'trails-wait' : 'trails-guide';
      case 'beacon': return !together(s.player) ? 'trails-beacon' : s.charge === 1 ? 'trails-call' : 'trails-star';
      case 'reunion': return s.stageTime < 5 ? 'trails-herd' : 'trails-finale';
      default: return 'trails-finale';
    }
  }
  function stage(next) {
    intro = false;
    s.stage = next;
    s.stageTime = 0;
    obstacles.forEach(o => { o.active = next === 'branch'; });
    progress();
    if (next !== 'complete') speak(guideId());
  }
  function target() {
    if (!active) return null;
    switch (s.stage) {
      case 'tracks': return L.prints[s.trackIndex].slice();
      case 'flowers': return L.flowers[s.flowerIndex].slice();
      case 'branch': return L.branch.slice();
      case 'butterfly': return L.stops[s.guideIndex].slice();
      case 'beacon': return L.home.slice();
      default: return null;
    }
  }
  function tracker() {
    const mission = missions[s.stage];
    let [title, subtitle] = TRAILS_TASKS[mission - 1];
    switch (s.stage) {
      case 'listen': subtitle = 'Нажми «Прислушаться». Откуда слышен топот?'; break;
      case 'tracks': title = 'Следы копыт · ' + s.trackIndex + ' из 3'; subtitle = 'Беги по золотым следам.'; break;
      case 'flowers': title += ' · ' + s.flowerIndex + ' из 3'; break;
      case 'butterfly': subtitle = 'Беги за бабочкой. Она подождёт тебя.'; break;
      case 'beacon':
        if (s.charge === 1) subtitle = 'Позови табун из круга фонариков.';
        else if (s.charge > 0) subtitle = 'Постой спокойно, пока загорается звезда.';
        break;
      case 'reunion': title = 'Они увидели звезду!'; subtitle = 'Смотри, кто бежит к нам.'; break;
      case 'complete': title = 'Звёздная тропа'; subtitle = 'Позови табун, и он тебе ответит.'; break;
    }
    return { title, subtitle, mission };
  }
  function actionLabel(player) {
    if (!active) return null;
    if (s.stage === 'listen') return 'Прислушаться';
    if (s.stage === 'branch' && nearBranch(player)) return 'Сдвинуть ветку';
    if (s.stage === 'beacon' && together(player) && s.charge === 1) return 'Позвать табун';
    if (s.stage === 'complete' && calls <= 0) return 'Позвать табун';
    return null;
  }
  function openPath(choice) {
    if (choice === 'push') sound('rustle', L.branch);
    s.choice = choice;
    stage('butterfly');
  }
  function action(player) {
    const label = actionLabel(player);
    if (!label) return null;
    const token = run, checkpoint = s.stage;
    return { label, fn() {
      if (token !== run || s.stage !== checkpoint || actionLabel(player) !== label) return;
      s.player = { x: player.x, z: player.z, heading: player.heading ?? s.player.heading };
      if (s.stage === 'listen') {
        stage('tracks');
        sound('echo', L.prints[0]);
      } else if (s.stage === 'branch') openPath('push');
      else if (s.stage === 'beacon') {
        stage('reunion');
        sound('call', point(player));
      } else {
        sound('call', point(player));
        calls = 4;
      }
    } };
  }

  function followButterfly(dt) {
    const b = s.butterfly, stop = L.stops[s.guideIndex], p = s.player;
    // Flutter to the next bend, circle there until both participants meet.
    // Once the rider is at the bend, a sprint past it can never lose the guide.
    if (distance(p, point(b)) < 14 || distance(p, stop) < distance(b, stop) + 7) {
      move(b, stop, 9.5, dt);
    }
    if (distance(b, stop) > .25 || distance(p, stop) >= 6) return;
    sound('echo', stop, s.guideIndex);
    s.guideIndex++;
    if (s.guideIndex === 3) stage('beacon');
    else progress();
  }
  function lightStar(dt) {
    if (s.charge === 1 || !together(s.player) || s.player.speed > 1.4 || !together(s.foal)) return;
    const old = s.charge;
    s.charge = Math.min(1, old + dt / 2.5);
    if (!old || s.charge === 1) { progress(); speak(guideId()); }
    for (const [i, fraction] of [.1, .52, 1].entries()) {
      if (s.charge >= fraction && old < fraction) sound('bell', L.home, [0, 2, 1][i]);
    }
  }
  function reunion(dt) {
    const t = s.stageTime, f = s.foal, mom = s.herd[0];
    const cross = when => t >= when && t - dt < when;
    if (cross(.8)) sound('herd', point(mom));
    if (cross(1.7)) sound('foal', point(f));
    s.herd.forEach((h, i) => {
      if (t < .8 + .36 * i) return;
      const d = distance(h, L.greeting[i]);
      if (move(h, L.greeting[i], clamp(d * 2.3, .9, i ? 5.2 : 7.4), dt)) {
        turn(h, f.x - h.x, f.z - h.z, dt);
      }
    });
    if (t > 1.7 && move(f, L.child, 5.4, dt)) turn(f, mom.x - f.x, mom.z - f.z, dt);
    if (cross(4.5)) sound('finale', L.child);
    if (cross(5)) speak('trails-finale');
    if (t >= 10.1) { stage('complete'); emit('complete'); }
  }

  function guide(dt) {
    if (s.stage === 'reunion' || s.stage === 'complete') return;
    const goal = target(), d = goal ? distance(s.player, goal) : 0;
    if (d < lastDistance - 2.5) { lastDistance = d; hintTime = 0; }
    hintTime += dt;
    if (hintTime < 18) return;
    hintTime = 0;
    speak(guideId());
    if (goal) sound('echo', goal);
    else sound('hoof', L.prints[0]);
  }
  function visuals(dt) {
    const family = s.stage === 'reunion' || s.stage === 'complete';
    const z = (s.foal.z - L.branch[1]) / 3.8;
    const air = s.choice === 'jump' && s.pathIndex === 7 ? Math.max(0, 1 - z * z) : 0;
    actors.forEach((actor, i) => {
      const pose = i === 0 ? s.foal : s.herd[i - 1];
      actor.visible = !i || family;
      if (!actor.visible) return;
      const moving = dt && distance(pose, [actor.position.x, actor.position.z]) / dt > .18;
      actor.position.set(pose.x, hAt(pose.x, pose.z) + (i ? 0 : air * 1.45), pose.z);
      yaw.setFromAxisAngle(up, pose.heading);
      if (normalAt) actor.quaternion.setFromUnitVectors(up, normalAt(pose.x, pose.z)).multiply(yaw);
      else actor.quaternion.copy(yaw);
      actor.userData.travelHeading = pose.heading;
      if (!actor.userData.riggedVisual) actor.userData.legs?.forEach((leg, n) => {
        leg.hip.rotation.x = moving ? Math.sin(s.elapsed * 7 + n * Math.PI) * .32 : 0;
      });
    });
    // Sample the foal separately so its existing jump clip tucks its legs
    // above the bough. The shared cast normally assumes NPCs are grounded.
    cast?.horses.forEach(entry => {
      const baby = entry.actor === foal, parent = entry.actor === herd[0];
      const sniff = s.stage === 'reunion' && s.stageTime >= 3.7;
      entry.update(dt, { phase: 'quests', freed: true, grounded: !baby || air <= 0,
        gesture: baby ? (s.stage === 'flowers' ? 'sniff' : null) : parent && sniff ? 'sniff' : 'graze' });
    });
    art.update(dt, s, actors, target());
  }

  function update(dt, player) {
    if (!active || !(dt > 0) || !Number.isFinite(dt) || !Number.isFinite(player?.x) || !Number.isFinite(player?.z)) return;
    dt = Math.min(dt, .1);
    s.elapsed += dt;
    s.stageTime += dt;
    Object.assign(s.player, { x: player.x, z: player.z, heading: player.heading ?? s.player.heading, speed: player.speed || 0 });
    quiet -= dt;
    if (intro) { intro = false; speak(guideId()); }
    else if (pendingLine && quiet <= 0) speak(pendingLine);
    if (s.flowerIndex) s.bloom = Math.min(1, s.bloom + dt);
    if (s.stage === 'listen') {
      for (const when of [.32, .54, .98, 1.2]) {
        if (s.stageTime >= when && s.stageTime - dt < when) sound('hoof', L.prints[0]);
      }
    } else if (s.stage === 'tracks') {
      if (distance(player, target()) < 5.8) {
        sound('echo', target(), s.trackIndex);
        s.trackIndex++;
        if (s.trackIndex === 3) stage('flowers');
        else progress();
      }
    } else if (s.stage === 'flowers') {
      if (distance(player, target()) < 5.2) {
        s.bloom = 0;
        sound('bell', target(), s.flowerIndex);
        s.flowerIndex++;
        if (s.flowerIndex === 3) stage('branch');
        else { progress(); speak(guideId()); }
      }
    } else if (s.stage === 'branch' && player.grounded === false && distance(player, L.branch) < 5.5) openPath('jump');
    else if (s.stage === 'butterfly') followButterfly(dt);
    else if (s.stage === 'beacon') lightStar(dt);
    else if (s.stage === 'reunion') reunion(dt);
    else if (s.stage === 'complete' && calls > 0) {
      calls -= dt;
      if (calls <= 3 && calls + dt > 3) sound('foal', point(s.foal));
      if (calls <= 2 && calls + dt > 2) sound('herd', point(s.herd[0]));
    }
    if (!['listen', 'reunion', 'complete'].includes(s.stage)) escort(s, dt);
    guide(dt);
    visuals(dt);
  }

  function start(saved) {
    greeting.restore();
    s = validateTrailsSave(saved) || createTrailsSave();
    active = group.visible = true;
    run++;
    intro = true;
    quiet = calls = hintTime = 0;
    lastDistance = Infinity;
    pendingLine = null;
    obstacles.forEach(o => { o.active = s.stage === 'branch'; });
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
    obstacles.forEach(o => { o.active = false; });
    art.reset(false);
    greeting.restore();
  }
  function portrait() {
    if (!active || s.stage !== 'reunion' || distance(s.player, L.home) > 14) return null;
    const k = clamp((s.stageTime - 3.9) * .85);
    if (!k) return null;
    const a = s.herd[0], f = s.foal;
    return { x: mix(a.x, f.x, .57), z: mix(a.z, f.z, .57), y: hAt(f.x,f.z) + 1.88,
      yaw: Math.atan2(f.x - a.x, f.z - a.z) - Math.PI / 2, weight: k * k * (3 - 2 * k) };
  }
  function pose(dt) {
    if (active && dt > 0) greeting.pose(herd[0], foal, portrait()?.weight || 0);
  }
  function focus() {
    if (!active) return null;
    // On the bend the guide can fly behind the objective panel. Gently
    // look into the turn without steering the rider or moving the stick.
    if (s.stage === 'butterfly') {
      const guide = s.butterfly, d = distance(s.player, point(guide));
      const w = .34 * clamp(s.stageTime / .8) * clamp((23 - d) / 9);
      return { x: guide.x, z: guide.z, height: 4.65, weight: w };
    }
    if (s.stage === 'reunion' && distance(s.player, L.home) < 20) {
      const a = s.foal, b = s.herd[0];
      return { x: mix(a.x,b.x,.4), z: mix(a.z,b.z,.4), weight: .24 + clamp(s.stageTime / 3) * .38 };
    }
    if (s.stage === 'listen' && s.stageTime < 3) return { x: s.foal.x, z: s.foal.z,
      weight: Math.min(.25, 4 / Math.max(1, distance(s.player, point(s.foal)))) * Math.sin(s.stageTime * Math.PI / 3) };
    return null;
  }
  return {
    group, actors, start, stop, update, action, guideId, target, tracker, focus, portrait, pose,
    get ready() { return ready; }, get stage() { return s.stage; },
    snapshot: () => validateTrailsSave(s), isComplete: () => s.stage === 'complete',
    obstacles, cameraObstacles: [],
    dispose() { stop(); cast?.dispose(); art.dispose(); group.parent?.remove(group); },
  };
}
