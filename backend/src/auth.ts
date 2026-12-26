import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import {randomUUID} from 'node:crypto';
import {User,Cart} from './db.js';
import {config} from './config.js';
import {Fault,profileSchema,diets,citySchema,distanceKm} from './domain.js';
import {z} from 'zod';
import {cityCentre} from './commerce.js';
export function tokenFor(id:string){return jwt.sign({},config.JWT_SECRET,{subject:id,expiresIn:'24h',issuer:'twiggy-genie'});}
export async function authenticate(header?:string) {
  if(!header?.startsWith('Bearer ')) throw new Fault('UNAUTHORIZED','Bearer token required',401);
  let id:string;
  try {const claims=jwt.verify(header.slice(7),config.JWT_SECRET,{issuer:'twiggy-genie',algorithms:['HS256']}); if(typeof claims==='string'||!claims.sub) throw Error(); id=claims.sub;}
  catch {throw new Fault('UNAUTHORIZED','Invalid or expired token',401);}
  if(!await User.exists({_id:id})) throw new Fault('UNAUTHORIZED','User not found',401);
  return id;
}
export const signupSchema=z.object({profile:profileSchema,password:z.string().min(8).max(72)});
export async function signup(input:unknown) {
  const {profile,password}=signupSchema.parse(input); const email=profile.email.toLowerCase();
  if(profile.lat!==null&&distanceKm(profile.lat,profile.lng!,...cityCentre(profile.city))>65)throw new Fault('UNSUPPORTED_LOCATION','Twiggy is not available at this location yet.');
  if(await User.exists({email})) throw new Fault('EMAIL_EXISTS','Email already registered',409);
  const hash=await bcrypt.hash(password,12);
  try {const u=await User.create({email,password:hash,profile:{...profile,email}}); return {token:tokenFor(String(u._id)),profile:u.profile};}
  catch(e:any){if(e?.code===11000) throw new Fault('EMAIL_EXISTS','Email already registered',409);throw e;}
}
export async function login(input:unknown) {
  const {email,password}=z.object({email:z.string().email(),password:z.string().max(72)}).parse(input);
  const u=await User.findOne({email:email.toLowerCase()});
  if(!u?.password||!await bcrypt.compare(password,u.password)) throw new Fault('INVALID_CREDENTIALS','Invalid email or password',401);
  return {token:tokenFor(String(u._id)),profile:u.profile};
}
export async function evalToken(input:unknown) {
  const {diet,allergens,city,budget}=z.object({diet:z.enum(diets),allergens:z.array(z.string().min(1).max(40)).max(20),city:citySchema,budget:z.number().positive().max(100000).default(1000)}).parse(input);
  const email='eval-'+randomUUID()+'@example.invalid';
  const u=await User.create({email,eval:true,profile:{name:'Evaluation user',email,address:'City centre evaluation address',city,lat:null,lng:null,diet,allergens,budget}});
  return {token:tokenFor(String(u._id))};
}
// Updating the cart version serializes profile changes with checkout transactions.
export async function updateProfile(id:string,input:unknown) {
  const p=profileSchema.parse(input);
  if(p.lat!==null&&distanceKm(p.lat,p.lng!,...cityCentre(p.city))>65)throw new Fault('UNSUPPORTED_LOCATION','Twiggy is not available at this location yet.');
  const mongoose=await import('mongoose'); const s=await mongoose.default.startSession();
  try {await s.withTransaction(async()=>{
    const u=await User.findById(id).session(s);
    if(!u) throw new Fault('UNAUTHORIZED','User not found',401);
    if(p.email.toLowerCase()!==u.email) throw new Fault('EMAIL_IMMUTABLE','Email cannot be changed here');
    const locationMeta=u.profile.locationSource==='google'&&!p.locationSource?{locationSource:u.profile.locationSource,locationExpiresAt:u.profile.locationExpiresAt,placeId:u.profile.placeId}:{};
    await User.updateOne({_id:id},{$set:{profile:{...p,...locationMeta,email:u.email}}},{session:s});
    await Cart.updateOne({user:id},{$inc:{version:1}},{session:s});
  });} finally {await s.endSession();}
  return p;
}

