import {chromium,expect} from '@playwright/test';
import {randomBytes} from 'node:crypto';
import {writeFile,mkdir} from 'node:fs/promises';
const origin=process.env.UI_BASE_URL??'https://frontend-alpha-rose-16.vercel.app';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const checks=[],pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
async function check(name,fn){try{await fn();checks.push({name,passed:true});console.log('PASS',name);}catch(e){checks.push({name,passed:false,error:String(e.message).slice(0,500)});console.log('FAIL',name,String(e.message).slice(0,200));}}
await mkdir('docs/screenshots',{recursive:true});
try{
  await check('production signup and saved restrictions',async()=>{
    await page.goto(origin+'/signup',{timeout:120000});
    await page.getByLabel('Name',{exact:true}).fill('Live Product Tester');
    await page.getByLabel('Email',{exact:true}).fill('live-product-'+Date.now()+'@example.com');
    await page.getByLabel('Password',{exact:true}).fill(randomBytes(18).toString('hex'));
    await page.getByLabel('Delivery address').fill('42 Verification Road');
    await page.getByRole('button',{name:'Create account'}).click();
    await expect(page.getByRole('heading',{name:'Food conversations'})).toBeVisible({timeout:120000});
    await page.getByRole('link',{name:'Preferences',exact:true}).click();
    await page.getByLabel('Allergens (comma separated)').fill('peanut');
    await page.getByLabel('Default budget (₹)').fill('300');
    await page.getByRole('button',{name:'Save preferences'}).click();
    await expect(page.getByText('Preferences saved.')).toBeVisible();
  });
  if(process.env.UI_VERIFY_GENIE==='1'){
    await check('live assessment prompt, MCP preview, budget follow-up and confirmation',async()=>{
      await page.getByRole('link',{name:'Genie chat',exact:true}).click();
      await page.getByLabel('Message Genie').fill("Order something spicy under ₹300 that arrives in 30 minutes. I'm vegetarian and allergic to peanuts.");
      await page.getByRole('button',{name:'Send message'}).click();
      await expect(page.locator('.inline-preview').filter({hasText:'Order preview'}).first()).toBeVisible({timeout:210000});
      await expect(page.locator('.trace').filter({hasText:'Preparing your order preview'}).first()).toBeVisible();
      await expect(page.getByRole('button',{name:'Send message'})).toBeVisible({timeout:210000});
      await page.screenshot({path:'docs/screenshots/production-genie-preview.png',fullPage:true});
      await page.getByRole('button',{name:'Make it two.',exact:true}).click();
      await expect(page.locator('.messages')).toContainText(/budget/i,{timeout:120000});
      await expect(page.getByRole('button',{name:'Send message'})).toBeVisible({timeout:120000});
      await page.getByRole('button',{name:'Review order'}).click();
      await page.getByRole('button',{name:'Confirm and place order'}).click();
      await expect(page.getByRole('heading',{name:'Order tracking'})).toBeVisible({timeout:120000});
    });
  }
  await check('manual catalogue, menu, shared cart and checkout',async()=>{
    await page.getByRole('link',{name:'Discover',exact:true}).click();
    await page.getByLabel('Search catalogue').fill('Dosa');
    await expect(page.locator('.food-card').first()).toBeVisible({timeout:60000});
    await page.getByRole('button',{name:'View restaurant menu'}).first().click();
    await expect(page.getByRole('button',{name:'Back to discovery'})).toBeVisible();
    await page.getByRole('button',{name:'Add',exact:true}).first().click();
    await page.getByRole('button',{name:'Review order'}).click();
    await page.getByRole('button',{name:'Confirm and place order'}).click();
    await expect(page.getByRole('heading',{name:'Order tracking'})).toBeVisible({timeout:120000});
    await expect(page.locator('.order-timeline li')).toHaveCount(5);
    await page.screenshot({path:'docs/screenshots/production-orders-desktop.png',fullPage:true});
  });
  await check('backend status progresses automatically and eligible cancellation works',async()=>{
    await expect(page.locator('.order-timeline .current strong')).toHaveText('Restaurant accepted',{timeout:90000});
    page.on('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'Cancel order',exact:true}).click();
    await expect(page.getByText('Order cancelled.',{exact:true})).toBeVisible({timeout:30000});
    await expect(page.locator('.order-detail')).toContainText('Delivery progression has stopped.');
    await page.getByRole('button',{name:'Reorder',exact:true}).first().click();
    await expect(page.getByRole('button',{name:'Review order'})).toBeVisible();
  });
  await check('responsive workspace at four target widths',async()=>{
    for(const width of [375,768,1280,1920]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);}
    await page.setViewportSize({width:375,height:850});await page.screenshot({path:'docs/screenshots/production-orders-mobile.png',fullPage:true});
  });
}finally{await browser.close();}
const report={checkedAt:new Date().toISOString(),origin,checks,pageErrors};
await writeFile('evals/results/product-browser-verification.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(checks.some(c=>!c.passed)||pageErrors.length)process.exitCode=1;
