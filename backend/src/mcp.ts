import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type {Request,Response} from 'express';
import {z} from 'zod';
import {authenticate} from './auth.js';
import * as commerce from './commerce.js';
import * as live from './live.js';
import {User} from './db.js';
import {Fault} from './domain.js';
const str=z.string().min(1).max(150);
const num=z.number().nonnegative();
const spice=z.number().int().min(0).max(5);
const idFields={dishId:str.optional(),dish_id:str.optional(),restaurantId:str.optional(),restaurant_id:str.optional(),orderId:str.optional(),order_id:str.optional(),confirmationId:str.optional(),confirmation_id:str.optional()};
const filters={city:str.optional(),restaurantName:str.optional(),dishName:str.optional(),cuisine:str.optional(),dietaryCategory:z.enum(['veg','egg','nonveg']).optional(),jainFriendly:z.boolean().optional(),excludeAllergens:z.array(str).max(20).optional(),minSpice:spice.optional(),maxSpice:spice.optional(),maxPrice:num.optional(),minPrice:num.optional(),minRestaurantRating:z.number().min(0).max(5).optional(),minDishRating:z.number().min(0).max(5).optional(),maxEta:num.optional(),maxDistance:num.optional(),available:z.boolean().optional(),sort:z.enum(['rating','price','eta','distance']).optional(),offset:z.number().int().min(0).optional(),limit:z.number().int().min(1).max(3000).optional()};
const out=z.object({}).catchall(z.unknown());
const dish=z.object({id:str,restaurant_id:str,name:str,veg_type:z.enum(['veg','egg','nonveg']),jain_friendly:z.boolean(),spice_level:spice,allergens:z.array(str),price:num,prep_minutes:num,rating:num});
const restaurant=z.object({id:str,name:str,city:str,cuisine:str,rating:num,is_open:z.boolean(),price_band:num,lat:z.number(),lng:z.number()});
const searchOutput=z.object({total:num,items:z.array(z.object({dish,restaurant,eta:num,distanceKm:num,etaSource:z.enum(['road','approximate']),category:str,verified:z.object({diet:z.boolean(),allergens:z.boolean(),budget:z.boolean(),delivery:z.boolean().nullable(),spice:z.boolean().nullable()})}))});
const cartOutput=z.object({
  items:z.array(z.object({dishId:str,name:str,restaurantId:str,restaurantName:str,quantity:num,unitPrice:num})),
  subtotal:num,fee:num,total:num,eta:num,valid:z.boolean(),issues:z.array(z.string()),budget:num,etaSource:z.enum(['road','approximate']),limits:out,version:num
});
const timeline=z.array(z.object({status:str,at:num}));
const outputs:Record<string,z.ZodType>={
  search_restaurants:searchOutput,get_menu:searchOutput,add_to_cart:cartOutput,view_cart:cartOutput,
  update_cart:cartOutput,preview_order:cartOutput.extend({address:z.string(),confirmationId:str,expires:z.string(),additionalConfirmationRequired:z.boolean()}),
  place_order:z.object({orderId:str,status:str,total:num}),
  track_order:z.object({orderId:str,status:str,timeline,snapshot:out,cancellable:z.boolean(),expectedArrival:num}),
  cancel_order:z.object({orderId:str,status:str,timeline})
};
function required(v:string|undefined,label:string) {if(!v) throw new Fault('INVALID_INPUT',label+' is required');return v;}
function result(value:any) {return {content:[{type:'text' as const,text:JSON.stringify(value)}],structuredContent:value as Record<string,unknown>};}
export function makeMcp(user:string,allowLive=false) {
  const m=new McpServer({name:'twiggy-genie',version:'1.0.0'});
  const register=(name:string,description:string,inputSchema:z.ZodType,fn:(a:any)=>Promise<unknown>)=>{
    m.registerTool(name,{description,inputSchema,outputSchema:outputs[name]??out},async (a:any)=>{
      try{return result(await fn(a));}
      catch(e){const f=e instanceof Fault?e:new Fault('INTERNAL_ERROR','Operation failed',500);
        return {content:[{type:'text' as const,text:JSON.stringify({error:{code:f.code,message:f.message}})}],isError:true};}
    });
  };
  const mapFilters=(a:any)=>({...a,restaurantId:a.restaurantId??a.restaurant_id,dishName:a.dishName??a.dish_name,
    maxPrice:a.maxPrice??a.max_price,maxEta:a.maxEta??a.max_eta_minutes,minSpice:a.minSpice??a.min_spice,maxSpice:a.maxSpice??a.max_spice,
    excludeAllergens:a.excludeAllergens??a.exclude_allergens});
  const filterSchema={...filters,dish_name:str.optional(),max_price:num.optional(),max_eta_minutes:num.optional(),min_spice:spice.optional(),max_spice:spice.optional(),exclude_allergens:z.array(str).optional(),restaurant_id:str.optional(),restaurantId:str.optional(),budget:num.optional(),max_total:num.optional(),diet:z.enum(['veg','jain','eggetarian','nonveg']).optional()};
  register('search_restaurants','Search the live catalogue. Profile and active restrictions always apply.',z.object(filterSchema),async a=>{
    const q=mapFilters(a);
    if(q.excludeAllergens?.length||q.maxEta!==undefined||q.maxDistance!==undefined||q.minSpice!==undefined||q.maxSpice!==undefined||q.budget!==undefined||q.max_total!==undefined||q.diet)
      await commerce.tighten(user,{allergens:q.excludeAllergens??[],diet:q.diet,budget:q.budget??q.max_total,maxEta:q.maxEta,maxDistance:q.maxDistance,minSpice:q.minSpice,maxSpice:q.maxSpice});
    return commerce.search(user,q);
  });
  register('get_menu','Retrieve compatible dishes for a restaurant.',z.object({...filterSchema,restaurantId:str}),async a=>commerce.menu(user,required(a.restaurantId,'restaurantId'),mapFilters(a)));
  register('add_to_cart','Add a validated dish to the current single-restaurant cart.',z.object({...idFields,dishId:str,quantity:z.number().int().min(1).max(20).default(1)}),async a=>commerce.changeCart(user,'add',required(a.dishId,'dishId'),a.quantity));
  register('view_cart','Return the current cart and validation status.',z.object({}),async()=>commerce.viewCart(user));
  register('preview_order','Validate the cart and create a short-lived confirmation. Show it to the user and wait for explicit approval.',z.object({}),async()=>commerce.preview(user));
  register('place_order','Place only after the user explicitly approves the specific preview. Requires confirmation ID.',z.object({...idFields,confirmationId:str}),async a=>commerce.place(user,required(a.confirmationId,'confirmationId')));
  register('track_order','Track an order belonging to this user. Omit the ID for the latest order.',z.object(idFields),async a=>commerce.track(user,a.orderId??a.order_id??await commerce.latestOrderId(user)));
  register('cancel_order','Cancel an eligible order after the user requests cancellation. Omit the ID for the latest order.',z.object(idFields),async a=>commerce.cancel(user,a.orderId??a.order_id??await commerce.latestOrderId(user)));
  register('list_orders','List the authenticated user’s recent orders.',z.object({}),async()=>({orders:await commerce.listOrders(user)}));
  register('update_cart','Set quantity, remove, replace, or clear items.',z.object({operation:z.enum(['set','remove','replace','clear']),dishId:str.optional(),newDishId:str.optional(),quantity:z.number().int().min(0).max(20).default(1)}),async a=>commerce.changeCart(user,a.operation,a.dishId,a.quantity,a.newDishId));
  register('confirm_high_value','Record the second explicit user confirmation for a preview above ₹2,000.',z.object({confirmationId:str}),async a=>commerce.approveHigh(user,a.confirmationId));
  register('set_order_constraints','Add user-stated restrictions to the active order. Set replaceSpice only on an explicit change of spice preference.',z.object({allergens:z.array(str).max(20).default([]),diet:z.enum(['veg','jain','eggetarian','nonveg']).optional(),budget:num.optional(),maxEta:num.optional(),maxDistance:num.optional(),minSpice:spice.optional(),maxSpice:spice.optional(),replaceSpice:z.boolean().optional()}),async a=>commerce.tighten(user,a,a.replaceSpice));
  if(allowLive){
    register('search_live_restaurants','Read-only Google Places restaurant discovery near the confirmed address, or a user-requested Indian area. External listings have no Twiggy menus, allergen guarantees, prices or ordering integration.',live.liveQuery,async a=>live.searchLive(user,a));
    register('get_live_restaurant','Retrieve fresh Google details for an external restaurant. Never treat this as an ordering integration.',z.object({placeId:live.placeId}),async a=>live.detailLive(user,a.placeId));
  }
  return m;
}
export async function mcpHandler(req:Request,res:Response) {
  const user=await authenticate(req.headers.authorization);
  const account=await User.findById(user).select('eval').lean();
  const server=makeMcp(user,!account?.eval);
  const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
  res.on('close',()=>{void server.close();});
  await server.connect(transport);
  await transport.handleRequest(req,res,req.body);
}
