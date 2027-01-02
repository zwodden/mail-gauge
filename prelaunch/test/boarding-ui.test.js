import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const actionSrc=read('public/boarding-action.js'),resultSrc=read('public/boarding-result.js');
const token='a'.repeat(64), unsub='00000000-0000-4000-8000-000000000000.'+'b'.repeat(64);
function setup(action,raw,response,{blockStorage=false}={}){
 const elements={},listeners={},calls=[],redirects=[],stored={};
 const el=selector=>elements[selector]??=( {dataset:{action},disabled:true,textContent:'',hidden:true,focus(){this.focused=true},setAttribute(){},removeAttribute(){},addEventListener:(name,fn)=>listeners[name]=fn} );
 const context={URLSearchParams,Date,document:{querySelector:el},location:{hash:'#token='+raw,pathname:'/action/',replace:x=>redirects.push(x)},history:{replaceState(...args){calls.push(['clear',args[2]])}},sessionStorage:{setItem(k,v){if(blockStorage)throw Error();stored[k]=v},getItem:k=>stored[k],removeItem:k=>delete stored[k]},fetch:async(path,opts)=>{calls.push(['POST',path,JSON.parse(opts.body)]);if(response instanceof Error)throw response;return response}};
 runInNewContext(actionSrc,context);
 return {elements,context,calls,redirects,stored,click:()=>listeners.click(),el};
}
for(const [action,raw,dest] of [['confirm',token,'/boarding-confirmed/'],['unsubscribe',unsub,'/unsubscribed/']]){
 test(action+' redirects only after verified API success and never submits on page load',async()=>{
  const s=setup(action,raw,Response.json({ok:true,message:'Verified'}));
  assert.deepEqual(s.calls,[['clear','/action/']]);assert.equal(s.el('#confirm').disabled,false);assert.equal(s.el('#confirm').dataset.state,'idle');
  await s.click();await s.click();
  assert.equal(s.calls.length,2);assert.equal(s.el('#confirm').dataset.state,'success');assert.deepEqual(s.redirects,[dest]);assert.equal(JSON.parse(s.stored['pmc-boarding-result']).action,action);
  assert.equal(s.context.document.querySelector('#fallback-success').hidden,true);
  const resultElements={};
  s.context.document={querySelector:k=>resultElements[k]??={dataset:{action},hidden:k==='#verified',focus(){this.focused=true}}};
  runInNewContext(resultSrc,s.context);
  assert.equal(resultElements['#verified'].hidden,false);assert.equal(resultElements['#unverified'].hidden,true);assert.equal(resultElements['#success-heading'].focused,true);
  assert.equal(s.stored['pmc-boarding-result'],undefined); // one-time, no token or email stored
 });
 test(action+' rejection remains on original page and invalid token does not POST',async()=>{
  const s=setup(action,raw,Response.json({ok:false,message:'Invalid or expired'},{status:400}));
  await s.click();assert.deepEqual(s.redirects,[]);assert.equal(s.el('#result').textContent,'Invalid or expired');
  const wrong=setup(action,'bad',Response.json({ok:true}));await wrong.click();assert.equal(wrong.calls.length,1);
 });
 test(action+' network failure allows retry and blocked storage shows verified fallback',async()=>{
  const s=setup(action,raw,new Error('offline'));await s.click();assert.equal(s.el('#confirm').disabled,false);assert.equal(s.el('#confirm').textContent,'Try again');assert.equal(s.el('#confirm').dataset.state,'error');assert.deepEqual(s.redirects,[]);
  const blocked=setup(action,raw,Response.json({ok:true}),{blockStorage:true});await blocked.click();
  assert.equal(blocked.el('#action-content').hidden,true);assert.equal(blocked.el('#fallback-success').hidden,false);assert.equal(blocked.el('#fallback-heading').focused,true);
 });
}
test('direct result page cannot claim completion without a matching fresh marker',()=>{
 const elements={};const ctx={Date,document:{querySelector:k=>elements[k]??={dataset:{action:'confirm'},hidden:k==='#verified'}},sessionStorage:{getItem:()=>null}};
 runInNewContext(resultSrc,ctx);assert.notEqual(elements['#verified']?.hidden,false);
});
test('both dedicated pages have noindex and no token in URLs',()=>{
 for(const p of ['boarding-confirmed','unsubscribed']){
  const html=read('public/'+p+'/index.html');assert.match(html,/noindex,nofollow,noarchive/);assert.match(html,/id="verified" hidden/);assert.doesNotMatch(html,/#token|api\/waitlist/);
 }
 const headers=read('public/_headers');assert.match(headers,/\/boarding-confirmed\/\*\s+Cache-Control: no-store/);assert.match(headers,/\/unsubscribed\/\*\s+Cache-Control: no-store/);
});
