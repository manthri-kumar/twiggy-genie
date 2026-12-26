import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';
import {Cart,Confirmation,Dish as DishModel,Order,Restaurant as RestaurantModel,User} from './db.js';
import {config} from './config.js';
import {routeBetween,displayLocation,type Route} from './maps.js';
import {foodCategory} from './food.js';
import {budgetFor,compatible,eta,distanceKm,currentProfile,deliveryCity,cities,fingerprint,Fault,statusAt,type Dish,type Restaurant,type Profile,type Limits} from './domain.js';
export const cityCentre=(city:string):[number,number]=>({Bengaluru:[12.9716,77.5946],Mumbai:[19.076,72.8777],Delhi:[28.6139,77.209],Hyderabad:[17.385,78.4867],Chennai:[13.0827,80.2707],Pune:[18.5204,73.8567]} as Record<string,[number,number]>)[city];

type Item={dishId:string;quantity:number};
type CartData={items:Item[];version:number;limits:Limits};
const empty=():Limits=>({allergens:[]});
const fail=(code:string,message:string,status=400):never=>{throw new Fault(code,message,status);};
export async function profileOf(user:string):Promise<Profile> {
  const u=await User.findById(user).lean();
  if(!u) return fail('UNAUTHORIZED','User not found',401);
  const p=currentProfile(u.profile as Profile);return {...p,evaluationMode:!!u.eval,serviceCity:deliveryCity(p),deliveryAvailable:!!deliveryCity(p)} as Profile;
}
async function ensureCart(user:string) {
  await Cart.updateOne({user},{$setOnInsert:{items:[],version:0,limits:empty()}},{upsert:true});
}
async function transaction<T>(fn:(session:mongoose.ClientSession)=>Promise<T>):Promise<T> {
  const s=await mongoose.startSession();
  try {let result!:T; await s.withTransaction(async()=>{result=await fn(s);}); return result;}
  finally {await s.endSession();}
}
async function readCart(user:string,s?:mongoose.ClientSession):Promise<CartData> {
  const c=await Cart.findOne({user}).session(s??null).lean();
  if(!c) return {items:[],version:0,limits:empty()};
  const raw=c.limits??{};
  const limits:Limits={allergens:Array.isArray(raw.allergens)?raw.allergens:[]};
  if(raw.diet) limits.diet=raw.diet;
  for(const key of ['budget','maxEta','maxSpice','minSpice','maxDistance'] as const)
    if(typeof raw[key]==='number') limits[key]=raw[key];
  return {items:c.items,version:c.version,limits};
}
async function loadProfile(user:string,s?:mongoose.ClientSession):Promise<Profile> {
  const u=await User.findById(user).session(s??null).lean();
  if(!u) return fail('UNAUTHORIZED','User not found',401);
  return currentProfile(u.profile as Profile);
}
export function publicRestaurant(r:Restaurant) {
  return {id:r.id,name:r.name,city:r.city,cuisine:r.cuisine,rating:r.rating,is_open:r.is_open,price_band:r.price_band,lat:r.lat,lng:r.lng};
}
export async function search(user:string,q:Record<string,any>={},scope:'checkout'|'browse'='checkout') {
  const saved=await profileOf(user); const c=await readCart(user);
  const service=deliveryCity(saved);
  const city=q.city??service;
  if(!service&&scope==='checkout')return fail('SERVICE_UNAVAILABLE','Your address is saved, but food delivery is not available here yet. Explore a supported city in Discover.');
  if(!city)return {total:0,items:[],deliveryAvailable:false,serviceCity:null,supportedCities:cities,scope:'saved_preferences'};
  if(!cities.includes(city as typeof cities[number]))return fail('CITY_MISMATCH','Choose one of the official catalogue cities to explore.');
  if(scope==='checkout'&&city!==service)return fail('CITY_MISMATCH','Restaurant is outside your delivery service area.');
  if(scope==='browse')c.limits=empty();
  const exploring=city!==service;
  const p:Profile={...saved,city,...(exploring?{lat:null,lng:null}:{})};
  const rf:Record<string,any>={city,is_open:q.available??true};
  if(q.restaurantName) rf.name={$regex:escapeRegex(q.restaurantName),$options:'i'};
  if(q.cuisine) rf.cuisine={$regex:'^'+escapeRegex(q.cuisine)+'$',$options:'i'};
  if(q.minRestaurantRating!==undefined) rf.rating={$gte:q.minRestaurantRating};
  const rs=await RestaurantModel.find(rf).lean();
  const map=new Map<string,Restaurant>(rs.map(r=>[r.id,r as unknown as Restaurant]));
  const df:Record<string,any>={restaurant_id:{$in:[...map.keys()]}};
  if(q.dishName) df.name={$regex:escapeRegex(q.dishName),$options:'i'};
  if(q.restaurantId) df.restaurant_id=q.restaurantId;
  if(q.maxPrice!==undefined) df.price={$lte:q.maxPrice};
  if(q.minPrice!==undefined) df.price={...df.price,$gte:q.minPrice};
  if(q.minDishRating!==undefined) df.rating={$gte:q.minDishRating};
  if(q.dietaryCategory) df.veg_type=q.dietaryCategory;
  if(q.jainFriendly!==undefined) df.jain_friendly=q.jainFriendly;
  const dishes=await DishModel.find(df).lean();
  const limits:Limits={...c.limits,allergens:[...c.limits.allergens,...(q.excludeAllergens??[])]};
  const maxEta=Math.min(q.maxEta??Infinity,limits.maxEta??Infinity);
  const rows=dishes.flatMap(d=>{
    const r=map.get(d.restaurant_id); if(!r || !compatible(d as unknown as Dish,p,limits)) return [];
    if(q.minSpice!==undefined && d.spice_level<q.minSpice || q.maxSpice!==undefined && d.spice_level>q.maxSpice) return [];
    if(q.category&&foodCategory(d.name,r.cuisine)!==q.category)return [];
    if(q.query&&!([d.name,r.name,r.cuisine,d.veg_type].join(' ').toLowerCase().includes(String(q.query).toLowerCase())))return [];
    const minutes=eta(r,[d as unknown as Dish],p,config.DELIVERY_SPEED_KMH);
    const distance=distanceKm(r.lat,r.lng,p.lat??cityCentre(deliveryCity(p)??p.city)[0],p.lng??cityCentre(deliveryCity(p)??p.city)[1]);
    if(distance>Math.min(q.maxDistance??Infinity,limits.maxDistance??Infinity))return [];
    if(minutes>maxEta || d.price>budgetFor(p,limits)) return [];
    return [{dish:{id:d.id,restaurant_id:d.restaurant_id,name:d.name,veg_type:d.veg_type,jain_friendly:d.jain_friendly,spice_level:d.spice_level,allergens:d.allergens,price:d.price,prep_minutes:d.prep_minutes,rating:d.rating},restaurant:publicRestaurant(r),eta:minutes,distanceKm:Math.round(distance*10)/10,etaSource:'approximate' as const,category:foodCategory(d.name,r.cuisine),verified:{diet:true,allergens:true,budget:true,delivery:Number.isFinite(maxEta)?true:null,spice:q.minSpice!==undefined||q.maxSpice!==undefined||limits.minSpice!==undefined||limits.maxSpice!==undefined?true:null}}];
  });
  const sort=q.sort??'rating';
  rows.sort((a,b)=>sort==='distance'?(a.distanceKm??0)-(b.distanceKm??0):sort==='price'?a.dish.price-b.dish.price:sort==='eta'?a.eta-b.eta:b.dish.rating-a.dish.rating);
  const offset=q.offset??0,limit=q.limit??20;
  return {total:rows.length,items:rows.slice(offset,offset+limit),...(scope==='browse'?{scope:'saved_preferences',deliveryAvailable:!exploring&&!!service,serviceCity:service,browseCity:city,supportedCities:cities,savedRestrictions:{diet:p.diet,allergens:p.allergens,budget:p.budget},optionalFilters:q}: {})};
}
function escapeRegex(s:string){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
export async function menu(user:string,id:string,q:Record<string,any>={},scope:'checkout'|'browse'='checkout') {
  const r=await RestaurantModel.findOne({id}).lean();
  if(!r) return fail('NOT_FOUND','Restaurant not found',404);
  return search(user,{...q,restaurantId:id,available:r.is_open,limit:q.limit??100},scope);
}
async function snapshot(user:string,c:CartData,p:Profile,s?:mongoose.ClientSession,road?:{lat:number;lng:number;routes:Map<string,Route>}) {
  const ds=await DishModel.find({id:{$in:c.items.map(i=>i.dishId)}}).session(s??null).lean();
  const rm=await RestaurantModel.find({id:{$in:ds.map(d=>d.restaurant_id)}}).session(s??null).lean();
  const dm=new Map(ds.map(d=>[d.id,d as unknown as Dish])); const rs=new Map(rm.map(r=>[r.id,r as unknown as Restaurant]));
  const issues:string[]=[]; const items=[];const service=deliveryCity(p);if(!service)issues.push('Food delivery is not available at your saved location yet');
  for(const i of c.items){
    const d=dm.get(i.dishId),r=d&&rs.get(d.restaurant_id);
    if(!d||!r){issues.push('Item unavailable');continue;}
    if(!r.is_open||r.city!==service) issues.push('Restaurant unavailable');
    if(!compatible(d,p,c.limits)) issues.push('Dietary or allergen restriction');
    items.push({dishId:d.id,name:d.name,restaurantId:r.id,restaurantName:r.name,quantity:i.quantity,unitPrice:d.price,dish:d});
  }
  if(new Set(items.map(i=>i.restaurantId)).size>1) issues.push('Use one restaurant per cart');
  const subtotal=items.reduce((n,i)=>n+i.unitPrice*i.quantity,0);
  const fee=0,total=subtotal+fee;
  if(total>budgetFor(p,c.limits)) issues.push('Budget exceeded');
  const r=items[0]&&rs.get(items[0].restaurantId);
  const route=r&&road&&road.lat===p.lat&&road.lng===p.lng?road.routes.get(r.id):undefined;
  const minutes=r&&service?(route?.source==='road'?Math.max(...items.map(i=>i.dish.prep_minutes))+route.travelMinutes:eta(r,items.map(i=>i.dish),p,config.DELIVERY_SPEED_KMH)):0;
  if(r&&service&&c.limits.maxDistance!==undefined&&distanceKm(r.lat,r.lng,p.lat??cityCentre(deliveryCity(p)??p.city)[0],p.lng??cityCentre(deliveryCity(p)??p.city)[1])>c.limits.maxDistance)issues.push('Distance limit exceeded');
  if(c.limits.maxEta!==undefined && minutes>c.limits.maxEta) issues.push('Delivery time exceeded');
  return {items:items.map(({dish:_d,...i})=>i),subtotal,fee,total,eta:minutes,valid:issues.length===0,issues:[...new Set(issues)],budget:budgetFor(p,c.limits),etaSource:route?.source??'approximate',limits:c.limits,version:c.version};
}
export async function viewCart(user:string) {
  const [c,p]=await Promise.all([readCart(user),loadProfile(user)]);
  return snapshot(user,c,p,undefined,await roadContext(user));
}
export async function changeCart(user:string,op:'add'|'set'|'remove'|'replace'|'clear',dishId?:string,quantity=1,newDishId?:string) {
  await ensureCart(user);
  const road=await roadContext(user,dishId?[dishId,...(newDishId?[newDishId]:[])]:[]);
  return transaction(async s=>{
    const c=await readCart(user,s),p=await loadProfile(user,s);
    const items=c.items.map(i=>({...i}));
    if(op==='clear') items.splice(0);
    else {
      const idx=items.findIndex(i=>i.dishId===dishId);
      if(op==='add') {if(idx<0) items.push({dishId:dishId!,quantity}); else items[idx].quantity+=quantity;}
      else {
        if(idx<0) return fail('ITEM_NOT_FOUND','Cart item not found',404);
        if(op==='remove'||op==='set'&&quantity===0) items.splice(idx,1);
        else if(op==='set') items[idx].quantity=quantity;
        else if(op==='replace') {const old=items.splice(idx,1)[0]; const target=items.find(i=>i.dishId===newDishId); if(target) target.quantity+=old.quantity; else items.push({dishId:newDishId!,quantity:old.quantity});}
      }
    }
    if(items.some(i=>!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>20)||items.length>30) return fail('INVALID_QUANTITY','Quantity must be between 1 and 20');
    const next={...c,items,version:c.version+1}; const result=await snapshot(user,next,p,s,road);
    if(!result.valid&&items.length) return fail('CART_INVALID',result.issues.join('; '));
    await Cart.updateOne({user},{$set:{items,version:next.version}},{session:s});
    return result;
  });
}
// Only tighten constraints. Clearing or raising them requires a direct user action.
export async function tighten(user:string,change:Partial<Limits>,replaceSpice=false) {
  await ensureCart(user);
  return transaction(async s=>{
    const c=await readCart(user,s),l=c.limits;
    const min=(a?:number,b?:number)=>a===undefined?b:b===undefined?a:Math.min(a,b);
    const rank={jain:0,veg:1,eggetarian:2,nonveg:3};
    const diet=l.diet&&change.diet?(rank[l.diet]<=rank[change.diet]?l.diet:change.diet):(change.diet??l.diet);
    const next:Limits={allergens:[...new Set([...l.allergens,...(change.allergens??[])])],diet,budget:min(l.budget,change.budget),maxEta:min(l.maxEta,change.maxEta),maxDistance:min(l.maxDistance,change.maxDistance),maxSpice:min(replaceSpice?undefined:l.maxSpice,change.maxSpice),minSpice:Math.max(replaceSpice?0:l.minSpice??0,change.minSpice??0)||undefined};
    await Cart.updateOne({user},{$set:{limits:JSON.parse(JSON.stringify(next)),version:c.version+1}},{session:s});
    return next;
  });
}
export async function resetLimits(user:string) {
  await ensureCart(user);
  const cart=await readCart(user);
  await Cart.updateOne({user},{$set:{limits:{allergens:cart.limits.allergens,...(cart.limits.diet?{diet:cart.limits.diet}:{})}},$inc:{version:1}});
  return viewCart(user);
}
export async function preview(user:string) {
  await ensureCart(user);
  const road=await roadContext(user);const display=await displayLocation(await profileOf(user));
  return transaction(async s=>{
    const c=await readCart(user,s),p=await loadProfile(user,s),v=await snapshot(user,c,p,s,road);
    if(!v.items.length||!v.valid) return fail('INVALID_CART',v.issues.join('; ')||'Cart is empty');
    if(!p.address) return fail('ADDRESS_REQUIRED','Set a delivery address in your profile');
    const id=randomUUID(),expires=new Date(Date.now()+5*60*1000);
    await Confirmation.create([{id,user,hash:fingerprint(c,p,c.limits,v.total),expires,used:false,highApproved:false}],{session:s});
    return {...v,address:display.placeId===p.placeId&&display.lat===p.lat&&display.lng===p.lng?display.address:p.address,confirmationId:id,expires:expires.toISOString(),additionalConfirmationRequired:v.total>2000};
  });
}
export async function approveHigh(user:string,id:string) {
  const r=await Confirmation.updateOne({id,user,used:false,expires:{$gt:new Date()}},{$set:{highApproved:true}});
  if(!r.modifiedCount) return fail('INVALID_CONFIRMATION','Confirmation invalid or expired');
  return {approved:true};
}
export async function place(user:string,id:string) {
  const road=await roadContext(user);
  return transaction(async s=>{
    const conf=await Confirmation.findOne({id,user,used:false,expires:{$gt:new Date()}}).session(s).lean();
    if(!conf) return fail('INVALID_CONFIRMATION','Confirmation invalid, expired or already used');
    const c=await readCart(user,s),p=await loadProfile(user,s),v=await snapshot(user,c,p,s,road);
    if(!v.valid||!v.items.length||fingerprint(c,p,c.limits,v.total)!==conf.hash) return fail('STALE_CONFIRMATION','Cart or profile changed. Preview again.');
    if(v.total>2000&&!conf.highApproved) return fail('ADDITIONAL_CONFIRMATION_REQUIRED','Confirm the high-value order separately');
    const used=await Confirmation.updateOne({id,user,used:false},{$set:{used:true}},{session:s});
    if(!used.modifiedCount) return fail('INVALID_CONFIRMATION','Confirmation already used');
    const orderId=randomUUID(),created=Date.now();
    await Order.create([{id:orderId,user,confirmation:id,snapshot:{...v,address:p.address,delivery:{lat:p.lat??cityCentre(deliveryCity(p)??p.city)[0],lng:p.lng??cityCentre(deliveryCity(p)??p.city)[1],city:deliveryCity(p)!,confirmed:p.lat!==null},locationExpiresAt:p.locationExpiresAt,googleTextTransient:p.locationSource==='google',created},status:'PLACED',timeline:[{status:'PLACED',at:created}]}],{session:s});
    await Cart.updateOne({user},{$set:{items:[],limits:empty()},$inc:{version:1}},{session:s});
    return {orderId,status:'PLACED',total:v.total};
  });
}
export async function track(user:string,id:string) {
  return transaction(async s=>{
    const o=await Order.findOne({id,user}).session(s).lean();
    if(!o) return fail('NOT_FOUND','Order not found',404);
    if(o.status==='CANCELLED') return {orderId:id,status:o.status,timeline:o.timeline,snapshot:o.snapshot,cancellable:false,expectedArrival:o.snapshot.created+4*config.SIM_STEP_SECONDS*1000};
    const now=Date.now(),step=config.SIM_STEP_SECONDS*1000,created=o.snapshot.created;
    const stages=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'];
    const status=statusAt(created,now,config.SIM_STEP_SECONDS);
    const timeline=stages.slice(0,stages.indexOf(status)+1).map((x,i)=>({status:x,at:created+i*step}));
    await Order.updateOne({id,user},{$set:{status,timeline}},{session:s});
    return {orderId:id,status,timeline,snapshot:o.snapshot,cancellable:['PLACED','ACCEPTED'].includes(status),expectedArrival:created+4*step};
  });
}
export async function listOrders(user:string) {
  const orders=await Order.find({user}).sort({createdAt:-1}).limit(100).lean();
  return Promise.all(orders.map(async o=>({...await track(user,o.id),total:o.snapshot.total,created:o.snapshot.created})));
}
export async function latestOrderId(user:string) {
  const o=await Order.findOne({user}).sort({createdAt:-1}).lean();
  if(!o) return fail('NOT_FOUND','No orders found',404);
  return o.id as string;
}
export async function cancel(user:string,id:string) {
  return transaction(async s=>{
    const o=await Order.findOne({id,user}).session(s).lean();
    if(!o) return fail('NOT_FOUND','Order not found',404);
    const status=statusAt(o.snapshot.created,Date.now(),config.SIM_STEP_SECONDS);
    if(o.status==='CANCELLED'||!['PLACED','ACCEPTED'].includes(status)) return fail('CANNOT_CANCEL','Order can no longer be cancelled');
    const timeline=[...o.timeline,{status:'CANCELLED',at:Date.now()}];
    await Order.updateOne({id,user},{$set:{status:'CANCELLED',timeline}},{session:s});
    return {orderId:id,status:'CANCELLED',timeline};
  });
}


export async function reorder(user:string,id:string){
  await ensureCart(user);
  const previous=await Order.findOne({id,user}).lean();
  if(!previous)return fail('NOT_FOUND','Order not found',404);
  const road=await roadContext(user,previous.snapshot.items.map((i:Item)=>i.dishId));
  return transaction(async s=>{
    const old=await Order.findOne({id,user}).session(s).lean();
    if(!old)return fail('NOT_FOUND','Order not found',404);
    const c=await readCart(user,s),p=await loadProfile(user,s);
    const items=old.snapshot.items.map((i:Item)=>({dishId:i.dishId,quantity:i.quantity}));
    const next={...c,items,version:c.version+1};
    const result=await snapshot(user,next,p,s,road);
    if(!result.valid||!items.length)return fail('CART_INVALID',result.issues.join('; ')||'Order has no items');
    await Cart.updateOne({user},{$set:{items,version:next.version}},{session:s});
    return result;
  });
}

async function roadContext(user:string,extra:string[]=[]){
 if(!config.GOOGLE_MAPS_SERVER_API_KEY)return undefined;
 const u=await User.findById(user).lean();if(!u||u.eval)return undefined;
 const p=currentProfile(u.profile);if(!deliveryCity(p)||p.lat===null||p.lng===null)return undefined;
 const cart=await readCart(user);
 const ds=await DishModel.find({id:{$in:[...cart.items.map(i=>i.dishId),...extra]}}).lean();
 const rs=await RestaurantModel.find({id:{$in:ds.map(d=>d.restaurant_id)},city:deliveryCity(p)}).lean();
 const routes=new Map<string,Route>();
 await Promise.all(rs.map(async r=>routes.set(r.id,await routeBetween({lat:r.lat,lng:r.lng},{lat:p.lat!,lng:p.lng!}))));
 return {lat:p.lat,lng:p.lng,routes};
}
export async function discovery(user:string,city?:string){
 const result=await search(user,{limit:3000,city},'browse');
 const items=result.items;
 const orderIds=(await Order.find({user}).sort({createdAt:-1}).limit(10).lean()).flatMap(o=>o.snapshot.items.map((i:any)=>i.dishId));
 const top=(list:typeof items)=>list.slice(0,6);
 return {deliveryAvailable:result.deliveryAvailable,serviceCity:result.serviceCity,supportedCities:cities,categories:[...new Set(items.map(i=>i.category))].map(name=>({name,count:items.filter(i=>i.category===name).length,dish:items.find(i=>i.category===name)!.dish})),
 sections:[{name:'Recommended for you',items:top(items)},{name:'Quick delivery',items:top([...items].sort((a,b)=>a.eta-b.eta))},{name:'Budget-friendly meals',items:top([...items].sort((a,b)=>a.dish.price-b.dish.price))},{name:'Top-rated compatible dishes',items:top(items)},{name:'Nearby restaurants',items:top([...new Map([...items].sort((a,b)=>(a.distanceKm??0)-(b.distanceKm??0)).map(i=>[i.restaurant.id,i])).values()])},{name:'Order again',items:top(items.filter(i=>orderIds.includes(i.dish.id)))}].filter(s=>s.items.length),
 profileLocation:{city:(await profileOf(user)).city,confirmed:(await profileOf(user)).lat!==null}};
}
