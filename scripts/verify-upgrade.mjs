import {chromium,expect} from '@playwright/test';
import {randomBytes} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
const base=process.env.VERIFY_BASE_URL??'https://twiggy-genie-k3lg.onrender.com',origin=process.env.UI_BASE_URL??'https://frontend-alpha-rose-16.vercel.app';
const checks=[],observations={},errors=[];let token;
async function api(path,body,method){const r=await fetch(base+path,{method:method??(body===undefined?'GET':'POST'),headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(90000)});const data=await r.json();if(!r.ok)throw Error(path+' '+r.status+' '+(data.error?.code??''));return data;}
async function check(name,fn){try{await fn();checks.push({name,passed:true});console.log('PASS',name);}catch(e){checks.push({name,passed:false,error:String(e.message).slice(0,300)});console.log('FAIL',name,String(e.message).slice(0,300));}}
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1280,height:900},permissions:[]});
page.on('pageerror',e=>errors.push(e.message.replace(/([?&]key=)[^&\s]+/g,'$1[redacted]')));
try{
 await check('live signup, production connection and nonempty Discover',async()=>{
  await page.goto(origin+'/signup',{timeout:90000});await page.getByLabel('Name',{exact:true}).fill('Upgrade Verification');await page.getByLabel('Email',{exact:true}).fill('upgrade-'+Date.now()+'@example.com');await page.getByLabel('Password',{exact:true}).fill(randomBytes(18).toString('hex'));await page.getByLabel('Delivery address').fill('Verification address');await page.getByRole('button',{name:'Create account'}).click();await expect(page.getByRole('heading',{name:'Food conversations'})).toBeVisible({timeout:90000});
  token=await page.evaluate(()=>sessionStorage.getItem('twiggy_token'));
  await page.getByRole('link',{name:'Discover',exact:true}).click();await expect(page.locator('.food-card').first()).toBeVisible({timeout:90000});
  observations.backend=base;observations.integrations=await api('/api/integrations');
 });
 await check('advanced filters remain collapsed, blanks preserve results and zero state is valid',async()=>{
  await expect(page.getByRole('dialog',{name:'Advanced food filters'})).toHaveCount(0);await page.getByRole('button',{name:/^Filters/}).click();await expect(page.getByLabel('Maximum price',{exact:true})).toHaveValue('');await page.getByLabel('Maximum price',{exact:true}).fill('1');await page.getByRole('button',{name:'Apply Filters'}).click();await expect(page.locator('.pagination')).toContainText('0–0 of 0',{timeout:30000});await page.getByRole('button',{name:'Reset optional filters',exact:true}).first().click();await expect(page.locator('.food-card').first()).toBeVisible();
 });
 await check('Commons photos resolve with source and license metadata',async()=>{
  const rows=await api('/api/search',{query:'Masala Dosa',limit:1});const id=rows.items[0]?.dish.id;if(!id)throw Error('No official dosa');const photos=await api('/api/images',{dishIds:[id]});const photo=photos[id];observations.photo=photo;if(!photo?.sourceUrl||!photo.licenseUrl)throw Error('No licensed image returned');
  await page.getByLabel('Search catalogue').fill('Masala Dosa');await expect(page.locator('.food-photo img').first()).toBeVisible({timeout:60000});await expect.poll(()=>page.locator('.food-photo img').first().evaluate(img=>img.complete&&img.naturalWidth>0),{timeout:30000}).toBe(true);await expect(page.getByRole('button',{name:'Photo credits',exact:true})).toBeVisible();
 });
 await check('Google server geocoding works or reports a concrete external blocker',async()=>{
  const rows=await api('/api/location/search',{query:'MG Road Bengaluru India'});observations.geocode={results:rows.length,supported:rows.some(r=>r.city==='Bengaluru')};if(!rows.some(r=>r.city==='Bengaluru'))throw Error('No supported Google address returned');
 });
 await check('location picker, manual address confirmation and saved address persistence',async()=>{
  await page.getByRole('button',{name:'Change delivery location'}).click();const modal=page.getByRole('dialog',{name:'Select delivery location'});await expect(modal).toBeVisible();await modal.getByRole('button',{name:'Use my current location'}).click();await expect(modal.getByRole('alert')).toContainText('Location permission was denied',{timeout:15000});await modal.getByLabel('Street / delivery address').fill('42 Production Verification Road');await modal.getByRole('button',{name:'Confirm delivery location'}).click();await expect(modal).toHaveCount(0);await page.reload();await expect(page.getByRole('button',{name:'Change delivery location'})).toContainText('42 Production');observations.savedAddresses=(await api('/api/addresses')).length;
 });
 await check('live preview, recorded order, route label and cancellation',async()=>{
  const rows=await api('/api/search',{query:'Dosa',limit:1});const d=rows.items[0];await api('/api/cart',{operation:'add',dishId:d.dish.id,quantity:1});const preview=await api('/api/orders/preview',{});if(!preview.confirmationId)throw Error('Missing preview');if((await api('/api/orders')).length)throw Error('Premature order');const order=await api('/api/orders/place',{confirmationId:preview.confirmationId});observations.preview={total:preview.total,eta:preview.eta,etaSource:preview.etaSource};const orderRoute=await api('/api/orders/'+order.orderId+'/route');observations.orderRoute={source:orderRoute.source,available:orderRoute.available,notice:orderRoute.available===false?orderRoute.notice:undefined};await api('/api/orders/'+order.orderId+'/cancel',{});
  const road=await api('/api/routes/'+d.restaurant.id);observations.restaurantRoute={source:road.source,destinationApproximate:road.destinationApproximate};
 });
 await check('Google browser SDK configuration and address UI',async()=>{
  await page.getByRole('button',{name:'Change delivery location'}).click();await expect(page.locator('gmp-place-autocomplete')).toBeVisible({timeout:20000});await expect(page.getByRole('region',{name:'Map',exact:true})).toBeVisible({timeout:20000});await expect(page.locator('gmp-advanced-marker').first()).toBeAttached({timeout:20000});
  const widget=page.locator('gmp-place-autocomplete'),input=widget.getByRole('combobox');await input.fill('MG Road Bengaluru');await expect(widget.getByRole('option').first()).toBeVisible({timeout:20000});await input.press('ArrowDown');await input.press('Enter');await expect(page.getByText('Google-derived location details require refresh within 29 days.')).toBeVisible({timeout:20000});await page.screenshot({path:'docs/screenshots/production-location.png'});await page.getByRole('button',{name:'Confirm delivery location'}).click();await expect(page.getByRole('dialog',{name:'Select delivery location'})).toHaveCount(0);

 });
 await check('confirmed Google pin produces a recorded road route for an actual order',async()=>{
  const rows=await api('/api/search',{query:'Dosa',limit:1}),d=rows.items[0];await api('/api/cart',{operation:'add',dishId:d.dish.id,quantity:1});const preview=await api('/api/orders/preview',{});observations.confirmedPinPreview={etaSource:preview.etaSource,total:preview.total};const order=await api('/api/orders/place',{confirmationId:preview.confirmationId});const route=await api('/api/orders/'+order.orderId+'/route');observations.confirmedOrderRoute={source:route.source,available:route.available,destinationApproximate:route.destinationApproximate};if(route.source!=='road'||route.destinationApproximate)throw Error('Confirmed order did not return a precise Google road route');await page.getByRole('link',{name:'Orders',exact:true}).click();await page.getByRole('button',{name:'Track / view details'}).first().click();await expect(page.locator('.order-detail .route-panel')).toContainText('Google road estimate',{timeout:30000});await page.screenshot({path:'docs/screenshots/production-order-route.png'});await api('/api/orders/'+order.orderId+'/cancel',{});await page.getByRole('link',{name:'Discover',exact:true}).click();
 });
 await check('production viewport screenshots at all assessment widths',async()=>{
  const close=page.getByRole('button',{name:'Close location picker'});if(await close.count())await close.click();await page.getByLabel('Search catalogue').fill('');await expect(page.locator('.food-card').first()).toBeVisible();
  for(const width of [375,768,1280,1920]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);await page.screenshot({path:'docs/screenshots/production-discover-'+width+'.png'});}
 });
}finally{await browser.close();await writeFile('evals/results/location-product-verification.json',JSON.stringify({checkedAt:new Date().toISOString(),origin,base,checks,observations,pageErrors:errors},null,2));}
if(checks.some(c=>!c.passed)||errors.length)process.exitCode=1;
