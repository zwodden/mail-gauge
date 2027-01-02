import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const dir=resolve(process.env.PMC_STAGE_DIR),output=resolve(process.env.PMC_STAGE_SCREENSHOTS);
mkdirSync(output,{recursive:true});
const csp=readFileSync(resolve(dir,'_headers'),'utf8').match(/Content-Security-Policy: (.+)/)[1];
assert.match(csp,/connect-src 'none'/);assert.match(csp,/form-action 'none'/);
const origin='https://staging.premailcheck.com';
const types={html:'text/html',js:'application/javascript',svg:'image/svg+xml',png:'image/png',woff2:'font/woff2',css:'text/css'};
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 for(const [width,height] of [[1440,900],[390,844]]){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
  const page=await context.newPage(),requests=[];
  await page.route('**/*',async route=>{
   const req=route.request(), url=new URL(req.url());
   requests.push([req.method(),url.origin,url.pathname]);
   if(url.origin!==origin||req.method()!=='GET'||url.pathname.startsWith('/api/'))return route.abort();
   const p=resolve(dir,'.'+(url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname));
   if(!p.startsWith(dir+'/')||!existsSync(p))return route.abort();
   return route.fulfill({body:readFileSync(p),contentType:types[p.split('.').pop()]||'application/octet-stream',headers:{'Content-Security-Policy':csp,'X-Robots-Tag':'noindex, nofollow, noarchive'}});
  });
  await page.goto(origin+'/');await page.locator('#synthetic-widget').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('h1').textContent(),'Great things take preparation.');
  assert.equal(await page.locator('#synthetic-widget').textContent(),'Private staging — no real signup');
  assert.equal(await page.locator('button[type=submit]').isDisabled(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  await page.screenshot({path:resolve(output,'staging-'+width+'.png'),fullPage:width===390});
  await page.locator('#email').fill('synthetic@example.com');await page.locator('input[name=consent]').check();
  await page.locator('button[type=submit]').click();await page.locator('button[data-state=loading]').waitFor();
  await page.locator('button[data-state=error]').waitFor();
  assert.match(await page.locator('#signup-result').textContent(),/no signup created and no email was sent/);
  assert.ok(requests.every(([method,source,path])=>method==='GET'&&source===origin&&!path.startsWith('/api/')));
  await page.screenshot({path:resolve(output,'staging-retry-'+width+'.png'),fullPage:width===390});
  await context.close();
 }
 console.log('Staged static asset browser QA passed at 1440 and 390; no API or external requests.');
}finally{await browser.close()}
