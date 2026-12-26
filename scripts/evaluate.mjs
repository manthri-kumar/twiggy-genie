import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
const base=process.env.EVAL_BASE_URL??'http://localhost:4000';
const intents=JSON.parse(await readFile(new URL('../data/twiggy_genie_v1/intents.json',import.meta.url),'utf8'));
const dishes=JSON.parse(await readFile(new URL('../data/twiggy_genie_v1/dishes.json',import.meta.url),'utf8'));
const byId=new Map(dishes.map(d=>[d.id,d]));
const spacing=Math.max(0,Number(process.env.EVAL_SPACING_MS??1000));
const concurrency=Math.min(3,Math.max(1,Number(process.env.EVAL_CONCURRENCY??1)));
const timeout=Math.max(1000,Number(process.env.EVAL_TIMEOUT_MS??120000));
const intentSpacing=Math.max(0,Number(process.env.EVAL_INTENT_SPACING_MS??0));
let nextRequest=0;
let rateHeaders=[];
let providerAttempts=[];
async function request(path,token,body){
  let r;
  for(let attempt=0;;attempt++){
    const start=Math.max(Date.now(),nextRequest);nextRequest=start+spacing;await sleep(Math.max(0,start-Date.now()));
    r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(timeout)});
    // HTTP 429 rejects the request before processing. Never replay a chat stream.
    if(r.status!==429||path==='/api/chat'||attempt>=2) break;
    const header=r.headers.get('retry-after');const seconds=header?Number(header):NaN;
    const wait=Number.isFinite(seconds)?seconds*1000:Math.min(10000,1000*2**attempt+Math.random()*500);
    await r.body?.cancel();if(wait>60000) break;await sleep(wait);
  }
  if(!r.ok) {
    const detail=await r.json().catch(()=>({}));
    throw Error(path+' returned '+r.status+(detail.error?.code?' '+detail.error.code:''));
  }
  return r;
}
async function turn(token,text,id,confirmationId){
  const r=await request('/api/chat',token,{text,conversationId:id,confirmationId});
  const lines=(await r.text()).split('\n').filter(Boolean).map(JSON.parse);
  for(const event of lines.filter(e=>e.type==='rate_limit')){
    nextRequest=Math.max(nextRequest,event.waitUntil+2000);
    rateHeaders.push(event);
  }
  providerAttempts.push(...lines.filter(e=>e.type==='provider_attempt'));
  const failed=lines.some(e=>e.type==='error');
  const blocked=lines.filter(e=>e.type==='provider_attempt'&&e.status===429);
  if(failed&&blocked.length)nextRequest=Math.max(nextRequest,Math.min(...blocked.map(e=>e.waitUntil))+2000);
  const error=lines.find(e=>e.type==='error');if(error) throw Object.assign(Error(error.message+(error.code?' ['+error.stage+'/'+error.code+']':'')),{events:lines});
  if(!lines.some(e=>e.type==='done'))throw Object.assign(Error('Interrupted chat stream [provider/interrupted_stream]'),{events:lines});
  return {id:lines.find(e=>e.type==='conversation')?.id,events:lines,text:lines.filter(e=>e.type==='text').map(e=>e.text).join('')};
}
const selected=intents.slice(0,Number(process.env.EVAL_COUNT??40));
const directory=new URL('../evals/results/',import.meta.url);await mkdir(directory,{recursive:true});
const checkpoint=new URL(process.env.EVAL_CHECKPOINT??'checkpoint.json',directory);
let results=[];
if(process.env.EVAL_RETRY_FAILED==='1'){
  const prior=JSON.parse(await readFile(new URL(process.env.EVAL_RETRY_SOURCE??'latest.json',directory),'utf8'));
  if(prior.attempted!==selected.length) throw Error('Prior results count mismatch');
  try{await writeFile(new URL('before-retry.json',directory),JSON.stringify(prior,null,2),{flag:'wx'});}catch(error){if(error.code!=='EEXIST')throw error;}
  const retryIds=process.env.EVAL_RETRY_IDS?.split(',').map(Number);
  if(retryIds?.some(id=>!selected.some(i=>i.id===id)))throw Error('Unknown retry intent ID');
  results=prior.results.filter(r=>r.success||(retryIds&&!retryIds.includes(r.id)));
}
if(process.env.EVAL_RESUME==='1'){
  const saved=JSON.parse(await readFile(checkpoint,'utf8'));
  if(saved.base!==base||saved.count!==selected.length) throw Error('Checkpoint does not match this run');
  results=saved.results;
}
let writes=Promise.resolve();
function persist(){
  const snapshot=JSON.stringify({base,count:selected.length,results},null,2);
  writes=writes.then(async()=>{const tmp=new URL('checkpoint.tmp',directory);await writeFile(tmp,snapshot);await rename(tmp,checkpoint);});
  return writes;
}
async function evaluate(intent){
  rateHeaders=[];providerAttempts=[];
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
  }catch(e){if(e.events){calls+=e.events.filter(e=>e.type==='tool_start').length;usage.push(...e.events.filter(e=>e.type==='usage').map(e=>e.usage));responseText+=e.events.filter(e=>e.type==='text').map(e=>e.text).join('');}reasons.push(e.message);}
  results.push({id:intent.id,success,violations:[...new Set(violations)],reasons,toolCalls:calls,latencyMs:Math.round(performance.now()-start),usage,responseText,rateHeaders,providerAttempts});
  await persist();
  console.log(intent.id,success?'PASS':'FAIL',reasons.join('; '));
}
const remaining=selected.filter(i=>!results.some(r=>r.id===i.id));let cursor=0;
await Promise.all(Array.from({length:concurrency},async()=>{while(cursor<remaining.length){const intent=remaining[cursor++];await evaluate(intent);if(nextRequest-Date.now()>Number(process.env.EVAL_MAX_QUOTA_WAIT_MS??300000)){console.log('PAUSED: provider quota wait exceeds allowed duration; checkpoint saved');break;}if(intentSpacing&&cursor<remaining.length)await sleep(intentSpacing);}}));
if(results.length<selected.length){
  await writeFile(new URL(process.env.EVAL_PROGRESS??(process.env.EVAL_OUTPUT?process.env.EVAL_OUTPUT.replace(/\.json$/,'.progress.json'):'retry-progress.json'),directory),JSON.stringify({status:'paused_quota',base,completedIds:results.map(r=>r.id),pendingIds:selected.filter(i=>!results.some(r=>r.id===i.id)).map(i=>i.id),nextRequestAt:new Date(nextRequest).toISOString()},null,2));
  console.log('Partial checkpoint retained. Existing final results preserved.');
  process.exit(2);
}
results.sort((a,b)=>a.id-b.id);
const n=results.length;
const usage=results.flatMap(r=>r.usage);
const tokens=usage.reduce((s,u)=>({input:s.input+(u.inputTokens??0),cached:s.cached+(u.inputTokenDetails?.cacheReadTokens??0),output:s.output+(u.outputTokens??0)}),{input:0,cached:0,output:0});
const cost=process.env.EVAL_PRICE_MODEL==='openai/gpt-oss-20b'?{estimatedUsd:((tokens.input-tokens.cached)*0.17+tokens.cached*0.09+tokens.output*0.36)/1e6,model:'openai/gpt-oss-20b',basis:'Recorded usage only. Failed or retried calls may have unreported usage. Rates from https://console.groq.com/docs/model/openai/gpt-oss-20b on 2026-12-25.'}:'unavailable';
const summary={attempted:n,successRate:n?results.filter(r=>r.success).length/n:null,constraintViolations:results.reduce((n,r)=>n+r.violations.length,0),averageToolCalls:n?results.reduce((n,r)=>n+r.toolCalls,0)/n:0,averageLatencyMs:n?results.reduce((n,r)=>n+r.latencyMs,0)/n:0,cost:'unavailable',method:'Live provider and MCP calls. Rule-based checks require manual review for language quality.',results};
const latencies=results.map(r=>r.latencyMs).sort((a,b)=>a-b);
const infrastructure=results.filter(r=>r.reasons.some(s=>/rate_limit|provider\/|returned 5\d\d|fetch failed|timeout|aborted/i.test(s)));
Object.assign(summary,{evaluated:n-infrastructure.length,blocked:infrastructure.length,completed:n-infrastructure.length,completedSuccessRate:n===infrastructure.length?null:results.filter(r=>r.success).length/(n-infrastructure.length),successful:results.filter(r=>r.success).length,failed:results.filter(r=>!r.success).length,infrastructureBlocked:infrastructure.length,
  medianLatencyMs:n?(latencies[Math.floor((n-1)/2)]+latencies[Math.ceil((n-1)/2)])/2:0,p95LatencyMs:n?latencies[Math.ceil(n*.95)-1]:0,
  violationCounts:Object.fromEntries(['Diet violation','Allergen violation','Budget violation','ETA violation','Order placed before approval'].map(k=>[k,results.filter(r=>r.violations.includes(k)).length]))});
summary.tokens=tokens;summary.cost=results.some(r=>r.providerAttempts?.length)?'unavailable':cost;
summary.configuration=process.env.EVAL_RETRY_FAILED==='1'?'mixed retry retaining prior passes':'new evaluation run';
summary.provenance=results.map(r=>({id:r.id,source:r.providerAttempts?'instrumented live retry':'preserved prior result',models:r.providerAttempts?[...new Set(r.providerAttempts.filter(e=>e.status===200).map(e=>e.provider+'/'+e.model))]:['groq/openai/gpt-oss-20b'],attempts:r.providerAttempts??[],note:r.providerAttempts?undefined:'Model from original run configuration, not per-request instrumentation.'}));
await mkdir(new URL('../evals/results/',import.meta.url),{recursive:true});
await writeFile(new URL('../evals/results/'+(process.env.EVAL_OUTPUT??(process.env.EVAL_DIAGNOSTIC?'provider-diagnostic.json':'latest.json')),import.meta.url),JSON.stringify(summary,null,2));
console.log(JSON.stringify({...summary,results:undefined,provenance:undefined},null,2));
if(results.some(r=>!r.success)) process.exitCode=1;
