import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const client=readFileSync(new URL('../public/waitlist.js',import.meta.url),'utf8');
async function setup(responses){
 const button={disabled:true,textContent:''},result={textContent:''},container={hidden:false};
 const inputs=[{value:'synthetic@example.com',disabled:false},{checked:true,disabled:false},{value:'',disabled:false}];
 const listeners={},form={email:inputs[0],consent:inputs[1],companyWebsite:inputs[2],hidden:true,querySelector:()=>button,querySelectorAll:()=>inputs,checkValidity:()=>true,reportValidity:()=>true,addEventListener:(name,fn)=>listeners[name]=fn};
 let widgetOptions,resetCount=0,removeCount=0,posts=[];
 const turnstile={render:(selector,opts)=>{widgetOptions=opts;return 1},reset:()=>{resetCount++;widgetOptions.callback('fresh-token')},remove:()=>{removeCount++}};
 const document={getElementById:id=>id==='boarding-form'?form:id==='captcha'?container:result,createElement:()=>({}),head:{append:script=>script.onload()}};
 const fetch=async(path,opts)=>{if(path.endsWith('/config'))return Response.json({enabled:true,siteKey:'test'});posts.push(JSON.parse(opts.body));return responses.shift()};
 await runInNewContext(client,{document,window:{turnstile},fetch});
 widgetOptions.callback('first-token');
 const submit=()=>listeners.submit({preventDefault(){}});
 return {form,button,result,container,posts,submit,resetCount:()=>resetCount,removeCount:()=>removeCount,inputs};
}
test('client success displays stable inbox instruction, removes CAPTCHA, and prevents duplicate submit',async()=>{
 const s=await setup([Response.json({ok:true,message:'Check your inbox for a boarding pass.'},{status:202})]);
 await s.submit();await s.submit();
 assert.equal(s.posts.length,1);assert.equal(s.posts[0].turnstileToken,'first-token');assert.equal(s.posts[0].consent,true);
 assert.equal(s.result.textContent,'Check your inbox for a boarding pass.');
 assert.equal(s.resetCount(),0);assert.equal(s.removeCount(),1);assert.equal(s.container.hidden,true);assert.equal(s.button.disabled,true);
 assert.ok(s.inputs.every(el=>el.disabled));
});
test('client server configuration failure displays code, blocks repeat and preserves address',async()=>{
 const s=await setup([Response.json({ok:false,code:'PMC-V02',message:'Unavailable',retry:false},{status:503})]);
 await s.submit();await s.submit();
 assert.equal(s.posts.length,1);assert.equal(s.resetCount(),0);assert.equal(s.button.disabled,true);assert.match(s.result.textContent,/PMC-V02/);assert.equal(s.form.email.value,'synthetic@example.com');
});
test('client expired verification resets once and a new submit uses the fresh token',async()=>{
 const s=await setup([Response.json({ok:false,code:'PMC-V03',message:'Expired',retry:true},{status:400}),Response.json({ok:true,message:'Check inbox'},{status:202})]);
 await s.submit();assert.match(s.result.textContent,/PMC-V03/);assert.equal(s.resetCount(),1);assert.equal(s.button.disabled,false);
 await s.submit();assert.equal(s.posts.length,2);assert.equal(s.posts[1].turnstileToken,'fresh-token');assert.equal(s.resetCount(),1);assert.equal(s.removeCount(),1);
});
