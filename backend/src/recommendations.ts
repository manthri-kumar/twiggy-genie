import {randomUUID} from 'node:crypto';
import {profileOf,search,cityCentre} from './commerce.js';
import type {Profile} from './domain.js';

const weatherLabels:Record<number,string>={0:'clear skies',1:'mostly clear',2:'partly cloudy',3:'cloudy',45:'foggy',51:'light drizzle',53:'drizzle',61:'light rain',63:'rainy',65:'heavy rain',71:'snowy',80:'rain showers',95:'thunderstorm'};
async function weather(lat:number,lng:number){
  try {const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code`,{signal:AbortSignal.timeout(5000)});if(!r.ok)return null;const d=await r.json() as any;return {temperatureC:d.current?.temperature_2m??null,code:d.current?.weather_code??null,label:weatherLabels[d.current?.weather_code]??'current conditions'};}
  catch{return null;}
}
export async function contextualRecommendations(user:string){
  const p=await profileOf(user) as Profile;const now=new Date();const hour=now.getHours();
  const timeOfDay=hour<11?'breakfast':hour<16?'lunch':hour<19?'snack':'dinner';
  const centre=cityCentre(p.city)??[0,0];
  const [lat,lng]=p.lat!==null&&p.lng!==null?[p.lat,p.lng]:centre;
  const conditions=await weather(lat,lng);const rows=await search(user,{limit:6,sort:'rating'},'browse');
  const reason=conditions?.label&&/rain|drizzle|thunder/i.test(conditions.label)?`Rainy ${timeOfDay} picks for ${p.city}`:`${timeOfDay[0].toUpperCase()+timeOfDay.slice(1)} picks for ${p.city}`;
  return {id:randomUUID(),timeOfDay,city:p.city,weather:conditions,reason,items:rows.items};
}
