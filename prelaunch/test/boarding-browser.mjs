// Actual Chromium preview and interaction checks; every request is synthetic.
import {chromium} from 'playwright';
import {setTimeout} from 'node:timers';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../public');
const origin='https://premailcheck.com',token='a'.repeat(64),unsub='00000000-0000-4000-8000-000000000000.'+'b'.repeat(64);
const {boardingPass}=await import('../src/boarding-pass.js');
const verify=origin+'/confirm-boarding/#token='+token,remove=origin+'/unsubscribe/#token='+unsub;
const message=boardingPass(verify,remove);
const output=process.env.PMC_BOARDING_OUTPUT||process.env.PMC_SCREENSHOTS;
const baseline=process.env.PMC_BOARDING_BASELINE,debug=resolve(root,'../scripts/ui-grid-debug.js');
if(output)mkdirSync(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
const report=[];
async function measure(page){
 return page.evaluate(()=>{
   const elements=[...document.body.querySelectorAll('*')].filter(el=>{
    const r=el.getBoundingClientRect(),s=window.getComputedStyle(el);
    return r.width>0&&r.height>0&&s.visibility==='visible'&&s.display!=='none'&&!el.closest('script,style')&&[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
   });
   const groups={size:{},weight:{},family:{}};
   for(const el of elements){const s=window.getComputedStyle(el);for(const [k,v] of Object.entries({size:s.fontSize,weight:s.fontWeight,family:s.fontFamily}))groups[k][v]=(groups[k][v]||0)+1;}
   const rect=sel=>{const el=document.querySelector(sel),r=el?.getBoundingClientRect();return r?{x:r.x,right:r.right,bottom:r.bottom}:null};
   const r=document.documentElement,s=window.getComputedStyle(r),size=window.innerWidth,margin=parseFloat(s.getPropertyValue('--grid-margin')),gap=parseFloat(s.getPropertyValue('--grid-gap')),cols=parseInt(s.getPropertyValue('--grid-columns'));
   const column=(size-2*margin-(cols-1)*gap)/cols,lines=Array.from({length:cols},(_,i)=>[margin+i*(column+gap),margin+i*(column+gap)+column]).flat();
   const boxes=Object.fromEntries(['header','main','.card','.brand','footer'].map(k=>[k,rect(k)]));
   const textBoxes=[...document.querySelectorAll('h1,p,a,button')].filter(el=>el.getBoundingClientRect().height&&window.getComputedStyle(el).visibility==='visible');
   let maxChars=0;
   for(const el of textBoxes){
     const walker=document.createTreeWalker(el,window.NodeFilter.SHOW_TEXT),rows=[];let n;
     while((n=walker.nextNode()))for(let i=0;i<n.length;i++){
      const range=document.createRange();range.setStart(n,i);range.setEnd(n,i+1);const b=range.getBoundingClientRect();
      if(!b.height)continue;let row=rows.find(x=>Math.abs(x.y-b.y)<3);if(!row){row={y:b.y,n:0};rows.push(row)}row.n++;
     }
     maxChars=Math.max(maxChars,0,...rows.map(x=>x.n));
   }
   const pairs=textBoxes.map(el=>{
    const c=window.getComputedStyle(el);let e=el,bg=c.backgroundColor;
    while((bg==='rgba(0, 0, 0, 0)'||bg==='transparent')&&e.parentElement){e=e.parentElement;bg=window.getComputedStyle(e).backgroundColor}
    return {text:el.textContent.trim().slice(0,64),fg:c.color,bg};
   });
   return {groups,boxes,lines,margin,cols,gap,maxChars,pairs,overflow:r.scrollWidth>size,scrollHeight:r.scrollHeight};
 });
}
function rgb(c){const m=c.match(/-?\d*\.?\d+/g)?.map(Number)||[];return c.startsWith('color(srgb')?m.slice(0,3):m.slice(0,3).map(x=>x/255)}
function lum(c){return rgb(c).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0)}
function ratio(a,b){const [x,y]=[lum(a),lum(b)];return +( (Math.max(x,y)+.05)/(Math.min(x,y)+.05) ).toFixed(2)}
async function capture(page,name,viewport,variant,web=true){
 await page.evaluate(()=>document.fonts.ready);
 const info=await measure(page);assert.equal(info.overflow,false,name);
 const ratios=info.pairs.map(x=>({...x,ratio:ratio(x.fg,x.bg)}));
 report.push({name,variant,width:viewport.width,...info,ratios});
 if(output)await page.screenshot({path:resolve(output,name+'.png'),fullPage:true});
 if(variant==='dark'){for(const x of ratios)assert.ok(x.ratio>=4.5,name+' dark contrast '+JSON.stringify(x));return;}
 if(variant!=='after')return;
 assert.ok(Object.keys(info.groups.size).length<=3,name+' size roles '+JSON.stringify(info.groups.size));
 for(const x of ratios)assert.ok(x.ratio>=4.5,name+' contrast '+JSON.stringify(x));
 assert.ok(info.maxChars<65,name+' text line '+info.maxChars);
 if(output&&!web){
   const png=await page.screenshot(),blur=await browser.newPage({viewport});await blur.setContent('<style>html,body{margin:0;overflow:hidden;background:#FAF9F6}img{display:block;width:100vw;height:100vh;filter:blur(10px)}</style><img alt="" src="data:image/png;base64,'+png.toString('base64')+'">');await blur.locator('img').evaluate(img=>img.decode());await blur.screenshot({path:resolve(output,'blur-'+name+'.png')});await blur.close();
 }
 if(web){
  assert.equal(info.cols,viewport.width===1440?12:4);assert.equal(info.margin,viewport.width===1440?72:20);assert.equal(info.gap,24);
  for(const key of ['header','main','.card','footer'])for(const edge of ['x','right'])assert.ok(info.lines.some(x=>Math.abs(x-info.boxes[key][edge])<1),name+' section off grid '+key+' '+edge);
  assert.ok(Math.abs(info.boxes['.brand'].x-info.boxes['.card'].x)<1);
  assert.ok(info.maxChars<=65,name+' text line '+info.maxChars);
  assert.ok(info.scrollHeight<=viewport.height+1,name+' desktop/phone page overflow');
  if(output){
   const png=await page.screenshot(),blur=await browser.newPage({viewport});await blur.setContent('<style>html,body{margin:0;overflow:hidden;background:#FAF9F6}img{display:block;width:100vw;height:100vh;filter:blur(10px)}</style><img alt="" src="data:image/png;base64,'+png.toString('base64')+'">');await blur.locator('img').evaluate(img=>img.decode());await blur.screenshot({path:resolve(output,'blur-'+name+'.png')});await blur.close();
   await page.addScriptTag({path:debug});await page.locator('body').press('g');assert.equal(await page.locator('#pmc-grid-overlay > div').count(),info.cols);await page.screenshot({path:resolve(output,'grid-'+name+'.png')});await page.locator('body').press('g');
  }
 }
}
try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  for(const variant of baseline?['before','after']:['after']){
   const context=await browser.newContext({viewport,reducedMotion:'no-preference',hasTouch:viewport.width===390});const page=await context.newPage();
   let submitted=0,mode='success';
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
    if(u.pathname==='/synthetic-mail/'){
     const html=variant==='before'?readFileSync(resolve(baseline,'boarding-pass.html'),'utf8').replace('%%CONFIRM_URL%%',verify).replace('%%UNSUBSCRIBE_URL%%',remove):message.html;
     return route.fulfill({contentType:'text/html',body:html});
    }
    if(u.pathname.startsWith('/api/waitlist/')){
     assert.equal(route.request().method(),'POST');submitted++;await new Promise(r=>setTimeout(r,300));
     return route.fulfill(mode==='retry'?{status:503,json:{ok:false,message:'Synthetic retry'}}:{json:{ok:true,message:'Synthetic success'}});
    }
    const rel=u.pathname.endsWith('/')?u.pathname.slice(1)+'index.html':u.pathname.slice(1),fallback=resolve(root,rel),before=baseline&&resolve(baseline,rel);
    if(!fallback.startsWith(root+'/'))return route.abort();
    const p=variant==='before'&&before&&existsSync(before)?before:fallback;
    const type=p.endsWith('.html')?'text/html':p.endsWith('.js')?'application/javascript':p.endsWith('.woff2')?'font/woff2':p.endsWith('.css')?'text/css':p.endsWith('.png')?'image/png':'image/svg+xml';try{return route.fulfill({contentType:type,body:readFileSync(p)})}catch{return route.fulfill({status:404,body:'Not found'})}
   });
   await page.goto(origin+'/synthetic-mail/');await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));assert.equal(await page.locator('a.cta').count(),1);
   await capture(page,variant+'-email-'+viewport.width,viewport,variant,false);
   if(variant==='after'){
    await page.emulateMedia({colorScheme:'dark'});await capture(page,'dark-email-'+viewport.width,viewport,'dark',false);await page.emulateMedia({colorScheme:'light'});
   }
   for(const [source,raw,target,label] of [['confirm-boarding',token,'boarding-confirmed','Confirm boarding'],['unsubscribe',unsub,'unsubscribed','Unsubscribe']]){
    await page.goto(origin+'/'+source+'/#token='+raw);const btn=page.getByRole('button',{name:label});await btn.waitFor();assert.equal(await btn.isEnabled(),true);
    const count=submitted;await capture(page,variant+'-'+source+'-'+viewport.width,viewport,variant);
    assert.equal(submitted,count,'no automatic mutation');
    if(variant==='after'){
     mode='retry';await btn.focus();assert.equal(await btn.evaluate(el=>el.matches(':focus-visible')),true);
     await page.keyboard.press('Enter');await page.locator('button[data-state=loading]').waitFor();await page.locator('button[data-state=error]').waitFor();assert.equal(await page.locator('button').innerText(),'Try again');
     mode='success';
     if(viewport.width===1440){
      const action=page.locator('button');await action.hover();await page.waitForTimeout(180);
      const bg=await action.evaluate(el=>window.getComputedStyle(el).backgroundColor);assert.ok(ratio('rgb(250,249,246)',bg)>=4.5);
      await page.mouse.down();assert.match(await action.evaluate(el=>window.getComputedStyle(el).transform),/matrix\(0.97,/);
      await page.mouse.move(1,1);await page.mouse.up();assert.equal(submitted,count+1);
      await action.click();
     }else await page.locator('button').tap();
    }else await btn.click();
    await page.waitForURL('**/'+target+'/');await page.locator('#verified').waitFor({state:'visible'});assert.equal(await page.locator('button').count(),0);
    await capture(page,variant+'-'+target+'-'+viewport.width,viewport,variant);
    await page.reload();await page.locator('#unverified').waitFor({state:'visible'});
   }
   assert.equal(submitted,variant==='after'?4:2);await context.close();
   if(output)writeFileSync(resolve(output,'boarding-ui-report.json'),JSON.stringify(report,null,2));
  }
  console.log('Boarding browser passed: '+viewport.width+'px');
 }
}finally{await browser.close()}
