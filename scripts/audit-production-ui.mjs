import {chromium,expect} from '@playwright/test';
import {randomBytes} from 'node:crypto';
import {writeFile,mkdir} from 'node:fs/promises';

const origin=process.env.UI_BASE_URL??'https://frontend-alpha-rose-16.vercel.app';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1280,height:900}});
const checks=[],pageErrors=[];
page.on('pageerror',e=>pageErrors.push(e.message.replace(/([?&]key=)[^&\s]+/g,'$1[redacted]')));
async function check(name,fn){try{const evidence=await fn();checks.push({name,passed:true,evidence});console.log('PASS',name);}catch(e){checks.push({name,passed:false,error:String(e.message).slice(0,250)});console.log('FAIL',name);}}
await mkdir('docs/screenshots',{recursive:true});
const email='assessment-ui-'+Date.now()+'@example.com',password=randomBytes(24).toString('hex');
try{
 await check('public landing, signup and login',async()=>{
  await page.goto(origin,{timeout:90000});await expect(page.getByRole('heading',{name:/Your cravings/})).toBeVisible();
  await page.getByRole('link',{name:'Get started'}).click();await page.getByLabel('Name',{exact:true}).fill('Assessment Tester');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByLabel('Delivery address').fill('12 Test Road');await page.getByRole('button',{name:'Create account'}).click();await expect(page.getByRole('heading',{name:'Food conversations'})).toBeVisible({timeout:60000});
  await page.getByRole('button',{name:'Log out'}).click();await page.goto(origin+'/login');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Log in'}).click();await expect(page.getByRole('heading',{name:'Food conversations'})).toBeVisible({timeout:60000});
  return {signup:true,login:true};
 });
 await check('catalogue to preview, placement, tracking and cancellation',async()=>{
  await page.getByRole('link',{name:'Discover',exact:true}).click();await expect(page.locator('.food-card').first()).toBeVisible({timeout:60000});await page.getByRole('button',{name:'Add',exact:true}).first().click();await page.getByRole('button',{name:'Review order'}).click();await expect(page.getByText('Simulated checkout. No payment is collected.')).toBeVisible();await page.screenshot({path:'docs/screenshots/audit-checkout.png'});await page.getByRole('button',{name:'Confirm and place order'}).click();await expect(page.getByRole('heading',{name:'Order tracking'})).toBeVisible({timeout:60000});await page.screenshot({path:'docs/screenshots/audit-tracking.png'});
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Cancel order',exact:true}).click();await expect(page.getByText('Order cancelled.',{exact:true})).toBeVisible();return {preview:true,placed:true,cancelled:true};
 });
 await check('live Places discovery and responsive layout',async()=>{
  await page.getByRole('button',{name:'Change delivery location'}).click();const modal=page.getByRole('dialog',{name:'Select delivery location'});await modal.getByRole('combobox',{name:'Search address'}).fill('Visakhapatnam 530001');await expect(modal.getByRole('option').first()).toBeVisible({timeout:30000});await modal.getByRole('option').first().click();await expect(modal.getByRole('button',{name:'Confirm delivery location'})).toBeEnabled({timeout:30000});await modal.getByRole('button',{name:'Confirm delivery location'}).click();await expect(modal).toHaveCount(0);
  await page.getByRole('link',{name:'Discover',exact:true}).click();await expect(page.locator('.live-restaurant-card').first()).toBeVisible({timeout:60000});await expect.poll(()=>page.locator('.live-photo img').evaluateAll(imgs=>imgs.some(i=>i.complete&&i.naturalWidth>0)),{timeout:30000}).toBe(true);await page.screenshot({path:'docs/screenshots/audit-live-discovery.png'});
  await page.getByRole('button',{name:'Explore on map'}).click();await expect(page.locator('.map-wrap').first()).toBeVisible();const widths=[];
  for(const width of [375,768,1280,1920]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);widths.push(width);}
  return {liveListings:true,photoLoaded:true,mapVisible:true,widths};
 });
}finally{await browser.close();await writeFile('evals/results/final-assessment-ui.json',JSON.stringify({checkedAt:new Date().toISOString(),origin,checks,pageErrors},null,2));}
if(checks.some(c=>!c.passed)||pageErrors.length)process.exitCode=1;
