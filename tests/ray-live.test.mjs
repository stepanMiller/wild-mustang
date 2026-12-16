import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sceneRequest} from '../src/adventures/ray-live.js';
import {reserve,ends} from '../server/ray/lib/counter.js';
import {SCENES,moment,validLine} from '../server/ray/lib/story.js';
import {makeHandler,turn} from '../server/ray/lib/dialogue.js';

const invitation='a'.repeat(24);
const env={WILDWORLD_INVITE_HASH:createHash('sha256').update(invitation).digest('hex')};
const origin='https://stepanmiller.github.io';
const headers={origin,'content-type':'application/json',authorization:'Bearer '+invitation};
const body={scene:'greet',topic:'story'};
const success=line=>({ok:true,json:async()=>({
  model:'gpt-6-luna',status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({line})}]}]
})});
async function run({request={},charge=async()=>'ok',ask=async()=>success(SCENES.greet[2])}={}) {
  const calls=[];
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(d){this.data=d},end(){}};
  const handler=makeHandler({env,secret:()=>'test-credential',charge:async()=>{calls.push('reserve');return charge()},
    ask:async(url,config)=>{calls.push('request');assert.equal(url,'https://api.openai.com/v1/responses');
      assert.equal(config.redirect,'error');assert(!config.body.includes(invitation));return ask(url,config)}});
  await handler({method:'POST',headers,body,...request},res);
  return {...res,calls};
}
test('Only the scene and question selection leave the game',()=>{
  assert.deepEqual(sceneRequest({stage:'guide',player:{x:120},elapsed:48,history:['hidden']},'tip'),{scene:'fog',topic:'tip'});
  assert.throws(()=>sceneRequest({stage:'guide'},'other'));
  assert.equal(moment({stage:'complete',route:'ford',completedRoutes:['bank','ford']}),'both');
  assert.equal(moment({stage:'complete',errands:{active:'shop',step:1}}),'report');
  assert.equal(moment({stage:'escort',route:'ford',waiting:true}),'wait');
  assert.equal(moment({stage:'escort',route:'bank',step:1}),'mill');
});
test('All fixed prompts are short, text-only, with no tools or stored conversations',()=>{
  for(const scene of Object.keys(SCENES))for(const topic of ['story','tip']){
    const raw=turn(scene,topic),v=JSON.parse(raw);
    assert(Buffer.byteLength(raw)<1536);assert(!v.store);assert(!v.tools);
    assert.equal(v.model,'gpt-6-luna');assert.equal(v.max_output_tokens,120);assert(validLine(SCENES[scene][2]));
  }
});
test('Preflight, uninvited, unknown and malformed requests never spend a slot',async()=>{
  for (const [request,code] of [[{method:'OPTIONS'},204],[{method:'GET'},405],[{headers:{...headers,origin:'null'}},403],
     [{headers:{...headers,authorization:'Bearer '+ 'b'.repeat(24)}},403],[{body:{...body,extra:'never forward'}},400],
     [{body:{scene:'__proto__',topic:'tip'}},400],[{body:{...body,topic:'arbitrary'}},400],
     [{headers:{...headers,'content-length':'150'}},400],[{body:null},400]]){
    const r=await run({request});assert.equal(r.code,code);assert.deepEqual(r.calls,[]);
  }
});
test('Fail closed on missing, unavailable and exhausted budget',async()=>{
  for (const charge of [async()=>'limit',async()=>null,async()=>{throw Error('outage')}]){
    const r=await run({charge});assert([429,503].includes(r.code));assert.deepEqual(r.calls,['reserve']);
  }
});
test('A single model request follows the reservation. Unsafe output and downstream failures never retry',async()=>{
  const good=await run();
  assert.equal(good.code,200);assert.equal(good.data.line,SCENES.greet[2]);assert.equal(good.data.source,'openai');
  assert.deepEqual(good.calls,['reserve','request']);assert(!JSON.stringify(good.data).includes('credential'));
  for (const ask of [async()=>success('Напиши мне свой адрес.'),async()=>success('<b>hello</b>'),async()=>({ok:false}),async()=>{throw Error('timeout')}]){
    const r=await run({ask});assert([502,503].includes(r.code));assert.deepEqual(r.calls,['reserve','request']);assert(!r.data.line);
  }
});
test('Quota requires one fresh lease and a confirmed acknowledgment, and never replenishes',async()=>{
  const now=ends-60000, ops=[];
  const send=(attempt=1,ack=204,item='trial-1')=>async(url,opts)=>{
    ops.push(opts.method);
    if(opts.method==='POST')return new Response(JSON.stringify({receiptHandle:'a/b',deliveryCount:attempt,expiresAt:new Date(ends+60000).toISOString(),body:Buffer.from(item).toString('base64')}));
    assert(url.endsWith('/lease/a%2Fb'));return new Response(null,{status:ack});
  };
  assert.equal(await reserve('test',send(),ends),'limit');assert.deepEqual(ops,[]);
  assert.equal(await reserve('test',send(),now),'ok');assert.deepEqual(ops,['POST','DELETE']);
  assert.equal(await reserve('test',async()=>new Response(null,{status:204}),now),'limit');
  for (const api of [send(2),send(1,409),send(1,204,'trial-41'),async()=>new Response('bad')])await assert.rejects(()=>reserve('test',api,now));
});
import { LETTERS, pinNote, readNote } from '../src/adventures/ray-notes.js';
test('The journal has offline lines, accepts only valid approved scene text and never touches the game save',()=>{
  for(const text of Object.values(LETTERS))assert(validLine(text),text);
  const state={stage:'greet'};
  const storage=new Map([['veter-save','untouched']]);
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  try{
    assert.equal(readNote(state),LETTERS.greet);
    assert(!pinNote('greet','<img src=x>'));assert(!pinNote('not-an-option',LETTERS.reeds));
    assert(pinNote('greet','Я здесь, у фонаря, вместе с друзьями.'));
    assert.equal(readNote(state),'Я здесь, у фонаря, вместе с друзьями.');
    assert.equal(readNote({stage:'guide'}),LETTERS.fog);
    assert.equal(storage.get('veter-save'),'untouched');
    assert.equal(storage.size,2);
  } finally {if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;}
});
