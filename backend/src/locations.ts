import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {Address,Cart,Order,User,Restaurant} from './db.js';
import {config} from './config.js';
import {citySchema,Fault,distanceKm} from './domain.js';
import {profileOf,cityCentre,viewCart} from './commerce.js';
import mongoose from 'mongoose';
import {googleJson,routeBetween} from './maps.js';
export const addressSchema=z.object({label:z.enum(['Home','Work','Other']).default('Home'),city:citySchema,address:z.string().trim().min(3).max(400),apartment:z.string().max(100).default(''),landmark:z.string().max(100).default(''),postalCode:z.string().max(12).default(''),lat:z.number().min(-90).max(90).nullable().default(null),lng:z.number().min(-180).max(180).nullable().default(null),placeId:z.string().max(300).optional(),source:z.enum(['manual','gps','google','pin']).default('manual')}).refine(v=>(v.lat===null)===(v.lng===null),'Provide both coordinates');
export function serviceCity(parts:{long_name:string;types:string[]}[]){
  const names=parts.filter(p=>p.types.some(t=>['locality','administrative_area_level_2','administrative_area_level_3'].includes(t))).map(p=>p.long_name.toLowerCase());
  return Object.entries({Bengaluru:['bengaluru','bangalore'],Mumbai:['mumbai','bombay'],Delhi:['delhi','new delhi'],Hyderabad:['hyderabad'],Chennai:['chennai','madras'],Pune:['pune']}).find(([,aliases])=>aliases.some(a=>names.includes(a)))?.[0]??null;
}
export async function geocode(input:{query?:string;lat?:number;lng?:number;placeId?:string}){
  if(!config.GOOGLE_MAPS_SERVER_API_KEY)throw new Fault('MAPS_NOT_CONFIGURED','Google Maps server key is not configured. Enter your location manually.',503);
  const url=new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('key',config.GOOGLE_MAPS_SERVER_API_KEY);
  if(input.placeId)url.searchParams.set('place_id',input.placeId);
  else if(input.lat!==undefined&&input.lng!==undefined)url.searchParams.set('latlng',input.lat+','+input.lng);
  else url.searchParams.set('address',input.query??'');
  const data=await googleJson(url.href);
  return (data.results??[]).slice(0,5).map((r:any)=>({address:r.formatted_address,placeId:r.place_id,lat:r.geometry.location.lat,lng:r.geometry.location.lng,city:serviceCity(r.address_components),postalCode:r.address_components.find((c:any)=>c.types.includes('postal_code'))?.long_name??'',source:'google',supported:!!serviceCity(r.address_components)}));
}
export async function addresses(user:string){return Address.find({user,$or:[{expires:{$exists:false}},{expires:{$gt:new Date()}}]}).sort({updatedAt:-1}).lean();}
export async function saveAddress(user:string,input:unknown,id?:string){
  const value=addressSchema.parse(input);
  if(value.source==='google'){
    const matches=await geocode(value.placeId?{placeId:value.placeId}:{lat:value.lat??undefined,lng:value.lng??undefined});
    const fresh=matches.find((r:any)=>r.city===value.city);if(!fresh)throw new Fault('UNSUPPORTED_LOCATION','Select a supported Google location again.');
    value.lat=fresh.lat;value.lng=fresh.lng;value.placeId=fresh.placeId;value.address=fresh.address;
  }
  if(value.lat!==null&&distanceKm(value.lat,value.lng!,...cityCentre(value.city))>65)throw new Fault('UNSUPPORTED_LOCATION','Twiggy is not available at this location yet.');
  const expires=value.source==='google'?new Date(Date.now()+29*86400000):undefined;
  if(id){const found=await Address.findOneAndUpdate({id,user},{$set:{...value,...(expires?{expires}:{})},...(!expires?{$unset:{expires:1}}:{})},{returnDocument:'after'}).lean();if(!found)throw new Fault('NOT_FOUND','Address not found',404);return found;}
  return (await Address.create({...value,id:randomUUID(),user,expires})).toObject();
}
export async function selectAddress(user:string,id:string){
  const s=await mongoose.startSession();
  try{await s.withTransaction(async()=>{
    const a=await Address.findOne({id,user}).session(s).lean();
    if(!a||a.expires&&a.expires<=new Date())throw new Fault('NOT_FOUND','Address expired or was not found. Select it again.',404);
    const p=await profileOf(user);
    const address=[a.apartment,a.address,a.landmark].filter(Boolean).join(', ');
    const location={lat:a.lat??null,lng:a.lng??null,city:a.city,address,locationSource:a.source,placeId:a.placeId,locationExpiresAt:a.expires?.toISOString()};
    await User.updateOne({_id:user},{$set:{profile:{...p,...location}}},{session:s});
    await Cart.updateOne({user},{$inc:{version:1}},{session:s});
  });}finally{await s.endSession();}
  return {profile:await profileOf(user),cart:await viewCart(user)};
}
export async function deleteAddress(user:string,id:string){const r=await Address.deleteOne({id,user});if(!r.deletedCount)throw new Fault('NOT_FOUND','Address not found',404);return {deleted:true};}
export async function purgeExpiredLocations(){
  const now=new Date().toISOString();
  await User.updateMany({'profile.locationExpiresAt':{$lte:now}},{$set:{'profile.lat':null,'profile.lng':null,'profile.address':''},$unset:{'profile.placeId':1,'profile.locationExpiresAt':1},$inc:{'locationRevision':1}});
  await Order.updateMany({'snapshot.locationExpiresAt':{$lte:now}},{$set:{'snapshot.address':'Map-derived address expired'},$unset:{'snapshot.delivery':1,'snapshot.locationExpiresAt':1}});
}

export async function routeFor(user:string,restaurantId:string,recorded?:{lat:number;lng:number;city:string;confirmed?:boolean}){
  const [p,r]=await Promise.all([profileOf(user),Restaurant.findOne({id:restaurantId}).lean()]);
  if(!r)throw new Fault('NOT_FOUND','Restaurant not found',404);
  const destination=recorded??{lat:p.lat??cityCentre(p.city)[0],lng:p.lng??cityCentre(p.city)[1],city:p.city,confirmed:p.lat!==null};
  if(r.city!==destination.city)throw new Fault('CITY_MISMATCH','Restaurant is outside the delivery city');
  const origin={lat:r.lat,lng:r.lng};
  return {...await routeBetween(origin,destination),origin,destination,destinationApproximate:!destination.confirmed};
}
