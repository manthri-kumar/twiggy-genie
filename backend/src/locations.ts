import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {Address,Cart,Order,User,Restaurant,Conversation} from './db.js';
import {config} from './config.js';
import {Fault,inIndiaBounds,deliveryCity,currentProfile} from './domain.js';
import {profileOf,cityCentre,viewCart} from './commerce.js';
import mongoose from 'mongoose';
import {geocode,routeBetween,displayLocation} from './maps.js';
export const addressSchema=z.object({label:z.enum(['Home','Work','Other']).default('Home'),city:z.string().trim().min(1).max(150),state:z.string().max(150).default(''),countryCode:z.literal('IN').default('IN'),address:z.string().trim().min(3).max(400),apartment:z.string().max(100).default(''),landmark:z.string().max(100).default(''),postalCode:z.string().regex(/^(?:\d{6})?$/).default(''),lat:z.number().min(-90).max(90).nullable().default(null),lng:z.number().min(-180).max(180).nullable().default(null),placeId:z.string().max(300).optional(),source:z.enum(['manual','gps','google','pin']).default('manual')}).refine(v=>(v.lat===null)===(v.lng===null),'Provide both coordinates');
export {geocode,googleLocation} from './maps.js';
function publicAddress(a:any){const service=deliveryCity({...a,lat:a.lat??null,lng:a.lng??null});return {...a,serviceCity:service,supported:!!service};}
async function resolveAddress(a:any){if(a.source==='google'&&a.placeId){try{const fresh=(await geocode({placeId:a.placeId}))[0];if(fresh)return publicAddress({...a,city:fresh.city,state:fresh.state,postalCode:fresh.postalCode,address:fresh.address});}catch{/* Display the owned label if Google cannot refresh. */}}return publicAddress(a);}
export async function locationProfile(user:string){return displayLocation(await profileOf(user));}
export async function addresses(user:string){return Promise.all((await Address.find({user,$or:[{expires:{$exists:false}},{expires:{$gt:new Date()}}]}).sort({updatedAt:-1}).lean()).map(resolveAddress));}
export async function saveAddress(user:string,input:unknown,id?:string){
  const value=addressSchema.parse(input);let freshLocation:any;
  if(value.source==='google'||value.source!=='manual'&&config.GOOGLE_MAPS_SERVER_API_KEY){
    const matches=await geocode(value.placeId?{placeId:value.placeId}:{lat:value.lat??undefined,lng:value.lng??undefined});
    const fresh=matches[0];if(!fresh)throw new Fault('ADDRESS_UNAVAILABLE','Choose an address in India again.');
    value.lat=fresh.lat;value.lng=fresh.lng;value.placeId=fresh.placeId;value.address=fresh.address;value.city=fresh.city;value.state=fresh.state;value.postalCode=fresh.postalCode;value.source='google';freshLocation=fresh;
  }
  if(value.lat!==null&&!inIndiaBounds(value.lat,value.lng!))throw new Fault('UNSUPPORTED_LOCATION','Only addresses in India can be saved.');
  const expires=value.source==='google'?new Date(Date.now()+29*86400000):undefined;
  const storage=value.source==='google'?{...value,city:'India',state:'',postalCode:'',address:'Confirmed map pin',googleTextTransient:true}:value;
  const display=(a:any)=>publicAddress(freshLocation?{...a,city:freshLocation.city,state:freshLocation.state,postalCode:freshLocation.postalCode,address:freshLocation.address}:a);
  if(id){const found=await Address.findOneAndUpdate({id,user},{$set:{...storage,...(expires?{expires}:{})},...(!expires?{$unset:{expires:1}}:{})},{returnDocument:'after'}).lean();if(!found)throw new Fault('NOT_FOUND','Address not found',404);return display(found);}
  return display((await Address.create({...storage,id:randomUUID(),user,expires})).toObject());
}
export async function selectAddress(user:string,id:string){
  const s=await mongoose.startSession();
  try{await s.withTransaction(async()=>{
    const a=await Address.findOne({id,user}).session(s).lean();
    if(!a||a.expires&&a.expires<=new Date())throw new Fault('NOT_FOUND','Address expired or was not found. Select it again.',404);
    const u=await User.findById(user).session(s).lean();if(!u)throw new Fault('UNAUTHORIZED','User not found',401);const p=currentProfile(u.profile);
    const notes=[a.apartment,a.landmark].filter(Boolean).join(', ');
    const address=a.source==='google'?(notes||'Confirmed map pin'):[a.apartment,a.address,a.landmark].filter(Boolean).join(', ');
    const location={lat:a.lat??null,lng:a.lng??null,city:a.city,state:a.state??'',postalCode:a.postalCode??'',countryCode:'IN',address,streetAddress:a.source==='google'?'':a.address,apartment:a.apartment??'',landmark:a.landmark??'',locationNotes:notes,googleTextTransient:a.source==='google',locationSource:a.source,placeId:a.placeId,locationExpiresAt:a.expires?.toISOString()};
    await User.updateOne({_id:user},{$set:{profile:{...p,...location}}},{session:s});
    await Cart.updateOne({user},{$inc:{version:1}},{session:s});
  });}finally{await s.endSession();}
  return {profile:await locationProfile(user),cart:await viewCart(user)};
}
export async function deleteAddress(user:string,id:string){const r=await Address.deleteOne({id,user});if(!r.deletedCount)throw new Fault('NOT_FOUND','Address not found',404);return {deleted:true};}
export async function purgeExpiredLocations(){
  const legacy=await User.find({'profile.locationSource':'google','profile.googleTextTransient':{$ne:true}}).limit(200).lean();
  for(const u of legacy){const a=await Address.findOne({user:String(u._id),placeId:u.profile.placeId}).lean();const notes=[a?.apartment,a?.landmark].filter(Boolean).join(', ');const labels=[u.profile.address,a?.address,[a?.apartment,a?.address,a?.landmark].filter(Boolean).join(', ')].filter(Boolean);
    const conversations=await Conversation.find({user:String(u._id)}).lean();for(const conv of conversations){const messages=(conv.messages??[]).map((m:any)=>({...m,...(Array.isArray(m.traces)?{traces:m.traces.map((t:any)=>t.name==='preview_order'&&labels.includes(t.data?.address)?{...t,data:{...t.data,address:'Delivery address shown in checkout'}}:t)}:{})}));await Conversation.updateOne({id:conv.id},{$set:{messages}});}
    await User.updateOne({_id:u._id},{$set:{'profile.city':'India','profile.state':'','profile.postalCode':'','profile.streetAddress':'','profile.address':notes||'Confirmed map pin','profile.locationNotes':notes,'profile.apartment':a?.apartment??'','profile.landmark':a?.landmark??'','profile.googleTextTransient':true}});}
  await Address.updateMany({source:'google',googleTextTransient:{$ne:true}},{$set:{city:'India',state:'',postalCode:'',address:'Confirmed map pin',googleTextTransient:true}});
  await Order.updateMany({'snapshot.locationExpiresAt':{$exists:true},'snapshot.googleTextTransient':{$ne:true}},{$set:{'snapshot.address':'Confirmed map pin','snapshot.googleTextTransient':true}});
  const now=new Date().toISOString();
  await User.updateMany({'profile.locationExpiresAt':{$lte:now}},{$set:{'profile.lat':null,'profile.lng':null,'profile.address':'','profile.city':'Location expired','profile.state':'','profile.postalCode':''},$unset:{'profile.placeId':1,'profile.locationExpiresAt':1},$inc:{'locationRevision':1}});
  await Order.updateMany({'snapshot.locationExpiresAt':{$lte:now}},{$set:{'snapshot.address':'Map-derived address expired'},$unset:{'snapshot.delivery':1,'snapshot.locationExpiresAt':1}});
}

export async function routeFor(user:string,restaurantId:string,recorded?:{lat:number;lng:number;city:string;confirmed?:boolean}){
  const [p,r]=await Promise.all([profileOf(user),Restaurant.findOne({id:restaurantId}).lean()]);
  if(!r)throw new Fault('NOT_FOUND','Restaurant not found',404);
  const service=deliveryCity(p);if(!recorded&&!service)throw new Fault('SERVICE_UNAVAILABLE','Your address is saved, but delivery is not available here yet.');
  const destination=recorded??{lat:p.lat??cityCentre(service!)[0],lng:p.lng??cityCentre(service!)[1],city:service,confirmed:p.lat!==null};
  if(!destination.city)throw new Fault('SERVICE_UNAVAILABLE','Your address is saved, but delivery is not available here yet.');
  if(r.city!==destination.city)throw new Fault('CITY_MISMATCH','Restaurant is outside the delivery city');
  const origin={lat:r.lat,lng:r.lng};
  return {...await routeBetween(origin,destination),origin,destination,destinationApproximate:!destination.confirmed};
}
