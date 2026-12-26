const {chromium}=require('@playwright/test');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
  const signedIn=await browser.newContext(),login=await signedIn.newPage();
  await login.goto('http://localhost:3100/');await login.getByRole('button',{name:'Sign in'}).click();await login.locator('#username').fill('viewer');await login.locator('#password').fill('demo-local');await login.locator('#kc-login').click();await login.waitForURL('**/workspace.html',{timeout:30000});
  const cookies=await signedIn.cookies('http://localhost:3100');
  const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});await context.addCookies(cookies);const page=await context.newPage();
  const response=await page.goto('http://localhost:3100/workspace.html');assert.equal(response.status(),200);const fallback=page.locator('.noscript');assert.equal(await fallback.isVisible(),true);assert.match(await fallback.innerText(),/local server and database/);assert.doesNotMatch(await fallback.innerText(),/No data is sent to a server/);
  assert.equal(await fallback.getByRole('link',{name:'Sign out'}).getAttribute('href'),'/api/auth/signout');await fallback.getByRole('link',{name:'Sign out'}).click();assert.match(page.url(),/\/api\/auth\/signout/);assert.equal(await page.locator('form[action*="signout"] button[type="submit"]').isVisible(),true);
  console.log('Deal Meadow: authenticated no-JS fallback explains local storage and offers server-rendered sign-out.');await context.close();await signedIn.close();
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
