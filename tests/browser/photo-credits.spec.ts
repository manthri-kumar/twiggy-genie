import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

test('loaded photo credits use an accessible dialog without adding a layout column',async({page})=>{
  test.setTimeout(90000);
  // Controlled metadata makes the previously missing loaded-photo state deterministic.
  const photos=JSON.parse(readFileSync('backend/src/photo-catalogue.json','utf8'));
  const photo=Object.values(photos)[0];
  await page.route('**/api/images',route=>route.fulfill({json:Object.fromEntries(route.request().postDataJSON().dishIds.map((id:string)=>[id,photo]))}));
  await page.goto('/signup');
  await page.getByLabel('Name',{exact:true}).fill('Credits Layout Tester');
  await page.getByLabel('Email',{exact:true}).fill('credits-'+Date.now()+'@example.com');
  await page.getByLabel('Password',{exact:true}).fill('secure-test-password');
  await page.getByLabel('Delivery address').fill('12 Test Road');
  await page.getByRole('button',{name:'Create account'}).click();
  await page.getByRole('link',{name:'Discover',exact:true}).click();
  await expect(page.locator('.food-photo img').first()).toBeAttached();
  await expect(page.locator('.app-shell > .photo-credits-entry')).toHaveCount(0);
  await expect(page.locator('.main-area > .photo-credits-entry')).toHaveCount(1);
  for(const path of ['/genie','/discover','/orders','/profile']){
    await page.setViewportSize({width:1920,height:900});
    await page.locator('.sidebar nav a[href="'+path+'"]').click();
    for(const width of [1920,1280,768,375]){
      await page.setViewportSize({width,height:900});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const main=await page.locator('.main-area').boundingBox();
      expect(Math.round(main!.x+main!.width)).toBe(width);
      if(width<=900||path==='/orders')await page.locator('.topbar .cart-toggle').click();
      await expect.poll(async()=>{const cart=await page.locator('.cart-panel').boundingBox();return Math.round(cart!.x+cart!.width);}).toBe(width);
      if(width<=900||path==='/orders')await page.locator('.cart-panel .close-drawer').click();
      const entry=page.getByRole('button',{name:'Photo credits',exact:true});await entry.click();
      const dialog=page.getByRole('dialog',{name:'Photo credits',exact:true});
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('link',{name:'Original photograph'}).first()).toHaveAttribute('href',/commons\.wikimedia\.org/);
      await expect(dialog.getByRole('link',{name:/CC BY/}).first()).toHaveAttribute('href',/creativecommons\.org/);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await dialog.getByRole('link').last().focus();await page.keyboard.press('Tab');
      await expect(dialog.getByRole('button',{name:'Close photo credits'})).toBeFocused();
      await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(entry).toBeFocused();
    }
  }
});
