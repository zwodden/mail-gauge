// Local Chromium visual/interaction smoke; every network request is intercepted.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../public');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
try{const {boardingPass}=await import('../src/boarding-pass.js');const token='a'.repeat(64),unsub='00000000-0000-4000-8000-000000000000.'+'b'.repeat(64);
 const message=boardingPass('https://premailcheck.com/confirm-boarding/#token='+token,'https://premailcheck.com/unsubscribe/#token='+unsub);
 const output=process.env.PMC_SCREENSHOTS;if(output)mkdirSync(output,{recursive:true});
 for(const viewport of [{width:1366,height:900},{width:390,height:844}]){
  const page=await browser.newPage({viewport});let submitted=0;
  await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='premailcheck.com')return route.abort();
   if(u.pathname==='/synthetic-mail/')return route.fulfill({contentType:'text/html',body:message.html});
   if(u.pathname.startsWith('/api/waitlist/')){assert.equal(route.request().method(),'POST');submitted++;return route.fulfill({json:{ok:true,message:'Synthetic success'}})}
   const p=resolve(root,'.'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname));if(!p.startsWith(root+'/'))return route.abort();
   const type=p.endsWith('.html')?'text/html':p.endsWith('.js')?'application/javascript':p.endsWith('.woff2')?'font/woff2':p.endsWith('.css')?'text/css':p.endsWith('.png')?'image/png':'image/svg+xml';try{return route.fulfill({contentType:type,body:readFileSync(p)})}catch{return route.fulfill({status:404,body:'Not found'})}
  });
  await page.goto('https://premailcheck.com/synthetic-mail/');await page.locator('img').last().waitFor();
  assert.equal(await page.evaluate(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0)),true);
  assert.equal(await page.evaluate(()=>document.body.scrollWidth>window.innerWidth),false);
  if(output)await page.screenshot({path:resolve(output,'email-'+viewport.width+'.png'),fullPage:true});
  for(const [source,raw,target,label] of [['confirm-boarding',token,'boarding-confirmed','Confirm boarding'],['unsubscribe',unsub,'unsubscribed','Unsubscribe']]){
   await page.goto('https://premailcheck.com/'+source+'/#token='+raw);
   const btn=page.getByRole('button',{name:label});await btn.waitFor();assert.equal(await btn.isEnabled(),true);
   await btn.click();await page.waitForURL('**/'+target+'/');await page.locator('#verified').waitFor({state:'visible'});
   assert.equal(await page.locator('button').count(),0);assert.equal(await page.evaluate(()=>document.body.scrollWidth>window.innerWidth),false);
   if(output)await page.screenshot({path:resolve(output,target+'-'+viewport.width+'.png'),fullPage:true});
   await page.reload();await page.locator('#unverified').waitFor({state:'visible'});
  }
  assert.equal(submitted,2);await page.close();console.log('Boarding browser passed: '+viewport.width+'px');
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
