import {readFile} from 'node:fs/promises';
import {unzipSync,strFromU8} from 'fflate';
import {Restaurant,Dish} from './db.js';
import type {Restaurant as RestaurantRow,Dish as DishRow} from './domain.js';
const official='https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip';
async function loadRows():Promise<{restaurants:RestaurantRow[];dishes:DishRow[]}> {
  const base=new URL('../../data/twiggy_genie_v1/',import.meta.url);
  try {
    const [r,d]=await Promise.all(['restaurants.json','dishes.json'].map(n=>readFile(new URL(n,base),'utf8')));
    return {restaurants:JSON.parse(r),dishes:JSON.parse(d)};
  } catch(e:any) {if(e?.code!=='ENOENT')throw e;}
  const response=await fetch(official,{signal:AbortSignal.timeout(90000)});
  if(!response.ok) throw Error('Official dataset download failed with HTTP '+response.status);
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes.length>10_000_000) throw Error('Official archive exceeds size limit');
  const entries=unzipSync(bytes,{filter:f=>['twiggy_genie_v1/restaurants.json','twiggy_genie_v1/dishes.json'].includes(f.name)&&f.originalSize<10_000_000});
  const read=(name:string)=>JSON.parse(strFromU8(entries['twiggy_genie_v1/'+name+'.json']));
  return {restaurants:read('restaurants'),dishes:read('dishes')};
}
export async function seedCatalogue() {
  const {restaurants,dishes}=await loadRows();
  const ids=new Set(restaurants.map(r=>r.id));
  if(restaurants.length!==120||dishes.length!==3000||ids.size!==120||new Set(dishes.map(d=>d.id)).size!==3000||dishes.some(d=>!ids.has(d.restaurant_id)))
    throw Error('Invalid official dataset');
  for(const [name,rows,model] of [['restaurants',restaurants,Restaurant],['dishes',dishes,Dish]] as const){
    await model.bulkWrite(rows.map(r=>({updateOne:{filter:{id:r.id},update:{$set:r},upsert:true}})));
    console.log(JSON.stringify({event:'catalogue_seeded',collection:name,count:await model.countDocuments()}));
  }
}
