import { VALLEY_LAYOUT } from './valley-state.js';

// Return from the valley along the same strip of dry land. The flowers
// branch away from the beaten track without pulling the foal off it.
const route = [...VALLEY_LAYOUT.route].reverse();
const [spawn, tracks, lights, branch, guide, home] = route;
export const TRAILS_LAYOUT = Object.freeze({
  spawn, tracks, lights, branch, guide, home, route,
  prints: [[23, -45], [27, -33], tracks],
  // Keep the direct line from the first to the second bud clear of the rock at 67, -4.
  flowers: [[55, -4], [75, 5], [67, 20]],
  stops: [[67, 54], guide, [35, 78]],
  foal: [22.5, -54],
  family: [[1, 104], [19, 104], [43, 104]],
  greeting: [[13, 93], [22, 99], [34, 95]], child: [17.25, 91.5],
});

export const TRAILS_TASKS = [
  ['Чьи это следы?', 'Прислушайся и беги по светящимся следам копыт.'],
  ['Три ночных цветка', 'Смотри, где кружатся светлячки. Подходи к цветам по очереди.'],
  ['Ветка на тропе', 'Сдвинь ветку или покажи малышу, как через неё прыгнуть.'],
  ['За бабочкой', 'Не теряй из виду голубую бабочку. Она подождёт тебя на повороте.'],
  ['Звезда для табуна', 'Постой с малышом в кругу фонариков. Когда засияет звезда, позови табун.'],
];

const veter = text => ({ who: 'Ветер', text });
export const TRAILS_LINES = Object.freeze({
  'trails-intro': veter('Тише… Слышишь топот? Прислушайся.'),
  'trails-tracks': veter('Ух ты, следы светятся! Куда же они ведут?'),
  'trails-lights': veter('Видишь светлячков? Давай к тому цветку!'),
  'trails-bloom': veter('Смотри, он раскрылся! А вон ещё один.'),
  'trails-last': veter('Остался один цветок. Видишь его?'),
  'trails-branch': veter('Ой, ветка на тропе! Её можно сдвинуть.'),
  'trails-guide': veter('Гляди, какая бабочка! Скорей за ней!'),
  'trails-wait': veter('Вот она, голубая! Ждёт нас.'),
  'trails-beacon': veter('Смотри, фонарики! Давай встанем в круг.'),
  'trails-star': veter('Тихонько, малыш. Звёздочка просыпается.'),
  'trails-call': veter('Получилось! Теперь позовём наших!'),
  'trails-herd': veter('Вон они! Увидели нашу звезду!'),
  'trails-finale': veter('Теперь и в темноте мы найдём дорогу домой.'),
});

const L = TRAILS_LAYOUT;
const at = ([x, z], heading) => ({ x, z, heading });
const stages = ['listen', 'tracks', 'flowers', 'branch', 'butterfly', 'beacon', 'reunion', 'complete'];

export function createTrailsSave() {
  const facing = Math.atan2(tracks[0] - spawn[0], tracks[1] - spawn[1]);
  return {
    version: 1, stage: 'listen', elapsed: 0, stageTime: 0,
    player: at(spawn, facing), foal: at(L.foal, facing), herd: L.family.map(p => at(p, Math.PI)),
    butterfly: at(branch, -.65), trackIndex: 0, flowerIndex: 0, guideIndex: 0,
    choice: null, bloom: 0, charge: 0, pathIndex: 0,
  };
}

// Upper bound for the foal's last waypoint. A companion may be behind on
// the trail but can never already be waiting beyond the current objective.
export function nextLandmark(s) {
  switch (s.stage) {
    case 'listen': return 0;
    case 'tracks': return 1 + s.trackIndex;
    case 'flowers': return 4 + s.flowerIndex;
    case 'branch': return 7;
    case 'butterfly': return 8 + s.guideIndex;
    default: return 11;
  }
}

const clock = value => Number.isFinite(value) && value >= 0 && value <= 1e8;
const fraction = value => clock(value) && value <= 1;
function pose(p) {
  if (!p || ![p.x, p.z, p.heading].every(Number.isFinite)
      || Math.max(Math.abs(p.x), Math.abs(p.z)) > 105) return null;
  return { x: p.x, z: p.z, heading: p.heading };
}

// An interrupted flower, a butterfly still in flight and the foal's actual
// position travel with the save. Discard incoherent objectives as a unit.
export function validateTrailsSave(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== 1 || Array.isArray(raw)) return null;
  const { stage, elapsed, stageTime, trackIndex, flowerIndex, guideIndex, choice, bloom, charge, pathIndex } = raw;
  const order = stages.indexOf(stage);
  const validCount = (value, step) => Number.isInteger(value) && (step < order ? value === 3
    : step === order ? value >= 0 && value < 3 : value === 0);
  if (order < 0 || !clock(elapsed) || !clock(stageTime) || stageTime > elapsed
      || !validCount(trackIndex, 1) || !validCount(flowerIndex, 2) || !validCount(guideIndex, 4)
      || (order < 4 ? choice !== null : choice !== 'jump' && choice !== 'push')
      || !fraction(bloom) || (!flowerIndex && bloom !== 0)
      || !fraction(charge) || (order < 5 && charge !== 0) || (order > 5 && charge !== 1)
      || !Number.isInteger(pathIndex) || pathIndex < 0 || pathIndex > nextLandmark(raw)
      || !Array.isArray(raw.herd) || raw.herd.length !== 3) return null;
  const player = pose(raw.player), foal = pose(raw.foal), butterfly = pose(raw.butterfly);
  const herd = Array.from(raw.herd, pose);
  if (!player || !foal || !butterfly || herd.includes(null)) return null;
  if (stage === 'beacon' && pathIndex === 11 && Math.hypot(foal.x - home[0], foal.z - home[1]) >= 7) return null;
  const result = { version: 1, stage, elapsed, stageTime, player, foal, herd, butterfly,
    trackIndex, flowerIndex, guideIndex, choice, bloom, charge, pathIndex };
  if (clock(raw.playTime)) result.playTime = raw.playTime;
  return result;
}
