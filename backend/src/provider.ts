import {setTimeout as delay} from 'node:timers/promises';

export function retryAfterMs(value:string|null,now=Date.now()):number|undefined {
  if(!value) return undefined;
  const seconds=Number(value);
  if(Number.isFinite(seconds)&&seconds>=0) return seconds*1000;
  const date=Date.parse(value);
  return Number.isFinite(date)?Math.max(0,date-now):undefined;
}

export function resetMs(value:string|null):number {
  if(!value) return 0;
  let total=0;
  for(const match of value.matchAll(/([\d.]+)(ms|s|m|h)/g)) total+=Number(match[1])*({ms:1,s:1000,m:60000,h:3600000}[match[2]]??0);
  return total;
}
let providerRateLimit={waitUntil:0,headers:{} as Record<string,string>};
export function getProviderRateLimit(){return {...providerRateLimit};}

// Retries occur before the SDK receives a response or executes any tools.
export function createProviderFetch(fetcher:typeof fetch=fetch,wait:typeof delay=delay):typeof fetch {
  let cooldownUntil=0;
  return async (input,init)=>{
    const signal=init?.signal??undefined;
    for(let attempt=0;;attempt++) {
      if(Date.now()<cooldownUntil) return new Response(JSON.stringify({error:{message:'Provider rate limited'}}),
        {status:429,headers:{'Content-Type':'application/json','Retry-After':String(Math.ceil((cooldownUntil-Date.now())/1000))}});
      const response=await fetcher(input,init);

      const headers=Object.fromEntries([...response.headers].filter(([key])=>key==='retry-after'||key.startsWith('x-ratelimit-')));
      const waits=[retryAfterMs(response.headers.get('retry-after'))??0];
      for(const kind of ['requests','tokens']){
        if(response.status===429||response.headers.get('x-ratelimit-remaining-'+kind)==='0')
          waits.push(resetMs(response.headers.get('x-ratelimit-reset-'+kind)));
      }
      const headerWait=retryAfterMs(response.headers.get('retry-after'))??Math.max(...waits);
      providerRateLimit={waitUntil:Date.now()+headerWait,headers};
      const specified=headerWait||undefined;
      if(response.status!==429&&response.status!==502&&response.status!==503&&response.status!==504) return response;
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
