import {chromium,expect} from '@playwright/test';
import {randomBytes} from 'node:crypto';
import {writeFile,mkdir} from 'node:fs/promises';
const origin=process.env.UI_BASE_URL??'https://frontend-alpha-rose-16.vercel.app';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1280,height:900}}),checks=[],pageErrors=[];
page.on('pageerror',e=>pageErrors.push(e.message));
async function check(name,fn){try{const evidence=await fn();checks.push({name,passed:true,evidence});console.log('PASS',name);}catch(e){checks.push({name,passed:false,error:String(e.message).slice(0,500)});console.log('FAIL',name,String(e.message).slice(0,250));}}
await mkdir('docs/screenshots',{recursive:true});
try{
 await check('production photos load and credits occupy no extra column',async()=>{
  await page.goto(origin+'/signup',{timeout:90000});await page.getByLabel('Name',{exact:true}).fill('Credits Verification');await page.getByLabel('Email',{exact:true}).fill('credits-live-'+Date.now()+'@example.com');await page.getByLabel('Password',{exact:true}).fill(randomBytes(18).toString('hex'));await page.getByLabel('Delivery address').fill('Verification address');await page.getByRole('button',{name:'Create account'}).click();await page.getByRole('link',{name:'Discover',exact:true}).click({timeout:90000});
  await expect(page.locator('.main-area > .photo-credits-entry')).toHaveCount(1,{timeout:60000});await expect(page.locator('.app-shell > .photo-credits-entry')).toHaveCount(0);
  await expect.poll(()=>page.locator('.food-photo img').evaluateAll(images=>images.some(img=>img.complete&&img.naturalWidth>0)),{timeout:60000}).toBe(true);
  return {realImagesLoaded:true};
 });
 for(const path of ['/genie','/discover','/orders','/profile'])await check(path+' fills the screen with aligned cart and accessible credits',async()=>{
  await page.setViewportSize({width:1920,height:900});await page.locator('.sidebar nav a[href="'+path+'"]').click();if(path==='/discover'){await expect(page.locator('.food-grid .food-card h3').first()).toBeVisible({timeout:60000});await expect.poll(()=>page.locator('.food-photo img').evaluateAll(images=>images.some(img=>img.complete&&img.naturalWidth>0)),{timeout:30000}).toBe(true);}const widths=[];
  for(const width of [1920,1280,768,375]){
   await page.setViewportSize({width,height:900});const available=await page.evaluate(()=>document.documentElement.clientWidth);
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
   const main=await page.locator('.main-area').boundingBox();expect(Math.round(main.x+main.width)).toBe(available);
   const drawer=width<=900||path==='/orders';if(drawer)await page.locator('.topbar .cart-toggle').click();
   await expect.poll(async()=>{const cart=await page.locator('.cart-panel').boundingBox();return Math.round(cart.x+cart.width);}).toBe(available);
   if(drawer)await page.locator('.cart-panel .close-drawer').click();
   const entry=page.getByRole('button',{name:'Photo credits',exact:true});await entry.click();const dialog=page.getByRole('dialog',{name:'Photo credits',exact:true});await expect(dialog).toBeVisible();
   await expect(dialog.getByRole('link',{name:'Original photograph'}).first()).toHaveAttribute('href',/^https:\/\/commons\.wikimedia\.org\//);await expect(dialog.getByRole('link',{name:/CC BY/}).first()).toHaveAttribute('href',/^https:\/\/creativecommons\.org\//);
   const credits=await dialog.locator('.photo-credits-list li').count();expect(credits).toBeGreaterThan(0);await dialog.getByRole('link').last().focus();await page.keyboard.press('Tab');await expect(dialog.getByRole('button',{name:'Close photo credits'})).toBeFocused();
   if(width===1280&&path==='/genie')await page.screenshot({path:'docs/screenshots/photo-credits-dialog.png'});
   await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(entry).toBeFocused();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
   if(width===1280||width===375){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'docs/screenshots/credits-layout-'+path.slice(1)+'-'+width+'.png'});}
   widths.push({width,mainRight:Math.round(main.x+main.width),cartRight:available,credits,overflow:false,keyboardVerified:true});
  }
  return widths;
 });
}finally{await browser.close();await writeFile('evals/results/credits-layout-verification.json',JSON.stringify({checkedAt:new Date().toISOString(),origin,mode:'Actual production browser requests, no mocks',checks,pageErrors},null,2));}
if(checks.some(c=>!c.passed)||pageErrors.length)process.exitCode=1;
