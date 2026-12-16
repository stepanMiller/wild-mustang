// One finite test pack, provisioned separately. No publisher or auto-refill
// exists in this deployment. Reusing the consumer across versions is critical.
export const queueUrl='https://iad1.vercel-queue.com/api/v3/topic/ray-trial-dec16-p1';
const receiver=queueUrl+'/consumer/ray-live';
export const ends=Date.parse('2026-12-23T09:00:00Z');

export async function reserve(token, send=fetch, now=Date.now()) {
  if(!token || now>=ends)return 'limit';
  const call=(url,method,headers={})=>send(url,{
    method,signal:AbortSignal.timeout(3200),cache:'no-store',redirect:'error',
    headers:{Authorization:'Bearer '+token,...headers}
  });
  const response=await call(receiver,'POST',{
    Accept:'application/x-ndjson','Vqs-Max-Messages':'1','Vqs-Cursor-Fallback':'earliest',
    'Vqs-Visibility-Timeout-Seconds':'60'
  });
  if(response.status===204)return 'limit';
  if(response.status!==200)throw Error('unavailable');
  const message=JSON.parse((await response.text()).trim());
  if(typeof message.receiptHandle!=='string' || !message.receiptHandle)throw Error('handle');
  const valid=message.deliveryCount===1 && typeof message.body==='string'
    && /^trial-(?:[1-9]|[12][0-9]|3[0-9]|40)$/.test(Buffer.from(message.body,'base64').toString('utf8'))
    && Date.parse(message.expiresAt)>now;
  // Discard retries. An uncertain acknowledgment must never trigger inference.
  const ack=await call(receiver+'/lease/'+encodeURIComponent(message.receiptHandle),'DELETE');
  if(ack.status!==204 || !valid)throw Error('reservation');
  return 'ok';
}
export async function charge(env) {
  if(env.VERCEL_ENV!=='production' || Date.now()>=ends)return 'limit';
  const {getVercelOidcToken}=await import('@vercel/oidc');
  return reserve(await getVercelOidcToken());
}
