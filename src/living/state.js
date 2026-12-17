import {steps,locations,people} from './book.js';
export const KEY='veter-living-v1';
export const actions={talk:'Поговорить',choice:'Выбрать',trust:'Подружиться',jump:'Перепрыгнуть',escort:'Пройти вместе',herd:'Собрать табун',race:'Финиш',song:'Сыграть',cargo:'Разобрать',wire:'Соединить',tracks:'Изучить',bridge:'Построить',final:'Послушать'};
export const roads={rail:'Железная дорога',town:'Городок',wild:'Табун'};
export function task(state,i=state.index){
  const s=steps[i];
  return s?.fork?s.routes[state.choices[s.fork]]:s;
}
export function chosen(state){
  return steps.filter(s=>s.id&&s.options[state.choices[s.id]]).map(s=>s.options[state.choices[s.id]]);
}
function friend(s,id,n=1){s.friendship[id]=Math.min(12,(s.friendship[id]||0)+n);}
function ending(s){
  const votes=chosen(s).map(o=>o.road), scores={rail:0,wild:0,town:0};
  for(const road of votes)scores[road]++;
  return votes.reverse().find(k=>scores[k]===Math.max(...Object.values(scores)));
}
export function advance(s,n){
  const step=task(s);
  if(!step)return false;
  if(step.id){
    if(n!==0&&n!==1)return false;
    s.choices[step.id]=n;
    friend(s,step.options[n].ally,2);
  }
  friend(s,step.actor);s.visited[step.place]=true;
  s.index++;s.chapter=Math.min(10,1+Math.floor(s.index/7));
  if(s.index===steps.length){
    s.ending=ending(s);
    if(!s.album.includes(s.ending))s.album.push(s.ending);
  }
  return true;
}
// The director never needs a clock, a remote service or an identifier.
const extras=[
  ['sam','song',2,'Пляска на крыльце','Подыграй мне. Посмотрим, услышит ли нас шериф за закрытой дверью.'],
  ['mira','tracks',4,'След подковы','Среди обычных отпечатков есть след кузнецовой подковы. Куда ушла лошадь Бена?','river'],
  ['june','cargo',10,'Сумка врача','Помоги разложить припасы к следующей поездке за реку.'],
  ['joe','song',17,'Репетиция караула','Мне доверили вечерний сигнал. Потренируемся вместе?',null,'gate',1],
  ['ash','tracks',17,'Вслед за Пеплом','Пепел оставил отпечатки у скал. Удастся ли повторить его путь?',null,'gate',0],
  ['rose','cargo',23,'Поляна писем','Сегодня в сумке сплошные открытки. Разложим их, пока они не разлетелись.'],
  ['eli','bridge',30,'Смотровая площадка','Приладим доски. С этого места можно увидеть изгиб реки.'],
  ['tom','wire',38,'Обходная ветка','Покажи маленькой вагонетке дорогу в депо.'],
  ['bell','song',46,'Эхо грозы','Звонка придумала, как копытами изобразить гром. Сможешь повторить?'],
  ['ben','bridge',53,'Стол на площади','Сложим из остатков досок общий стол для праздника.'],
  ['may','tracks',59,'Вечер в саду','Кто прокрался за яблоками? Пройдём по следу в саду.'],
  ['nell','song',66,'Музыка в проводах','По проводу пришла песня с дальних станций. Сыграешь её?']
].map(([actor,kind,min,title,text,place,key,value],id)=>({actor,kind,min,title,text,place:place||people[actor].home,key,value,id}));
export function direct(s,here){
  const pool=extras.filter(a=>a.min<=s.index&&s.visited[a.place]&&(!a.key||s.choices[a.key]===a.value));
  const score=a=>(a.place===here?40:0)+(s.friendship[a.actor]||0)+a.min;
  const best=pool.filter(a=>!s.side.includes(a.id)).sort((a,b)=>score(b)-score(a))[0];
  return best||(s.ending?pool[s.rounds%pool.length]:undefined);
}
export function completeSide(s,event){
  if(!event||!extras.includes(event))return;
  if(!s.side.includes(event.id)){s.side.push(event.id);friend(s,event.actor,2);}
  s.rounds++;
}
export function remember(id,s,legacy){
  const p=people[id],decision=chosen(s).reverse().find(o=>o.ally===id);
  const old=id==='captain'&&legacy.adventures?.herdRescue?'Помню, как ты вывел лошадей из загона. ':
    id==='ray'&&legacy.adventures?.bellFord?'До сих пор слышу колокольчик у брода. ':
    id==='alex'&&legacy.completedChapters?.includes(1)?'Помнишь, как мы отнесли яблоки жеребёнку? ':
    id==='mira'&&legacy.adventures?.starTrails?'Звёздные тропы снова привели тебя ко мне. ':
    id==='sam'&&legacy.adventures?.valleySong?'Знакомая песня из долины! ':'';
  return old+(decision?decision.effect+' ':'')+(s.friendship[id]?p.memory:p.bio);
}
export function restore(raw){
  const s={v:1,index:0,chapter:1,visited:{town:true},choices:{},friendship:{},side:[],rounds:0,
    ending:null,album:[],pos:[22,-32,0],time:0};
  if(raw?.v!==1)return s;
  if(Array.isArray(raw.album))s.album=Object.keys(roads).filter(k=>raw.album.includes(k));
  // Replay a verified prefix. Never trust counters, ending, prose, friendship or unlocks from storage.
  if(!Number.isInteger(raw.index)||raw.index<0||raw.index>steps.length)return s;
  while(s.index<raw.index){
    const t=task(s);
    if(!advance(s,raw.choices?.[t.id]))return s;
  }
  for(const k of Object.keys(locations))if(raw.visited?.[k]===true)s.visited[k]=true;
  if(Array.isArray(raw.side))for(const a of extras){
    if(raw.side.includes(a.id)&&a.min<=s.index&&s.visited[a.place]&&(!a.key||s.choices[a.key]===a.value))completeSide(s,a);
  }
  if(Number.isSafeInteger(raw.rounds)&&raw.rounds>=s.rounds)s.rounds=raw.rounds;
  if(Array.isArray(raw.pos)&&raw.pos.length===3&&raw.pos.every((n,i)=>Number.isFinite(n)&&Math.abs(n)<(i===2?1e6:106)))s.pos=raw.pos.slice();
  if(Number.isFinite(raw.time)&&raw.time>=0&&raw.time<1e9)s.time=raw.time;
  return s;
}
export function readLiving(storage){
  try{return restore(JSON.parse(storage.getItem(KEY)));}catch{return restore();}
}
export function writeLiving(storage,s){
  try{storage.setItem(KEY,JSON.stringify(s));return true;}catch{return false;}
}
