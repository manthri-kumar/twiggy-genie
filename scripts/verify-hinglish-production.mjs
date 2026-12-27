import {writeFile} from 'node:fs/promises';
const base=process.env.EVAL_BASE_URL??'https://twiggy-genie-k3lg.onrender.com';
const prompts=[
  ['veg spicy','mujhe spicy veg meal chahiye ₹500 ke andar',{diet:'veg',allergens:[],budget:500}],
  ['jain','mujhe Jain lunch chahiye bina pyaaz',{diet:'jain',allergens:[],budget:700}],
  ['allergen','mujhe veg khana chahiye bina peanuts ke',{diet:'veg',allergens:['peanuts'],budget:700}],
  ['budget','mujhe ₹300 se kam mein dinner chahiye',{diet:'veg',allergens:[],budget:300}],
  ['quantity','mujhe do veg meal chahiye',{diet:'veg',allergens:[],budget:1000}],
  ['spice','thoda kam spicy meal dhoondo',{diet:'veg',allergens:[],budget:700}],
  ['multiturn','mujhe dinner chahiye',{diet:'veg',allergens:[],budget:700}],
  ['preview','mujhe ek veg dinner chahiye',{diet:'veg',allergens:[],budget:700}],
  ['tracking','mera order kahan hai?',{diet:'veg',allergens:[],budget:1000}],
  ['cancel','mera order cancel karo',{diet:'veg',allergens:[],budget:1000}]
];
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),results=[];let next=0;
async function post(path,body,token){const wait=Math.max(0,next-Date.now());if(wait)await sleep(wait);next=Date.now()+35000;const r=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:r.status,data:await r.json().catch(()=>({}))};}
async function chat(body,token){const wait=Math.max(0,next-Date.now());if(wait)await sleep(wait);next=Date.now()+35000;const r=await fetch(base+'/api/chat',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)});const text=await r.text();const events=text.trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));return {status:r.status,events};}
for(const [name,text,profile] of prompts){const user=await post('/api/eval/token',{city:'Bengaluru',...profile});const response=await chat({requestId:crypto.randomUUID(),text},user.data.token);const events=response.events;const providerAttempts=events.filter(e=>e.type==='provider_attempt');results.push({name,status:response.status,fallback:events.some(e=>e.type==='fallback_execution'),providerAttempts:providerAttempts.map(e=>({provider:e.provider,model:e.model,status:e.status,headers:e.headers})),text:events.filter(e=>e.type==='text').map(e=>e.text).join(' '),error:events.find(e=>e.type==='error')?.message??null});}
const output={checkedAt:new Date().toISOString(),base,provider:'normal hybrid',count:results.length,results};await writeFile('evals/results/hinglish-normal10.json',JSON.stringify(output,null,2));console.log(JSON.stringify(output,null,2));
