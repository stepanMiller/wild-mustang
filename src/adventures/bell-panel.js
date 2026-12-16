import { ERRAND_PATHS } from './bell-errands.js';
// All reply labels come from the local story. Only a fresh, nearby choice
// can trigger an action, even if a button survived a pause between frames.
const drawings = {
  shop: 'M2 7l10-5 10 5v11l-10 4-10-4Zm0 0 10 5 10-5M12 12v10M7 5l10 4v4',
  track: 'M4 3v10a8 8 0 0 0 16 0V3h-5v10a3 3 0 0 1-6 0V3ZM4 7h5m6 0h5',
  ray: 'M4 19h16v3H4ZM6 19V8h12v11M5 8l4-4h6l4 4ZM10 4V2h4v2M12 12v4',

  yes: 'M3 20c1-2 4-7 4-10 0-6 10-6 10 0 0 3 3 8 4 10ZM12 5V2M2 6l2-3m16 0 2 3M10 22h4',
  later: 'M3 10h11a6 6 0 0 1 0 12H9M9 4l-6 6 6 6',
  ford: 'M2 10c4-6 6 6 10 0s6 6 10 0M2 16c4-6 6 6 10 0s6 6 10 0M5 4h3m7 18h3',
  bank: 'M2 20h20M5 19l3-8h8l3 8M12 9V6l4-4 1 2-5 5 7 4 1-2-8-2-5 6-2-2 7-4-7-4 2-2 5 6'
};
export function createBellPanel(doc){
  const hud=doc.querySelector('#hud'), replies=doc.querySelector('#bellChoices');
  let key='', blend=0, atReeds=false;
  function clear(){
    key='';blend=0;replies.hidden=true;replies.replaceChildren();
    hud.classList.remove('has-replies');
  }
  function update(episode,player,blocked){
    const choices=blocked()?[]:episode.choices(player);
    const next=choices.map(c=>c.id).join(' ');
    if(key===next)return;
    key=next;
    hud.classList.toggle('has-replies',!!key);
    replies.hidden=!key;
    replies.replaceChildren(...choices.map(({id,label})=>{
      const b=doc.createElement('button');
      if(['shop','track','ray'].includes(id))b.classList.add('errand');
      b.type='button';b.className='btn pe';b.dataset.choice=id;
      const icon=doc.createElementNS('http://www.w3.org/2000/svg','svg');
      const path=doc.createElementNS(icon.namespaceURI,'path');
      icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
      path.setAttribute('d',drawings[id]);icon.append(path);
      b.append(icon,doc.createTextNode(label));
      b.onclick=()=>{
        if(blocked())return;
        const current=episode.choices(player).find(c=>c.id===id);
        if(current){current.fn();update(episode,player,blocked);}
      };
      return b;
    }));
  }
  function shot(episode,p,L,hAt,dt){
    if(episode.stage==='choose')atReeds=true;
    if(episode.stage==='greet')atReeds=false;
    const [x,z]=atReeds?L.reeds:L.ray;
    const d=Math.hypot(p.x-x,p.z-z);
    const still=episode.stage===(atReeds?'choose':'greet') && d<(atReeds?7:7.8) && p.speed<.8;
    blend+=(Number(still)-blend)*Math.min(1,dt*(still?5:7));
    if(blend<.005)return null;
    const angle=Math.atan2(p.x-x,p.z-z);
    if(atReeds)return {x:x+.39*(p.x-x),z:z+.39*(p.z-z),
      y:hAt(x,z)*.61+p.y*.39+1.5,weight:blend,yaw:angle+1.24,dist:Math.max(8.5,d+4.8)};
    return {x:x+.21*(p.x-x),z:z+.21*(p.z-z),y:hAt(x,z)+1.92,
      weight:blend,yaw:angle+.83,dist:6.25};
  }
  function chapter(s){
    if(!s)return 'Помоги Рэю найти малышку у ручья.';
    if(s.errands?.active)return 'Продолжить поручение у фонаря.';
    if(s.stage!=='complete')return s.stage==='later'?'Рэй ждёт тебя у фонаря.':'Продолжить с последней встречи.';
    if(s.completedRoutes.length===2)return 'Ты знаешь обе дороги. Загляни к Рэю!';
    return s.route==='ford'?'Брод знаком. Теперь попробуй берег.':'Мельница знакома. Теперь попробуй брод.';
  }
  function finish(s){
    const panel=doc.querySelector('#bellFinish');
    doc.querySelector('#btnBellRoam').textContent=s.errands.done.length<3?'К новым поручениям':'Гулять с табуном';
    panel.querySelector('h2').textContent=s.completedRoutes.length===2?'Обе дороги знакомы!':'Все дома!';
    panel.querySelector('.sub').textContent=(s.route==='ford'
      ?'У брода ты подождал малышку. В тумане она дождалась тебя.'
      :'Ты провёл малышку мимо мельницы. Обратно она вела весь табун.')+' У Рэя горит ваш фонарь.';
  }
  function map(g,size,project,L,s){
    g.save();
    g.fillStyle='#17224170';g.fillRect(0,0,size,size);
    const draw=(points,color)=>{
      g.strokeStyle=color;g.lineWidth=4;g.setLineDash([6,6]);g.beginPath();
      points.forEach((p,i)=>{const [x,y]=project(...p);if(i)g.lineTo(x,y);else g.moveTo(x,y);});g.stroke();
    };
    draw([L.home,L.reeds],'#fff2c1');
    draw([L.reeds,...L.water],s.route==='bank'?'#bfe8ff66':'#bfe8ff');
    draw([L.reeds,...L.bank],s.route==='ford'?'#ffcd7766':'#ffcd77');
    if(s.errands.active){
      const current=ERRAND_PATHS[s.errands.active].slice(s.errands.step);
      draw([[s.player.x,s.player.z],...current],'#fff7a8');
      const [x,y]=project(...current[0]);
      g.fillStyle='#fff7a8';g.beginPath();g.arc(x,y,8,0,Math.PI*2);g.fill();
    }
    g.setLineDash([]);g.font='bold 15px sans-serif';g.textAlign='center';
    for(const [p,label] of [[L.home,'Рэй'],[L.water[2],'Брод'],[L.bank[3],'Берег']]){
      const [x,py]=project(...p);
      const y=py-(p===L.home?30:0);
      g.fillStyle='#132441';g.fillRect(x-29,y-12,58,24);g.fillStyle='#ffda8b';g.fillText(label,x,y+5);
    }
    g.restore();
  }
  return {update,shot,finish,chapter,map,clear};
}
