import { moment, SCENES, validLine } from '../../server/ray/lib/story.js';

// Excerpts from the production trial, reviewed and edited against game events.
// Everything here, including the fallback, is available without the network.
export const LETTERS=Object.freeze({
  greet:'Я услышал у переправы тонкий звон колокольчика, а ветер шевелил высокую траву.',
  reeds:'Камыши качаются у ручья, а звон плывёт над водой. Вся прерия будто слушает, как ты ищешь малышку.',
  choose:'Малышка держится рядом с тобой. Трава шепчет у берега, а обе тропы ведут к табуну.',
  water:'Вижу светлый круг на воде. Здесь можно подождать малышку, пока ветер гладит высокую траву.',
  mill:'Я заметил метки в траве у берега. По ним ты ведёшь малышку тихой тропой мимо мельницы.',
  fog:'Слышишь колокольчик? Теперь малышка сама ведёт тебя сквозь туман у переправы.',
  ford:'Помнишь, как ты ждал её в воде? А обратно она сама повела табун! У поста горит ваш фонарь.',
  bank:'Ты провёл малышку мимо шумной мельницы. А назад она сама повела табун по берегу. Видишь наш фонарь?'
});
const key=scene=>'wildworld-ray-note-v1-'+scene;
export function pinNote(scene,line) {
  if(!Object.hasOwn(SCENES,scene) || !validLine(line))return false;
  try { localStorage.setItem(key(scene),line);return true; }catch{return false;}
}
export function readNote(state) {
  const scene=moment(state);
  if (!Object.hasOwn(SCENES,scene))return null;
  let text;
  try {text=localStorage.getItem(key(scene));} catch{}
  return validLine(text)?text:LETTERS[scene] || SCENES[scene][2];
}
export function addRayNote(parent,state) {
  const text=readNote(state);
  if (!text)return;
  const card=document.createElement('aside');
  card.className='rayNoteCard';
  card.innerHTML='<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2 25.6 13.8 39 15.4 29.2 24.7 31.8 38 20 31.6 8.2 38 10.8 24.7 1 15.4 14.4 13.8Z" fill="currentColor"/><circle cx="20" cy="22" r="5.5" fill="none" stroke="#614326" stroke-width="1.5"/></svg><div><b>Записка от Рэя</b><p></p></div>';
  card.querySelector('p').textContent=text;
  parent.append(card);
}
