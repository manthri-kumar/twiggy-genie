import {performance} from 'node:perf_hooks';
const base=process.env.EVAL_BASE_URL??'https://twiggy-genie-k3lg.onrender.com';
async function post(path,body,token){const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error(path+' HTTP '+r.status);return r;}
async function turn(token,text,id,confirmationId){const r=await post('/api/chat',{text,conversationId:id,confirmationId},token);const events=(await r.text()).split('\n').filter(Boolean).map(JSON.parse);return {id:events.find(e=>e.type==='conversation')?.id,errors:events.filter(e=>e.type==='error').map(({code,message})=>({code,message})),tools:events.filter(e=>e.type==='tool_result').map(e=>({name:e.name,error:e.error})),preview:events.findLast(e=>e.type==='tool_result'&&e.name==='preview_order'&&e.data?.confirmationId)?.data,text:events.filter(e=>e.type==='text').map(e=>e.text).join('')};}
const start=performance.now();const {token}=await (await post('/api/eval/token',{diet:'veg',allergens:['peanut'],city:'Bengaluru',budget:300})).json();
const first=await turn(token,"Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian.");
const orders=async()=>await(await fetch(base+'/api/orders',{headers:{Authorization:'Bearer '+token}})).json();
const before=await orders();let follow;
if(first.preview){const t=await turn(token,'Make it two.',first.id);follow={errors:t.errors,tools:t.tools,preview:!!t.preview,text:t.text.slice(0,500)};}
console.log(JSON.stringify({elapsedMs:Math.round(performance.now()-start),first:{errors:first.errors,tools:first.tools,preview:first.preview?{total:first.preview.total,eta:first.preview.eta,items:first.preview.items}:null,text:first.text.slice(0,700)},ordersBeforeApproval:before.length,follow},null,2));
if(first.errors.length||before.length||!first.preview)process.exitCode=1;
