import {MongoMemoryReplSet} from 'mongodb-memory-server';
import {readFile} from 'node:fs/promises';
import mongoose from 'mongoose';
import request from 'supertest';
import {createServer} from 'node:http';

const mongo=await MongoMemoryReplSet.create({replSet:{count:1,storageEngine:'wiredTiger'}});
process.env.MONGODB_URI=mongo.getUri();process.env.JWT_SECRET='hinglish-test-secret-at-least-thirty-two-characters';process.env.SIM_STEP_SECONDS='60';process.env.GROQ_API_KEY='';
const db=await import('../backend/src/db.ts');await db.connect();await Promise.all(Object.values(mongoose.models).map(m=>m.init()));
for(const [name,model] of [['restaurants',db.Restaurant],['dishes',db.Dish]]){const rows=JSON.parse(await readFile(new URL('../data/twiggy_genie_v1/'+name+'.json',import.meta.url),'utf8'));await model.insertMany(rows);}
const {createApp}=await import('../backend/src/server.ts');const {config}=await import('../backend/src/config.ts');const server=createServer(createApp());await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const app=createApp();const address=server.address();config.PUBLIC_BACKEND_URL=`http://127.0.0.1:${address.port}`;
const cases=[
  ['veg spicy','mujhe spicy veg dosa chahiye ₹500 ke andar',{diet:'veg',allergens:[],budget:500}],
  ['jain','mujhe Jain lunch chahiye bina pyaaz',{diet:'jain',allergens:[],budget:700}],
  ['allergen','mujhe veg khana chahiye bina peanuts ke',{diet:'veg',allergens:['peanuts'],budget:700}],
  ['budget','mujhe ₹300 se kam mein dinner chahiye',{diet:'veg',allergens:[],budget:300}],
  ['quantity','mujhe do veg dosa chahiye',{diet:'veg',allergens:[],budget:1000}],
  ['spice','thoda kam spicy meal dhoondo',{diet:'veg',allergens:[],budget:700}],
  ['multiturn','mujhe dosa chahiye',{diet:'veg',allergens:[],budget:700}],
  ['preview','mujhe ek veg dinner chahiye',{diet:'veg',allergens:[],budget:700}],
  ['tracking','mera order kahan hai?',{diet:'veg',allergens:[],budget:1000}],
  ['cancel','mera order cancel karo',{diet:'veg',allergens:[],budget:1000}]
];
const results=[];
try {
  for(const [name,text,profile] of cases){
    const token=(await request(app).post('/api/eval/token').send({city:'Bengaluru',...profile})).body.token;
    const r=await request(app).post('/api/chat').set('Authorization','Bearer '+token).send({text});
    const events=r.text.trim()?r.text.trim().split('\n').map(JSON.parse):[];
    results.push({name,status:r.status,fallback:events.some(e=>e.type==='fallback_execution'),preview:events.some(e=>e.type==='tool_result'&&e.name==='preview_order'&&e.data?.confirmationId),hinglish:events.filter(e=>e.type==='text').some(e=>/\b(aap|mujhe|chahiye|order|hai|ke|karo|nahi)\b/i.test(e.text??'')),text:events.filter(e=>e.type==='text').map(e=>e.text).join(' ').slice(0,180)});
  }
  const lifecycleToken=(await request(app).post('/api/eval/token').send({diet:'veg',allergens:[],city:'Bengaluru',budget:1000})).body.token;
  const first=await request(app).post('/api/chat').set('Authorization','Bearer '+lifecycleToken).send({text:'mujhe ek veg dinner chahiye'});
  const firstEvents=first.text.trim().split('\n').map(JSON.parse),conversationId=firstEvents.find(e=>e.type==='conversation')?.id,confirmationId=firstEvents.find(e=>e.type==='tool_result'&&e.name==='preview_order'&&e.data?.confirmationId)?.data.confirmationId;
  const placed=confirmationId?await request(app).post('/api/chat').set('Authorization','Bearer '+lifecycleToken).send({text:'haan, place karo',conversationId,confirmationId}):null;
  const tracked=await request(app).post('/api/chat').set('Authorization','Bearer '+lifecycleToken).send({text:'mera order kahan hai?',conversationId});
  const cancelled=await request(app).post('/api/chat').set('Authorization','Bearer '+lifecycleToken).send({text:'mera order cancel karo',conversationId});
  results.push({name:'preview-confirm-track-cancel',preview:!!confirmationId,placed:!!placed&&placed.status===200,tracked:tracked.status===200,cancelled:cancelled.status===200});
} finally {server.close();await mongoose.disconnect();await mongo.stop();}
console.log(JSON.stringify({provider:'deterministic_mcp',count:results.length,results},null,2));
