import mongoose,{Schema} from 'mongoose';
import {config} from './config.js';
export async function connect() {await mongoose.connect(config.MONGODB_URI);}
const opts={timestamps:true as const,versionKey:false as const};
const loose=(fields:Record<string,unknown>)=>new Schema<Record<string,any>>(fields as any,opts);
export const User=mongoose.model<Record<string, any>>('User',loose({email:{type:String,unique:true,sparse:true},password:String,profile:Schema.Types.Mixed,eval:Boolean}));
export const Restaurant=mongoose.model<Record<string, any>>('Restaurant',loose({id:{type:String,unique:true},name:String,city:{type:String,index:true},cuisine:String,description:String,lat:Number,lng:Number,rating:Number,open_hours:String,is_open:Boolean,price_band:Number}));
export const Dish=mongoose.model<Record<string, any>>('Dish',loose({id:{type:String,unique:true},restaurant_id:{type:String,index:true},name:String,veg_type:String,jain_friendly:Boolean,spice_level:Number,allergens:[String],price:Number,prep_minutes:Number,rating:Number}));
export const Cart=mongoose.model<Record<string, any>>('Cart',loose({user:{type:String,unique:true},items:[{_id:false,dishId:String,quantity:Number}],version:{type:Number,default:0},limits:{type:Schema.Types.Mixed,default:()=>({allergens:[]})}}));
export const Confirmation=mongoose.model<Record<string, any>>('Confirmation',loose({id:{type:String,unique:true},user:{type:String,index:true},hash:String,expires:Date,used:Boolean,highApproved:Boolean}));
export const Order=mongoose.model<Record<string, any>>('Order',loose({id:{type:String,unique:true},confirmation:{type:String,unique:true},user:{type:String,index:true},snapshot:Schema.Types.Mixed,status:String,timeline:Schema.Types.Mixed}));
export const Conversation=mongoose.model<Record<string, any>>('Conversation',loose({id:{type:String,unique:true},user:{type:String,index:true},title:String,messages:Schema.Types.Mixed,pending:Schema.Types.Mixed}));



export const ChatRequest=mongoose.model<Record<string,any>>('ChatRequest',new Schema({key:{type:String,unique:true},createdAt:{type:Date,default:Date.now,expires:86400}}));
export const GroupOrder=mongoose.model<Record<string,any>>('GroupOrder',loose({id:{type:String,unique:true},inviteToken:{type:String,unique:true,index:true},owner:{type:String,index:true},title:String,status:{type:String,default:'OPEN'},participants:[{_id:false,user:String,name:String,joinedAt:Date}],items:[{_id:false,dishId:String,quantity:Number,participant:String}]}));

export const ImageCache=mongoose.model<Record<string,any>>('ImageCache',loose({key:{type:String,unique:true},photo:Schema.Types.Mixed,expires:{type:Date,index:{expires:0}}}));
export const Address=mongoose.model<Record<string,any>>('Address',loose({id:{type:String,unique:true},user:{type:String,index:true},label:String,googleTextTransient:Boolean,city:String,state:String,countryCode:String,address:String,apartment:String,landmark:String,postalCode:String,lat:Number,lng:Number,placeId:String,source:String,expires:{type:Date,index:{expires:0}}}));
