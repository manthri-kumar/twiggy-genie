import {MongoMemoryReplSet} from 'mongodb-memory-server';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import mongoose from 'mongoose';
const mongo=await MongoMemoryReplSet.create({replSet:{count:1,storageEngine:'wiredTiger'}});
process.env.MONGODB_URI=mongo.getUri();
process.env.JWT_SECRET=randomBytes(32).toString('hex');
process.env.PUBLIC_BACKEND_URL='http://127.0.0.1:4000';
process.env.FRONTEND_ORIGIN='http://127.0.0.1:5173';
process.env.PORT='4000';
process.env.IMAGE_PROVIDER='none';
const db=await import('../backend/src/db.ts');
await db.connect();
await Promise.all(Object.values(mongoose.models).map(m=>m.init()));
for(const [name,model] of [['restaurants',db.Restaurant],['dishes',db.Dish]]){
  const rows=JSON.parse(await readFile(new URL('../data/twiggy_genie_v1/'+name+'.json',import.meta.url),'utf8'));
  await model.insertMany(rows);
}
const {createApp}=await import('../backend/src/server.ts');
const server=createApp().listen(4000,'127.0.0.1');
async function close(){server.close();await mongoose.disconnect();await mongo.stop();process.exit();}
process.on('SIGTERM',close);process.on('SIGINT',close);
