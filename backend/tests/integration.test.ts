import {beforeAll,afterAll,describe,it,expect,vi} from 'vitest';
import {MongoMemoryReplSet} from 'mongodb-memory-server';
import {readFileSync} from 'node:fs';
import {createServer,type Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import request from 'supertest';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import {toolData} from '../src/domain.js';
let mongo:MongoMemoryReplSet,server:Server,base:string,app:ReturnType<typeof import('../src/server.js')['createApp']>;
let db:typeof import('../src/db.js');
beforeAll(async()=>{
  mongo=await MongoMemoryReplSet.create({replSet:{count:1,storageEngine:'wiredTiger'}});
  process.env.MONGODB_URI=mongo.getUri();process.env.JWT_SECRET='test-secret-at-least-thirty-two-characters';process.env.SIM_STEP_SECONDS='60';
  db=await import('../src/db.js');await db.connect();
  await Promise.all(Object.values(mongoose.models).map(m=>m.init()));
  for(const [file,model] of [['restaurants',db.Restaurant],['dishes',db.Dish]] as const){
    const rows=JSON.parse(readFileSync(new URL('../../data/twiggy_genie_v1/'+file+'.json',import.meta.url),'utf8'));
    await model.insertMany(rows);
  }
  app=(await import('../src/server.js')).createApp();server=createServer(app);
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
},180000);
afterAll(async()=>{if(server){server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}await mongoose.disconnect();if(mongo)await mongo.stop();},30000);
async function token(diet='veg',allergens:string[]=[],budget=1000){
  const r=await request(app).post('/api/eval/token').send({diet,allergens,city:'Bengaluru',budget});
  expect(r.status).toBe(200);expect(Object.keys(r.body)).toEqual(['token']);return r.body.token as string;
}
async function client(t:string){
  const c=new Client({name:'integration-test',version:'1'});
  await c.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+t}}}));await c.listTools();return c;
}
async function call(c:Client,name:string,args:Record<string,unknown>={}){
  const r=await c.callTool({name,arguments:args});
  return {data:toolData(r),error:!!r.isError};
}
describe('real MongoDB and MCP',()=>{
  it('keeps preview labels out of model context and persisted tool traces without mutating checkout data',async()=>{
    const {safeToolData}=await import('../src/agent.js');const preview={address:'Fresh provider label',confirmationId:'same-id',total:250};
    const persisted=safeToolData('preview_order',preview);expect(persisted.address).toBe('Delivery address shown in checkout');expect(persisted.confirmationId).toBe(preview.confirmationId);expect(persisted.total).toBe(250);expect(preview.address).toBe('Fresh provider label');
  });
  it('keeps Google labels transient while persisting coordinates, place IDs and owned notes',async()=>{
    const t=await token(),headers={Authorization:'Bearer '+t};
    const {config}=await import('../src/config.js'),old=config.GOOGLE_MAPS_SERVER_API_KEY;config.GOOGLE_MAPS_SERVER_API_KEY='unit-test-key';
    const fixture={status:'OK',results:[{formatted_address:'Provider formatted street',place_id:'transient-test-place',geometry:{location:{lat:12.9716,lng:77.5946}},address_components:[{long_name:'Bengaluru',types:['locality']},{long_name:'Karnataka',types:['administrative_area_level_1']},{long_name:'560001',types:['postal_code']},{short_name:'IN',types:['country']}]}]};
    const mock=vi.spyOn(globalThis,'fetch').mockImplementation(async()=>new Response(JSON.stringify(fixture),{headers:{'Content-Type':'application/json'}}));
    try{
      const a=await request(app).post('/api/addresses').set(headers).send({city:'Bengaluru',address:'Provider formatted street',source:'google',placeId:'transient-test-place',apartment:'My entered flat 12',landmark:'My entered gate',lat:12.9716,lng:77.5946});expect(a.status).toBe(201);expect(a.body.city).toBe('Bengaluru');
      const raw=await db.Address.findOne({id:a.body.id}).lean();expect(raw?.city).toBe('India');expect(raw?.state).toBe('');expect(raw?.postalCode).toBe('');expect(raw?.address).toBe('Confirmed map pin');expect(raw?.placeId).toBe('transient-test-place');expect(raw?.apartment).toBe('My entered flat 12');
      const selection=await request(app).post('/api/addresses/'+a.body.id+'/select').set(headers).send({});expect(selection.body.profile.city).toBe('Bengaluru');expect(selection.body.profile.address).toContain('Provider formatted street');
      const {authenticate}=await import('../src/auth.js');const id=await authenticate(headers.Authorization);const u=await db.User.findById(id).lean();expect(u?.profile.city).toBe('India');expect(u?.profile.address).not.toContain('Provider formatted street');expect(u?.profile.locationNotes).toContain('My entered flat 12');
      await db.User.updateOne({_id:id},{$set:{'profile.locationExpiresAt':'2020-01-01T00:00:00.000Z'}});const expired=await request(app).get('/api/profile').set(headers);expect(expired.body.deliveryAvailable).toBe(false);expect(expired.body.lat).toBeNull();
    }finally{mock.mockRestore();config.GOOGLE_MAPS_SERVER_API_KEY=old;}
  });
  it('saves all-India addresses, isolates catalogue exploration and blocks unsupported checkout',async()=>{
    const t=await token('veg',['peanut']),headers={Authorization:'Bearer '+t};
    await request(app).post('/api/cart').set(headers).send({operation:'add',dishId:'D0001',quantity:1});
    const preview=await request(app).post('/api/orders/preview').set(headers).send({});expect(preview.status).toBe(200);
    const locations=[['Visakhapatnam','Andhra Pradesh',17.6868,83.2185,false],['Vijayawada','Andhra Pradesh',16.5062,80.648,false],['Hyderabad','Telangana',17.385,78.4867,true],['Bengaluru','Karnataka',12.9716,77.5946,true],['Delhi','Delhi',28.6139,77.209,true],['Tenali','Andhra Pradesh',16.242,80.64,false]] as const;
    const saved=[];
    for(const [city,state,lat,lng,supported] of locations){const a=await request(app).post('/api/addresses').set(headers).send({city,state,lat,lng,address:'Test street, '+city,countryCode:'IN',postalCode:'530001'});expect(a.status).toBe(201);expect(a.body.supported).toBe(supported);expect(a.body.city).toBe(city);saved.push(a.body);}
    expect((await request(app).get('/api/profile').set(headers)).body.city).toBe('Bengaluru');
    const selected=await request(app).post('/api/addresses/'+saved[0].id+'/select').set(headers).send({});expect(selected.status).toBe(200);expect(selected.body.profile).toMatchObject({city:'Visakhapatnam',state:'Andhra Pradesh',deliveryAvailable:false,serviceCity:null});expect(selected.body.cart.valid).toBe(false);
    expect((await request(app).post('/api/orders/place').set(headers).send({confirmationId:preview.body.confirmationId})).status).toBe(400);
    expect((await request(app).post('/api/cart').set(headers).send({operation:'add',dishId:'D0001',quantity:1})).status).toBe(400);
    const explore=await request(app).post('/api/search').set(headers).send({city:'Hyderabad',limit:3});expect(explore.body.items.length).toBeGreaterThan(0);expect(explore.body.deliveryAvailable).toBe(false);expect(explore.body.items.every((r:any)=>r.restaurant.city==='Hyderabad'&&r.dish.veg_type==='veg'&&!r.dish.allergens.includes('peanut'))).toBe(true);
    expect((await request(app).get('/api/profile').set(headers)).body.city).toBe('Visakhapatnam');
    expect((await request(app).post('/api/search').set(headers).send({})).body.items).toHaveLength(0);
    const c=await client(t);expect((await call(c,'search_restaurants')).data.error.code).toBe('SERVICE_UNAVAILABLE');await c.close();
    expect((await request(app).post('/api/cart').set(headers).send({operation:'clear'})).status).toBe(200);
    const available=await request(app).post('/api/addresses/'+saved[2].id+'/select').set(headers).send({});expect(available.body.profile.deliveryAvailable).toBe(true);
    expect((await request(app).post('/api/cart').set(headers).send({operation:'add',dishId:explore.body.items[0].dish.id,quantity:1})).status).toBe(200);
    expect((await request(app).post('/api/orders/preview').set(headers).send({})).status).toBe(200);
  });
  it('extracts Indian locality, state and postal code and rejects foreign geocodes',async()=>{
    const {googleLocation}=await import('../src/locations.js');
    const r={formatted_address:'Test address',place_id:'test-place',geometry:{location:{lat:17.6868,lng:83.2185}},address_components:[{long_name:'Visakhapatnam',types:['locality']},{long_name:'Andhra Pradesh',types:['administrative_area_level_1']},{long_name:'530001',types:['postal_code']},{long_name:'India',short_name:'IN',types:['country']}]};
    expect(googleLocation(r)).toMatchObject({city:'Visakhapatnam',state:'Andhra Pradesh',postalCode:'530001',countryCode:'IN',supported:false});
    expect(googleLocation({...r,address_components:[{short_name:'US',types:['country']}]})).toBeNull();
  });
  it('deduplicates image misses, caches them and isolates image-provider failures',async()=>{
    const {photoFor}=await import('../src/images.js');
    const fixture={name:'Unlisted test sentinel dish',veg_type:'veg'};
    const fetcher=vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response(JSON.stringify({query:{pages:{}}}),{headers:{'Content-Type':'application/json'}}));
    try{
      expect(await Promise.all([photoFor(fixture),photoFor(fixture)])).toEqual([null,null]);
      expect(await photoFor(fixture)).toBeNull();expect(fetcher).toHaveBeenCalledTimes(1);
      await db.ImageCache.updateMany({key:{$regex:'unlisted test sentinel dish'}},{$set:{expires:new Date(0)}});
      fetcher.mockRejectedValueOnce(Error('Provider offline'));
      expect(await photoFor(fixture)).toBeNull();expect(fetcher).toHaveBeenCalledTimes(2);
    }finally{fetcher.mockRestore();}
    const t=await token();expect((await request(app).post('/api/search').set('Authorization','Bearer '+t).send({limit:1})).body.total).toBeGreaterThan(0);
  });
  it('deduplicates road requests and keeps failure estimates explicitly approximate',async()=>{
    const {config}=await import('../src/config.js'),old=config.GOOGLE_MAPS_SERVER_API_KEY;config.GOOGLE_MAPS_SERVER_API_KEY='unit-test-key';
    const fetcher=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('Routes unavailable'));
    try{
      const {routeBetween}=await import('../src/maps.js');const origin={lat:12.9716,lng:77.5946},destination={lat:12.98,lng:77.60};
      const routes=await Promise.all([routeBetween(origin,destination),routeBetween(origin,destination)]);
      expect(fetcher).toHaveBeenCalledTimes(1);expect(routes[0].source).toBe('approximate');expect(routes[0].polyline).toBeNull();
      fetcher.mockResolvedValueOnce(new Response(JSON.stringify({routes:[{duration:'121s',distanceMeters:1500,polyline:{encodedPolyline:'test-geometry'}}]}),{headers:{'Content-Type':'application/json'}}));
      const road=await routeBetween(origin,destination);expect(road.source).toBe('road');expect(road.travelMinutes).toBe(3);expect(road.distanceKm).toBe(1.5);
      expect(fetcher).toHaveBeenCalledTimes(2);
    }finally{fetcher.mockRestore();config.GOOGLE_MAPS_SERVER_API_KEY=old;}
  });
  it('keeps browsing independent of chat limits while checkout and saved allergies stay enforced',async()=>{
    const t=await token('veg',['peanut'],1000),headers={Authorization:'Bearer '+t};
    const {authenticate}=await import('../src/auth.js');const user=await authenticate(headers.Authorization);
    const {tighten}=await import('../src/commerce.js');await tighten(user,{budget:1,maxEta:1,allergens:[]});
    const browse=await request(app).post('/api/search').set(headers).send({limit:30});
    expect(browse.status).toBe(200);expect(browse.body.total).toBeGreaterThan(0);
    for(const row of browse.body.items){expect(row.dish.veg_type).toBe('veg');expect(row.dish.allergens).not.toContain('peanut');}
    const c=await client(t);expect((await call(c,'search_restaurants',{})).data.items).toHaveLength(0);await c.close();
    const addition=await request(app).post('/api/cart').set(headers).send({operation:'add',dishId:browse.body.items[0].dish.id,quantity:1});
    expect(addition.status).toBe(400);
    const distance=await request(app).post('/api/search').set(headers).send({maxDistance:0});expect(distance.body.items).toHaveLength(0);
    const {parseLimits}=await import('../src/agent.js');expect(parseLimits('Find vegetarian meals under 3 km')).toMatchObject({maxDistance:3});expect(parseLimits('Find meals under 3 km').budget).toBeUndefined();
  });
  it('owns saved addresses, rejects unsupported pins and invalidates a preview after location changes',async()=>{
    const t=await token(),other=await token(),headers={Authorization:'Bearer '+t};
    await request(app).post('/api/cart').set(headers).send({operation:'add',dishId:'D0001',quantity:1});
    const preview=await request(app).post('/api/orders/preview').set(headers).send({});expect(preview.status).toBe(200);
    const a=await request(app).post('/api/addresses').set(headers).send({label:'Work',city:'Bengaluru',address:'12 Actual Test Road',lat:12.9716,lng:77.5946});expect(a.status).toBe(201);
    expect((await request(app).post('/api/addresses/'+a.body.id+'/select').set('Authorization','Bearer '+other).send({})).status).toBe(404);
    expect((await request(app).post('/api/addresses/'+a.body.id+'/select').set(headers).send({})).status).toBe(200);
    expect((await request(app).post('/api/orders/place').set(headers).send({confirmationId:preview.body.confirmationId})).status).toBe(400);
    expect((await request(app).post('/api/addresses').set(headers).send({city:'Bengaluru',address:'Far away',lat:40,lng:-74})).status).toBe(400);
    expect((await request(app).delete('/api/addresses/'+a.body.id).set('Authorization','Bearer '+other)).status).toBe(404);
    expect((await request(app).delete('/api/addresses/'+a.body.id).set(headers)).status).toBe(200);
  });
  it('supports catalogue search and isolated conversation management without an LLM',async()=>{
    const t=await token();const other=await token();const headers={Authorization:'Bearer '+t};
    const search=await request(app).post('/api/search').set(headers).send({query:'Dosa',limit:30});
    expect(search.status).toBe(200);expect(search.body.items.length).toBeGreaterThan(0);
    for(const row of search.body.items)expect([row.dish.name,row.restaurant.name,row.restaurant.cuisine].join(' ').toLowerCase()).toContain('dosa');
    const chat=await request(app).post('/api/chat').set(headers).send({text:'Get me a Jain lunch'});
    expect(chat.status).toBe(503);
    const history=await request(app).get('/api/conversations').set(headers);
    expect(history.body[0].title).toBe('A Jain lunch');const id=history.body[0].id;
    expect((await request(app).put('/api/conversations/'+id).set(headers).send({title:'Lunch plans'})).status).toBe(200);
    expect((await request(app).get('/api/conversations/'+id).set('Authorization','Bearer '+other)).status).toBe(404);
    expect((await request(app).delete('/api/conversations/'+id).set('Authorization','Bearer '+other)).status).toBe(404);
    expect((await request(app).delete('/api/conversations/'+id).set(headers)).status).toBe(200);
    expect((await request(app).get('/api/conversations/'+id).set(headers)).status).toBe(404);
    expect((await request(app).get('/api/cart').set(headers)).status).toBe(200);
  });
  it('rejects duplicate chat request IDs before executing another operation',async()=>{
    const t=await token(),headers={Authorization:'Bearer '+t},requestId='00000000-0000-4000-8000-000000000001';
    const body={requestId,text:'Show my cart'};
    const first=await request(app).post('/api/chat').set(headers).send(body);expect(first.status).toBe(503);
    const again=await request(app).post('/api/chat').set(headers).send(body);expect(again.status).toBe(409);expect(again.body.error.code).toBe('DUPLICATE_REQUEST');
    expect((await request(app).get('/api/conversations').set(headers)).body).toHaveLength(1);
  });
  it('reorders with current prices and rejects changed restrictions atomically',async()=>{
    const t=await token('veg',[],10000),headers={Authorization:'Bearer '+t};
    await request(app).post('/api/cart').set(headers).send({operation:'add',dishId:'D0001',quantity:1});
    const preview=await request(app).post('/api/orders/preview').set(headers).send({});
    const placed=await request(app).post('/api/orders/place').set(headers).send({confirmationId:preview.body.confirmationId});
    const id=placed.body.orderId;
    const listing=await request(app).get('/api/orders').set(headers);
    expect(listing.body[0].snapshot.items[0].name).toBeTruthy();expect(listing.body[0].cancellable).toBe(true);expect(listing.body[0].expectedArrival).toBeGreaterThan(listing.body[0].created);
    expect((await request(app).post('/api/orders/'+id+'/reorder').set(headers).send({})).status).toBe(200);
    const p=await request(app).get('/api/profile').set(headers);
    await request(app).put('/api/profile').set(headers).send({...p.body,budget:1});
    const before=await request(app).get('/api/cart').set(headers);
    expect((await request(app).post('/api/orders/'+id+'/reorder').set(headers).send({})).status).toBe(400);
    const after=await request(app).get('/api/cart').set(headers);expect(after.body.items).toEqual(before.body.items);
    expect((await request(app).post('/api/orders/place').set(headers).send({confirmationId:preview.body.confirmationId})).status).toBe(400);
  });
  it('persists the pending approval for a conversation',async()=>{
    const id='pending-approval-test';
    await db.Conversation.create({id,user:'test-user',messages:[]});
    await db.Conversation.updateOne({id},{$set:{pending:{confirmationId:'preview-id',high:true,stage:0}}});
    const row=await db.Conversation.findOne({id}).lean();
    expect(row?.pending).toEqual({confirmationId:'preview-id',high:true,stage:0});
  });
  it('classifies pre-execution tool-generation errors without retrying quota or authentication errors',async()=>{
    const {diagnostic}=await import('../src/agent.js');
    expect(diagnostic({statusCode:400,message:'Failed to call a function: tool_use_failed'}).category).toBe('invalid_tool_call');
    expect(diagnostic({statusCode:429,message:'tool_use_failed'}).category).toBe('rate_limit');
    expect(diagnostic({statusCode:401,message:'tool_use_failed'}).category).toBe('authentication');
  });
  it('extracts multiple explicit restrictions without confusing time and budget',async()=>{
    const {parseLimits}=await import('../src/agent.js');
    const limits=parseLimits('Spicy vegetarian food under ₹300 in 30 minutes, allergic to peanuts and dairy');
    expect(limits).toMatchObject({diet:'veg',budget:300,maxEta:30,minSpice:4});
    expect(limits.allergens).toEqual(expect.arrayContaining(['peanut','dairy']));
    expect(parseLimits('food within 30 minutes').budget).toBeUndefined();
  });
  it('signs up and logs in, rejecting bad and expired credentials',async()=>{
    const profile={name:'Test User',email:'signup@example.com',address:'12 Test Road',city:'Bengaluru',diet:'veg',allergens:[],budget:1000,lat:null,lng:null};
    const signup=await request(app).post('/api/auth/signup').send({profile,password:'secure-password'});
    expect(signup.status).toBe(201);
    expect((await request(app).post('/api/auth/login').send({email:profile.email,password:'wrong-password'})).status).toBe(401);
    const login=await request(app).post('/api/auth/login').send({email:profile.email,password:'secure-password'});
    expect(login.status).toBe(200);
    const expired=jwt.sign({},process.env.JWT_SECRET!,{subject:'507f1f77bcf86cd799439011',issuer:'twiggy-genie',expiresIn:-1});
    expect((await request(app).get('/api/profile').set('Authorization','Bearer '+expired)).status).toBe(401);
    const auth='Bearer '+login.body.token;
    await request(app).post('/api/cart').set('Authorization',auth).send({operation:'add',dishId:'D0001'});
    const p=(await request(app).post('/api/orders/preview').set('Authorization',auth).send({})).body;
    expect((await request(app).put('/api/profile').set('Authorization',auth).send({...profile,address:'New address'})).status).toBe(200);
    expect((await request(app).post('/api/orders/place').set('Authorization',auth).send({confirmationId:p.confirmationId})).status).toBe(400);
  });
  it('authenticates and isolates fresh evaluation users',async()=>{
    const a=await token(),b=await token();expect(a).not.toBe(b);
    expect((await request(app).get('/api/cart').set('Authorization','Bearer invalid')).status).toBe(401);
    const c=await client(a),d=await client(b);
    expect((await call(c,'add_to_cart',{dishId:'D0001'})).error).toBe(false);
    expect((await call(d,'view_cart')).data.items).toHaveLength(0);
    const preview=(await call(c,'preview_order')).data;
    expect((await call(d,'place_order',{confirmationId:preview.confirmationId})).error).toBe(true);
    await c.close();await d.close();
  });
  it('discovers mandatory tools and validates inputs',async()=>{
    const c=await client(await token());const list=await c.listTools();
    for(const [name,field] of [['get_menu','restaurantId'],['add_to_cart','dishId'],['place_order','confirmationId']])
      expect(list.tools.find(t=>t.name===name)?.inputSchema.required).toContain(field);
    for(const n of ['search_restaurants','get_menu','add_to_cart','view_cart','preview_order','place_order','track_order','cancel_order'])
      expect(list.tools.some(t=>t.name===n)).toBe(true);
    const r=await call(c,'add_to_cart',{dishId:'D0001',quantity:-1});expect(r.error).toBe(true);
    await c.close();
  });
  it('enforces diet, allergens, availability and budgets on real records',async()=>{
    const c=await client(await token('veg',['dairy','peanut'],200));
    const nonveg=await db.Dish.findOne({veg_type:'nonveg'}).lean();
    expect((await call(c,'add_to_cart',{dishId:nonveg!.id})).error).toBe(true);
    const dairy=await db.Dish.findOne({allergens:'dairy'}).lean();
    expect((await call(c,'add_to_cart',{dishId:dairy!.id})).error).toBe(true);
    const closed=await db.Restaurant.findOne({is_open:false}).lean();
    const cd=await db.Dish.findOne({restaurant_id:closed!.id}).lean();
    expect((await call(c,'add_to_cart',{dishId:cd!.id})).error).toBe(true);
    const search=await call(c,'search_restaurants',{maxPrice:200});
    expect(search.data.items.every((x:any)=>x.dish.veg_type==='veg'&&!x.dish.allergens.includes('dairy')&&!x.dish.allergens.includes('peanut'))).toBe(true);
    await c.close();
  });
  it('persists request restrictions, protects catalogue text and calculates prices',async()=>{
    const c=await client(await token('veg',[],400));
    await call(c,'set_order_constraints',{allergens:['peanuts'],maxEta:90});
    const result=await call(c,'search_restaurants',{limit:100});
    expect(result.error).toBe(false);
    for(const row of result.data.items){
      expect(row.restaurant).not.toHaveProperty('description');
      expect(row.dish.allergens).not.toContain('peanut');
    }
    const added=await call(c,'add_to_cart',{dishId:'D0001'});
    expect(added).toEqual(expect.objectContaining({error:false}));
    expect(added.data.total).toBe(343);
    expect((await call(c,'update_cart',{operation:'set',dishId:'D0001',quantity:2})).error).toBe(true);
    expect((await call(c,'view_cart')).data.total).toBe(343);
    const alternative=await db.Dish.findOne({restaurant_id:'R001',veg_type:'veg',price:{$lte:400},allergens:{$nin:['peanut']}}).lean();
    expect((await call(c,'update_cart',{operation:'replace',dishId:'D0001',newDishId:alternative!.id})).error).toBe(false);
    await c.close();
  });
  it('requires a fresh single-use preview and prevents concurrent duplicate orders',async()=>{
    const c=await client(await token('veg',[],10000));
    await call(c,'add_to_cart',{dishId:'D0001'});
    const first=(await call(c,'preview_order')).data;
    await call(c,'update_cart',{operation:'set',dishId:'D0001',quantity:2});
    expect((await call(c,'place_order',{confirmationId:first.confirmationId})).error).toBe(true);
    const p=(await call(c,'preview_order')).data;
    const results=await Promise.all([call(c,'place_order',{confirmationId:p.confirmationId}),call(c,'place_order',{confirmationId:p.confirmationId})]);
    expect(results.filter(r=>!r.error)).toHaveLength(1);
    const order=results.find(r=>!r.error)!.data;
    expect((await call(c,'track_order',{orderId:order.orderId})).data.status).toBe('PLACED');
    expect((await call(c,'cancel_order',{orderId:order.orderId})).data.status).toBe('CANCELLED');
    expect((await call(c,'cancel_order',{orderId:order.orderId})).error).toBe(true);
    await c.close();
  });
  it('requires a second approval for high-value orders and rejects expiry',async()=>{
    const c=await client(await token('veg',[],10000));
    await call(c,'add_to_cart',{dishId:'D0001',quantity:7});
    const p=(await call(c,'preview_order')).data;expect(p.additionalConfirmationRequired).toBe(true);
    expect((await call(c,'place_order',{confirmationId:p.confirmationId})).error).toBe(true);
    await call(c,'confirm_high_value',{confirmationId:p.confirmationId});
    await db.Confirmation.updateOne({id:p.confirmationId},{$set:{expires:new Date(0)}});
    expect((await call(c,'place_order',{confirmationId:p.confirmationId})).error).toBe(true);
    const p2=(await call(c,'preview_order')).data;
    await call(c,'confirm_high_value',{confirmationId:p2.confirmationId});
    expect((await call(c,'place_order',{confirmationId:p2.confirmationId})).error).toBe(false);
    await c.close();
  });
});
