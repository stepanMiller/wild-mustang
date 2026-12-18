import { people,locations,names,chapters,endings,steps } from './book.js';
import { restore,readLiving,writeLiving,advance,task,direct,completeSide,remember,chosen,actions } from './state.js';
import { createFieldSound } from './field-sound.js';
import { isDirtTrail } from './place-paths.js';
import { createWeather } from './weather.js';
import { createPlaces } from './places.js';
import { createCast } from './cast.js';
import { planPath } from './path.js';
import { puzzle } from './puzzles.js';
import { CLIPS,createLivingSound } from './sound.js';
import { mapView } from './atlas.js';

const glyphs={
  map:'M2 5l6-2 8 3 6-2v15l-6 2-8-3-6 2z M8 3v15m8-12v15',
  book:'M12 6Q7 2 2 4v15q5-2 10 2 5-4 10-2V4Q17 2 12 6v15',
  pause:'M8 5v14M16 5v14',close:'M5 5l14 14M19 5 5 19',
  arrow:'M12 2l9 20-9-5-9 5z',heart:'M12 21C-8 9 5-2 12 6 19-2 32 9 12 21Z'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+glyphs[k]+'"/></svg>';
const button=(id,title,gold=false)=>'<button data-lw="'+id+'" class="'+(gold?'gold':'')+'">'+title+'</button>';
const key=(id,title)=>'<button aria-label="'+title+'" data-lw="'+id+'">'+icon(id)+'</button>';
const games=['wire','tracks','song','bridge','cargo'];
const travelling=t=>['race','escort','herd'].includes(t?.kind);
const running=t=>t?.kind==='race';
const {sin,cos,hypot,atan2,abs,min,max}=Math;
const distance=(p,[x,z])=>hypot(p.x-x,p.z-z);
const present=p=>Object.keys(names).find(k=>distance(p,locations[k])<12);
const rank=n=>n>=5?'Верный друг':n>=2?'Друг':n?'Знакомы':'Впереди встреча';
const first=id=>people[id].name;
export function createLivingWorld(env){
  const {THREE:T,scene,hAt,player:p,storage,settings,legacy,camera,cam,resetTo,setPause,leave,jump}=env;
  const places=createPlaces(env),obstacles=places.obstacles;
  const cast=createCast({...env,hAt:places.heightAt,obstacles,people,locations}),weather=createWeather(env);
  scene.add(weather.group);
  const sound=createLivingSound({...env,makeField:createFieldSound});
  const root=document.createElement('section');
  root.id='lw';root.hidden=true;
  root.innerHTML='<button id="lwMission" data-lw="book"><small></small><strong></strong><span></span><i></i></button>'+
    '<nav>'+key('map','Карта')+key('book','Дневник')+key('pause','Пауза')+'</nav>'+
    '<div id="lwRibbon" hidden></div><div id="lwBar"><button data-lw="friend" hidden></button><button data-lw="act" class="gold" id="lwAction"></button></div>'+
    '<div id="lwModal" hidden role="dialog" aria-modal="true"></div><div id="lwCut"></div>';
  document.querySelector('#ui').append(root);
  const $=selector=>root.querySelector(selector);
  const modal=$('#lwModal'),main=$('#lwAction'),ribbon=$('#lwRibbon'),friend=$('[data-lw=friend]');
  let s,t,optional,destination,near,mode,focus,portrait,dispose,road=[],faceTimer=0,notice=0,
    saved=0,trust=0,jumped=false,air=false,group=[],race,paused=false,muted=false,waiting=0;
  function say(msg,d=4){ribbon.textContent=msg;ribbon.hidden=false;notice=d;}
  function save(){
    if(!s)return;
    if(p.grounded&&hAt(p.x,p.z)>.62)s.pos=[p.x,p.z,p.heading];
    saved=0;
    if(!writeLiving(storage,s))say('Игра продолжится без записи. Память устройства недоступна.');
  }
  function shutter(){
    const el=$('#lwCut');
    el.getAnimations?.().forEach(a=>a.cancel());
    el.animate?.([{opacity:.88},{opacity:0}],{duration:420,easing:'ease-out'});
  }
  function close(){
    dispose?.();dispose=null;modal.replaceChildren();modal.hidden=true;portrait=null;
    mode='';paused=false;root.classList.remove('reading');setPause(false);
    if(!muted)sound.resume();
  }
  function panel(type,html,id=null){
    dispose?.();dispose=null;paused=true;setPause(true);
    mode=type;modal.className=type;modal.hidden=false;root.classList.add('reading');
    portrait=id;
    modal.innerHTML='<div class="sheet">'+(type==='story'?'':key('close','Закрыть'))+html+'</div>';
  }
  const plan=goal=>planPath({from:[p.x,p.z],to:locations[goal],obstacles,hAt});
  const target=()=>destination||t?.place;
  const gap=()=>target()?distance(p,locations[target()]):Infinity;
  const atGoal=()=>!!t&&!destination&&gap()<(t.kind==='jump'?5:6.4);
  function startGuide(place){
    destination=place&&place!==t?.place?place:null;
    if(!target())return;
    road=plan(target());
    if(!road.length)say('Вернись на тропу через карту.');
    else if(destination)say(names[destination]+'  ·  поверни джойстик, чтобы ехать самому');
    else if(!s.index)say('Чтобы свернуть с тропы, двигай круг слева.');
  }
  function spot(id,u,v,mode='meet',angle=p.heading){
    return {id,x:p.x+cos(angle)*u+sin(angle)*v,z:p.z-sin(angle)*u+cos(angle)*v,mode,heading:angle};
  }
  const stationary=(id,k)=>({id,x:locations[k][0]+(t.kind==='jump'?3.45:1.65),z:locations[k][1]+(t.kind==='jump'?3.7:1.5),heading:Math.PI,mode:'meet'});
  function party(){
    if(!t)return [];
    if(t.kind==='herd')return Array.from(new Set([t.actor,'bell','riverhorse','dawn']));
    if(t.kind==='escort'&&t.actor==='riverhorse')return [t.actor,'bell'];
    return [t.actor];
  }
  function companions(){
    if(!t)return [];
    if(race)return [{...race.pos,id:t.actor,mode:'race'}];
    if(travelling(t))return group.map((id,i)=>spot(id,i%2?-2.8:2.8,i<2?-1:-4.9,t.kind==='herd'?'herd':'follow'));
    return [stationary(t.actor,t.place)];
  }
  function setTask(doCut=true){
    destination=null;road=[];trust=0;waiting=0;jumped=false;air=false;race=null;
    t=optional||task(s);group=party();faceTimer=0;
    if(running(t)){
      const path=plan(t.place);
      const pos=spot(t.actor,2.4,0,'race');
      race={pos,path,elapsed:0,result:'',moving:false};
    }
    focus=companions();
    if(doCut&&focus.length){
      if(focus.some(f=>distance(p,[f.x,f.z])<22))shutter();
      cast.stage(focus);
    }
    const chapter=chapters[s.chapter-1];
    $('#lwMission small').textContent=optional?'Поручение друга':t?'Глава '+s.chapter+'  ·  '+chapter[0]:'Путь на запад';
    $('#lwMission strong').textContent=t?.title||'Свободная прогулка';
    $('#lwMission i').style.width=(s.ending?100:(s.index%7+1)/7*100)+'%';
    if(travelling(t))say(t.text,6);
    if(t?.kind==='trust')say('Подойди шагом и остановись. Дай другу подойти самому.');
    if(t?.kind==='jump')say('У порога нажми «Прыжок».');
    if((!s.index&&!optional)||s.index===35)sound.play('train');
    if(s.index===42)sound.play('wind');
    ui();
  }
  function start(fresh=false){
    const before=readLiving(storage);
    s=fresh?restore({v:1,index:0,album:before.album}):before;
    optional=null;muted=false;saved=0;near=null;notice=0;ribbon.hidden=true;
    root.hidden=false;cast.group.visible=true;places.group.visible=true;cam.dist=12;cam.pitch=-.16;
    const [x,z,a]=s.pos;
    p.heading=a;
    if(hAt(x,z)<.6||obstacles.some(o=>hypot(x-o.x,z-o.z)<o.r+1.09))resetTo(22,-32);
    else resetTo(x,z);
    if(!s.time){cam.yaw+=.22;cam.manual=2;}
    sound.start();close();setTask();save();
  }
  function stop(){
    save();dispose?.();dispose=null;root.hidden=true;weather.stop();cast.group.visible=places.group.visible=false;
    sound.stop();s=null;
  }
  function steer(dt,mag){
    if(mag>.12){road=[];destination=null;}
    if(!road.length)return null;
    let d=distance(p,road[0]);
    while(d<.8&&road.length>1){road.shift();d=distance(p,road[0]);}
    const last=road.length===1;
    if(last&&d<2.7){
      road=[];
      if(destination){say(names[destination]);destination=null;}
      return 0;
    }
    const [x,z]=road[0];
    const diff=atan2(sin(atan2(x-p.x,z-p.z)-p.heading),cos(atan2(x-p.x,z-p.z)-p.heading));
    p.heading+=max(-dt*4.2,min(dt*4.2,diff));
    if(abs(diff)>.65){p.speed*=max(0,1-13*dt);return 0;}
    const limit=running(t)?11.9:t?.kind==='escort'?6.8:t?.kind==='herd'?8.4:10;
    const speed=min(limit,max(2,(d-(last?2.2:0))*1.8));
    if(p.speed>speed+1)p.speed=speed+1;
    return speed*max(.2,cos(diff));
  }
  function ride(dt){
    if(!race)return;
    if(p.speed>1||atGoal())race.moving=true;
    if(!race.moving)return;
    if(!race.result)race.elapsed+=dt;
    const o=race.pos;
    if(race.path.length){
      const [x,z]=race.path[0],d=hypot(o.x-x,o.z-z);
      const r=min(1,(t.actor==='dan'?6.3:9.5)*dt/max(.01,d));
      o.x+=(x-o.x)*r;o.z+=(z-o.z)*r;
      if(d<.9)race.path.shift();
    }
    const [x,z]=cast.position(t.actor),d=distance({x,z},locations[t.place]);
    if(!race.result&&(atGoal()||d<5.3))race.result=abs(gap()-d)<2.8?'Финиш вместе!':gap()<d?'Ветер впереди!':'Друг ждёт на финише!';
  }
  function update(dt){
    if(paused||!dt)return;
    saved+=dt;s.time+=dt;
    if(saved>4)save();
    if(notice>0&&(notice-=dt)<=0)ribbon.hidden=true;
    if(cam.manual<=0&&p.speed>1&&cam.pitch<.02)cam.pitch=min(.02,cam.pitch+dt*.14);
    const k=present(p);
    if(k&&!s.visited[k]){s.visited[k]=true;say('Открыто · '+names[k]);save();}
    if(t?.kind==='jump'&&atGoal()){
      if(!p.grounded)air=true;
      if(air&&p.grounded){jumped=true;air=false;}
    }
    if(t?.kind==='trust')trust=atGoal()&&p.speed<.72?min(2.4,trust+dt):max(0,trust-dt*.85);
    ride(dt);
    focus=companions();
    if(t?.kind==='trust'&&trust>0)focus=[spot(t.actor,2.4,2.1,'meet')];
    if(travelling(t)&&atGoal()&&p.speed<1){
      waiting+=dt;
      if(waiting>6&&group.some(id=>distance(p,cast.position(id))>9)){
        shutter();cast.stage(group.map((id,i)=>spot(id,i%2?-2.9:2.9,i<2?1:-3)));waiting=0;
      }
    }
    cast.update(s.time,dt,p,s,focus);
    faceTimer-=dt;
    if(faceTimer<=0){
      faceTimer=.15;
      near=null;let best=6.7;
      for(const id of Object.keys(people)){
        const d=distance(p,cast.position(id));
        if(d<best&&(!t||id!==t.actor||!atGoal())){near=id;best=d;}
      }
      ui();
    }
  }
  function step(contact,landing=false) {
    const ground=hAt(p.x,p.z), bank=Math.abs(p.x-env.riverX(p.z));
    const onDeck=places.heightAt(p.x,p.z)>ground+.16;
    const wet=bank<env.riverWidth(p.z) && ground<1.23;
    const surface=onDeck?'hard':wet?'water':bank<env.riverWidth(p.z)+2?'sand':
      isDirtTrail(p.x,p.z)?'ground':'grass';
    sound.footstep(surface,landing?Math.max(7,p.speed):p.speed,contact);
  }
  function frame(dt){
    sound.fieldFrame(dt,p,cam.yaw,env.riverX(p.z),s.chapter===7);
    places.update(s.time,p,s);weather.update(s.time,dt,p,s);
    if(!dt)cast.update(s.time,0,p,s,focus);
    sound.update(s.ending||s.chapter===10?'finale':s.chapter===7?'storm':running(t)?'race':
      p.speed>4?'ride':present(p)==='town'?'town':'mystery');
    if(portrait){
      const [x,z]=cast.position(portrait);
      const u=(x+p.x)/2,v=(z+p.z)/2;
      const yaw=atan2(x-p.x,z-p.z)+(mode==='story'&&s.ending==='rail'?-1:1)*Math.PI/2;
      const dist=max(7.75,hypot(p.x-x,p.z-z)*1.12,9/camera.aspect);
      // Prefer clear ground on the side of the pair, then look over a shoulder.
      let cx,cz,best=Infinity;
      for(const turn of [0,Math.PI,.55,-.55,Math.PI+.55,Math.PI-.55]){
        const tx=u+sin(yaw+turn)*dist,tz=v+cos(yaw+turn)*dist;
        let cost=max(0,hAt(tx,tz)-p.y-.8);
        for(const o of obstacles){
          const q=min(1,max(0,((o.x-u)*(tx-u)+(o.z-v)*(tz-v))/(dist*dist)));
          cost+=max(0,o.r+1.3-hypot(o.x-u-q*(tx-u),o.z-v-q*(tz-v)))*5;
        }
        if(cost<best){best=cost;cx=tx;cz=tz;}
        if(!cost)break;
      }
      const h=(p.y+hAt(x,z))*.5;
      // Keep the eyeline clear when a passing neighbour walks into the shot.
      for(const actor of cast.actors){
        if(actor.userData.id===portrait||!actor.visible)continue;
        const dx=actor.position.x-u,dz=actor.position.z-v;
        const front=(dx*(cx-u)+dz*(cz-v))/dist;
        const lateral=abs((dx*(cz-v)-dz*(cx-u))/dist);
        if((front>-.85&&lateral<dist*.74)||(mode==='story'&&front>-6&&s.ending!=='wild'&&lateral<dist))actor.visible=false;
      }
      camera.position.set(cx,max(hAt(cx,cz)+1.8,h+2.55),cz);
      camera.lookAt(u,h+.98,v);
    }
  }
  function ready(){
    if(!atGoal()||road.length)return false;
    if(t.kind==='jump')return jumped;
    if(t.kind==='trust')return trust>=2.4;
    if(race)return !!race.result;
    if(travelling(t))return group.every(id=>distance(p,cast.position(id))<9);
    return true;
  }
  function ui(){
    const goal=target(),d=gap(),inRange=atGoal();
    $('#lwMission span').textContent=goal?names[goal]+(d>=6?'  ·  '+Math.round(d)+' м':t?'  ·  '+first(t.actor):''):'Загляни в дневник';
    friend.hidden=!near||inRange;
    if(near&&friend.dataset.for!==near){friend.dataset.for=near;friend.innerHTML=icon('heart')+first(near);}
    let title,arrow=false;
    if(road.length)title='Остановиться';
    else if(!goal)title='Открыть карту';
    else if(ready())title=actions[t.kind];
    else if(inRange&&t.kind==='trust')title='Тише… '+Math.round(trust/2.4*100)+'%';
    else if(inRange&&t.kind==='jump')title='Прыжок';
    else if(inRange)title='Подождать друзей';
    else{arrow=true;title=running(t)?'Скачки':travelling(t)?'В путь вместе':'К цели';}
    const markup=(arrow?icon('arrow'):road.length?'Ⅱ  ':'')+title;
    if(main.dataset.title!==markup){main.dataset.title=markup;main.innerHTML=markup;}
    main.dataset.action=ready()?'ready':road.length?'ride':inRange?'wait':'guide';
    if(arrow){
      const [x,z]=locations[goal];
      main.firstElementChild.style.transform='rotate('+(cam.yaw+Math.PI-atan2(x-p.x,z-p.z))+'rad)';
    }
  }
  function meeting(){
    if(!ready())return;
    if(race&&distance(p,cast.position(t.actor))>5){
      shutter();cast.stage(spot(t.actor,2.85,1.4,'meet',p.heading));
    }
    // Finish the last stride on level ground, clear of the near bank.
    // Avoid freezing the horse nose-down on a steep river slope in a reverse shot.
    if(t.place==='river'){
      shutter();
      p.heading=.7;
      resetTo(-11.4,-7);
      cast.stage({id:t.actor,x:-8.8,z:-4.15,heading:.7+Math.PI,mode:'meet'});
    }
    const met=steps.slice(0,s.index).some((_,i)=>task(s,i)?.actor===t.actor);
    const clip=t.clip||(!met&&t.actor!=='bell'&&CLIPS[t.actor]?t.actor:null);
    const caption=clip&&CLIPS[clip];
    const callback=chosen(s).slice(-1)[0];
    const afterChoice=!optional&&steps[s.index].fork;
    let extra=afterChoice?callback.effect:'';
    if(legacy.completedChapters.includes(1)&&s.index===0)extra='Алекс узнал Ветра ещё по стуку копыт.';
    if(t.actor==='captain'&&legacy.adventures.herdRescue&&s.index===15)extra='Капитан помнит, как Ветер вывел табун из загона.';
    if(t.actor==='mira'&&legacy.adventures.starTrails&&s.index===2)extra='Мира снова достаёт карту Звёздной тропы.';
    if(t.actor==='ray'&&legacy.adventures.bellFord&&s.index===4)extra='Рэй узнал звон колокольчика у брода.';
    if(t.actor==='sam'&&legacy.adventures.valleySong&&s.index===1)extra='Сэм насвистывает знакомую песню долины.';
    if(race)extra=race.result+'  ·  '+race.elapsed.toFixed(1).replace('.',',')+' с';
    const text=(extra?'<em>'+extra+'</em>':'')+
      (caption&&settings.subs?'<p class="spoken">'+(caption.who!==t.actor?first(caption.who)+' · ':'')+caption.text+'</p>':'')+
      '<p>'+t.text+'</p>';
    const buttons=t.kind==='choice'?t.options.map((o,i)=>button('pick'+i,o.label,true)).join(''):
      button('next',games.includes(t.kind)?actions[t.kind]:t.kind==='final'?'Мой путь':'Дальше',true);
    panel('talk','<small>'+first(t.actor)+'  ·  '+people[t.actor].role+'</small>'+text+'<footer>'+buttons+'</footer>',t.actor);
    if(clip)sound.play(clip);
  }
  function play(){
    const kind=t.kind,actor=t.actor;
    panel('game','<h3>'+t.title+'</h3><div id="lwPuzzle"></div>');
    dispose=puzzle({parent:$('#lwPuzzle'),kind,actor,variant:s.index,tone:sound.tone,win:()=>finish()});
  }
  function finale(){
    const end=endings[s.ending];
    shutter();const [x,z]=locations[end.place];
    const rail=s.ending==='rail';
    p.heading=rail?.49:.6;
    resetTo(rail?34:x,rail?39:z-2);
    const guest=spot(end.actor,0,3.9);
    guest.heading=p.heading+Math.PI;
    focus=[guest,spot('dawn',-4.6,-1.2),spot('bell',-4.2,3.1)];
    if(rail)focus=[guest];
    cast.stage(focus);sound.update('finale');sound.play(end.clip);
    panel('story','<small>Твой финал  ·  '+s.album.length+' из 3</small><h2>'+end.title+'</h2>'+
      (settings.subs?'<p class="spoken">'+CLIPS[end.clip].text+'</p>':'')+'<p>'+end.text+'</p><footer>'+button('roam','Скакать дальше',true)+button('book','Дневник')+'</footer>',end.actor);
    save();
  }
  function finish(n){
    const prev=t,wasSide=!!optional;
    if(wasSide){completeSide(s,optional);optional=null;}
    else if(!advance(s,n))return;
    close();sound.play('success');save();setTask();
    if(!wasSide&&s.ending){finale();return;}
    if(prev.kind==='choice')say(prev.options[n].effect);
    else if(!wasSide&&s.index%7===0)say('Глава '+s.chapter+'  ·  '+chapters[s.chapter-1][0],5);
    else if(!travelling(t)&&!['jump','trust'].includes(t?.kind))say(first(prev.actor)+'  ·  '+rank(s.friendship[prev.actor]),2.5);
  }
  function atlas(){
    const shortcut=s.index>=25?(s.choices.mail===0?'ridge':'station'):null;
    const pass=s.index>=32?(s.choices.pass===0?'ridge':'river'):null;
    const tip='Выбери место, и Ветер сам найдёт дорогу. Синяя стрелка показывает Ветра.';
    const links=[...new Set([shortcut,pass].filter(Boolean))].map(k=>button('short-'+k,'Тайный путь · '+names[k])).join('');
    panel('map','<h2>Карта прерий</h2><p>'+tip+'</p>'+mapView(s,p,t?.place)+
      '<footer>'+links+button('back','Вернуться на тропу')+'</footer>');
  }
  function book(){
    const extra=direct(s,present(p)),list=chapters[s.chapter-1][1];
    const story=task(s);
    const storyTitle=story?'Глава '+s.chapter+'  ·  '+chapters[s.chapter-1][0]:endings[s.ending].title;
    const sub=story?story.text:endings[s.ending].text;
    const side=optional?button('cancel','К основной истории',true):extra?button('extra',first(extra.actor)+'  ·  '+extra.title,true):'';
    panel('book','<small>Дневник Ветра  ·  '+s.index+' / 70</small><h2>'+storyTitle+'</h2><p>'+sub+'</p>'+
      '<footer>'+button('map','Карта')+button('friends','Друзья')+button('memory','Решения')+'</footer>'+
      (side?'<div class="side"><small>Рядом с тобой</small>'+side+'</div>':'')+
      (s.ending?'<footer>'+button('confirm','Другая история')+'</footer>':'')+
      '<ol>'+list.slice(0,s.ending?7:1+s.index%7).map((raw,i)=>{
        const idx=(s.chapter-1)*7+i,item=task(s,idx);
        return '<li class="'+(idx===s.index?'current':'')+'">'+(idx<s.index?'✓  ':'')+
          item.title+' · '+names[item.place]+'</li>';
      }).join('')+'</ol><div class="milestones">'+list.map((step,i)=>'<i class="'+
        (i+(s.chapter-1)*7<s.index?'done':i+(s.chapter-1)*7===s.index?'now':'')+'"></i>').join('')+'</div>');
  }
  function friends(){
    panel('book','<h2>Друзья Ветра</h2><p>Нажми на имя, чтобы узнать историю друга.</p><div class="friends">'+
      Object.keys(people).map(id=>button('bio-'+id,'<span>'+first(id)+'<small>'+rank(s.friendship[id])+'</small></span>')).join('')+
      '</div><footer>'+button('book','Дневник')+'</footer>');
  }
  function bio(id,live=false){
    const person=people[id];
    const last=chosen(s).filter(o=>o.ally===id).slice(-1)[0];
    const speak=live&&id!=='bell'&&CLIPS[id]&&!s.friendship[id];
    const desc=(speak&&settings.subs?CLIPS[id].text+' ':'')+(live?remember(id,s,legacy):person.bio);
    panel(live?'talk':'book','<small>'+person.role+'  ·  '+rank(s.friendship[id])+'</small><h2>'+person.name+
      '</h2><p>'+desc+'</p>'+(!live&&last?'<p>'+last.effect+'</p>':'')+
      '<footer>'+(live?button('close','До встречи',true):button('friends','Все друзья')+
        button('go-'+person.home,names[person.home],true))+'</footer>',live?id:null);
    if(speak)sound.play(id);
  }
  function pause(){
    sound.pause();save();
    panel('pause','<small>Путь на запад</small><h2>Привал</h2><p>Круг слева управляет Ветром. Проведи пальцем справа, чтобы оглядеться. Кнопка со стрелкой ведёт к цели.</p>'+
      '<footer>'+button('close','Продолжить',true)+button('mute',muted?'Включить звук':'Без звука')+button('leave','В меню')+'</footer>');
  }
  function blur(){
    save();sound.pause();
    if(!paused)pause();
  }
  function act(){
    if(paused)return;
    if(road.length){road=[];destination=null;}
    else if(ready())meeting();
    else if(!target())atlas();
    else if(atGoal()){
      if(t.kind==='jump')jump();
      else if(t.kind==='trust')say('Просто постой рядом.');
      else say('Остановись. Пусть друзья подойдут к тебе.');
    }else startGuide();
    ui();
  }
  const handlers={
    pause,act,map:atlas,book,close,leave,friends,roam:close,
    friend:()=>{if(near)bio(near,true);},
    mute:()=>{muted=!muted;pause();},
    pick0:()=>finish(0),pick1:()=>finish(1),
    next:()=>games.includes(t.kind)?play():finish(),
    memory:()=>panel('book','<h2>Наши решения</h2><p>Открыто финалов '+s.album.length+' из 3</p>'+
      (chosen(s).map(o=>'<p><b>'+o.label+'</b><br>'+o.effect+'</p>').join('')||'<p>Первое решение ещё впереди.</p>')+
      s.album.map(k=>'<p>'+endings[k].title+'</p>').join('')+'<footer>'+button('book','Дневник')+'</footer>'),
    extra:()=>{optional=direct(s,present(p));close();setTask();},
    cancel:()=>{optional=null;close();setTask();},
    confirm:()=>panel('pause','<h2>Начать сначала?</h2><p>Ветер снова встретит Алекса на площади. Открытые финалы и прежние приключения сохранятся.</p><footer>'+
      button('close','Остаться',true)+button('new','В новую историю')+'</footer>'),
    new:()=>start(true),
    back:()=>{
      const [x,z]=locations[present(p)||Object.keys(s.visited).sort((a,b)=>distance(p,locations[a])-distance(p,locations[b]))[0]];
      close();shutter();p.heading=0;resetTo(x,z-2);setTask();save();
    }
  };
  root.addEventListener('click',e=>{
    const el=e.target.closest('[data-lw]');if(!el)return;
    const id=el.dataset.lw;
    if(id.startsWith('go-')){close();startGuide(id.slice(3));ui();}
    else if(id.startsWith('short-')){
      const [x,z]=locations[id.slice(6)];
      close();shutter();p.heading=0;resetTo(x,z-2);setTask();save();
    }else if(id.startsWith('bio-'))bio(id.slice(4));
    else handlers[id]?.();
  });
  return {heightAt:places.heightAt,step,start,stop,save,act,frame,update,steer,blur,obstacles,
    snapshot:()=>({s,t,mode,road,ready:ready(),focus,group,near})};
}
