import { SCENES, validLine } from './story.js';
import { credential, invited } from './private.js';

const origin='https://stepanmiller.github.io';
const endpoint='https://api.openai.com/v1/responses';
const model='gpt-6-luna';
export function turn(scene,topic) {
  if (!Object.hasOwn(SCENES,scene) || !['tip','story'].includes(topic)) throw Error('scene');
  const [facts,question]=SCENES[scene];
  const request={
    model,store:false,service_tier:'default',reasoning:{effort:'none'},max_output_tokens:120,
    instructions:'Игра про дружбу лошадей. Ты добрый шериф Рэй у переправы. Отвечай мустангу Ветру на ты, от первого лица, по-русски. Одна или две короткие фразы, до двадцати слов, только кириллица, пробелы, запятые и точки. Тепло и просто, с конкретной деталью из прерий. Только факты сцены. Не добавляй задания, награды, опасность, советы из реального мира или вопросы о человеке.',
    input:facts+' Ветер спрашивает: '+(topic==='tip'?question:'Что ты заметил здесь в прерии? Расскажи маленькую историю об этой минуте.'),
    text:{format:{type:'json_schema',name:'ray_line',strict:true,schema:{type:'object',additionalProperties:false,properties:{line:{type:'string'}},required:['line']}}}
  };
  const body=JSON.stringify(request);
  if(Buffer.byteLength(body)>2304) throw Error('size');
  return body;
}
function reply(data) {
  if (data?.status!=='completed' || !data.model?.startsWith(model)) return null;
  const parts=data.output?.filter(o=>o.type==='message').flatMap(m=>m.content);
  if(parts?.length!==1 || parts[0].type!=='output_text')return null;
  const obj=JSON.parse(parts[0].text);
  return obj && Object.keys(obj).length===1 && validLine(obj.line) ? obj.line : null;
}
export function makeHandler({env,charge,ask=fetch,secret=credential}) {
  return async (req,res)=>{
    const end=(status,code)=>res.status(status).json({code});
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Vary','Origin');
    if(req.headers.origin!==origin)return end(403,'origin');
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age','600');
    if(req.method==='OPTIONS')return res.status(204).end();
    if(req.method!=='POST')return end(405,'method');
    if(!invited(req.headers.authorization,env))return end(403,'invite');
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'') || Number(req.headers['content-length'])>96)return end(400,'format');
    const b=req.body;
    if(!b || typeof b!=='object' || Array.isArray(b) || Object.keys(b).sort().join(',')!=='scene,topic'
        || typeof b.scene!=='string' || !Object.hasOwn(SCENES,b.scene) || !['story','tip'].includes(b.topic))return end(400,'request');
    let key,body;
    try { key=secret(env);body=turn(b.scene,b.topic); } catch {return end(503,'offline');}
    // Global reservation BEFORE the only upstream call. Never retry or refund a timeout.
    let result;
    try{ result=await charge(env); }catch{return end(503,'counter');}
    if(result==='wait'||result==='limit')return end(429,result);
    if(result!=='ok')return end(503,'counter');
    try {
      const upstream=await ask(endpoint,{method:'POST',body,redirect:'error',signal:AbortSignal.timeout(19000),
        headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'}});
      if(!upstream.ok)return end(502,'upstream');
      const data=await upstream.json();
      const line=reply(data);
      const input=data.usage?.input_tokens, output=data.usage?.output_tokens;
      const usage=Number.isSafeInteger(input) && Number.isSafeInteger(output) ? {input,output} : undefined;
      if(!line)return end(502,'invalid');
      return res.status(200).json({source:'openai',line,usage});
    }catch{return end(503,'offline');}
  };
}
