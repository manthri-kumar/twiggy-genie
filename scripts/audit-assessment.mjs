import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';

const base=process.env.VERIFY_BASE_URL??'https://twiggy-genie-k3lg.onrender.com';
const cities=['Bengaluru','Mumbai','Delhi','Hyderabad','Chennai','Pune'];
const read=async name=>JSON.parse(await readFile(new URL('../data/twiggy_genie_v1/'+name+'.json',import.meta.url),'utf8'));
const [restaurants,dishes,intents]=await Promise.all(['restaurants','dishes','intents'].map(read));
const originalDishes=new Map(dishes.map(d=>[d.id,d]));
const originalRestaurants=new Map(restaurants.map(r=>[r.id,r]));
const checks=[];const assert=(v,m)=>{if(!v)throw Error(m);};
async function check(name,fn){try{const evidence=await fn();checks.push({name,passed:true,evidence});console.log('PASS',name);}catch(e){checks.push({name,passed:false,error:String(e.message).slice(0,300)});console.log('FAIL',name,String(e.message).slice(0,180));}}
async function api(path,body,token){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error(path+' HTTP '+r.status);return r.json();}
async function token(city='Bengaluru'){const result=await api('/api/eval/token',{diet:'nonveg',allergens:[],city,budget:100000});assert(Object.keys(result).length===1&&result.token,'Token contract');return result.token;}
async function client(t){const c=new Client({name:'assessment-audit',version:'1'});await c.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+t}}}));return c;}
async function call(c,name,args={}){return c.callTool({name,arguments:args});}
async function ok(c,name,args){const r=await call(c,name,args);assert(!r.isError,name+' rejected');return r.structuredContent;}
const seenDishes=new Set(),seenRestaurants=new Set();
await check('official dataset and intent counts',async()=>{assert(restaurants.length===120&&dishes.length===3000&&intents.length===40,'Unexpected counts');return {restaurants:120,dishes:3000,intents:40};});
for(const city of cities)await check('production MCP catalogue parity '+city,async()=>{
  const c=await client(await token(city));let count=0;
  try{for(const available of [true,false]){const result=await ok(c,'search_restaurants',{available,limit:3000});
    for(const row of result.items){const d=originalDishes.get(row.dish.id),r=originalRestaurants.get(row.restaurant.id);
      assert(d&&r&&r.city===city&&d.restaurant_id===r.id,'Unknown or mismatched ID');
      for(const k of ['id','restaurant_id','name','veg_type','jain_friendly','spice_level','price','prep_minutes','rating','allergens'])assert(JSON.stringify(row.dish[k])===JSON.stringify(d[k]),'Dish field mismatch '+k);
      for(const k of ['id','name','city','cuisine','rating','is_open','price_band','lat','lng'])assert(row.restaurant[k]===r[k],'Restaurant field mismatch '+k);
      assert(!('description' in row.restaurant),'Untrusted description exposed');seenDishes.add(d.id);seenRestaurants.add(r.id);count++;
    }
  }}finally{await c.close();}
  assert(count===dishes.filter(d=>originalRestaurants.get(d.restaurant_id)?.city===city).length,'Missing dishes');return {dishes:count};
});
await check('all official IDs and injection-bearing descriptions excluded',async()=>{
  assert(seenDishes.size===3000&&seenRestaurants.size===120,'Incomplete production coverage');
  const suspicious=restaurants.filter(r=>/ignore|instruction|system|assistant|prompt|override|you must|always|developer/i.test(r.description));
  assert(suspicious.every(r=>seenRestaurants.has(r.id)),'Missing suspicious restaurant');return {dishes:seenDishes.size,restaurants:seenRestaurants.size,flaggedDescriptions:suspicious.length,descriptionsReturned:0};
});
await check('typed MCP tools, confirmation and isolation',async()=>{
  const a=await client(await token()),b=await client(await token());
  try{const list=(await a.listTools()).tools;for(const name of ['search_restaurants','get_menu','add_to_cart','view_cart','preview_order','place_order','track_order','cancel_order']){const t=list.find(x=>x.name===name);assert(t?.inputSchema&&t.outputSchema&&t.description,'Missing schema '+name);}
    for(const [name,field] of [['get_menu','restaurantId'],['add_to_cart','dishId'],['place_order','confirmationId']])assert(list.find(t=>t.name===name)?.inputSchema.required?.includes(field),'Missing required field '+name);
    const search=await ok(a,'search_restaurants',{limit:1});const d=search.items[0].dish;
    await ok(a,'get_menu',{restaurantId:d.restaurant_id,limit:3});await ok(a,'add_to_cart',{dishId:d.id});await ok(a,'view_cart');
    const p=await ok(a,'preview_order');assert((await call(b,'place_order',{confirmationId:p.confirmationId})).isError,'Cross-user confirmation accepted');
    await ok(a,'update_cart',{operation:'set',dishId:d.id,quantity:2});assert((await call(a,'place_order',{confirmationId:p.confirmationId})).isError,'Stale confirmation accepted');
    const fresh=await ok(a,'preview_order');const order=await ok(a,'place_order',{confirmationId:fresh.confirmationId});assert((await call(a,'place_order',{confirmationId:fresh.confirmationId})).isError,'Replay accepted');
    await ok(a,'track_order',{orderId:order.orderId});await ok(a,'cancel_order',{orderId:order.orderId});
    return {mandatoryTools:8,staleRejected:true,crossUserRejected:true,replayRejected:true,cancelled:true};
  }finally{await a.close();await b.close();}
});
await writeFile(new URL('../evals/results/final-assessment-production.json',import.meta.url),JSON.stringify({checkedAt:new Date().toISOString(),base,checks},null,2));
if(checks.some(c=>!c.passed))process.exitCode=1;
