import {chromium,expect} from '@playwright/test';
import {randomBytes} from 'node:crypto';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const results=[];
async function check(name,fn){try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:String(e.message).slice(0,350)});}}
const base='https://frontend-alpha-rose-16.vercel.app';
try {
  await check('landing',async()=>{await page.goto(base,{timeout:120000});await expect(page.getByRole('heading',{name:/Your cravings/})).toBeVisible();});
  await check('signup',async()=>{await page.getByRole('link',{name:'Get started'}).click();await page.getByLabel('Name',{exact:true}).fill('Production Tester');await page.getByLabel('Email',{exact:true}).fill('prod-ui-'+Date.now()+'@example.com');await page.getByLabel('Password',{exact:true}).fill(randomBytes(18).toString('hex'));await page.getByLabel('Delivery address').fill('12 Test Road');await page.getByRole('button',{name:'Create account'}).click();await expect(page.getByRole('heading',{name:'Food conversations'})).toBeVisible({timeout:120000});});
  await check('live Genie response',async()=>{await page.getByLabel('Message Genie').fill('Find vegetarian food under ₹300');await page.getByRole('button',{name:'Send message'}).click();await expect(page.locator('.message.assistant p').first()).toBeVisible({timeout:45000});});
  await check('discover and cart',async()=>{await page.getByRole('link',{name:'Discover'}).click();await page.getByRole('button',{name:'Add',exact:true}).first().click();await expect(page.getByRole('button',{name:'Review order'})).toBeVisible();});
  await check('preview and place',async()=>{await page.getByRole('button',{name:'Review order'}).click();await expect(page.getByRole('heading',{name:'Review your order'})).toBeVisible();await page.getByRole('button',{name:'Confirm and place order'}).click();await expect(page.getByRole('heading',{name:'Order tracking'})).toBeVisible({timeout:120000});});
  await check('mobile layout',async()=>{await page.setViewportSize({width:375,height:850});await page.goto(base+'/signup');expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);});
} finally {await browser.close();}
console.log(JSON.stringify({results,pageErrors:errors},null,2));if(results.some(r=>!r.pass)||errors.length)process.exitCode=1;
