import { SHERIFF, DIRECTOR } from './bell-policy.js';
import { freshErrands, validateErrands } from './bell-errands.js';

// The offline game only chooses among reviewed, physically reachable rides.
export function nextErrand(s) {
  if (s.stage !== 'complete' || !s.lantern || s.errands.active) return null;
  const preferred = DIRECTOR[s.completedRoutes.length > 1 ? 'both' : s.route];
  const ids = ['track','shop','ray'];
  return [preferred,...ids].find(id=>ids.includes(id) && !s.errands.done.includes(id)) || null;
}
export const ERRAND_LABELS = { track:'Следы у брода', shop:'Пропавшая посылка', ray:'Огни на берегу' };

// Both paths use the existing river, ford and terrain. The turns leave room
// for a horse to pass the fixed rocks at (-18, -6) and (10, 5).
const ford = [-10, -5], reeds = [-4, -7], home = [-5, -33];
const water = [ford, [-23, -1], [-35, 2]];
const bank = [[11, 0], [20, 13], [20, 25], [12, 33]];
const spawn = [-5, -40];
export const BELL_LAYOUT = Object.freeze({
  spawn, ray: [-8, -35], post: [-11, -35], reeds, ford, home,
  mill: [11, 17],
  water, bank,
  route: [spawn, home, reeds, ...water, ...water.slice(0, -1).reverse(), reeds, ...bank],
  pasture: {
    ford: [[-39, 1], [-39, 7], [-44, 4]],
    bank: [[10, 37], [16, 39], [13, 43]],
  },
  // Leave the middle lane to Veter. The rigged pair touch noses beside him.
  family: [[2.55, -33.56], [6, -29.7], [-11.1, -29.2]], child: [-1.6, -31.75],
});
export const BELL_TASKS = [
  ['Среди камышей', 'Ищи малышку по звону и качающимся камышам.'],
  ['Через ручей', 'Проведи малышку к табуну через брод или мимо мельницы.'],
  ['Дорога в тумане', 'Теперь малышка покажет путь. Приведи табун к Рэю.'],
];
const ray = text => ({ who: 'Шериф Рэй', text });
export const BELL_LINES = Object.freeze({
  'bell-shop-start': { who: 'Торговец Лев', text: 'Ветер, у мельницы я обронил посылку. Принесёшь её к фонарю?' },
  'bell-shop-end': { who: 'Торговец Лев', text: 'Вот она! А в ней ленты для праздника. Спасибо, Ветер!' },
  'bell-track-start': { who: 'Следопыт Мира', text: 'У брода остались следы. Проверь, куда они ведут, и вернись к нам.' },
  'bell-track-end': { who: 'Следопыт Мира', text: 'Так я и думала! Малышка ходила к воде вместе с мамой.' },
  'bell-ray-start': { who: 'Шериф Рэй', text: 'На берегу погасли огоньки. Пробеги мимо них и возвращайся!' },
  'bell-ray-end': { who: 'Шериф Рэй', text: 'Теперь дорогу видно с самого холма. Спасибо, друг!' },
  'bell-intro': ray('Слышишь? У нашей малышки такой колокольчик. Посмотрим?'),
  'bell-find': ray('Слышишь звон? Вон там, где качаются камыши.'),
  'bell-ford-home': ray('Да вы через брод прошли! А малышка сама нашла дорогу назад.'),
  'bell-bank-home': ray('Я видел вас у мельницы! И обратно вас малышка привела.'),
  'bell-later': ray('Хорошо. Я у фонаря, приходи.'),
  'bell-route': ray('К табуну можно через брод или по берегу. Как пойдём?'),
  'bell-ford': ray('Остановись в воде. Подожди малышку.'),
  'bell-bank': ray('Мельница шумит. Обойдите её по траве.'),
  'bell-wait': ray('Малышка тебя зовёт. Вернись к ней.'),
  'bell-guide': ray('Слышишь? Она узнала дорогу! Ступай за ней.'),
  'bell-return': ray('Я вас вижу! Идите к фонарю!'),
  'bell-herd': ray('Вон и табун! Подойди поближе.'),
  'bell-lamp': ray('Пусть этот фонарь светит вам каждую ночь.'),
});

const L = BELL_LAYOUT;
const stages = ['greet', 'later', 'reeds', 'choose', 'escort', 'guide', 'return', 'reunion', 'complete'];
const routes = ['ford', 'bank'];
const outward = { ford: L.water, bank: L.bank };
const inward = Object.fromEntries(routes.map(r => [r, [...outward[r].slice(0, -1).reverse(), reeds]]));
const at = ([x, z], heading) => ({ x, z, heading });
export const dist = (p, [x, z]) => Math.hypot(p.x - x, p.z - z);
export const nearRay = p => dist(p, L.ray) <= 8;
export const stops = s => (s.stage === 'escort' ? outward : inward)[s.route];
export const walkingPace = 1.4;

function trustLevel(s) {
  if (s.lantern) return 100;
  switch (s.stage) {
    case 'reeds': return 10;
    case 'choose': return 25;
    case 'escort': return 35 + 10 * s.step;
    case 'guide': return 75;
    case 'return': return 90;
    default: return 0;
  }
}
export function createBellSave(previous) {
  // Only completed journeys survive a replay. The next choice starts blank.
  const last = validateBellSave(previous);
  const completedRoutes = last?.completedRoutes || [];
  const errands = freshErrands();
  if(last)errands.done = last.errands.done.slice();
  const heading = Math.atan2(L.ray[0] - L.spawn[0], L.ray[1] - L.spawn[1]);
  return {
    version: 1, errands, stage: 'greet', elapsed: 0, stageTime: 0, route: null, step: 0, waiting: false, wait: 0,
    player: at(L.spawn, heading), foal: at(L.reeds, Math.PI), herd: L.pasture.ford.map(p => at(p, Math.PI)),
    completedRoutes, lantern: completedRoutes.length > 0, trust: completedRoutes.length ? 100 : 0,
  };
}
const clock = n => Number.isFinite(n) && n >= 0 && n <= 1e8;
function pose(p) {
  if (!p || ![p.x, p.z, p.heading].every(Number.isFinite) || Math.max(Math.abs(p.x), Math.abs(p.z)) > 105) return null;
  return { x: p.x, z: p.z, heading: p.heading };
}

// A saved companion can be on either side of the path but cannot have
// skipped an entire leg. This also rejects malformed late-game checkpoints.
function foalOnTrack(s) {
  const {stage, route, step, foal} = s;
  if (!route) return dist(foal, reeds) < .01;
  if (stage === 'reunion' || stage === 'complete') return dist(foal, home) <= 4.5;
  const path = stops(s);
  const first = stage === 'guide' ? outward[route][outward[route].length - 1] : reeds;
  const a = path[step-1] || first, b = stage === 'return' ? home : path[step];
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const along = ((foal.x - a[0]) * dx + (foal.z - a[1]) * dz) / (dx*dx + dz*dz);
  const t = Math.max(0, Math.min(1, along));
  return dist(foal, [a[0]+dx*t, a[1]+dz*t]) <= 3.1;
}

export function validateBellSave(raw) {
  if (!raw || raw.version !== 1 || Array.isArray(raw)) return null;
  const { stage, elapsed, stageTime, route, step, waiting, wait, completedRoutes, lantern, trust } = raw;
  const order = stages.indexOf(stage);
  if (order < 0 || !clock(elapsed) || !clock(stageTime) || stageTime > elapsed
      || !Array.isArray(completedRoutes) || completedRoutes.length > 2
      || !Array.from(completedRoutes).every(r => routes.includes(r))
      || new Set(completedRoutes).size !== completedRoutes.length
      || lantern !== (completedRoutes.length > 0) || trust !== trustLevel(raw)
      || (order < 4 ? route !== null : !routes.includes(route))
      || (order >= 7 && completedRoutes[completedRoutes.length - 1] !== route)
      || !Number.isInteger(step) || step < 0 || (order === 4 || order === 5 ? step >= stops(raw).length : step !== 0)
      || typeof waiting !== 'boolean' || (waiting && stage !== 'escort')
      || !clock(wait) || wait > 1 || (route !== 'ford' && wait !== 0)
      || (route === 'ford' && (stage === 'escort' && step === 0 ? wait === 1 : wait !== 1))
      || !Array.isArray(raw.herd) || raw.herd.length !== 3) return null;
  const player = pose(raw.player), foal = pose(raw.foal), herd = Array.from(raw.herd, pose);
  if (!player || !foal || herd.includes(null) || !foalOnTrack(raw)) return null;
  const state = { version: 1, stage, elapsed, stageTime, route, step, waiting, wait, player,
    foal, herd, completedRoutes: completedRoutes.slice(), lantern, trust };
  state.errands=validateErrands(raw.errands,completedRoutes);
  if(stage!=='complete'){state.errands.active=null;state.errands.step=0;}
  if (clock(raw.playTime)) state.playTime = raw.playTime;
  return state;
}

// The UI can only submit one of these four identifiers. Position and stage
// are checked again at click time, including after a pause or a reload.
export function availableReplies(s, p) {
  if (s.stage === 'greet' && nearRay(p)) return ['yes', 'later'];
  if (s.stage === 'choose' && dist(p, reeds) <= 7) return routes.slice();
  return [];
}
function enter(s, stage) {
  s.stage = stage;
  s.stageTime = 0;
  s.step = 0;
  s.waiting = false;
  s.trust = trustLevel(s);
}
export function reply(s, id) {
  if (!availableReplies(s, s.player).includes(id)) return false;
  if (id === 'yes') enter(s, 'reeds');
  else if (id === 'later') enter(s, 'later');
  else {
    s.route = id;
    s.herd = L.pasture[id].map(p => at(p, id === 'ford' ? Math.PI / 2 : Math.PI));
    enter(s, 'escort');
  }
  return true;
}

export function talk(s) {
  if (!nearRay(s.player) || s.stage !== 'later') return false;
  enter(s, 'greet');
  return true;
}

export function guideLine(s) {
  if (s.waiting) return SHERIFF.waiting;
  if (s.stage==='complete' && s.errands?.active) return 'bell-'+s.errands.active+'-start';
  switch (s.stage) {
    case 'greet': return 'bell-intro';
    case 'later': return SHERIFF.postponed;
    case 'reeds': return 'bell-find';
    case 'choose': return 'bell-route';
    case 'escort':
      if (s.route === 'ford' && !s.step) return 'bell-ford';
      if (s.route === 'bank' && s.step < 3) return 'bell-bank';
      return 'bell-herd';
    case 'guide': return 'bell-guide';
    case 'return': return 'bell-return';
    case 'reunion':
    case 'complete': return SHERIFF[s.route];
  }
}

// Only the simulation advances objectives. A route is recorded after both
// horses have returned. The one-time lamp is part of that same checkpoint.
export function advance(s, dt, stationary) {
  const { player:p, foal:f, stage } = s;
  if (stage === 'reeds' && dist(p, reeds) <= 5) enter(s, 'choose');
  else if (stage === 'escort' || stage === 'guide') {
    const path = stops(s), point = path[s.step];
    if (stage === 'escort') {
      const gap = Math.hypot(p.x - f.x, p.z - f.z);
      if (gap > 14 && !s.waiting) { s.waiting = true; return 'wait'; }
      if (s.waiting && gap <= 6) { s.waiting = false; return 'found'; }
      if (s.waiting) return null;
    }
    if (dist(f, point) > 3 || dist(p, point) > 5) return null;
    if (stage === 'escort' && s.route === 'ford' && !s.step) {
      if (!stationary || dist(p, ford) > 3.25) return null;
      const before = s.wait;
      s.wait = Math.min(1, before + dt / 1.6);
      if (s.wait < 1) return !before ? 'still' : null;
    }
    s.step++;
    if (s.step === path.length) enter(s, stage === 'escort' ? 'guide' : 'return');
    else { s.trust = trustLevel(s); return 'turn'; }
  } else if (stage === 'return' && dist(p, home) < 5.8 && dist(f, home) < 4.5) {
    const first = !s.lantern;
    s.completedRoutes = [...s.completedRoutes.filter(r => r !== s.route), s.route];
    s.lantern = true;
    enter(s, 'reunion');
    return first ? 'reward' : 'home';
  } else if (stage === 'reunion' && s.stageTime >= 9.5) enter(s, 'complete');
  else return null;
  return 'stage';
}
