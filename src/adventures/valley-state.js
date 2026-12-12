const spawn = [22, 89], foal = [49, 67], bells = [[75, 43], [68, 4], [33, -21]], home = [18, -57];
export const VALLEY_LAYOUT = Object.freeze({
  spawn, foal, bells, home, route: [spawn, foal, ...bells, home],
  family: [[18, -92], [34, -96], [-3, -85]],
  greeting: [[14.54, -66], [23, -69], [-1, -70]], child: [10.3, -64.4],
});

const veter = text => ({ who: 'Ветер', text });
export const VALLEY_LINES = Object.freeze({
  'valley-intro': veter('Кто там плачет? Позову его!'),
  'valley-echo': veter('Вон он, у огоньков! Подойду тихонько.'),
  'valley-trust': veter('Я рядом, малыш. Постоим вместе.'),
  'valley-bells': veter('Слышишь звон? Бежим под арку!'),
  'valley-wait': veter('Малыш отстал. Позову его!'),
  'valley-first': veter('А теперь вдвоём! К следующей арке!'),
  'valley-second': veter('Ещё один колокольчик, малыш!'),
  'valley-home': veter('Вон поляна! Там нас услышат.'),
  'valley-song': veter('Ты запевай, а я тебе отвечу!'),
  'valley-again': veter('Ещё разок!'),
  'valley-herd': veter('Слышишь? Это мама!'),
  'valley-finale': veter('Ты её нашёл, малыш. Теперь вы вместе.'),
});

const at = ([x, z], heading) => ({ x, z, heading });
export function createValleySave() {
  const heading = Math.atan2(foal[0] - spawn[0], foal[1] - spawn[1]);
  return {
    version: 1, stage: 'echo', elapsed: 0, stageTime: 0, player: at(spawn, heading),
    foal: at(foal, heading - Math.PI), herd: VALLEY_LAYOUT.family.map(point => at(point, .25)),
    calm: 0, bellIndex: 0, pending: false, bellTime: 0, recall: 0, lag: 0,
    noteIndex: 0, listening: false, beatTime: 0,
  };
}

const clock = n => Number.isFinite(n) && n >= 0 && n <= 1e8;
const count = n => Number.isInteger(n) && n >= 0 && n <= 3;
function pose(p) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z) || !Number.isFinite(p.heading)
    || Math.abs(p.x) > 105 || Math.abs(p.z) > 105) return null;
  return { x: p.x, z: p.z, heading: p.heading };
}

// Never accept a partially restored duet. The baby's pending note, the
// player's travel and the return of the family all belong to one checkpoint.
export function validateValleySave(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== 1 || Array.isArray(raw)) return null;
  const { stage, elapsed, stageTime, calm, bellIndex, pending, bellTime, recall, lag, noteIndex, listening, beatTime } = raw;
  if (!['echo', 'trust', 'bells', 'song', 'reunion', 'complete'].includes(stage)
      || ![elapsed, stageTime, calm, bellTime, recall, lag, beatTime].every(clock)
      || stageTime > elapsed || calm > 1 || recall > 6 || !count(bellIndex) || !count(noteIndex)
      || typeof pending !== 'boolean' || typeof listening !== 'boolean'
      || !Array.isArray(raw.herd) || raw.herd.length !== 3) return null;
  const player = pose(raw.player), baby = pose(raw.foal), herd = Array.from(raw.herd, pose);
  if (!player || !baby || herd.includes(null)) return null;
  if (stage === 'echo' && calm || (stage === 'echo' || stage === 'trust') && bellIndex) return null;
  if (stage !== 'bells' && (pending || recall || lag) || pending && bellIndex === 3 || !pending && bellTime) return null;
  if (stage !== 'song' && (listening || beatTime)) return null;
  if (['echo', 'trust', 'bells'].includes(stage)) {
    if (noteIndex !== 0) return null;
  } else if (bellIndex !== 3 || (stage === 'song' ? noteIndex === 3 : noteIndex !== 3)) return null;
  const result = { version: 1, stage, elapsed, stageTime, player, foal: baby, herd,
    calm, bellIndex, pending, bellTime, recall, lag, noteIndex, listening, beatTime };
  if (clock(raw.playTime)) result.playTime = raw.playTime;
  return result;
}
