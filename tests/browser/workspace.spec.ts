import {test,expect} from '@playwright/test';
test('sign up, browse, add and review a real cart',async({page})=>{
  await page.goto('/');
  await expect(page.getByRole('heading',{name:/Your cravings/})).toBeVisible();
  await page.getByRole('link',{name:'Get started'}).click();
  await page.getByLabel('Name',{exact:true}).fill('Browser Tester');
  await page.getByLabel('Email',{exact:true}).fill('browser-'+Date.now()+'@example.com');
  await page.getByLabel('Password',{exact:true}).fill('secure-test-password');
  await page.getByLabel('Delivery address').fill('12 Test Road');
  await page.getByRole('button',{name:'Create account'}).click();
  await expect(page.getByRole('heading',{name:'Food conversations'})).toBeVisible();
  if(process.env.CAPTURE_SCREENSHOTS) {
    await page.setViewportSize({width:1440,height:900});
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:'docs/screenshots/genie-workspace.png'});
  }
  await page.getByRole('link',{name:'Discover'}).click();
  await page.getByRole('button',{name:'Add',exact:true}).first().click();
  await expect(page.getByRole('button',{name:'Review order'})).toBeVisible();
  await page.getByRole('button',{name:'Review order'}).click();
  await expect(page.getByRole('heading',{name:'Review your order'})).toBeVisible();
  await page.getByRole('button',{name:'Confirm and place order'}).click();
  await expect(page.getByRole('heading',{name:'Order tracking'})).toBeVisible();
});
test('workspace fits mobile and tablet widths',async({page})=>{
  await page.goto('/signup');
  for(const width of [375,768,1280,1920]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
test('preferences persist and mobile navigation remains usable',async({page})=>{
  await page.setViewportSize({width:375,height:850});
  await page.goto('/signup');
  await page.getByLabel('Name',{exact:true}).fill('Mobile Tester');
  await page.getByLabel('Email',{exact:true}).fill('mobile-'+Date.now()+'@example.com');
  await page.getByLabel('Password',{exact:true}).fill('secure-test-password');
  await page.getByLabel('Delivery address').fill('12 Test Road');
  await page.getByRole('button',{name:'Create account'}).click();
  await page.getByRole('button',{name:'Open navigation'}).click();
  await page.getByRole('link',{name:'Preferences'}).click();
  await page.getByLabel('Allergens (comma separated)').fill('peanut, dairy');
  await page.getByRole('button',{name:'Save preferences'}).click();
  await expect(page.getByText('Preferences saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Allergens (comma separated)')).toHaveValue('peanut, dairy');
  await page.getByRole('button',{name:/Cart/}).click();
  await expect(page.getByText('Your cart is empty')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
