import {chromium,expect} from '@playwright/test';
import {randomBytes} from 'node:crypto';

const origin=process.env.UI_BASE_URL??'https://frontend-alpha-rose-16.vercel.app';
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1280,height:900}});
await context.addInitScript(()=>{
  class FakeSpeechRecognition {
    start(){this.onstart?.();setTimeout(()=>{this.onresult?.({results:[[{transcript:'mujhe dosa chahiye'}]]});this.onend?.();},20);}
    stop(){this.onend?.();}
  }
  window.SpeechRecognition=FakeSpeechRecognition;
});
const page=await context.newPage();
const email=`bonus-${Date.now()}@example.com`,password=randomBytes(18).toString('hex');
const checks=[];
async function check(name,fn){try{const evidence=await fn();checks.push({name,passed:true,evidence});console.log('PASS',name);}catch(error){checks.push({name,passed:false,error:String(error.message)});console.log('FAIL',name,error.message);}}
try {
  await check('signup and voice capture',async()=>{
    await page.goto(origin,{waitUntil:'domcontentloaded',timeout:90000});
    await page.getByRole('link',{name:'Get started'}).click();
    await page.getByLabel('Name',{exact:true}).fill('Bonus Tester');
    await page.getByLabel('Email',{exact:true}).fill(email);
    await page.getByLabel('Password',{exact:true}).fill(password);
    await page.getByLabel('Delivery address').fill('12 Test Road');
    await page.getByRole('button',{name:'Create account'}).click();
    await expect(page.getByRole('heading',{name:'Food conversations'})).toBeVisible({timeout:60000});
    await page.getByRole('button',{name:'Speak your order'}).click();
    await expect(page.getByText('You',{exact:true}).last()).toBeVisible({timeout:10000});
    return {speechRecognitionMocked:true,transcript:'mujhe dosa chahiye'};
  });
  await check('group invitation workflow',async()=>{
    await page.getByRole('link',{name:'Group order',exact:true}).click();
    await page.getByRole('button',{name:'Create group invitation'}).click();
    await expect(page.getByLabel('Group invitation link')).toHaveValue(/\/group\?invite=/);
    await expect(page.getByText(/Group created/)).toBeVisible();
    return {shareableInvite:true};
  });
  await check('time and weather recommendations surface',async()=>{
    await page.getByRole('link',{name:'Discover',exact:true}).click();
    await expect(page.locator('.context-recommendations')).toBeVisible({timeout:30000});
    const contextText=await page.locator('.context-recommendations').innerText();
    await expect(page.locator('.context-recommendations')).toContainText(/°C|Current weather unavailable/);
    return {contextualSection:true,weatherDisplayed:/°C/.test(contextText)};
  });
} finally {await browser.close();}
if(checks.some(c=>!c.passed))process.exitCode=1;
console.log(JSON.stringify({checkedAt:new Date().toISOString(),origin,checks},null,2));
