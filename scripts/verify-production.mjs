import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {randomBytes} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
const base=process.env.VERIFY_BASE_URL?.replace(/\/$/,'');
if(!base) throw Error('Set VERIFY_BASE_URL to the backend origin to verify');
const checks=[];
async function check(name,fn){try{await fn();checks.push({name,passed:true});console.log('PASS',name);}catch(e){checks.push({name,passed:false,error:e.message});console.error('FAIL',name,e.message);throw e;}}
async function api(path,body,token,method){const r=await fetch(base+path,{method:method??(body===undefined?'GET':'POST'),headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error(path+' returned '+r.status);return r.json();}
function assert(v,m){if(!v)throw Error(m);}
async function connect(token){const c=new Client({name:'twiggy-verifier',version:'1'});await c.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+token}}}));return c;}
async function call(c,name,args={}){const r=await c.callTool({name,arguments:args});if(r.isError)throw Error(name+' failed');return r.structuredContent;}
let token,evalToken,client,order;
try{
  await check('health',async()=>assert((await api('/api/health')).database==='connected','Database not connected'));
  const profile={name:'Verification User',email:'verify-'+Date.now()+'@example.com',address:'Verification address',city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:1000};
  const password=randomBytes(20).toString('hex');
  await check('signup',async()=>{token=(await api('/api/auth/signup',{profile,password})).token;assert(token,'Missing token');});
  await check('login and profile',async()=>{const l=await api('/api/auth/login',{email:profile.email,password});assert(l.token,'Missing login token');const p=await api('/api/profile',undefined,l.token);assert(p.email===profile.email,'Profile mismatch');await api('/api/profile',profile,l.token,'PUT');});
  await check('evaluation token and MCP discovery',async()=>{evalToken=(await api('/api/eval/token',{diet:'veg',allergens:['peanut'],city:'Bengaluru',budget:1000})).token;client=await connect(evalToken);const names=(await client.listTools()).tools.map(t=>t.name);for(const n of ['search_restaurants','get_menu','add_to_cart','view_cart','preview_order','place_order','track_order','cancel_order'])assert(names.includes(n),'Missing '+n);});
  await check('invalid bearer rejected',async()=>{const r=await fetch(base+'/mcp',{method:'POST',headers:{Authorization:'Bearer invalid','Content-Type':'application/json'},body:'{}'});assert(r.status===401,'Invalid bearer accepted');});
  let dish,preview;
  await check('MCP search and cart',async()=>{const r=await call(client,'search_restaurants',{limit:20});dish=r.items[0]?.dish;assert(dish,'No matching dishes');assert(dish.veg_type==='veg'&&!dish.allergens.includes('peanut'),'Unsafe result');await call(client,'add_to_cart',{dishId:dish.id});const cart=await call(client,'view_cart');assert(cart.valid&&cart.items.length===1,'Invalid cart');});
  await check('preview and explicit placement',async()=>{preview=await call(client,'preview_order');assert(preview.confirmationId,'Missing confirmation');assert((await api('/api/orders',undefined,evalToken)).length===0,'Order placed before preview approval');order=await call(client,'place_order',{confirmationId:preview.confirmationId});assert(order.orderId,'Missing order');});
  await check('tracking and cancellation',async()=>{const t=await call(client,'track_order',{orderId:order.orderId});assert(t.status==='PLACED'||t.status==='ACCEPTED','Unexpected status');const c=await call(client,'cancel_order',{orderId:order.orderId});assert(c.status==='CANCELLED','Cancellation failed');});
  await check('cross-user isolation',async()=>{const r=await fetch(base+'/api/orders/'+order.orderId,{headers:{Authorization:'Bearer '+token}});assert(r.status===404,'Cross-user order exposed');});
  if(process.env.VERIFY_GENIE==='1')await check('live Genie streaming',async()=>{const r=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({text:'Find vegetarian food under ₹300'})});assert(r.ok,'Chat returned '+r.status);const events=(await r.text()).split('\n').filter(Boolean).map(JSON.parse);assert(!events.some(e=>e.type==='error'),'Chat error');assert(events.some(e=>e.type==='text')&&events.some(e=>e.type==='tool_result'),'Missing real text or tool result');});
}finally{
  if(client)await client.close();
  await writeFile(new URL('../evals/results/'+(process.env.VERIFY_LOCAL==='1'?'local-verification.json':'production-verification.json'),import.meta.url),JSON.stringify({checkedAt:new Date().toISOString(),checks},null,2));
}
