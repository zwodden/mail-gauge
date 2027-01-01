import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
execFileSync(process.execPath,[new URL('../scripts/compile-template.mjs',import.meta.url).pathname]);
execFileSync(process.execPath,[new URL('../scripts/build-direct.mjs',import.meta.url).pathname]);
const {default:worker}=await import('../dist-direct/_worker.js');
const origin='https://premailcheck.com';
const noAccess=()=>{throw Error('Unexpected database access')};
const env={WAITLIST_ENABLED:'false',PRIVACY_NOTICE_READY:'false',WAITLIST_DB:{prepare:noAccess},ASSETS:{fetch:async r=>new Response('asset:'+new URL(r.url).pathname)}};
test('direct worker serves static page through ASSETS',async()=>assert.equal(await (await worker.fetch(new Request(origin+'/'),env)).text(),'asset:/'));
test('direct config stays closed with no external calls or data leak',async()=>{
 const r=await worker.fetch(new Request(origin+'/api/waitlist/config'),env);
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{enabled:false,siteKey:null});assert.equal(r.headers.get('Cache-Control'),'no-store');
});
test('direct worker rejects a provider hostname API request',async()=>{
 const r=await worker.fetch(new Request('https://preview.pages.dev/api/waitlist/config'),env);assert.equal(r.status,404);
});
test('direct worker signup remains closed and cannot access the database',async()=>{
 const r=await worker.fetch(new Request(origin+'/api/waitlist',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:'test@example.com'})}),env);assert.equal(r.status,503);
});
test('direct bundle contains no external module imports or literal Resend API key',()=>{
 const src=readFileSync(new URL('../dist-direct/_worker.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/^\s*import\s/m);assert.doesNotMatch(src,/re_[A-Za-z0-9]{20,}/);
});

test('direct bundle contains no temporary diagnostic capability and rejects retired endpoint',async()=>{
 const source=readFileSync(new URL('../dist-direct/_worker.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/DIAGNOSTIC_HASH|premailcheck-diagnostic-invalid|\/api\/waitlist\/diagnostics\//);
 const r=await worker.fetch(new Request(origin+'/api/waitlist/diagnostics/'+'a'.repeat(48)+'?probe=turnstile'),env);assert.equal(r.status,404);
});
