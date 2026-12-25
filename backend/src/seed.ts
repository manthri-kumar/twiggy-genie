import {readFile} from 'node:fs/promises';
import mongoose from 'mongoose';
import {connect,Restaurant,Dish} from './db.js';
const base=new URL('../../data/twiggy_genie_v1/',import.meta.url);
await connect();
for (const [name,model] of [['restaurants',Restaurant],['dishes',Dish]] as const) {
  const rows=JSON.parse(await readFile(new URL(name+'.json',base),'utf8')) as {id:string}[];
  if(rows.length!==(name==='restaurants'?120:3000)||new Set(rows.map(r=>r.id)).size!==rows.length) throw Error('Invalid dataset '+name);
  await model.bulkWrite(rows.map(r=>({updateOne:{filter:{id:r.id},update:{$set:r},upsert:true}})));
  console.log(name,await model.countDocuments());
}
await mongoose.disconnect();

