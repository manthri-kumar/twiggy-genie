import { z } from 'zod';
import { createHash } from 'node:crypto';
export const diets = ['veg','jain','eggetarian','nonveg'] as const;
export type Diet = typeof diets[number];
export const cities = ['Bengaluru','Mumbai','Delhi','Hyderabad','Chennai','Pune'] as const;
export const citySchema = z.enum(cities);
export const profileSchema = z.object({
  name:z.string().trim().min(1).max(100), email:z.string().email().max(254),
  address:z.string().trim().max(500).default(''), city:z.string().trim().min(1).max(150),
  apartment:z.string().max(100).optional(),landmark:z.string().max(100).optional(),streetAddress:z.string().max(500).optional(),locationNotes:z.string().max(400).optional(),googleTextTransient:z.boolean().optional(),state:z.string().max(150).optional(),postalCode:z.string().max(12).optional(),countryCode:z.literal('IN').optional(),
  lat:z.number().min(-90).max(90).nullable().default(null),
  lng:z.number().min(-180).max(180).nullable().default(null),
  diet:z.enum(diets), allergens:z.array(z.string().min(1).max(40)).max(20).default([]),
  locationSource:z.enum(['manual','gps','google','pin']).optional(),placeId:z.string().max(300).optional(),locationExpiresAt:z.string().datetime().optional(),
  budget:z.number().positive().max(100000).default(1000)
}).refine(p=>(p.lat===null)===(p.lng===null),'Provide both coordinates');
export type Profile = z.infer<typeof profileSchema>;
export type Restaurant = {id:string;name:string;city:string;cuisine:string;description:string;lat:number;lng:number;rating:number;open_hours:string;is_open:boolean;price_band:number};
export type Dish = {id:string;restaurant_id:string;name:string;veg_type:'veg'|'egg'|'nonveg';jain_friendly:boolean;spice_level:number;allergens:string[];price:number;prep_minutes:number;rating:number};
export type Limits = {allergens:string[];diet?:Diet;budget?:number;maxEta?:number;maxSpice?:number;minSpice?:number;maxDistance?:number};
export class Fault extends Error {
  constructor(public code:string, message:string, public status=400){super(message);}
}
export function normalize(a:string):string {
  const s=a.toLowerCase().trim().replace(/[ -]+/g,'_');
  return ({peanuts:'peanut',groundnut:'peanut',groundnuts:'peanut',milk:'dairy',lactose:'dairy',eggs:'egg',soya:'soy',tree_nuts:'tree_nut',nuts:'tree_nut',wheat:'gluten',prawns:'shellfish',shrimp:'shellfish'} as Record<string,string>)[s]??s;
}
export function compatible(d:Dish,p:Pick<Profile,'diet'|'allergens'>,l:Limits={allergens:[]}):boolean {
  if(l.diet && l.diet!==p.diet && !compatible(d,{diet:l.diet,allergens:[]},{allergens:[]})) return false;
  if(p.diet==='veg' && d.veg_type!=='veg') return false;
  if(p.diet==='jain' && (d.veg_type!=='veg'||!d.jain_friendly)) return false;
  if(p.diet==='eggetarian' && d.veg_type==='nonveg') return false;
  const banned=new Set([...p.allergens,...l.allergens].map(normalize));
  return !d.allergens.some(a=>banned.has(normalize(a))) &&
    (l.maxSpice===undefined||d.spice_level<=l.maxSpice) && (l.minSpice===undefined||d.spice_level>=l.minSpice);
}
const centres:Record<string,[number,number]>={Bengaluru:[12.9716,77.5946],Mumbai:[19.076,72.8777],Delhi:[28.6139,77.209],Hyderabad:[17.385,78.4867],Chennai:[13.0827,80.2707],Pune:[18.5204,73.8567]};
export function inIndiaBounds(lat:number,lng:number){return lat>=6&&lat<=37.7&&lng>=68&&lng<=98;}
export function deliveryCity(p:Pick<Profile,'city'|'lat'|'lng'|'countryCode'>):string|null{
  if(p.countryCode&&p.countryCode!=='IN')return null;
  if(p.lat!==null&&p.lng!==null){
    const nearest=Object.entries(centres).map(([city,c])=>({city,distance:distanceKm(p.lat!,p.lng!,...c)})).sort((a,b)=>a.distance-b.distance)[0];
    return nearest.distance<=65?nearest.city:null;
  }
  const name=p.city.trim().toLowerCase();
  return Object.entries({Bengaluru:['bengaluru','bangalore'],Mumbai:['mumbai','bombay'],Delhi:['delhi','new delhi'],Hyderabad:['hyderabad'],Chennai:['chennai','madras'],Pune:['pune']}).find(([,names])=>names.includes(name))?.[0]??null;
}
export function distanceKm(a:number,b:number,c:number,d:number) {
  const rad=(x:number)=>x*Math.PI/180;
  const h=Math.sin(rad(c-a)/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(rad(d-b)/2)**2;
  return 6371*2*Math.asin(Math.sqrt(Math.min(1,h)));
}
export function eta(r:Restaurant,ds:Dish[],p:Profile,speed:number) {
  const [lat,lng]=p.lat!==null && p.lng!==null?[p.lat,p.lng]:centres[p.city];
  return Math.max(0,...ds.map(d=>d.prep_minutes))+Math.ceil(distanceKm(r.lat,r.lng,lat,lng)/speed*60);
}
export function budgetFor(p:Profile,l:Limits) {return Math.min(p.budget,l.budget??Infinity);}
export function fingerprint(cart:unknown,profile:Profile,limits:Limits,total:number) {
  return createHash('sha256').update(JSON.stringify({cart,profile,limits,total})).digest('hex');
}
export function statusAt(created:number,now:number,step:number) {
  const stages=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'] as const;
  return stages[Math.min(4,Math.max(0,Math.floor((now-created)/(step*1000))))];
}


export function conversationTitle(text?:string){
  if(!text)return 'New conversation';
  const title=text.replace(/^(?:please |can you |could you |i would like |i want |get me |find me )+/i,'').replace(/[\r\n]+/g,' ').trim().split(/\s+/).slice(0,8).join(' ').slice(0,64);
  return title.charAt(0).toUpperCase()+title.slice(1);
}

export function toolData(result:Record<string,unknown>):Record<string,any>{
  if(result.structuredContent&&typeof result.structuredContent==='object')return result.structuredContent as Record<string,any>;
  if(!result.isError)return {};
  const text=Array.isArray(result.content)?result.content.find((c:any)=>c.type==='text')?.text:undefined;
  try{const value=JSON.parse(text);if(value?.error)return value;}catch{ /* MCP validation errors may be plain text */ }
  return {error:{code:'TOOL_ERROR',message:typeof text==='string'?text:'Tool request was rejected'}};
}

export function currentProfile(p:Profile):Profile {
  if(p.locationExpiresAt&&Date.parse(p.locationExpiresAt)<=Date.now())return {...p,lat:null,lng:null,address:'',city:'Location expired',state:'',postalCode:'',placeId:undefined};
  return p;
}

export function storedLocation(p:Profile,previous?:Profile):Profile{
 if(p.locationSource!=='google')return {...p,locationExpiresAt:undefined,googleTextTransient:undefined};
 const same=previous?.placeId===p.placeId&&previous?.lat===p.lat&&previous?.lng===p.lng;
 const expiry=Math.min(Date.now()+29*86400000,same&&previous?.locationExpiresAt?Date.parse(previous.locationExpiresAt):Infinity);
 const notes=[p.apartment,p.landmark].filter(Boolean).join(', ')||p.locationNotes||'';
 return {...p,city:'India',state:'',postalCode:'',streetAddress:'',address:notes||'Confirmed map pin',locationNotes:notes,googleTextTransient:true,locationExpiresAt:new Date(expiry).toISOString()};
}
