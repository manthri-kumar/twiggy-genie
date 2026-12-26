import {test,expect} from '@playwright/test';
test('Discover filters, saved locations and responsive layouts preserve real results',async({page})=>{
  await page.goto('/signup');
  await page.getByLabel('Name',{exact:true}).fill('Location Tester');
  await page.getByLabel('Email',{exact:true}).fill('location-'+Date.now()+'@example.com');
  await page.getByLabel('Password',{exact:true}).fill('secure-test-password');
  await page.getByLabel('Delivery address').fill('12 Test Road');
  await page.getByRole('button',{name:'Create account'}).click();
  await page.getByRole('link',{name:'Discover',exact:true}).click();
  await expect(page.locator('.food-card').first()).toBeVisible();
  await expect(page.getByRole('dialog',{name:'Advanced food filters'})).toHaveCount(0);
  await page.getByRole('button',{name:/^Filters/}).click();
  await page.getByLabel('Maximum price',{exact:true}).fill('1');
  await page.getByRole('button',{name:'Apply Filters'}).click();
  await expect(page.getByRole('heading',{name:'No compatible food matches these filters'})).toBeVisible();
  await expect(page.locator('.pagination')).toContainText('0–0 of 0');
  await page.getByRole('button',{name:'Reset optional filters',exact:true}).first().click();
  await expect(page.locator('.food-card').first()).toBeVisible();
  await page.getByRole('button',{name:/^Filters/}).click();
  await expect(page.getByLabel('Maximum price',{exact:true})).toHaveValue('');
  await page.getByRole('button',{name:'Apply Filters'}).click();
  await expect(page.locator('.food-card').first()).toBeVisible();
  await page.locator('button.location').click();
  const modal=page.getByRole('dialog',{name:'Select delivery location'});
  await expect(modal).toBeVisible();
  await modal.getByLabel('Street / delivery address').fill('42 Confirmed Location Road');
  await modal.getByRole('button',{name:'Confirm delivery location'}).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('button.location')).toContainText('42 Confirmed');
  for(const width of [375,768,1280,1920]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if(process.env.CAPTURE_SCREENSHOTS)await page.screenshot({path:'docs/screenshots/discover-'+width+'.png',fullPage:true});
  }
});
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
test('manual discovery, reorder, cancellation and history work while Genie is unavailable',async({page})=>{
  await page.goto('/signup');
  await page.getByLabel('Name',{exact:true}).fill('Product Tester');
  await page.getByLabel('Email',{exact:true}).fill('product-'+Date.now()+'@example.com');
  await page.getByLabel('Password',{exact:true}).fill('secure-test-password');
  await page.getByLabel('Delivery address').fill('42 Product Road');
  await page.getByRole('button',{name:'Create account'}).click();
  await page.getByLabel('Message Genie').fill('Get me a Jain lunch');
  await page.getByRole('button',{name:'Send message'}).click();
  await expect(page.getByRole('alert')).toContainText('temporarily unavailable');
  await page.route('**/api/chat',route=>route.fulfill({status:200,contentType:'application/x-ndjson',body:'{"type":"conversation","id":"isolated-stream-fault"}\n'}));
  await page.getByLabel('Message Genie').fill('Show my cart');
  await page.getByRole('button',{name:'Send message'}).click();
  await expect(page.getByRole('alert')).toContainText('interrupted');
  await page.unroute('**/api/chat');
  await expect(page.locator('.conversation-row').first()).toContainText('A Jain lunch');
  await page.reload();
  await page.locator('.conversation-row').first().getByRole('button').first().click();
  await expect(page.locator('.messages')).toContainText('Get me a Jain lunch');
  await page.getByRole('link',{name:'Discover',exact:true}).click();
  await page.getByLabel('Search catalogue').fill('Dosa');
  await expect(page.locator('.food-card').first()).toContainText(/Dosa|dosa/);
  await page.getByRole('button',{name:'View restaurant menu'}).first().click();
  await expect(page.getByRole('button',{name:'Back to discovery'})).toBeVisible();
  await page.getByRole('button',{name:'Add',exact:true}).first().click();
  await page.getByRole('button',{name:'Review order'}).click();
  await expect(page.getByText('Simulated checkout. No payment is collected.')).toBeVisible();
  await page.getByRole('button',{name:'Confirm and place order'}).click();
  await expect(page.getByRole('heading',{name:'Order tracking'})).toBeVisible();
  await expect(page.locator('.order-timeline li')).toHaveCount(5);
  page.on('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Cancel order',exact:true}).click();
  await expect(page.getByText('Order cancelled.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Reorder',exact:true}).first().click();
  await expect(page.getByRole('button',{name:'Review order'})).toBeVisible();
  if(process.env.CAPTURE_SCREENSHOTS){await page.getByRole('button',{name:'Close cart',exact:true}).first().click();await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'docs/screenshots/product-orders-desktop.png',fullPage:true});}
  for(const width of [375,768,1280,1920]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  if(process.env.CAPTURE_SCREENSHOTS){await page.setViewportSize({width:375,height:850});await page.screenshot({path:'docs/screenshots/product-orders-mobile.png',fullPage:true});}
});
