import { pinNote } from './ray-notes.js';
import { moment, SCENES, validLine } from '../../server/ray/lib/story.js';

export const RAY_SERVER='https://wildworld-ray.vercel.app/api/ray';
export function sceneRequest(state, topic) {
  const scene=moment(state);
  if (!Object.hasOwn(SCENES,scene) || (topic!=='tip' && topic!=='story')) throw Error('unknown selection');
  return {scene,topic};
}

// The regular game and the local file never open an API session. A separate
// invite lives in memory in this tab only. It is neither an API key nor a save.
export function startRayVisit({getState, canOpen, start, freeze, resume}) {
  const match=/^#ray=([a-zA-Z0-9_-]{24})$/.exec(location.hash);
  if(!match || location.origin!=='https://stepanmiller.github.io' || !['/wild-mustang/','/wild-mustang/index.html'].includes(location.pathname))return;
  history.replaceState(null,'',location.pathname+location.search);
  let invite=match[1],enabled=false,pending=null,opened=false,review=null;
  const $=id=>document.getElementById(id);
  const open=document.createElement('button');
  open.className='btn pe';open.id='rayTalk';open.type='button';
  open.textContent='Спросить Рэя · ИИ';open.hidden=true;
  $('hud').append(open);
  const panel=document.createElement('div');
  panel.id='rayPanel';
  panel.className='screen on';
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-modal','true');
  panel.setAttribute('aria-labelledby','rayName');
  panel.innerHTML=`
    <div class="panel">
      <div class="rayLine"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 1.5l4.5 9.4L31 12.4l-7.7 7.3L25.2 30 16 25l-9.2 5 1.9-10.3L1 12.4l10.5-1.5Z"/></svg>
        <span>ДЛЯ ВЗРОСЛЫХ · WILDWORLD</span></div>
      <h2 id="rayName">Шериф Рэй</h2>
      <div id="rayIntro">
        <p>Вверху появится кнопка «Спросить Рэя · ИИ». Выберите вопрос и прочитайте ответ. Перед тем как вернуть игру ребёнку, нажмите «Отключить ИИ».</p>
        <p class="rayNote">Ответы создаёт ИИ. В игру можно сохранить текст, который вы проверили. Он останется в журнале на этом устройстве. На сервер передаются только коды сцены и вопроса. Каждый вопрос расходует тестовый лимит.</p>
        <button type="button" class="btn wide primary" id="rayEnable">Включить и начать</button>
        <button type="button" class="btn wide" id="raySkip">Играть без ИИ</button>
      </div>
      <div id="rayVisit" hidden>
        <div id="raySpeech" role="status" aria-live="polite">
          <span id="raySource"></span>
          <p id="rayAnswer"></p>
        </div>
        <button type="button" class="btn" id="rayPin" hidden>Сохранить в журнале для игры</button>
        <div id="rayOptions">
          <button type="button" class="btn" id="rayTip"></button>
          <button type="button" class="btn" id="rayStory">Что ты заметил?</button>
        </div>
        <div class="rayFooter">
          <button type="button" class="btn" id="rayOff">Отключить ИИ</button>
          <button type="button" class="btn primary" id="rayBack">В путь</button>
        </div>
      </div>
    </div>`;
  $('ui').append(panel);
  const layer=on=>{
    panel.classList.toggle('on',on);
    for(const el of [$('hud'),$('start')])el.inert=on;
  };
  layer(true);$('rayEnable').focus({preventScroll:true});
  const stop=()=>{
    pending?.abort();pending=null;enabled=false;invite='';review=null;
    open.hidden=true;$('hud').classList.remove('ray-enabled');
  };
  const close=()=>{
    pending?.abort();pending=null;
    if(!opened)return;
    opened=false;layer(false);
    resume();
    if(enabled)open.focus({preventScroll:true});
  };
  function enter(useAI) {
    if(!invite || enabled)return;
    layer(false);
    $('rayIntro').hidden=true;$('rayVisit').hidden=false;
    if(useAI){
      enabled=true;open.hidden=false;$('hud').classList.add('ray-enabled');
    }else stop();
    start();
  }
  $('rayEnable').onclick=()=>enter(true);
  $('raySkip').onclick=()=>enter(false);
  $('rayBack').onclick=close;
  $('rayOff').onclick=()=>{stop();close()};
  const buttons=disabled=>{$('rayTip').disabled=$('rayStory').disabled=disabled;};
  $('rayPin').onclick=()=>{
    if(!enabled || !opened || !review || pending)return;
    const ok=pinNote(review.scene,review.line);
    $('rayPin').hidden=true;
    $('raySource').textContent=ok?'В ЖУРНАЛЕ · НА ЭТОМ УСТРОЙСТВЕ':'НЕ УДАЛОСЬ СОХРАНИТЬ';
    review=null;
  };
  const render=(source,line)=>{
    review=null;
    $('rayPin').hidden=true;
    $('raySource').textContent=source;
    $('rayAnswer').textContent=line;
  };
  open.onclick=()=>{
    if(!enabled||opened||!canOpen())return;
    freeze();opened=true;
    const key=moment(getState());
    render('РАЗГОВОР У БРОДА','О чём спросим Рэя?');
    $('rayTip').textContent=SCENES[key][1];
    buttons(false);layer(true);$('rayTip').focus({preventScroll:true});
  };
  async function ask(topic){
    if(!enabled || !invite || !opened || pending)return;
    const request=sceneRequest(getState(),topic);
    const control=new AbortController();
    pending=control;
    const timer=setTimeout(()=>control.abort(),24500);
    buttons(true);render('РЭЙ ДУМАЕТ','Секунду, Ветер…');
    try{
      const result=await fetch(RAY_SERVER,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
        cache:'no-store',redirect:'error',signal:control.signal,
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+invite},
        body:JSON.stringify(request)});
      const data=await result.json();
      if(pending!==control)return;
      if(result.ok && data?.source==='openai' && validLine(data.line)){
        render('ОТВЕТ ИИ · OPENAI',data.line);
        review={scene:request.scene,line:data.line};
        $('rayPin').hidden=false;
        return;
      }
      if(result.status===429 && data?.code==='wait')return render('ПАУЗА','Выберите вопрос ещё раз через несколько секунд.');
      if(result.status===429 && data?.code==='limit')return render('ТЕСТ ЗАВЕРШЁН · ПОДСКАЗКА ИГРЫ',SCENES[request.scene][2]);
      if(result.status===403)return render('ПРИГЛАШЕНИЕ НЕДЕЙСТВИТЕЛЬНО','Можно продолжить без подключения.');
      throw Error('offline');
    }catch{
      if(pending===control)render('БЕЗ СЕТИ · ПОДСКАЗКА ИГРЫ',SCENES[request.scene][2]);
    }finally{
      clearTimeout(timer);
      if(pending===control){pending=null;buttons(false);}
    }
  }
  $('rayTip').onclick=()=>ask('tip');
  $('rayStory').onclick=()=>ask('story');
  panel.addEventListener('keydown',e=>{
    if(e.key==='Escape') {if(opened)close();else enter(false);}
    e.stopPropagation();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pending?.abort();});
  return stop;
}
