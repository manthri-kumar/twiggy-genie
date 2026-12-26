import {config} from './config.js';
import {distanceKm,Fault} from './domain.js';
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
