import {setTimeout as delay} from 'node:timers/promises';

export function retryAfterMs(value:string|null,now=Date.now()):number|undefined {
  if(!value) return undefined;
  const seconds=Number(value);
  if(Number.isFinite(seconds)&&seconds>=0) return seconds*1000;
  const date=Date.parse(value);
  return Number.isFinite(date)?Math.max(0,date-now):undefined;
}

// Retries occur before the SDK receives a response or executes any tools.
export function createProviderFetch(fetcher:typeof fetch=fetch,wait:typeof delay=delay):typeof fetch {
  let cooldownUntil=0;
  return async (input,init)=>{
    const signal=init?.signal??undefined;
    for(let attempt=0;;attempt++) {
      if(Date.now()<cooldownUntil) return new Response(JSON.stringify({error:{message:'Provider rate limited'}}),
        {status:429,headers:{'Content-Type':'application/json','Retry-After':String(Math.ceil((cooldownUntil-Date.now())/1000))}});
      const response=await fetcher(input,init);
      if(response.status!==429&&response.status!==502&&response.status!==503&&response.status!==504) return response;
      const specified=retryAfterMs(response.headers.get('retry-after'));
      const pause=specified??Math.min(8000,750*2**attempt+Math.random()*500);
      if(response.status===429) cooldownUntil=Date.now()+Math.max(pause,1000);
      if(attempt>=1||pause>8000) return response;
      await response.body?.cancel();
      await wait(pause,undefined,{signal});
      if(response.status===429) cooldownUntil=0;
    }
  };
}
export const providerFetch=createProviderFetch();
