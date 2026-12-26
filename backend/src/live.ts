import {z} from 'zod';
import {User} from './db.js';
import {config} from './config.js';
import {Fault,currentProfile,distanceKm,inIndiaBounds} from './domain.js';
import {geocode,routeBetween,type Point} from './maps.js';

export const liveQuery=z.object({radiusKm:z.number().min(.5).max(20).default(5),query:z.string().trim().max(120).default(''),area:z.string().trim().min(2).max(120).optional(),vegetarian:z.boolean().default(false),openNow:z.boolean().default(false),minRating:z.number().min(0).max(5).default(0),sort:z.enum(['distance','rating']).default('distance'),limit:z.number().int().min(1).max(20).default(20)});
export const placeId=z.string().regex(/^[A-Za-z0-9_-]{3,200}$/);
export const photoName=z.string().max(3000).regex(/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/);
const fields=['id','displayName','formattedAddress','addressComponents','location','types','primaryType','primaryTypeDisplayName','rating','userRatingCount','businessStatus','currentOpeningHours.openNow','priceLevel','googleMapsUri','photos'];
const requests=new Map<string,Promise<any>>();let blockedUntil=0;
export function safeUrl(value:unknown){try{if(typeof value!=='string')return null;const u=new URL(value.startsWith('//')?'https:'+value:value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null;}catch{return null;}}
async function googlePlaces(path:string,mask?:string,body?:unknown){
 if(!config.GOOGLE_MAPS_SERVER_API_KEY)throw new Fault('LIVE_NOT_CONFIGURED','Live Google Places discovery is unavailable. The Twiggy catalogue remains available.',503);
 if(blockedUntil>Date.now())throw new Fault('LIVE_RATE_LIMIT','Google Places is temporarily rate limited. Please wait before refreshing.',429);
 const key=path+'|'+JSON.stringify(body??null)+'|'+mask;if(requests.has(key))return requests.get(key)!;
 const run=(async()=>{const response=await fetch('https://places.googleapis.com/v1/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Goog-Api-Key':config.GOOGLE_MAPS_SERVER_API_KEY!,...(mask?{'X-Goog-FieldMask':mask}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
  if(response.status===429){const wait=Number(response.headers.get('retry-after'));blockedUntil=Date.now()+(Number.isFinite(wait)&&wait>0?wait*1000:60000);throw new Fault('LIVE_RATE_LIMIT','Google Places quota is temporarily unavailable. No results have been invented; try again later.',429);}
  if(!response.ok){const error=await response.json().catch(()=>({}));const status=String(error.error?.details?.find((d:any)=>d.reason)?.reason??error.error?.status??'UNAVAILABLE').replace(/[^A-Z_]/g,'');throw new Fault('LIVE_'+status,'Google Places could not complete this request (HTTP '+response.status+'). Check server-key API permissions or try later.',503);}
  return response.json();})();requests.set(key,run);try{return await run;}finally{requests.delete(key);}
}
async function liveUser(user:string){
 const u=await User.findById(user).lean();if(!u)throw new Fault('UNAUTHORIZED','User not found',401);
 if(u.eval)throw new Fault('ASSESSMENT_MODE','Google live discovery is disabled for assessment sessions. Use the official catalogue.');
 return currentProfile(u.profile);
}
async function context(user:string,area?:string){
 const p=await liveUser(user);
 if(area){const r=(await geocode({query:area+' India'}))[0];if(!r)throw new Fault('LOCATION_NOT_FOUND','No matching Indian location was found.');return {origin:{lat:r.lat,lng:r.lng},label:'Requested area: '+area};}
 if(p.lat===null||p.lng===null)throw new Fault('LOCATION_REQUIRED','Confirm a delivery address, GPS location or map pin to find real restaurants nearby.');
 return {origin:{lat:p.lat,lng:p.lng},label:'Confirmed delivery location'};
}
export function publicPlace(p:any,origin:Point|null){
 const country=p.addressComponents?.find((c:any)=>c.types?.includes('country'))?.shortText;
 const lat=p.location?.latitude,lng=p.location?.longitude;
 if(country!=='IN'||!Number.isFinite(lat)||!Number.isFinite(lng)||!inIndiaBounds(lat,lng)||!p.id||!p.displayName?.text)return null;
 const types=Array.isArray(p.types)?p.types:[],photo=p.photos?.find((r:any)=>photoName.safeParse(r.name).success);
 return {id:p.id,name:String(p.displayName.text).slice(0,250),address:p.formattedAddress??null,lat,lng,distanceKm:origin?Math.round(distanceKm(origin.lat,origin.lng,lat,lng)*100)/100:null,rating:typeof p.rating==='number'?p.rating:null,reviewCount:typeof p.userRatingCount==='number'?p.userRatingCount:null,category:p.primaryTypeDisplayName?.text??p.primaryType?.replaceAll('_',' ')??null,types,vegetarianListed:types.includes('vegetarian_restaurant')||types.includes('vegan_restaurant'),openNow:typeof p.currentOpeningHours?.openNow==='boolean'?p.currentOpeningHours.openNow:null,businessStatus:p.businessStatus??null,priceLevel:p.priceLevel??null,mapsUrl:safeUrl(p.googleMapsUri),website:safeUrl(p.websiteUri),phone:typeof p.nationalPhoneNumber==='string'&&/^[+\d ()-]{6,30}$/.test(p.nationalPhoneNumber)?p.nationalPhoneNumber:null,hours:p.regularOpeningHours?.weekdayDescriptions??[],photo:photo?{name:photo.name,authors:(photo.authorAttributions??[]).map((a:any)=>({name:String(a.displayName??'').slice(0,200),url:safeUrl(a.uri)}))}:null,source:'google_places',external:true,canOrder:false,notice:'External restaurant. No Twiggy menu, allergen data or ordering integration is available.'};
}
export async function searchLive(user:string,input:unknown){
 const q=liveQuery.parse(input),{origin,label}=await context(user,q.area);const radius=q.radiusKm*1000;
 const mask=fields.map(f=>'places.'+f).join(',');let data:any;
 if(q.query||q.area){data=await googlePlaces('places:searchText',mask,{textQuery:(q.query||'restaurants')+(q.area?' in '+q.area+' India':''),includedType:q.vegetarian?'vegetarian_restaurant':'restaurant',strictTypeFiltering:true,pageSize:20,regionCode:'IN',locationBias:{circle:{center:{latitude:origin.lat,longitude:origin.lng},radius}},...(q.openNow?{openNow:true}:{})});}
 else data=await googlePlaces('places:searchNearby',mask,{includedTypes:q.vegetarian?['vegetarian_restaurant','vegan_restaurant']:['restaurant'],maxResultCount:20,rankPreference:q.sort==='rating'?'POPULARITY':'DISTANCE',locationRestriction:{circle:{center:{latitude:origin.lat,longitude:origin.lng},radius}}});
 const restaurants=(data.places??[]).map((p:any)=>publicPlace(p,origin)).filter((p:any)=>p&&p.distanceKm<=q.radiusKm&&(!q.vegetarian||p.vegetarianListed)&&(!q.openNow||p.openNow===true)&&(q.minRating===0||p.rating!==null&&p.rating>=q.minRating));
 restaurants.sort((a:any,b:any)=>q.sort==='rating'?(b.rating??-1)-(a.rating??-1):a.distanceKm-b.distanceKm);
 return {source:'google_places',external:true,canOrder:false,origin,locationLabel:label,radiusKm:q.radiusKm,request:q,restaurants:restaurants.slice(0,q.limit),returned:Math.min(restaurants.length,q.limit),notice:'Live Google Maps results, up to 20 per request. Distances are straight-line estimates. Ratings and vegetarian categories do not establish ingredient or allergen safety. No delivery availability or menu prices are implied.'};
}
export async function detailLive(user:string,id:string){
 placeId.parse(id);const profile=await liveUser(user);const origin=profile.lat!==null&&profile.lng!==null?{lat:profile.lat,lng:profile.lng}:null;const p=publicPlace(await googlePlaces('places/'+id,[...fields,'websiteUri','nationalPhoneNumber','regularOpeningHours.weekdayDescriptions'].join(',')),origin);if(!p)throw new Fault('LIVE_NOT_FOUND','This Indian restaurant could not be verified.',404);return {restaurant:p,source:'google_places'};
}
export async function routeLive(user:string,id:string){const {origin}=await context(user);const {restaurant}=await detailLive(user,id);return {...await routeBetween(origin,{lat:restaurant.lat,lng:restaurant.lng}),origin,destination:{lat:restaurant.lat,lng:restaurant.lng},isDeliveryEta:false,notice:'Driving travel estimate only, not a food delivery ETA. This restaurant has no Twiggy ordering integration.'};}
export async function photoLive(user:string,name:string){await liveUser(user);photoName.parse(name);const data=await googlePlaces(name+'/media?maxWidthPx=640&maxHeightPx=480&skipHttpRedirect=true');const url=safeUrl(data.photoUri);if(!url||!(new URL(url).hostname==='googleusercontent.com'||new URL(url).hostname.endsWith('.googleusercontent.com'))||url.includes(config.GOOGLE_MAPS_SERVER_API_KEY!))throw new Fault('LIVE_PHOTO_UNAVAILABLE','Google did not return a safe photo URL.',503);return {url};}
