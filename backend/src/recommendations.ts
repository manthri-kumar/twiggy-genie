import {randomUUID} from 'node:crypto';
import {profileOf,search,cityCentre} from './commerce.js';
import type {Profile} from './domain.js';

const weatherLabels:Record<number,string>={0:'clear skies',1:'mostly clear',2:'partly cloudy',3:'cloudy',45:'foggy',51:'light drizzle',53:'drizzle',61:'light rain',63:'rainy',65:'heavy rain',71:'snowy',80:'rain showers',95:'thunderstorm'};
const weatherCache=new Map<string,{expires:number;value:any}>();
export async function weatherForCoordinates(lat:number,lng:number){
  if(!Number.isFinite(lat)||!Number.isFinite(lng))return null;
  const key=`${lat.toFixed(3)},${lng.toFixed(3)}`,cached=weatherCache.get(key);
  if(cached&&cached.expires>Date.now())return cached.value;
  try {
    const params=new URLSearchParams({latitude:String(lat),longitude:String(lng),current:'temperature_2m,weather_code',timezone:'auto'});
    const r=await fetch(`https://api.open-meteo.com/v1/forecast?${params}`,{signal:AbortSignal.timeout(12000),headers:{accept:'application/json'}});
    if(!r.ok)return null;
    const d=await r.json() as any,code=Number(d.current?.weather_code),value={temperatureC:d.current?.temperature_2m??null,code:Number.isFinite(code)?code:null,label:weatherLabels[code]??'current conditions'};
    weatherCache.set(key,{expires:Date.now()+5*60_000,value});return value;
  } catch{return null;}
}
export async function contextualRecommendations(user:string){
  const p=await profileOf(user) as Profile;const now=new Date();const hour=now.getHours();
  const timeOfDay=hour<11?'breakfast':hour<16?'lunch':hour<19?'snack':'dinner';
  const centre=cityCentre(p.city)??[0,0];
  const [lat,lng]=p.lat!==null&&p.lng!==null?[p.lat,p.lng]:centre;
  const conditions=await weatherForCoordinates(lat,lng);const rows=await search(user,{limit:6,sort:'rating'},'browse');
  const rainy=!!conditions?.label&&/rain|drizzle|thunder/i.test(conditions.label);
  const items=[...rows.items].sort((a:any,b:any)=>rainy?(a.dish.prep_minutes-b.dish.prep_minutes):(b.dish.rating-a.dish.rating));
  const reason=rainy?`Rainy ${timeOfDay} picks for ${p.city}`:`${timeOfDay[0].toUpperCase()+timeOfDay.slice(1)} picks for ${p.city}`;
  return {id:randomUUID(),timeOfDay,city:p.city,coordinates:{lat,lng},weather:conditions,reason,weatherPolicy:rainy?'Prioritized shorter-prep compatible dishes for wet weather.':'Prioritized highest-rated compatible dishes for current conditions.',items};
}
