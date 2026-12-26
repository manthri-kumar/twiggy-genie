import verifiedPhotos from './photo-catalogue.json' with {type:'json'};
import {Dish,ImageCache} from './db.js';
import {config} from './config.js';
import {foodKey,imageRelevant,permittedLicense,plainMetadata} from './food.js';
export type Photo={url:string;thumbnail:string;sourceUrl:string;creator:string;license:string;licenseUrl:string;provider:string;representative:true};
const pending=new Map<string,Promise<Photo|null>>();
let queue=Promise.resolve(),cooldown=0;
function limited<T>(run:()=>Promise<T>):Promise<T>{
  const result=queue.then(async()=>{if(Date.now()<cooldown)return null as T;const value=await run();await new Promise(r=>setTimeout(r,350));return value;});
  queue=result.then(()=>{},()=>{});return result;
}
async function external(url:string){
  for(let attempt=0;attempt<2;attempt++){
    const r=await fetch(url,{headers:{'User-Agent':'TwiggyGenie/2.0 (https://github.com/manthri-kumar/twiggy-genie)'},signal:AbortSignal.timeout(8000)});
    if(r.status===429){const wait=Math.max(1000,Number(r.headers.get('retry-after')??'60')*1000);cooldown=Date.now()+wait;if(attempt===0&&wait<=2000){await r.body?.cancel();await new Promise(resolve=>setTimeout(resolve,wait));continue;}}
    if(!r.ok)throw Error('Image provider HTTP '+r.status);
    return r.json();
  }
  return null;
}
export async function findPhoto(name:string,veg:string):Promise<Photo|null>{
  if(config.IMAGE_PROVIDER==='none')return null;
  if(config.IMAGE_PROVIDER==='mealdb'){
    if(config.MEALDB_API_KEY==='1'&&process.env.NODE_ENV==='production')return null;
    if(process.env.NODE_ENV==='production'&&!config.MEALDB_PRODUCTION_AUTHORIZED)return null;
    const data=await external(config.MEALDB_BASE_URL+'/'+encodeURIComponent(config.MEALDB_API_KEY)+'/search.php?s='+encodeURIComponent(foodKey(name,veg).split('|')[0]));
    const meal=data?.meals?.find((m:any)=>imageRelevant(m.strMeal,name,veg));
    if(!meal?.strMealThumb?.startsWith('https://www.themealdb.com/'))return null;
    return {url:meal.strMealThumb,thumbnail:meal.strMealThumb,sourceUrl:'https://www.themealdb.com/meal/'+encodeURIComponent(meal.idMeal),creator:'TheMealDB',license:'Provider-authorized use',licenseUrl:'https://www.themealdb.com/terms_of_use.php',provider:'mealdb',representative:true};
  }
  const query=foodKey(name,veg).split('|')[0];
  const url=new URL('https://commons.wikimedia.org/w/api.php');
  url.search=new URLSearchParams({action:'query',format:'json',generator:'search',gsrsearch:query+' filetype:bitmap',gsrnamespace:'6',gsrlimit:'5',prop:'imageinfo',iiprop:'url|extmetadata',iiurlwidth:'640'}).toString();
  const data=await external(url.href);
  for(const page of Object.values(data?.query?.pages??{}) as any[]){
    if(!imageRelevant(page.title,name,veg))continue;
    const info=page.imageinfo?.[0],meta=info?.extmetadata;
    if(!info||!meta||!permittedLicense(meta.LicenseShortName?.value??'',meta.LicenseUrl?.value??''))continue;
    if(!info.url?.startsWith('https://upload.wikimedia.org/')||!info.descriptionurl?.startsWith('https://commons.wikimedia.org/'))continue;
    const creator=plainMetadata(meta.Artist?.value??'');if(!creator&&!/CC0|public domain/i.test(meta.LicenseShortName.value))continue;
    return {url:info.url,thumbnail:info.thumburl??info.url,sourceUrl:info.descriptionurl,creator:creator||'Public domain',license:plainMetadata(meta.LicenseShortName.value),licenseUrl:meta.LicenseUrl?.value||'https://commons.wikimedia.org/wiki/Commons:Copyright_tags',provider:'commons',representative:true};
  }
  return null;
}
export async function photoFor(dish:any):Promise<Photo|null>{
  const key=config.IMAGE_PROVIDER+'|'+foodKey(dish.name,dish.veg_type);
  const verified=(verifiedPhotos as Record<string,Photo&{verifiedAt:string}>)[foodKey(dish.name,dish.veg_type)];
  if(config.IMAGE_PROVIDER==='commons'&&verified&&Date.now()-Date.parse(verified.verifiedAt)<config.IMAGE_CACHE_HOURS*3600000)return verified;
  const saved=await ImageCache.findOne({key,expires:{$gt:new Date()}}).lean();if(saved)return saved.photo??null;
  if(pending.has(key))return pending.get(key)!;
  const promise=limited(async()=>{let photo:Photo|null=null;try{photo=await findPhoto(dish.name,dish.veg_type);}catch{cooldown=Date.now()+60000;/* Images never block commerce */}
    await ImageCache.updateOne({key},{$set:{photo,expires:new Date(Date.now()+(photo?config.IMAGE_CACHE_HOURS*3600000:900000))}},{upsert:true});return photo;});
  pending.set(key,promise);try{return await promise;}finally{pending.delete(key);}
}
export async function photos(ids:string[]){
  const dishes=await Dish.find({id:{$in:ids}}).lean();
  return Object.fromEntries(await Promise.all(dishes.map(async d=>[d.id,await photoFor(d)])));
}
