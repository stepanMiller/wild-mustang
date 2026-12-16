import { CHAPTERS } from './chapters.js';
import { BELL_LINES } from '../adventures/bell-state.js';
import { TRAILS_LINES } from '../adventures/trails-state.js';
import { VALLEY_LINES } from '../adventures/valley-state.js';

export const RESCUE_RETURN = {
  watch: 'Отряд ещё здесь. Присмотрюсь к лагерю.',
  roundup: 'Отряд ловит лошадей. Нужно держаться рядом.',
  captive: 'Лошади в загоне. Надо открыть ворота.',
  escape: 'Ворота открыты. Выведу табун к поляне.',
  complete: 'Табун снова свободен.'
};

const entries = {
  'story-meet': 'Эй, ты один? Не бойся, я не обижу.',
  'story-offer': 'Тихо, тихо… Яблоко хочешь? Держи.',
  'story-apple': 'Держи! А я Алекс. Поищем твоих вместе?',
  'story-calm': 'Ты уже совсем не боишься.',
  'story-kind': 'Ну и чёлка у тебя, Ветер!',
  'story-promise': 'Мы найдём твой табун. Обещаю.',
  'rescue-watch': 'В долине чужой отряд. Что они задумали?',
  'rescue-roundup': 'Отряд, за мной! Отведём этих лошадей в загон.',
  'rescue-captive': 'Как же вас выпустить? Ага, вот засов!',
  'rescue-escape': 'Ворота открыты. За мной, к большой поляне!',
  'rescue-complete': 'Мы выбрались! Только посмотрите, какой простор!'
};
for (const [stage,text] of Object.entries(RESCUE_RETURN)) entries['rescue-resume-' + stage] = text;
for (const [id,line] of Object.entries({...VALLEY_LINES, ...TRAILS_LINES, ...BELL_LINES})) entries[id] = line.text;
for (const c of Object.values(CHAPTERS)) {
  entries['story-open-' + c.id] = c.opening[0].text;
  for (const q of c.quests) if (q.lines?.length) entries['story-' + q.id] = q.lines[0].text;
  c.cinematic.forEach((text,index) => { entries['story-cine-' + c.id + '-' + (index + 1)] = text; });
  if (c.epilogue) entries['story-epilogue'] = c.epilogue[0].text;
}

export const STORY_VOICE_TEXT = Object.freeze(entries);
const byText = new Map(Object.entries(entries).map(([id,text]) => [text,id]));
export const lineId = text => byText.get(text);

/**
 * Only a current objective may follow a character's line. Use the game clock
 * for the gap, and the actual end of the decoded voice for the handoff.
 * An explicit repeat always takes precedence, including on a slow network.
 */
export function createSpeechDirector(audio) {
  let ready = false, line = null, guide = null, last = null, gap = 0, speaking = false;
  let generation = 0, playing = null, onLine = null;
  function clear() {
    ++generation;
    ready = false; line = guide = last = playing = onLine = null; gap = 0; speaking = false;
  }
  function play(id) {
    const ticket = ++generation;
    playing = id;
    speaking = true;
    audio.playCue(id).then(started => {
      if (ticket !== generation) return;
      speaking = false;
      if (!started) { playing = null; if (last === id) last = null; }
    });
  }
  function tick(dt = 0) {
    if (!ready) return;
    if (line) {
      // A quick tap can advance the quest while someone is still speaking.
      // Keep just the newest response and let the active character finish.
      // An objective can yield to dialogue, and a cinematic uses its own clock.
      if (playing && entries[playing] && !line.startsWith('story-cine-')) {
        if (speaking || audio.cue) return;
        playing = null; gap = .22;
      }
      gap = Math.max(0, gap - dt);
      if (gap > 0) return;
      const next = line;
      const show = onLine;
      line = onLine = null; gap = 0;
      show?.();
      play(next);
      return;
    }
    if (speaking || audio.cue) return;
    if (playing) { playing = null; gap = .36; }
    gap = Math.max(0, gap - dt);
    if (guide && gap <= 0) {
      const next = guide; guide = null;
      play(next);
    }
  }
  return {
    clear,
    tick,
    get busy() { return !!(line || speaking || audio.cue); },
    get current() { return playing || line; },
    unlock() { ready = true; tick(); },
    character(id, show) {
      if (!id) return;
      guide = null; last = null; line = id; onLine = show;
      tick();
    },
    objective(id, force = false) {
      if (!id) { guide = null; return; }
      if (force) {
        line = guide = onLine = null; gap = 0; last = id;
        if (ready) play(id); else line = id;
      } else if (last !== id) {
        last = guide = id;
        tick();
      }
    }
  };
}
