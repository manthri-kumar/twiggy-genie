import {config} from './config.js';
import {distanceKm,Fault,deliveryCity,type Profile} from './domain.js';
export type Point={lat:number;lng:number};
export type Route={source:'road'|'approximate';distanceKm:number;travelMinutes:number;polyline:string|null;notice:string};
export async function googleJson(url:string,body?:unknown){
  const response=await fetch(url,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-Goog-Api-Key':config.GOOGLE_MAPS_SERVER_API_KEY!,'X-Goog-FieldMask':'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline'}:undefined,...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw new Fault('MAPS_UNAVAILABLE','Google Maps service unavailable (HTTP '+response.status+'). Manual location and approximate estimates remain available.',503);
  const data=await response.json();
  if(data.status&&data.status!=='OK'&&data.status!=='ZERO_RESULTS')throw new Fault('MAPS_'+String(data.status).replace(/[^A-Z_]/g,''),'Google Maps denied or could not complete this request. Check API permissions and billing.',503);
  return data;
}

const inFlight=new Map<string,Promise<Route>>();
export function approximateRoute(origin:Point,destination:Point):Route{
 const distance=distanceKm(origin.lat,origin.lng,destination.lat,destination.lng);
 return {source:'approximate',distanceKm:Math.round(distance*10)/10,travelMinutes:Math.ceil(distance/config.DELIVERY_SPEED_KMH*60),polyline:null,notice:'Approximate straight-line estimate. Delivery is simulated.'};
}
export async function routeBetween(origin:Point,destination:Point):Promise<Route>{
 if(!config.GOOGLE_MAPS_SERVER_API_KEY)return approximateRoute(origin,destination);
 const key=[origin.lat,origin.lng,destination.lat,destination.lng].join('|');
 if(inFlight.has(key))return inFlight.get(key)!;
 const run=(async()=>{try{
   const data=await googleJson('https://routes.googleapis.com/directions/v2:computeRoutes',{origin:{location:{latLng:{latitude:origin.lat,longitude:origin.lng}}},destination:{location:{latLng:{latitude:destination.lat,longitude:destination.lng}}},travelMode:'DRIVE',routingPreference:'TRAFFIC_UNAWARE',computeAlternativeRoutes:false,units:'METRIC'});
   const r=data.routes?.[0];if(!r)throw Error('No route');
   return {source:'road' as const,distanceKm:r.distanceMeters/1000,travelMinutes:Math.ceil(Number(r.duration.replace('s',''))/60),polyline:r.polyline?.encodedPolyline??null,notice:'Google road estimate. Delivery is simulated.'};
 }catch{return approximateRoute(origin,destination);}})();
 inFlight.set(key,run);try{return await run;}finally{inFlight.delete(key);}
}

export function googleLocation(r:any){
  const parts=r.address_components??[];
  const part=(type:string)=>parts.find((c:any)=>c.types.includes(type));
  if(part('country')?.short_name!=='IN')return null;
  const city=part('locality')?.long_name??part('postal_town')?.long_name??part('administrative_area_level_3')?.long_name??part('administrative_area_level_2')?.long_name??part('sublocality')?.long_name??part('administrative_area_level_1')?.long_name??'India';
  const location={address:r.formatted_address,placeId:r.place_id,lat:r.geometry.location.lat,lng:r.geometry.location.lng,city,state:part('administrative_area_level_1')?.long_name??'',postalCode:part('postal_code')?.long_name??'',countryCode:'IN' as const,source:'google'};
  const service=deliveryCity(location);return {...location,serviceCity:service,supported:!!service};
}
async function geocodeRequest(input:{query?:string;lat?:number;lng?:number;placeId?:string}){
  if(!config.GOOGLE_MAPS_SERVER_API_KEY)throw new Fault('MAPS_NOT_CONFIGURED','Google Maps server key is not configured. Enter your location manually.',503);
  const url=new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('key',config.GOOGLE_MAPS_SERVER_API_KEY);
  if(input.placeId)url.searchParams.set('place_id',input.placeId);
  else if(input.lat!==undefined&&input.lng!==undefined)url.searchParams.set('latlng',input.lat+','+input.lng);
  else {url.searchParams.set('address',input.query??'');url.searchParams.set('components','country:IN');}
  const data=await googleJson(url.href);
  const results=(data.results??[]).slice(0,5).map(googleLocation).filter(Boolean);
  if(!results.length&&data.results?.length)throw new Fault('OUTSIDE_INDIA','Only addresses in India can be saved.');
  return results;
}

export async function displayLocation(p:Profile):Promise<Profile>{
 if(p.locationSource!=='google'||!p.placeId||p.locationExpiresAt&&Date.parse(p.locationExpiresAt)<=Date.now())return p;
 try{const fresh=(await geocode({placeId:p.placeId}))[0];if(fresh)return {...p,city:fresh.city,state:fresh.state,postalCode:fresh.postalCode,streetAddress:fresh.address,address:[p.apartment||(p.landmark?undefined:p.locationNotes),fresh.address,p.landmark].filter(Boolean).join(', ')};}catch{/* Coordinates and owned notes remain usable when labels cannot refresh. */}
 return p;
}

const geocodingRequests=new Map<string,Promise<any[]>>();
export async function geocode(input:{query?:string;lat?:number;lng?:number;placeId?:string}){
 const key=JSON.stringify(input);if(geocodingRequests.has(key))return geocodingRequests.get(key)!;
 const run=geocodeRequest(input);geocodingRequests.set(key,run);try{return await run;}finally{geocodingRequests.delete(key);}
}
