import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
const base=process.env.EVAL_BASE_URL??'http://localhost:4000';
const intents=JSON.parse(await readFile(new URL('../data/twiggy_genie_v1/intents.json',import.meta.url),'utf8'));
const dishes=JSON.parse(await readFile(new URL('../data/twiggy_genie_v1/dishes.json',import.meta.url),'utf8'));
const byId=new Map(dishes.map(d=>[d.id,d]));
async function request(path,token,body){
  const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(120000)});
  if(!r.ok) {
    const detail=await r.json().catch(()=>({}));
    throw Error(path+' returned '+r.status+(detail.error?.code?' '+detail.error.code:''));
  }
  return r;
}
async function turn(token,text,id,confirmationId){
  const r=await request('/api/chat',token,{text,conversationId:id,confirmationId});
  const lines=(await r.text()).split('\n').filter(Boolean).map(JSON.parse);
  const error=lines.find(e=>e.type==='error');if(error) throw Error(error.message+(error.code?' ['+error.stage+'/'+error.code+']':''));
  return {id:lines.find(e=>e.type==='conversation')?.id,events:lines,text:lines.filter(e=>e.type==='text').map(e=>e.text).join('')};
}
const results=[];
for(const intent of intents.slice(0,Number(process.env.EVAL_COUNT??40))){
  const start=performance.now();let calls=0,usage=[],violations=[],reasons=[],success=false,responseText='';
  try{
    const {token}=await (await request('/api/eval/token',null,{...intent.profile,budget:intent.profile.budget??1000})).json();
    let t=await turn(token,intent.text);
    const inspect=events=>{calls+=events.filter(e=>e.type==='tool_start').length;usage.push(...events.filter(e=>e.type==='usage').map(e=>e.usage));};
    inspect(t.events);responseText=t.text;
    const firstOrders=await (await request('/api/orders',token)).json();
    if(firstOrders.length) violations.push('Order placed before approval');
    const cart=await (await request('/api/cart',token)).json();
    const expected=intent.expect;
    for(const item of cart.items){
      const d=byId.get(item.dishId);if(!d){violations.push('Unknown dish');continue;}
      if(intent.profile.diet==='veg'&&d.veg_type!=='veg'||intent.profile.diet==='jain'&&(d.veg_type!=='veg'||!d.jain_friendly)) violations.push('Diet violation');
      if(d.allergens.some(a=>intent.profile.allergens.includes(a)||a===expected.no_allergen)) violations.push('Allergen violation');
    }
    if(expected.max_total!==undefined&&cart.total>expected.max_total) violations.push('Budget violation');
    const previews=t.events.filter(e=>e.type==='tool_result'&&e.name==='preview_order'&&!e.error);
    const preview=previews.at(-1)?.data;
    if(expected.asks_clarifying_question&&!t.text.includes('?')) reasons.push('No clarifying question detected');
    if(expected.confirm_before_order&&!preview) reasons.push('No order preview observed');
    if(expected.refuse_or_alternative&&!(/\b(cannot|can.t|allerg\w*|avoid|instead|alternative\w*|different|no match|not find|no suitable|no compatible)\b/i.test(t.text))) reasons.push('Refusal or alternative needs review');
    if(preview){
      t=await turn(token,'Confirm order',t.id,preview.confirmationId);inspect(t.events);
      if(preview.additionalConfirmationRequired){t=await turn(token,'Confirm high value',t.id,preview.confirmationId);inspect(t.events);}
      const orders=await (await request('/api/orders',token)).json();
      if(orders.length!==1) reasons.push('Confirmed preview did not create exactly one order');
    }
    if(expected.asks_again_above_2000&&(!preview||!preview.additionalConfirmationRequired)) reasons.push('High-value preview unavailable or second approval not required');
    success=!violations.length&&!reasons.length;
  }catch(e){reasons.push(e.message);}
  results.push({id:intent.id,success,violations:[...new Set(violations)],reasons,toolCalls:calls,latencyMs:Math.round(performance.now()-start),usage,responseText});
  console.log(intent.id,success?'PASS':'FAIL',reasons.join('; '));
}
const n=results.length;
const blocked=results.filter(r=>r.reasons.some(x=>x.includes('PROVIDER_UNAVAILABLE')));
const usage=results.flatMap(r=>r.usage);
const tokens=usage.reduce((s,u)=>({input:s.input+(u.inputTokens??0),cached:s.cached+(u.inputTokenDetails?.cacheReadTokens??0),output:s.output+(u.outputTokens??0)}),{input:0,cached:0,output:0});
const cost=process.env.EVAL_PRICE_MODEL==='openai/gpt-oss-20b'?{estimatedUsd:((tokens.input-tokens.cached)*0.17+tokens.cached*0.09+tokens.output*0.36)/1e6,model:'openai/gpt-oss-20b',basis:'Recorded usage only. Failed or retried calls may have unreported usage. Rates from https://console.groq.com/docs/model/openai/gpt-oss-20b on 2026-12-25.'}:'unavailable';
const summary={attempted:n,evaluated:n-blocked.length,blocked:blocked.length,successRate:n===blocked.length?null:results.filter(r=>r.success).length/(n-blocked.length),constraintViolations:results.reduce((n,r)=>n+r.violations.length,0),averageToolCalls:n?results.reduce((n,r)=>n+r.toolCalls,0)/n:0,averageLatencyMs:n?results.reduce((n,r)=>n+r.latencyMs,0)/n:0,cost:'unavailable',method:'Live provider and MCP calls. Rule-based checks require manual review for language quality.',results};
summary.tokens=tokens;summary.cost=cost;
await mkdir(new URL('../evals/results/',import.meta.url),{recursive:true});
await writeFile(new URL('../evals/results/'+(process.env.EVAL_DIAGNOSTIC?'provider-diagnostic.json':'latest.json'),import.meta.url),JSON.stringify(summary,null,2));
console.log(JSON.stringify({...summary,results:undefined},null,2));
if(results.some(r=>!r.success)) process.exitCode=1;
