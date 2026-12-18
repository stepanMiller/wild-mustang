import { AUDIO_ASSETS } from '../audio.js';
import { connectSample, createBreath, hoofStroke } from '../audio-foley.js';

const clamp = value => Math.max(0, Math.min(1, value));

// A looping rain curtain with independent left and right droplets. Individual
// impacts wrap around the buffer boundary so a tail survives the loop point.
function rainBed(ctx) {
  const rate=16000, length=rate*3;
  const buffer=ctx.createBuffer(2,length,rate);
  let seed=97127;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let channel=0;channel<2;channel++){
    const data=buffer.getChannelData(channel);
    let prior=0;
    for(let i=0;i<length;i++){
      prior+=.38*(random()-.5-prior);
      data[i]=prior*.32;
    }
    for(let drop=0;drop<240;drop++){
      const start=Math.floor(random()*length),note=520+random()*1750;
      const power=.023+random()**3*.12;
      for(let i=0;i<520;i++){
        const t=i/rate;
        const impact=.62*Math.sin(2*Math.PI*t*(note+2100*t))+.38*(random()-.5);
        data[(start+i)%length]+=power*impact*Math.min(1,t*1500)*Math.exp(-t*170);
      }
    }
  }
  return buffer;
}

// The two long recordings stream. Only the short hoof, animal and timber
// sounds are decoded here. They share the voice-ducked effects bus.
export function createFieldSound(ctx, output, asset) {
  const cache = new Map(), live = new Map();
  const breath = createBreath(ctx,output);
  let awake = false, generation = 0, stroke = 0, gustTime = 0;
  let nextBird = 5, nextCreak = 3.3, nextCall = 11, nextMix = 0, splash;
  let rain, rainGain, rainSound;

  function stream(id) {
    try {
      const element = new Audio();
      element.loop=true; element.preload='none'; element.playsInline=true;
      element.src=asset(AUDIO_ASSETS.streams[id]);
      const source=ctx.createMediaElementSource(element), gain=ctx.createGain();
      const pan=ctx.createStereoPanner?.();
      gain.gain.value=0; source.connect(gain);
      if(pan){gain.connect(pan);pan.connect(output);}else gain.connect(output);
      return {element,source,gain,pan};
    } catch { return null; }
  }
  const wind=stream('wind'), creek=stream('creek');
  const beds=[wind,creek].filter(Boolean);

  function start() {
    if(awake)return;
    awake=true;
    for(const id of ['horse-surface-ground','horse-surface-grass','horse-surface-muffled','horse-surface-hall']){
      void load(id);
    }
    for(const bed of beds) {
      try { Promise.resolve(bed.element.play()).catch(()=>{}); } catch {}
    }
  }
  function endSource(source,nodes) {
    live.delete(source); source.onended=null;
    try { source.stop(); } catch {}
    source.disconnect();nodes.disconnect();
  }
  function pause() {
    awake=false; ++generation; breath.reset();
    if(rain){
      rain.stop();rain.disconnect();rainGain.disconnect();rain=rainGain=null;
    }
    for(const bed of beds){bed.element.pause();bed.gain.gain.value=0;}
    for(const [source,nodes] of live)endSource(source,nodes);
    nextMix=0;
  }
  function dispose() {
    pause();
    for(const bed of beds){
      bed.element.removeAttribute('src');bed.element.load();
      bed.source.disconnect();bed.gain.disconnect();bed.pan?.disconnect();
    }
    cache.clear();
  }
  function load(id) {
    if(!cache.has(id)){
      const path=AUDIO_ASSETS.effects[id] || AUDIO_ASSETS.streams[id];
      cache.set(id,fetch(asset(path)).then(response=>{
        if(!response.ok)throw Error('Audio unavailable');
        return response.arrayBuffer();
      }).then(data=>ctx.decodeAudioData(data)).catch(()=>null));
    }
    return cache.get(id);
  }
  function emit(buffer,options) {
    if(!awake||!buffer||ctx.state!=='running')return;
    if(live.size>=10)endSource(...live.entries().next().value);
    const source=ctx.createBufferSource();
    const nodes=connectSample(ctx,source,output,buffer,options);
    live.set(source,nodes);
    source.onended=()=>{live.delete(source);source.disconnect();nodes.disconnect();};
    nodes.start();
  }
  async function play(id,options,maxDelay=Infinity) {
    const serial=generation, requestTime=ctx.currentTime;
    const buffer=await load(id);
    if(generation===serial && ctx.currentTime-requestTime<maxDelay)emit(buffer,options);
  }
  function waterImpact() {
    if(splash)return splash;
    splash=ctx.createBuffer(1,6480,24000);
    const data=splash.getChannelData(0);
    let seed=772091, smooth=0;
    for(let i=0;i<data.length;i++) {
      const t=i/24000;
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const raw=seed/2147483648-1;
      smooth+=.18*(raw-smooth);
      const spray=(.64*smooth+.22*raw)*(1-Math.exp(-190*t))*Math.exp(-20*t);
      const drops=Math.sin(2*Math.PI*(450*t+5500*t*t))*.07*Math.exp(-21*Math.max(t-.042,0))*Math.min(1,Math.max(0,(t-.035)*120));
      data[i]=spray+drops;
    }
    return splash;
  }
  function step(surface,speed,contact) {
    if(!awake)return;
    const spec=hoofStroke(surface==='water'?'sand':surface,speed,contact,++stroke);
    void play(spec.id,spec,.085);
    if(surface==='water')emit(waterImpact(),{gain:.38,rate:spec.rate,pan:spec.pan});
  }
  function frame(dt,p,yaw,riverCenter,storm) {
    if(!awake||!(dt>0))return;
    gustTime+=dt; nextMix-=dt;
    breath.tick(dt,p.speed);
    if(nextMix>0)return;
    nextMix=.16;
    const bank=riverCenter-p.x;
    const town=clamp(1-Math.hypot(p.x-22,p.z+22)/27);
    const channel=clamp(1-Math.abs(bank)/27);
    const gust=.47+.27*Math.sin(gustTime*.17)+.16*Math.sin(gustTime*.37+.8);
    if(storm && !rain){
      rainSound??=rainBed(ctx);
      rain=ctx.createBufferSource();rain.loop=true;rain.buffer=rainSound;
      rainGain=ctx.createGain();rainGain.gain.value=0;
      rain.connect(rainGain);rainGain.connect(output);rain.start();
    }
    if(rain){
      // Covered doorways soften the rain as the horse enters town.
      rainGain.gain.setTargetAtTime(storm ? .76-.38*town : 0,ctx.currentTime,.4);
      if(!storm && rainGain.gain.value<.002){
        rain.stop();rain.disconnect();rainGain.disconnect();rain=rainGain=null;
      }
    }
    if(wind)wind.gain.gain.setTargetAtTime((.25+gust*.32+(storm?.32:0))*(1-.48*town),ctx.currentTime,.53);
    if(creek){
      creek.gain.gain.setTargetAtTime(channel*channel*.84,ctx.currentTime,.37);
      creek.pan?.pan.setTargetAtTime(.57*Math.cos(yaw)*Math.tanh(bank/4),ctx.currentTime,.36);
    }
    if(gustTime>=nextBird){
      nextBird=gustTime+6.5+5*(1+Math.sin(gustTime*.87));
      if(!storm)void play('bird',{gain:.22+.13*(1-town),pan:.68*Math.sin(gustTime*.92),rate:1+.04*Math.sin(gustTime)});
    }
    if(gustTime>=nextCall){
      nextCall=gustTime+25+7*(1+Math.sin(gustTime*.63));
      const dx=23-p.x,dz=19-p.z,d=Math.hypot(dx,dz);
      if(d<48)void play('horse-call',{
        gain:.63*(1-d/48)**1.6,rate:.92,
        pan:.73*(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(1,d)
      });
    }
    // A timber creak comes from the saloon frontage during longer gusts.
    if(gustTime>=nextCreak){
      nextCreak=gustTime+6.2+3.5*(1+Math.sin(gustTime));
      const dx=10-p.x,dz=-31-p.z,d=Math.hypot(dx,dz);
      const proximity=clamp(1-d/29);
      if(proximity>.03)void play('branch-creak',{
        gain:.42*proximity*proximity,rate:.83+.08*gust,
        pan:.78*(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(1,d)
      });
    }
  }
  return {start,pause,dispose,frame,step};
}
