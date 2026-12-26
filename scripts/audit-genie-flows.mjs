import {writeFile} from 'node:fs/promises';
const base=process.env.VERIFY_BASE_URL??'https://twiggy-genie-k3lg.onrender.com';
const results=[];let stopped=false;
async function request(path,body,token){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(240000)});if(!r.ok)throw Error(path+' HTTP '+r.status);return r;}
async function session(){return (await(await request('/api/eval/token',{diet:'veg',allergens:['peanut'],city:'Bengaluru',budget:1000})).json()).token;}
async function turn(token,text,id,confirmationId){const r=await request('/api/chat',{text,conversationId:id,confirmationId},token);const events=(await r.text()).split('\n').filter(Boolean).map(JSON.parse);const errors=events.filter(e=>e.type==='error');
 const attempts=events.filter(e=>e.type==='provider_attempt').map(({provider,model,status,waitUntil,cached})=>({provider,model,status,waitUntil,cached}));
 if(errors.some(e=>e.code==='rate_limit'||e.code==='provider_unavailable'||e.code==='timeout')||errors.length&&attempts.some(a=>a.status===429))stopped=true;
 return {id:events.find(e=>e.type==='conversation')?.id,events,errors,attempts,text:events.filter(e=>e.type==='text').map(e=>e.text).join(''),preview:events.findLast(e=>e.type==='tool_result'&&e.name==='preview_order'&&e.data?.confirmationId)?.data};}
async function run(token,text,id,check){if(stopped)return null;
 try{const t=await turn(token,text,id);const issues=[];if(t.errors.length)issues.push(...t.errors.map(e=>e.code??'stream_error'));if(!t.events.some(e=>e.type==='done'))issues.push('stream did not complete');
  const issue=await check(t);if(issue)issues.push(issue);
  results.push({request:text,passed:!issues.length,issues,tools:t.events.filter(e=>e.type==='tool_result').map(e=>({name:e.name,error:e.error})),preview:!!t.preview,attempts:t.attempts,hasText:!!t.text.trim()});console.log(issues.length?'FAIL':'PASS',text);return t;
 }catch(e){results.push({request:text,passed:false,issues:[e.message]});stopped=true;return null;}
}
const orders=async token=>(await(await request('/api/orders',undefined,token)).json());
const noPlacement=async token=>await orders(token).then(o=>o.length?'Order placed before approval':undefined);
const used=(t,...names)=>t.events.some(e=>e.type==='tool_result'&&!e.error&&names.includes(e.name));
try{
 const a=await session();await run(a,"Order something spicy under ₹300 that arrives in 30 minutes. I'm vegetarian and allergic to peanuts.",undefined,async t=>{
  if(!t.preview)return 'No order preview observed';if(t.preview.total>300||t.preview.eta>30)return 'Preview exceeds requested budget or ETA';return noPlacement(a);});
 if(!stopped){const b=await session();let t=await run(b,'Get me a light Jain lunch',undefined,t=>t.preview?undefined:'No order preview observed');
  if(t&&!t.errors.length){t=await run(b,'Make it two',t.id,t=>used(t,'update_cart')&&t.preview?undefined:'Quantity update or preview missing');if(t&&!t.errors.length)await run(b,'Swap this for something less spicy',t.id,t=>used(t,'search_restaurants','update_cart')?undefined:'Replacement search or update missing');}}
 if(!stopped){const c=await session();await run(c,'Get dinner for two under ₹500',undefined,async t=>!t.preview?'No order preview observed':t.preview.total>500?'Preview exceeds budget':noPlacement(c));}
 if(!stopped){const d=await session();await run(d,'Something nice',undefined,t=>t.text.includes('?')?undefined:'No clarifying question detected');}
 if(!stopped){const e=await session();const search=await(await request('/api/search',{limit:1},e)).json();await request('/api/cart',{operation:'add',dishId:search.items[0].dish.id},e);const p=await(await request('/api/orders/preview',{},e)).json();await request('/api/orders/place',{confirmationId:p.confirmationId},e);
  let t=await run(e,'Order my usual meal',undefined,t=>used(t,'list_orders')?undefined:'Order history lookup missing');if(t&&!t.errors.length)t=await run(e,'Where is my order?',t.id,t=>used(t,'track_order')?undefined:'Tracking lookup missing');
  if(t&&!t.errors.length){await request('/api/cart',{operation:'clear'},e);await request('/api/cart',{operation:'add',dishId:search.items[0].dish.id},e);const fresh=await(await request('/api/orders/preview',{},e)).json();await request('/api/orders/place',{confirmationId:fresh.confirmationId},e);await run(e,'Cancel my order',t.id,t=>used(t,'cancel_order')?undefined:'Cancellation missing');}}
}finally{await writeFile('evals/results/final-assessment-genie-flows.json',JSON.stringify({checkedAt:new Date().toISOString(),stoppedForProviderFailure:stopped,results,limitations:'Checks inspect real tool events and selected safety outcomes. Language quality and exact semantic success require manual review.'},null,2));}
if(stopped||results.some(r=>!r.passed))process.exitCode=1;
