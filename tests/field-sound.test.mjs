import test from 'node:test';
import assert from 'node:assert/strict';
import { createFieldSound } from '../src/living/field-sound.js';

test('weather, streamed ambience and delayed foot contacts stop at a pause',async t=>{
  let finish;
  const pending=new Promise(resolve=>{finish=resolve;});
  const media=[], started=[];
  t.mock.method(globalThis,'fetch',async()=>({ok:true,arrayBuffer:()=>pending}));
  class Element {
    constructor(){media.push(this);}
    async play(){this.playing=true;}
    pause(){this.playing=false;}
    removeAttribute(){} load(){}
  }
  const previous=globalThis.Audio;
  t.after(()=>{if(previous)globalThis.Audio=previous;else delete globalThis.Audio;});
  globalThis.Audio=Element;
  const param=()=>({value:0,setTargetAtTime(value){this.value=value;},setValueAtTime(){},linearRampToValueAtTime(){}});
  const node=()=>({connect(){},disconnect(){},gain:param(),pan:param(),playbackRate:param()});
  const ctx={
    currentTime:1,state:'running',createGain:node,createMediaElementSource:node,createStereoPanner:node,
    createBuffer(channels,n,rate){
      const samples=Array.from({length:channels},()=>new Float32Array(n));
      return {getChannelData:i=>samples[i],numberOfChannels:channels,duration:n/rate};
    },
    createBufferSource(){return {...node(),start(){started.push(this);},stop(){this.stopped=true;}};},
    async decodeAudioData(){return this.createBuffer(1,24000,24000);}
  };
  const sound=createFieldSound(ctx,node(),x=>x);
  sound.start();
  assert.equal(media.length,2);
  assert.ok(media.every(m=>m.playing));
  sound.step('grass',5,{front:true,side:-1,strength:1});
  sound.frame(.2,{speed:0,x:22,z:-22},0,-10,true);
  const rain=started.find(n=>n.loop);
  assert.equal(rain.buffer.numberOfChannels,2);
  const [left,right]=[0,1].map(side=>rain.buffer.getChannelData(side));
  assert.ok(left.some((v,i)=>Math.abs(v-right[i])>.01));
  assert.ok(left.every(v=>Math.abs(v)<1));
  sound.pause();
  assert.ok(rain.stopped && media.every(m=>!m.playing));
  finish(new ArrayBuffer(24));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(started.length,1,'a contact from before pause cannot play after decoding');
  sound.start();
  sound.step('grass',5,{front:false,side:1,strength:.7});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(started.length,2);
  sound.dispose();
  assert.ok(started.every(source=>source.stopped));
});
