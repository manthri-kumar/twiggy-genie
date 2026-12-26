import {setTimeout as delay} from 'node:timers/promises';
import {createGroq} from '@ai-sdk/groq';
import {createGoogleGenerativeAI} from '@ai-sdk/google';
import {wrapLanguageModel} from 'ai';
import {config} from './config.js';
import {retryAfterMs,resetMs} from './provider.js';

export type ProviderAttempt={provider:string;model:string;status:number;waitUntil:number;headers:Record<string,string>;cached?:boolean};
const cooldowns=new Map<string,ProviderAttempt>();
const transientFailures=new Map<string,number>();
export function providerConfiguration(){return {primary:config.LLM_PROVIDER,groqModel:config.GROQ_MODEL,groqFallbackModels:config.GROQ_FALLBACK_MODELS.split(',').filter(Boolean),fallback:config.LLM_FALLBACK_PROVIDER,geminiConfigured:!!config.GEMINI_API_KEY};}
export function hasProvider(){return config.LLM_PROVIDER==='groq'?!!config.GROQ_API_KEY:!!config.GEMINI_API_KEY;}
export function modelFetch(provider:string,model:string,observe:(event:ProviderAttempt)=>void,fetcher:typeof fetch=fetch):typeof fetch{
  const key=provider+'/'+model;
  return async(input,init)=>{
    const blocked=cooldowns.get(key);
    if(blocked&&blocked.waitUntil>Date.now()){
      observe({...blocked,cached:true});
      return new Response(JSON.stringify({error:{message:'Provider model cooldown active'}}),{status:blocked.status,headers:{'Content-Type':'application/json','Retry-After':String(Math.ceil((blocked.waitUntil-Date.now())/1000))}});
    }
    const response=await fetcher(input,init);
    const headers=Object.fromEntries([...response.headers].filter(([key])=>key==='retry-after'||key.startsWith('x-ratelimit-')));
    const reset=Math.max(...['requests','tokens'].map(kind=>response.headers.get('x-ratelimit-remaining-'+kind)==='0'?resetMs(response.headers.get('x-ratelimit-reset-'+kind)):0));
    const failures=(transientFailures.get(key)??0)+1;
    if(response.status>=500)transientFailures.set(key,failures);else if(response.ok)transientFailures.delete(key);
    const tokenReset=resetMs(response.headers.get('x-ratelimit-reset-tokens'));
    const wait=response.status===429?(retryAfterMs(response.headers.get('retry-after'))??((response.headers.get('x-ratelimit-remaining-requests')==='0'?reset:tokenReset||reset)||60000)):
      response.status>=500?(retryAfterMs(response.headers.get('retry-after'))??Math.min(30000,500*2**Math.min(failures-1,6)+Math.random()*250)):0;
    const event={provider,model,status:response.status,headers,waitUntil:wait?Date.now()+wait:0};
    if(response.status===404)cooldowns.set(key,{...event,waitUntil:Date.now()+86400000});
    if(response.status===429||response.status>=500)cooldowns.set(key,event);
    // Successful calls can exhaust an allowance. Honor the reset immediately
    // so the next step can select an alternate model without another HTTP 429.
    if(response.ok&&reset>0)cooldowns.set(key,{...event,status:429,waitUntil:Date.now()+reset});
    observe(event);
    return response;
  };
}

export function agentModel(observe:(event:ProviderAttempt)=>void){
  const groq=[...new Set([config.GROQ_MODEL,...config.GROQ_FALLBACK_MODELS.split(',').map(s=>s.trim()).filter(Boolean)])]
    .map(model=>({provider:'groq',id:model,model:createGroq({apiKey:config.GROQ_API_KEY,fetch:modelFetch('groq',model,observe)})(model)}));
  const gemini={provider:'gemini',id:config.GEMINI_MODEL,model:createGoogleGenerativeAI({apiKey:config.GEMINI_API_KEY,fetch:modelFetch('gemini',config.GEMINI_MODEL,observe)})(config.GEMINI_MODEL)};
  const models=config.LLM_PROVIDER==='groq'?groq:[gemini];
  if(config.LLM_FALLBACK_PROVIDER==='gemini'&&config.GEMINI_API_KEY&&config.LLM_PROVIDER!=='gemini')models.push(gemini);
  if(config.LLM_FALLBACK_PROVIDER==='groq'&&config.GROQ_API_KEY&&config.LLM_PROVIDER!=='groq')models.push(...groq);
  return wrapLanguageModel({model:models[0].model,middleware:{wrapStream:async({params})=>{
    let failure:unknown;
    for(let round=0;round<3;round++){
    for(const candidate of models){
      try{return await candidate.model.doStream(candidate.id==='qwen/qwen3.8-27b'?{...params,providerOptions:{...params.providerOptions,groq:{...params.providerOptions?.groq,reasoningEffort:'none'}}}:params);}catch(error){
        if(!failure||(error as {statusCode?:number}).statusCode!==404)failure=error;
        const status=(error as {statusCode?:number}).statusCode;
        // Groq can return a 400 when a tool-call envelope is malformed. Retry
        // that generation on the next configured model before surfacing a
        // provider error. Tool mutations are deduplicated by the agent layer.
        if(!status||![400,404,429,500,502,503,504].includes(status))throw error;
      }
    }
    const next=Math.min(...models.map(c=>cooldowns.get(c.provider+'/'+c.id)?.waitUntil??Infinity));
    const wait=next-Date.now()+1000+Math.random()*250;
    if(round<2&&wait>0&&wait<=65000)await delay(wait,undefined,{signal:params.abortSignal});
    else break;
    }
    throw failure;
  }}});
}
