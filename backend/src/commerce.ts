import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';
import {Cart,Confirmation,Dish as DishModel,Order,Restaurant as RestaurantModel,User} from './db.js';
import {config} from './config.js';
import {budgetFor,compatible,eta,fingerprint,Fault,statusAt,type Dish,type Restaurant,type Profile,type Limits} from './domain.js';
type Item={dishId:string;quantity:number};
type CartData={items:Item[];version:number;limits:Limits};
const empty=():Limits=>({allergens:[]});
const fail=(code:string,message:string,status=400):never=>{throw new Fault(code,message,status);};
export async function profileOf(user:string):Promise<Profile> {
  const u=await User.findById(user).lean();
  if(!u) return fail('UNAUTHORIZED','User not found',401);
  return u.profile as Profile;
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
  for(const key of ['budget','maxEta','maxSpice','minSpice'] as const)
    if(typeof raw[key]==='number') limits[key]=raw[key];
  return {items:c.items,version:c.version,limits};
}
async function loadProfile(user:string,s?:mongoose.ClientSession):Promise<Profile> {
  const u=await User.findById(user).session(s??null).lean();
  if(!u) return fail('UNAUTHORIZED','User not found',401);
  return u.profile as Profile;
}
export function publicRestaurant(r:Restaurant) {
  return {id:r.id,name:r.name,city:r.city,cuisine:r.cuisine,rating:r.rating,is_open:r.is_open,price_band:r.price_band};
}
export async function search(user:string,q:Record<string,any>={}) {
  const p=await profileOf(user); const c=await readCart(user);
  const city=q.city??p.city;
  if(city!==p.city) return fail('CITY_MISMATCH','Update your delivery city in your profile first');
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
    if(q.query&&!([d.name,r.name,r.cuisine,d.veg_type].join(' ').toLowerCase().includes(String(q.query).toLowerCase())))return [];
    const minutes=eta(r,[d as unknown as Dish],p,config.DELIVERY_SPEED_KMH);
    if(minutes>maxEta || d.price>budgetFor(p,limits)) return [];
    return [{dish:{id:d.id,restaurant_id:d.restaurant_id,name:d.name,veg_type:d.veg_type,jain_friendly:d.jain_friendly,spice_level:d.spice_level,allergens:d.allergens,price:d.price,prep_minutes:d.prep_minutes,rating:d.rating},restaurant:publicRestaurant(r),eta:minutes}];
  });
  const sort=q.sort??'rating';
  rows.sort((a,b)=>sort==='price'?a.dish.price-b.dish.price:sort==='eta'?a.eta-b.eta:b.dish.rating-a.dish.rating);
  const offset=q.offset??0,limit=q.limit??20;
  return {total:rows.length,items:rows.slice(offset,offset+limit)};
}
function escapeRegex(s:string){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
export async function menu(user:string,id:string,q:Record<string,any>={}) {
  const r=await RestaurantModel.findOne({id}).lean();
  if(!r) return fail('NOT_FOUND','Restaurant not found',404);
  return search(user,{...q,restaurantId:id,available:r.is_open,limit:q.limit??100});
}
async function snapshot(user:string,c:CartData,p:Profile,s?:mongoose.ClientSession) {
  const ds=await DishModel.find({id:{$in:c.items.map(i=>i.dishId)}}).session(s??null).lean();
  const rm=await RestaurantModel.find({id:{$in:ds.map(d=>d.restaurant_id)}}).session(s??null).lean();
  const dm=new Map(ds.map(d=>[d.id,d as unknown as Dish])); const rs=new Map(rm.map(r=>[r.id,r as unknown as Restaurant]));
  const issues:string[]=[]; const items=[];
  for(const i of c.items){
    const d=dm.get(i.dishId),r=d&&rs.get(d.restaurant_id);
    if(!d||!r){issues.push('Item unavailable');continue;}
    if(!r.is_open||r.city!==p.city) issues.push('Restaurant unavailable');
    if(!compatible(d,p,c.limits)) issues.push('Dietary or allergen restriction');
    items.push({dishId:d.id,name:d.name,restaurantId:r.id,restaurantName:r.name,quantity:i.quantity,unitPrice:d.price,dish:d});
  }
  if(new Set(items.map(i=>i.restaurantId)).size>1) issues.push('Use one restaurant per cart');
  const subtotal=items.reduce((n,i)=>n+i.unitPrice*i.quantity,0);
  const fee=0,total=subtotal+fee;
  if(total>budgetFor(p,c.limits)) issues.push('Budget exceeded');
  const r=items[0]&&rs.get(items[0].restaurantId);
  const minutes=r?eta(r,items.map(i=>i.dish),p,config.DELIVERY_SPEED_KMH):0;
  if(c.limits.maxEta!==undefined && minutes>c.limits.maxEta) issues.push('Delivery time exceeded');
  return {items:items.map(({dish:_d,...i})=>i),subtotal,fee,total,eta:minutes,valid:issues.length===0,issues:[...new Set(issues)],budget:budgetFor(p,c.limits),limits:c.limits,version:c.version};
}
export async function viewCart(user:string) {
  const [c,p]=await Promise.all([readCart(user),loadProfile(user)]);
  return snapshot(user,c,p);
}
export async function changeCart(user:string,op:'add'|'set'|'remove'|'replace'|'clear',dishId?:string,quantity=1,newDishId?:string) {
  await ensureCart(user);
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
    const next={...c,items,version:c.version+1}; const result=await snapshot(user,next,p,s);
    if(!result.valid) return fail('CART_INVALID',result.issues.join('; '));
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
    const next:Limits={allergens:[...new Set([...l.allergens,...(change.allergens??[])])],diet,budget:min(l.budget,change.budget),maxEta:min(l.maxEta,change.maxEta),maxSpice:min(replaceSpice?undefined:l.maxSpice,change.maxSpice),minSpice:Math.max(replaceSpice?0:l.minSpice??0,change.minSpice??0)||undefined};
    await Cart.updateOne({user},{$set:{limits:JSON.parse(JSON.stringify(next)),version:c.version+1}},{session:s});
    return next;
  });
}
export async function resetLimits(user:string) {
  await ensureCart(user);
  await Cart.updateOne({user},{$set:{limits:empty()},$inc:{version:1}});
  return viewCart(user);
}
export async function preview(user:string) {
  await ensureCart(user);
  return transaction(async s=>{
    const c=await readCart(user,s),p=await loadProfile(user,s),v=await snapshot(user,c,p,s);
    if(!v.items.length||!v.valid) return fail('INVALID_CART',v.issues.join('; ')||'Cart is empty');
    if(!p.address) return fail('ADDRESS_REQUIRED','Set a delivery address in your profile');
    const id=randomUUID(),expires=new Date(Date.now()+5*60*1000);
    await Confirmation.create([{id,user,hash:fingerprint(c,p,c.limits,v.total),expires,used:false,highApproved:false}],{session:s});
    return {...v,address:p.address,confirmationId:id,expires:expires.toISOString(),additionalConfirmationRequired:v.total>2000};
  });
}
export async function approveHigh(user:string,id:string) {
  const r=await Confirmation.updateOne({id,user,used:false,expires:{$gt:new Date()}},{$set:{highApproved:true}});
  if(!r.modifiedCount) return fail('INVALID_CONFIRMATION','Confirmation invalid or expired');
  return {approved:true};
}
export async function place(user:string,id:string) {
  return transaction(async s=>{
    const conf=await Confirmation.findOne({id,user,used:false,expires:{$gt:new Date()}}).session(s).lean();
    if(!conf) return fail('INVALID_CONFIRMATION','Confirmation invalid, expired or already used');
    const c=await readCart(user,s),p=await loadProfile(user,s),v=await snapshot(user,c,p,s);
    if(!v.valid||!v.items.length||fingerprint(c,p,c.limits,v.total)!==conf.hash) return fail('STALE_CONFIRMATION','Cart or profile changed. Preview again.');
    if(v.total>2000&&!conf.highApproved) return fail('ADDITIONAL_CONFIRMATION_REQUIRED','Confirm the high-value order separately');
    const used=await Confirmation.updateOne({id,user,used:false},{$set:{used:true}},{session:s});
    if(!used.modifiedCount) return fail('INVALID_CONFIRMATION','Confirmation already used');
    const orderId=randomUUID(),created=Date.now();
    await Order.create([{id:orderId,user,confirmation:id,snapshot:{...v,address:p.address,created},status:'PLACED',timeline:[{status:'PLACED',at:created}]}],{session:s});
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
  return transaction(async s=>{
    const old=await Order.findOne({id,user}).session(s).lean();
    if(!old)return fail('NOT_FOUND','Order not found',404);
    const c=await readCart(user,s),p=await loadProfile(user,s);
    const items=old.snapshot.items.map((i:Item)=>({dishId:i.dishId,quantity:i.quantity}));
    const next={...c,items,version:c.version+1};
    const result=await snapshot(user,next,p,s);
    if(!result.valid||!items.length)return fail('CART_INVALID',result.issues.join('; ')||'Order has no items');
    await Cart.updateOne({user},{$set:{items,version:next.version}},{session:s});
    return result;
  });
}
