import express,{type Request,type Response,type NextFunction} from 'express';
import cors from 'cors';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import {z,ZodError} from 'zod';
import {pathToFileURL} from 'node:url';
import mongoose from 'mongoose';
import {config} from './config.js';
import {connect,Conversation,Restaurant,Dish} from './db.js';
import {seedCatalogue} from './catalogue.js';
import {authenticate,signup,login,evalToken,updateProfile} from './auth.js';
import * as commerce from './commerce.js';
import {mcpHandler} from './mcp.js';
import {chat} from './agent.js';
import {providerConfiguration} from './llm.js';
import {photos} from './images.js';
import * as locations from './locations.js';
import * as live from './live.js';
import * as groups from './groups.js';
import {contextualRecommendations} from './recommendations.js';
import {Fault,conversationTitle} from './domain.js';
const id=z.string().min(1).max(150);
const qSchema=z.object({query:z.string().max(150).optional(),category:z.string().max(80).optional(),maxDistance:z.number().nonnegative().optional(),city:id.optional(),restaurantName:id.optional(),dishName:id.optional(),cuisine:id.optional(),restaurantId:id.optional(),dietaryCategory:z.enum(['veg','egg','nonveg']).optional(),jainFriendly:z.boolean().optional(),excludeAllergens:z.array(id).max(20).optional(),minSpice:z.number().int().min(0).max(5).optional(),maxSpice:z.number().int().min(0).max(5).optional(),maxPrice:z.number().nonnegative().optional(),minPrice:z.number().nonnegative().optional(),minRestaurantRating:z.number().min(0).max(5).optional(),minDishRating:z.number().min(0).max(5).optional(),maxEta:z.number().nonnegative().optional(),available:z.boolean().optional(),sort:z.enum(['rating','price','eta','distance']).optional(),offset:z.number().int().min(0).optional(),limit:z.number().int().min(1).max(3000).optional()});
type Authed=Request & {user:string};
const auth=async(req:Request,_res:Response,next:NextFunction)=>{try{(req as Authed).user=await authenticate(req.headers.authorization);next();}catch(e){next(e);}};
const user=(r:Request)=>(r as Authed).user;
export function createApp() {
  const app=express();
  void locations.purgeExpiredLocations().catch(()=>{});
  const cleanup=setInterval(()=>void locations.purgeExpiredLocations().catch(()=>{}),600000);cleanup.unref();
  app.disable('x-powered-by');
  app.set('trust proxy',1);
  app.use(helmet());
  app.use(cors({origin:config.FRONTEND_ORIGIN,methods:['GET','POST','PUT','DELETE','OPTIONS'],allowedHeaders:['Content-Type','Authorization','Mcp-Session-Id','MCP-Protocol-Version'],exposedHeaders:['Mcp-Session-Id']}));
  app.use(express.json({limit:'128kb'}));
  const limiter=(limit:number)=>rateLimit({windowMs:60000,limit,standardHeaders:'draft-7',legacyHeaders:false});
  const sensitive=limiter(30),mapsLimit=limiter(30),liveLimit=limiter(20),livePhotoLimit=limiter(90),imageLimit=limiter(90);
  app.get('/api/health',(_r,res)=>res.json({ok:true,commit:process.env.RENDER_GIT_COMMIT??null,database:mongoose.connection.readyState===1?'connected':'disconnected',llm:providerConfiguration()}));
  app.post('/api/auth/signup',sensitive,async(r,res)=>res.status(201).json(await signup(r.body)));
  app.post('/api/auth/login',sensitive,async(r,res)=>res.json(await login(r.body)));
  app.post('/api/eval/token',limiter(120),async(r,res)=>res.json(await evalToken(r.body)));
  app.get('/api/groups/invite/:token',async(r,res)=>res.json(await groups.view(r.params.token)));
  app.use('/api',auth);
  app.get('/api/integrations',(_r,res)=>res.json({mapsServerConfigured:!!config.GOOGLE_MAPS_SERVER_API_KEY,imageProvider:config.IMAGE_PROVIDER,mealDbProductionEnabled:config.MEALDB_PRODUCTION_AUTHORIZED&&config.MEALDB_API_KEY!=='1'}));
  app.post('/api/live/search',liveLimit,async(r,res)=>{res.set('Cache-Control','no-store').json(await live.searchLive(user(r),r.body));});
  app.get('/api/live/place/:id',liveLimit,async(r,res)=>{res.set('Cache-Control','no-store').json(await live.detailLive(user(r),live.placeId.parse(r.params.id)));});
  app.get('/api/live/route/:id',liveLimit,async(r,res)=>{res.set('Cache-Control','no-store').json(await live.routeLive(user(r),live.placeId.parse(r.params.id)));});
  app.post('/api/live/photo',livePhotoLimit,async(r,res)=>{res.set('Cache-Control','no-store').json(await live.photoLive(user(r),live.photoName.parse(r.body.name)));});
  app.get('/api/discovery',async(r,res)=>res.json(await commerce.discovery(user(r),z.string().optional().parse(r.query.city))));
  app.get('/api/recommendations/context',async(r,res)=>res.json(await contextualRecommendations(user(r))));
  app.post('/api/groups',async(r,res)=>res.status(201).json(await groups.create(user(r),z.object({title:z.string().trim().min(1).max(100).optional()}).parse(r.body).title)));
  app.post('/api/groups/invite/:token/join',async(r,res)=>res.json(await groups.join(r.params.token,user(r))));
  app.post('/api/groups/invite/:token/items',async(r,res)=>{const a=z.object({dishId:id,quantity:z.number().int().min(1).max(20).default(1)}).parse(r.body);res.json(await groups.addItem(r.params.token,user(r),a.dishId,a.quantity));});
  app.post('/api/groups/invite/:token/checkout',async(r,res)=>res.json(await groups.addToOwnerCart(r.params.token,user(r),(dishId,quantity)=>commerce.changeCart(user(r),'add',dishId,quantity))));
  app.post('/api/images',imageLimit,async(r,res)=>res.json(await photos(z.array(id).max(8).parse(r.body.dishIds))));
  app.post('/api/location/search',mapsLimit,async(r,res)=>res.json(await locations.geocode({query:z.string().trim().min(3).max(250).parse(r.body.query)})));
  app.post('/api/location/reverse',mapsLimit,async(r,res)=>res.json(await locations.geocode(z.object({lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180)}).parse(r.body))));
  app.get('/api/addresses',async(r,res)=>res.json(await locations.addresses(user(r))));
  app.post('/api/addresses',async(r,res)=>res.status(201).json(await locations.saveAddress(user(r),r.body)));
  app.put('/api/addresses/:id',async(r,res)=>res.json(await locations.saveAddress(user(r),r.body,id.parse(r.params.id))));
  app.delete('/api/addresses/:id',async(r,res)=>res.json(await locations.deleteAddress(user(r),id.parse(r.params.id))));
  app.post('/api/addresses/:id/select',async(r,res)=>res.json(await locations.selectAddress(user(r),id.parse(r.params.id))));
  app.get('/api/routes/:restaurantId',mapsLimit,async(r,res)=>res.json(await locations.routeFor(user(r),id.parse(r.params.restaurantId))));
  app.get('/api/orders/:id/route',mapsLimit,async(r,res)=>{
    const o=await commerce.track(user(r),id.parse(r.params.id));
    if(!o.snapshot.delivery||!o.snapshot.delivery.confirmed)return res.json({available:false,notice:'A confirmed map pin was not recorded for this order.'});
    res.json(await locations.routeFor(user(r),o.snapshot.items[0].restaurantId,o.snapshot.delivery));
  });
  app.get('/api/profile',async(r,res)=>res.json(await locations.locationProfile(user(r))));
  app.put('/api/profile',async(r,res)=>res.json(await updateProfile(user(r),r.body)));
  app.post('/api/search',async(r,res)=>res.json(await commerce.search(user(r),qSchema.parse(r.body),'browse')));
  app.get('/api/menu/:id',async(r,res)=>res.json(await commerce.menu(user(r),id.parse(r.params.id),{},'browse')));
  app.get('/api/cart',async(r,res)=>res.json(await commerce.viewCart(user(r))));
  app.post('/api/cart',async(r,res)=>{
    const a=z.object({operation:z.enum(['add','set','remove','replace','clear']),dishId:id.optional(),quantity:z.number().int().min(0).max(20).default(1),newDishId:id.optional()}).parse(r.body);
    if(a.operation!=='clear'&&!a.dishId || a.operation==='replace'&&!a.newDishId) throw new Fault('INVALID_INPUT','Dish ID required');
    res.json(await commerce.changeCart(user(r),a.operation,a.dishId,a.quantity,a.newDishId));
  });
  app.post('/api/cart/reset-constraints',async(r,res)=>res.json(await commerce.resetLimits(user(r))));
  app.post('/api/orders/preview',async(r,res)=>res.json(await commerce.preview(user(r))));
  app.post('/api/orders/confirm-high',async(r,res)=>res.json(await commerce.approveHigh(user(r),id.parse(r.body.confirmationId))));
  app.post('/api/orders/place',async(r,res)=>res.status(201).json(await commerce.place(user(r),id.parse(r.body.confirmationId))));
  app.get('/api/orders',async(r,res)=>res.json(await commerce.listOrders(user(r))));
  app.post('/api/orders/:id/reorder',async(r,res)=>res.json(await commerce.reorder(user(r),id.parse(r.params.id))));
  app.get('/api/orders/:id',async(r,res)=>res.json(await commerce.track(user(r),id.parse(r.params.id))));
  app.post('/api/orders/:id/cancel',async(r,res)=>res.json(await commerce.cancel(user(r),id.parse(r.params.id))));
  app.post('/api/chat',limiter(120),async(r,res)=>chat(r,res,user(r)));
  app.get('/api/conversations',async(r,res)=>{
    const rows=await Conversation.find({user:user(r)}).sort({updatedAt:-1}).limit(30).lean();
    res.json(rows.map(c=>({id:c.id,title:c.title??conversationTitle(c.messages?.find((m:any)=>m.role==='user')?.content),updatedAt:c.updatedAt})));
  });
  app.get('/api/conversations/:id',async(r,res)=>{
    const c=await Conversation.findOne({id:id.parse(r.params.id),user:user(r)}).lean();
    if(!c) throw new Fault('NOT_FOUND','Conversation not found',404);
    res.json({id:c.id,messages:c.messages,pending:c.pending});
  });
  app.put('/api/conversations/:id',async(r,res)=>{
    const title=z.string().trim().min(1).max(80).parse(r.body.title);
    const updated=await Conversation.findOneAndUpdate({id:id.parse(r.params.id),user:user(r)},{$set:{title}},{returnDocument:'after'}).lean();
    if(!updated)throw new Fault('NOT_FOUND','Conversation not found',404);
    res.json({id:updated.id,title:updated.title});
  });
  app.delete('/api/conversations/:id',async(r,res)=>{
    const result=await Conversation.deleteOne({id:id.parse(r.params.id),user:user(r)});
    if(!result.deletedCount)throw new Fault('NOT_FOUND','Conversation not found',404);
    res.json({deleted:true});
  });
  app.all('/mcp',async(r,res,next)=>{
    const origin=r.headers.origin;
    if(origin && ![config.FRONTEND_ORIGIN,new URL(config.PUBLIC_BACKEND_URL).origin].includes(origin)) return next(new Fault('ORIGIN_DENIED','Origin not allowed',403));
    try{await mcpHandler(r,res);}catch(e){next(e);}
  });
  app.use((_r,res)=>res.status(404).json({error:{code:'NOT_FOUND',message:'Route not found'}}));
  app.use((err:unknown,_r:Request,res:Response,_next:NextFunction)=>{
    if(res.headersSent){res.end();return;}
    const f=err instanceof Fault?err:err instanceof ZodError?new Fault('INVALID_INPUT','Invalid request data'):new Fault('INTERNAL_ERROR','Request failed',500);
    if(f.status===500) console.error(JSON.stringify({event:'request_error',kind:err instanceof Error?err.name:'unknown'}));
    res.status(f.status).json({error:{code:f.code,message:f.message}});
  });
  return app;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  await connect();
  await Promise.all(Object.values(mongoose.models).map(m=>m.init()));
  if(config.SEED_CATALOGUE && (await Restaurant.countDocuments()!==120 || await Dish.countDocuments()!==3000))
    await seedCatalogue();
  createApp().listen(config.PORT,'0.0.0.0',()=>console.log(JSON.stringify({event:'listening',port:config.PORT})));
}
