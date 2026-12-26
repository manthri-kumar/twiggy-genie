import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {setTimeout as sleep} from 'node:timers/promises';
import {writeFile} from 'node:fs/promises';
const base=process.env.VERIFY_BASE_URL??'https://twiggy-genie-k3lg.onrender.com';
const r=await fetch(base+'/api/eval/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({diet:'veg',allergens:['peanut'],city:'Bengaluru',budget:1000})});
if(!r.ok)throw Error('Token endpoint failed');const {token}=await r.json();
const client=new Client({name:'lifecycle-audit',version:'1'});const observed=[];
async function call(name,args={}){const result=await client.callTool({name,arguments:args});if(result.isError)throw Error(name+' failed');return result.structuredContent;}
try{
 await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+token}}}));await client.listTools();
 const results=await call('search_restaurants',{limit:1});await call('add_to_cart',{dishId:results.items[0].dish.id});const p=await call('preview_order');const order=await call('place_order',{confirmationId:p.confirmationId});
 const end=Date.now()+360000;
 while(Date.now()<end){const t=await call('track_order',{orderId:order.orderId});if(observed.at(-1)?.status!==t.status){observed.push({status:t.status,at:new Date().toISOString()});console.log('Observed',t.status);}if(t.status==='DELIVERED')break;await sleep(15000);}
}finally{await client.close();await writeFile('evals/results/final-assessment-lifecycle.json',JSON.stringify({checkedAt:new Date().toISOString(),base,observed},null,2));}
const expected=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'];
if(expected.some((s,i)=>observed[i]?.status!==s))process.exitCode=1;
