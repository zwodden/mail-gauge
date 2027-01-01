// Local network only. No external requests, credentials or real data.
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {setTimeout} from 'node:timers';
const port=18879,base='http://127.0.0.1:'+port;
const p=spawn(process.execPath,['scripts/preview-synthetic.mjs'],{env:{...process.env,PMC_PREVIEW_PORT:String(port)},stdio:['ignore','pipe','inherit']});
try{
 await new Promise((resolve,reject)=>{p.stdout.once('data',resolve);p.once('error',reject);p.once('exit',()=>reject(new Error('exited before startup')));const timeout=setTimeout(()=>reject(new Error('startup timeout')),5000);timeout.unref()});
 const m=await fetch(base+'/synthetic-mail/');assert.equal(m.status,200);
 const html=await m.text();assert.match(html,/SYNTHETIC LOCAL PREVIEW/);assert.doesNotMatch(html,/https:\/\/premailcheck\.com/);
 const c=await fetch(base+'/api/waitlist/config');assert.deepEqual(await c.json(),{enabled:false,siteKey:null});
 const b=await fetch(base+'/api/waitlist/confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:'a'.repeat(64)})});assert.equal((await b.json()).ok,true);
 const u=await fetch(base+'/api/waitlist/unsubscribe',{method:'POST',body:JSON.stringify({token:'invalid'})});assert.equal(u.status,400);
 for(const path of ['/_worker.js','/_headers','/api/waitlist/diagnostics/test'])assert.equal((await fetch(base+path)).status,404);
 assert.equal((await fetch(base+'/synthetic-mail/',{headers:{Origin:'https://example.org'}})).status,403);
 assert.equal((await fetch(base+'/api/waitlist',{method:'POST',body:'test'})).status,405);
 console.log('Synthetic preview guard checks passed.');
}finally{p.kill()}
