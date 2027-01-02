import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const origin='https://premailcheck.com';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../public');
const output=process.env.PMC_SCREENSHOTS;
if(output)mkdirSync(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
const baseline=process.env.PMC_BASELINE_HTML;
try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  for(const variant of baseline?['before','after']:['after']){
   const page=await browser.newPage({viewport,reducedMotion:'reduce'});
   let releaseConfig,releaseWidget;
   const configGate=new Promise(r=>{releaseConfig=r}),widgetGate=new Promise(r=>{releaseWidget=r});
   await page.addInitScript(()=>{
    window.pmcShifts=[];
    new window.PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.pmcShifts.push(e.value)}).observe({type:'layout-shift',buffered:true});
   });
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.hostname==='challenges.cloudflare.com'){
     await widgetGate;
     return route.fulfill({contentType:'application/javascript',body:"window.turnstile={render:(selector)=>{const el=document.querySelector(selector);const widget=document.createElement('div');widget.style.cssText='height:65px;width:300px;max-width:100%;border:1px solid #E5E5E0;background:white;display:grid;place-items:center';widget.textContent='Synthetic verification';el.append(widget);return 1},reset:()=>{},remove:()=>{}};"});
    }
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/api/waitlist/config'){
     assert.equal(route.request().method(),'GET');
     await configGate;
     return route.fulfill({json:{enabled:true,siteKey:'synthetic-test-only'}});
    }
    if(url.pathname.startsWith('/api/'))throw Error('No production API requests permitted');
    const pathname=url.pathname==='/'?'/index.html':url.pathname;
    const file=resolve(root,'.'+pathname);
    if(!file.startsWith(root+'/'))return route.abort();
    const type=pathname.endsWith('.html')?'text/html':pathname.endsWith('.js')?'application/javascript':pathname.endsWith('.css')?'text/css':pathname.endsWith('.woff2')?'font/woff2':pathname.endsWith('.svg')?'image/svg+xml':'application/octet-stream';
    try{return route.fulfill({contentType:type,body:readFileSync(variant==='before'&&pathname==='/index.html'?baseline:file)})}catch{return route.fulfill({status:404,body:'Not found'})}
   });
   await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
   await page.evaluate(()=>document.fonts.ready);
   const before=await page.locator('.scene').boundingBox();
   assert.equal(await page.locator('#boarding-form').isVisible(),false);
   if(output)await page.screenshot({path:resolve(output,variant+'-loading-'+viewport.width+'.png'),fullPage:true});
   releaseConfig();
   await page.locator('#boarding-form').waitFor({state:'visible'});
   const revealed=await page.locator('.scene').boundingBox();
   await page.evaluate(()=>new Promise(r=>window.requestAnimationFrame(()=>window.requestAnimationFrame(r))));
   releaseWidget();
   await page.getByText('Synthetic verification').waitFor();
   await page.evaluate(()=>new Promise(r=>window.requestAnimationFrame(()=>window.requestAnimationFrame(r))));
   const ready=await page.locator('.scene').boundingBox();
   const shifts=await page.evaluate(()=>window.pmcShifts.reduce((a,b)=>a+b,0));
   assert.equal(await page.locator('button[type=submit]').isEnabled(),false);
   assert.equal(await page.evaluate(()=>document.body.scrollWidth>window.innerWidth),false);
   if(variant==='after'){
    assert.ok(Math.abs(before.y-revealed.y)<1,'Scene moves when form becomes available');
    assert.ok(Math.abs(revealed.y-ready.y)<1,'Scene moves when verification widget renders');
    assert.ok(shifts<0.1,'Unexpected layout shift: '+shifts);
   }
   if(output)await page.screenshot({path:resolve(output,variant+'-ready-'+viewport.width+'.png'),fullPage:true});
   console.log(JSON.stringify({variant,width:viewport.width,loadingY:before.y,configY:revealed.y,readyY:ready.y,syntheticCLS:shifts}));
   await page.close();
  }
 }
}finally{await browser.close()}
