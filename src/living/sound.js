// The packaged tracks contain synthetic speech only, never player input.
// Text, takes and attribution are documented in docs/LIVING_AUDIO.md.
const lines = [
  ['ray', 'ray', 4.36, 'С возвращением, Ветер. Мне нужен твой чуткий слух.'],
  ['mira', 'mira', 3.44, 'Видишь следы? Вот тут табун повернул к реке.'],
  ['lev', 'lev', 2.26, 'Погляди, что у меня есть для тебя!'],
  ['alex', 'alex', 1.67, 'Ну-ка, кто из нас быстрее?'],
  ['captain', 'captain', 2.78, 'Здесь каждая лошадь сама выбирает путь.'],
  ['dan', 'dan', 2.42, 'Я с высоты увижу даже зайца в траве!'],
  ['joe', 'joe', 2.93, 'Держись поближе. Я покажу короткую тропу.'],
  ['rose', 'rose', 4.47, 'Ветер! А если бы ты мог написать письмо, кому бы ты его послал?'],
  ['ben', 'ben', 2.98, 'Слышишь, как поёт мой молот по железу?'],
  ['nell', 'nell', 3.29, 'Я читаю телеграммы на слух. Прямо по стуку!'],
  ['tom', 'tom', 3.98, 'Мой паровоз сначала вздыхает. А потом уже свистит!'],
  ['june', 'june', 3.92, 'Постой минутку. Дай послушать твоё сердце.'],
  ['sam', 'sam', 2.61, 'Ты отбивай ритм копытом, а я подыграю!'],
  ['may', 'may', 3.82, 'Хочешь, покажу, где растут самые сладкие яблоки?'],
  ['eli', 'eli', 3.18, 'На моей карте белое пятно. Интересно, что там?'],
  ['intro', 'alex', 3.67, 'Ветер, слышишь? Так стучит поезд. Он идёт на запад!'],
  ['rails', 'mira', 2.68, 'У реки тропу табуна пересекут рельсы!'],
  ['crossing', 'ben', 4.38, 'Построим переправу! Здесь хватит места для всех.'],
  ['supplies', 'tom', 4.12, 'В первом вагоне доски! А во втором… колокол!'],
  ['bell', 'nell', 2.47, 'Слышишь звон? Путь свободен!'],
  ['bond', 'mira', 3.62, 'Смотри, она идёт за тобой. Теперь вы друзья.'],
  ['home', 'ray', 3.61, 'Оглянись, Ветер. Сколько друзей ты собрал!'],
  ['end-free', 'alex', 3.04, 'Беги, Ветер! Теперь я знаю, где тебя ждать.'],
  ['end-town', 'ray', 4.27, 'У этого городка есть сердце. Слышишь, как оно бьётся?'],
  ['end-train', 'tom', 4.37, 'Паровоз свистит, табун бежит! Вот и наша песня!'],
];
export const CLIPS = Object.freeze(Object.fromEntries(lines.map(([id, who, duration, text]) => [
  id, Object.freeze({path:'assets/living/' + id + '.mp3', who, duration, text})
])));

// Each row is a phrase, one chord per bar. The D-A-B figure is answered
// by the town's whistle. Off-beats come from the plucked and brushed parts.
const SCORE = {
  town:    [88,  'DGDA GDAD', [62,66,69,71,69,66,64,62]],
  ride:    [104, 'DAGD BGAD', [69,71,74,76,74,71,69,62]],
  mystery: [69,  'BGDE BGAB', [71,69,66,64,62,61,59,54]],
  race:    [133, 'DADA GDAD', [62,66,69,74,76,74,69,66]],
  storm:   [114, 'BEBG EBGF', [59,54,59,62,64,62,61,59]],
  finale:  [79,  'DGBG DADD', [62,69,71,74,78,76,74,74]]
};
const CHORDS = {
  D:[38,57,62,66], G:[43,55,59,62], A:[45,57,61,64],
  B:[35,54,59,62], E:[40,55,59,64], F:[42,54,57,61]
};
const hz = key => 440 * 2**((key-69)/12);
const bounded = (v,d) => Number.isFinite(v) ? Math.max(0,Math.min(1,v)) : d;

// Local synth voices. The pick attack, wood resonance and air/bristle
// samples are generated once, never in the frame loop.
function instruments(ctx) {
  const rate = 24000;
  let seed = 73241;
  const noise = () => ((seed = Math.imul(1664525,seed) + 1013904223 | 0) / 2147483648);
  const make = (length,write) => {
    const buffer = ctx.createBuffer(1,Math.floor(rate*length),rate);
    const data = buffer.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=write(i/rate);
    return buffer;
  };
  let prior=0;
  const strings = make(2.6,t=>{
    const a = Math.PI*2*hz(57)*t;
    const steel = Math.sin(a) + .32*Math.sin(a*1.996)
      + (.24*Math.sin(a*3.004) + .16*Math.sin(a*5.003) + .08*Math.sin(a*7.017))*Math.exp(-5*t);
    const sound = .55 * (steel*Math.exp(-2.85*t) + .16*noise()*Math.exp(-85*t));
    prior+=.6*(sound-prior);
    return Math.min(1,t*380)*prior;
  });
  const air = make(3,() => noise());
  const partials = [0,1,.21,.22,.08,.03,.015,.003];
  const reed = ctx.createPeriodicWave(new Float32Array(partials.length),new Float32Array(partials));
  return {strings,air,reed};
}

export function createLivingSound({
  settings={}, asset=path=>path, makeField,
  AudioContextClass=globalThis.AudioContext||globalThis.webkitAudioContext,
  fetchAudio=(url,opts)=>globalThis.fetch(url,opts)
}={}) {
  let field, fieldGain;
  let ctx=null, bank, bed, fx, talk, echo, clock=null;
  let awake=false, mood='town', next=0, counter=0, voice=null, ticket=0, pending;
  let prevMusic, prevSfx, prevVoice, prevDuck;
  const cached=new Map();
  const live=new Set();

  function gain(dest,initial=1) {
    const g=ctx.createGain(); g.gain.value=initial; g.connect(dest);
    return g;
  }
  function fade(param,to,time) {
    param.cancelScheduledValues(ctx.currentTime);
    param.setTargetAtTime(to,ctx.currentTime,time);
  }
  function muteVoice() {
    ++ticket;
    pending?.abort(); pending=null;
    if(voice){voice.onended=null;try{voice.stop()}catch{}voice.disconnect();voice=null;}
  }
  function mix(force=false) {
    if(!awake || !ctx)return;
    const {voice:enabled=true,music,sfx}=settings;
    if(!enabled && (voice||pending))muteVoice();
    const duck=Boolean(voice);
    if(force || music!==prevMusic || sfx!==prevSfx || enabled!==prevVoice || duck!==prevDuck) {
      const time=duck ? .052 : .23;
      fade(bed.gain,bounded(music,.55)*(duck ? .135 : .75),time);
      fade(fx.gain,bounded(sfx,.75)*(duck ? .43 : 1),time);
      fade(talk.gain,enabled ? .95 : 0,.02);
      prevMusic=music;prevSfx=sfx;prevVoice=enabled;prevDuck=duck;
    }
  }
  function schedule(source,dest,at,volume,length,attack=.008,release=.11) {
    const env=gain(dest,0);
    source.connect(env);
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(volume,at+attack);
    env.gain.setTargetAtTime(0,at+Math.max(attack,length-release),release/5);
    source.onended=()=>{live.delete(source);source.disconnect();env.disconnect();};
    live.add(source);
    source.start(at);source.stop(at+length+.012);
    return env;
  }
  function pick(key,at,volume,len) {
    const node=ctx.createBufferSource();
    node.buffer=bank.strings;
    node.playbackRate.value=hz(key)/hz(57);
    schedule(node,bed,at,volume,len,.005,.18);
  }
  function whistle(key,at,length,volume,dest=bed) {
    const node=ctx.createOscillator();node.setPeriodicWave(bank.reed);
    node.frequency.setValueAtTime(hz(key-.54),at);
    node.frequency.exponentialRampToValueAtTime(hz(key),at+.08);
    node.frequency.linearRampToValueAtTime(hz(key+.034),at+length);
    const e=schedule(node,dest,at,volume,length,.065,Math.min(.32,length/2));
    if(dest===bed)e.connect(echo);
  }
  function brush(at,duration,freq,level,dest=bed) {
    const hiss=ctx.createBufferSource();hiss.buffer=bank.air;
    const filter=ctx.createBiquadFilter();
    filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=.78;
    filter.connect(dest);
    schedule(hiss,filter,at,level,duration,duration*.16,duration*.68);
  }
  function note(key,at,power=.14) {
    for(const [ratio,weight] of [[1,1],[2.01,.29],[3.05,.085]]){
      const sin=ctx.createOscillator();
      sin.frequency.value=hz(key)*ratio;
      schedule(sin,fx,at,power*weight,1.05/ratio,.006,1/ratio);
    }
  }
  function step() {
    const [bpm,pattern,melody]=SCORE[mood];
    const bar=Math.floor(counter/8), i=counter%8, fast=mood==='race'||mood==='storm';
    const pulse=30/bpm, at=next+(i%2 ? .029 : 0);
    const c=CHORDS[pattern.replace(' ','')[bar%8]];
    if(settings.music!==0){
      if(i===0 || i===4)pick(c[0]+(i===4?7:0),at,.22,pulse*3.5);
      if(fast || ![0,4,7].includes(i)){
        if(mood!=='mystery'||i%2)pick(c[1+(bar+i)%3],at,(i===2||i===6) ? .143 : .092,pulse*2.7);
      }
      if((i===2||i===6) && mood!=='mystery')brush(at,.107,4600,fast ? .055 : .03);
      if(mood==='storm' && i===0)brush(at,1.95,345,.14);
      // Leave every hoof accent to the moving animal. A short bass-string
      // response drives the chase without a second, unrelated gallop.
      if(mood==='race' && (i===0||i===4))pick(c[2]-12,at+pulse*.66,.064,pulse*.85);
      // The last two bars answer with a staggered, open-string chord.
      if((mood==='town'||mood==='finale') && bar%4>=2 && i===4){
        c.slice(1).forEach((key,j)=>pick(key+12,at+.026*j,.066,pulse*2.3));
      }
      if((bar%4===0||bar%4===1) && !(i%2)){
        const k=(bar%2)*4+(i>>1);
        const key=melody[k] + (bar%8>=4 && k<4 ? 12 : 0);
        whistle(key,at,pulse*(k===7?2.9:1.77),mood==='finale' ? .069 : .046);
      }
      if(bar%4===3 && i===6)pick(c[3]+12,at,.115,.7);
    }
    next+=pulse;counter++;
  }
  function plan() {
    if(!awake||!ctx||ctx.state!=='running')return;
    if(next<ctx.currentTime)next=ctx.currentTime+.025;
    while(next<ctx.currentTime+.32)step();
  }
  function start() {
    if(!AudioContextClass)return;
    if(awake){
      // Safari can interrupt the context independently of the game pause.
      if(ctx.state!=='running')ctx.resume().then(plan).catch(()=>{});
      return;
    }
    try {
      if(!ctx){
        ctx=new AudioContextClass();
        bed=gain(ctx.destination,0);fx=gain(ctx.destination,0);talk=gain(ctx.destination,0);
        const trail=ctx.createDelay(.5);trail.delayTime.value=.236;
        echo=gain(trail,.14);trail.connect(bed);
        bank=instruments(ctx);
        if(makeField){
          fieldGain=gain(fx,1.42);
          field=makeField(ctx,fieldGain,asset);
        }
      }
      awake=true;
      field?.start();
      mix(true);
      ctx.resume().then(plan).catch(()=>{});
      next=ctx.currentTime+.025;
      clock=setInterval(plan,95);
    }catch{stop();}
  }
  function pause() {
    field?.pause();
    awake=false;clearInterval(clock);clock=null;
    muteVoice();
    for(const s of live){try{s.stop()}catch{}s.disconnect();}
    live.clear();
    if(ctx)ctx.suspend().catch(()=>{});
  }
  function stop() {
    pause();field?.dispose();fieldGain?.disconnect();field=fieldGain=null;cached.clear();counter=0;mood='town';
    if(ctx)ctx.close().catch(()=>{});
    bank=ctx=bed=fx=talk=echo=null;
  }
  function update(theme) {
    if(theme!==mood && Object.hasOwn(SCORE,theme)){
      mood=theme;counter=0;
      if(ctx)next=ctx.currentTime+.045;
    }
    mix();
  }
  function tone(i) {
    if(!awake || !ctx || settings.sfx===0 || !Number.isInteger(i)||i<0||i>4)return false;
    note([62,64,66,69,74][i],ctx.currentTime+.004);
    return true;
  }
  async function play(id) {
    if(!awake||!ctx)return false;
    const at=ctx.currentTime+.005;
    if(id==='success'||id==='wind'||id==='train'){
      if(settings.sfx===0)return false;
      if(id==='success')[62,69,74].forEach((key,i)=>note(key,at+.105*i,.098));
      if(id==='wind'){brush(at,2.82,365,.25,fx);brush(at+.49,1.91,1360,.091,fx);}
      if(id==='train'){
        [58,63,67].forEach(key=>whistle(key,at,.91,.081,fx));
        brush(at,1.72,1710,.073,fx);
        for(let i=0;i<5;i++)brush(at+.17*i,.12,271,.25,fx);
      }
      return true;
    }
    if(!Object.hasOwn(CLIPS,id)||settings.voice===false)return false;
    muteVoice();
    mix();
    const serial=ticket, engine=ctx, controller=new AbortController();
    pending=controller;
    const usable=()=>serial===ticket && awake && engine===ctx && settings.voice!==false;
    try {
      let buf=cached.get(id);
      if(!buf){
        const r=await fetchAudio(asset(CLIPS[id].path),{signal:controller.signal});
        if(!r.ok||!usable())return false;
        const bytes=await r.arrayBuffer();
        if(!usable())return false;
        buf=await engine.decodeAudioData(bytes);
        if(!usable())return false;
        if(cached.size>=3)cached.delete(cached.keys().next().value);
        cached.set(id,buf);
      }
      const source=engine.createBufferSource();
      source.buffer=buf;source.connect(talk);
      source.onended=()=>{
        source.disconnect();
        if(voice===source){voice=null;mix();}
      };
      voice=source;mix();source.start();
      return true;
    }catch{
      if(serial===ticket)muteVoice();
      return false;
    }finally{
      if(pending===controller)pending=null;
      mix();
    }
  }
  function fieldFrame(dt,player,yaw,river,storm) {
    if(settings.sfx!==0)field?.frame(dt,player,yaw,river,storm);
  }
  function footstep(surface,speed,contact) {
    if(settings.sfx!==0)field?.step(surface,speed,contact);
  }
  return {start,resume:start,pause,stop,update,play,tone,fieldFrame,footstep};
}
