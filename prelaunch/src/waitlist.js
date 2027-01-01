import {boardingPass} from './boarding-pass.js';
const ORIGIN='https://premailcheck.com', VERSION='launch-only-v1';
const DAY=86400, HOUR=3600, MAX_BODY=8192, MAX_DAILY=80;
const OK='If your address can join, check your inbox for a boarding pass.';
const encoder=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
const token=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
async function keyedHash(s,k){const key=await crypto.subtle.importKey('raw',encoder.encode(k),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',key,encoder.encode(s)))}
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'};
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers});
const problem=(status,message)=>json({ok:false,message},status);
// Keep the domain-restricted legacy key available for an explicit sender rollback.
// A root-domain From address must never fall back to a subdomain-only key.
function senderKey(e){return typeof e.SENDER_EMAIL==='string'&&e.SENDER_EMAIL.toLowerCase().endsWith('@premailcheck.com')?e.RESEND_APEX_API_KEY:e.RESEND_API_KEY}
// All activation checks must pass before a new signup can be accepted.
function readiness(e){
 return {
  WAITLIST_ENABLED:e.WAITLIST_ENABLED==='true',
  PRIVACY_NOTICE_READY:e.PRIVACY_NOTICE_READY==='true',
  WAITLIST_DB:!!e.WAITLIST_DB,
  TURNSTILE_SITE_KEY:!!e.TURNSTILE_SITE_KEY,
  TURNSTILE_SECRET_KEY:!!e.TURNSTILE_SECRET_KEY,
  RESEND_API_KEY:!!senderKey(e),
  SENDER_EMAIL:!!e.SENDER_EMAIL&&/^[a-z0-9._+-]+@(?:[a-z0-9-]+\.)?premailcheck\.com$/i.test(e.SENDER_EMAIL),
  RATE_LIMIT_SECRET:!!e.RATE_LIMIT_SECRET&&e.RATE_LIMIT_SECRET.length>=32,
  UNSUBSCRIBE_SECRET:!!e.UNSUBSCRIBE_SECRET&&e.UNSUBSCRIBE_SECRET.length>=32
 };
}
function ready(e){return Object.values(readiness(e)).every(Boolean)}
function normalizeEmail(x){if(typeof x!=='string')return null;const s=x.trim().toLowerCase();if(s.length>254||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/i.test(s)||s.split('@')[0].length>64||s.includes('..')||s.startsWith('.')||s.split('@')[0].endsWith('.'))return null;return s}
async function readBody(req){if(req.headers.get('content-type')?.split(';')[0]!=='application/json')throw new Error('format');const len=Number(req.headers.get('content-length'));if(len>MAX_BODY)throw new Error('size');if(!req.body)throw new Error('empty');const reader=req.body.getReader();let bytes=0,parts=[];try{while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.length;if(bytes>MAX_BODY){await reader.cancel();throw new Error('size')}parts.push(value)}}finally{reader.releaseLock()}let all=new Uint8Array(bytes),off=0;for(const p of parts){all.set(p,off);off+=p.length}const body=JSON.parse(new TextDecoder().decode(all));if(!body||typeof body!=='object'||Array.isArray(body))throw new Error('format');return body}
async function limiter(db,scope,limit,expiry){return db.prepare(`INSERT INTO rate_limits(scope,count,expires_at) VALUES (?,1,?) ON CONFLICT(scope) DO UPDATE SET count=count+1 WHERE count < ? RETURNING count`).bind(scope,expiry,limit).first()}
// Keep hostname and action enforcement. Map only known provider failures to safe support codes.
async function captcha(body,env,fetcher){
 let providerStatus=null;
 const retry=(code,message)=>({ok:false,status:400,code,message,retry:true,providerStatus});
 const unavailable=code=>({ok:false,status:503,code,message:'Human verification is temporarily unavailable. Please try again later.',retry:false,providerStatus});
 if(typeof body.turnstileToken!=='string'||!body.turnstileToken||body.turnstileToken.length>2048)
  return retry('PMC-V01','Please complete a fresh human verification.');
 let response,result;
 try{
  const payload=new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:body.turnstileToken,idempotency_key:crypto.randomUUID()});
  response=await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:payload.toString(),signal:AbortSignal.timeout(8000)});
  providerStatus=response.status;
 }catch{return unavailable('PMC-V06-NET')}
 // Invalid-secret and bad-request errors may have non-2xx HTTP statuses. Parse the body first.
 try{result=await response.json()}catch{return unavailable(response.ok?'PMC-V06-RESPONSE':'PMC-V06-HTTP-'+providerStatus)}
 if(result?.success!==true){
  const codes=Array.isArray(result?.['error-codes'])?result['error-codes']:[];
  if(codes.includes('invalid-input-secret')||codes.includes('missing-input-secret'))return unavailable('PMC-V02');
  if(codes.includes('timeout-or-duplicate'))return retry('PMC-V03','Your verification expired or was already used. Please complete a fresh verification.');
  if(codes.includes('invalid-input-response')||codes.includes('missing-input-response'))return retry('PMC-V04','The verification token was not accepted. Please complete a fresh verification.');
  if(codes.includes('bad-request'))return unavailable('PMC-V09');
  if(codes.includes('internal-error'))return unavailable('PMC-V10');
  return unavailable(response.ok?'PMC-V06-UNKNOWN':'PMC-V06-HTTP-'+providerStatus);
 }
 if(!response.ok)return unavailable('PMC-V06-HTTP-'+providerStatus);
 if(result.hostname!=='premailcheck.com')return unavailable('PMC-V07');
 if(result.action!=='waitlist')return unavailable('PMC-V08');
 return {ok:true,providerStatus};
}
export async function unsubscribeToken(id,secret){return id+'.'+await keyedHash('unsubscribe:'+id,secret)}
async function send(email,raw,id,env,fetcher){const verifyUrl=ORIGIN+'/confirm-boarding/#token='+raw;const unsubscribeUrl=ORIGIN+'/unsubscribe/#token='+await unsubscribeToken(id,env.UNSUBSCRIBE_SECRET);const content=boardingPass(verifyUrl,unsubscribeUrl);const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{'Authorization':'Bearer '+senderKey(env),'Content-Type':'application/json','Idempotency-Key':'pmc-boarding-'+await hash(raw)},body:JSON.stringify({from:'PreMailCheck <'+env.SENDER_EMAIL+'>',to:[email],...content}),signal:AbortSignal.timeout(10000)});if(!response.ok)throw new Error('delivery');const result=await response.json();if(typeof result.id!=='string'||!result.id)throw new Error('delivery');return result.id}
export async function handle(request,env,{fetcher=fetch,now=Math.floor(Date.now()/1000)}={}){
 const u=new URL(request.url), path=u.pathname.replace(/\/$/,'');
 if(u.origin!==ORIGIN)return problem(404,'Not found.');
 if(path==='/api/waitlist/config'&&request.method==='GET'){const enabled=ready(env);return json({enabled,siteKey:enabled?env.TURNSTILE_SITE_KEY:null})}
 if(!['/api/waitlist','/api/waitlist/confirm','/api/waitlist/unsubscribe'].includes(path))return problem(404,'Not found.');
 if(request.method!=='POST')return problem(405,'Method not allowed.');
 if(request.headers.get('origin')!==ORIGIN)return problem(403,'Invalid origin.');
 if(!env.WAITLIST_DB|| (path==='/api/waitlist'&&!ready(env)))return problem(503,'Boarding is not open yet. Please check back soon.');
 let body;try{body=await readBody(request)}catch{return problem(400,'Invalid request.')}
 const db=env.WAITLIST_DB;
 try{
   if(path==='/api/waitlist/confirm'||path==='/api/waitlist/unsubscribe'){
     if(path.endsWith('/confirm')){
       if(typeof body.token!=='string'||!/^[a-f0-9]{64}$/.test(body.token))return problem(400,'Invalid or expired link.');
       const r=await db.prepare(`UPDATE subscribers SET state='confirmed',confirmed_at=?,verify_hash=NULL,verify_expires_at=NULL WHERE verify_hash=? AND state='pending' AND verify_expires_at>? RETURNING id`).bind(now,await hash(body.token),now).first();
       return r?json({ok:true,message:'Boarding confirmed. You are on the list.'}):problem(400,'This boarding pass is invalid, expired or already used.');
     }
     if(!env.UNSUBSCRIBE_SECRET||env.UNSUBSCRIBE_SECRET.length<32)return problem(503,'Unsubscribe is temporarily unavailable.');
     if(typeof body.token!=='string'||!/^[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(body.token))return problem(400,'Invalid link.');
     const [id,signature]=body.token.split('.');
     const key=await crypto.subtle.importKey('raw',encoder.encode(env.UNSUBSCRIBE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
     const valid=await crypto.subtle.verify('HMAC',key,Uint8Array.from(signature.match(/../g),h=>parseInt(h,16)),encoder.encode('unsubscribe:'+id));
     if(!valid)return problem(400,'Invalid link.');
     await db.prepare(`UPDATE subscribers SET state='unsubscribed',unsubscribed_at=?,verify_hash=NULL,verify_expires_at=NULL,next_request_at=? WHERE id=? AND state!='unsubscribed'`).bind(now,now+HOUR,id).run();
     return json({ok:true,message:'You have been removed from the boarding list.'});
   }
   const email=normalizeEmail(body.email);
   if(!email||body.consent!==true||body.companyWebsite)return problem(400,'Enter a valid email and agree to launch updates.');
   const verification=await captcha(body,env,fetcher);
   if(!verification.ok)return json({ok:false,message:verification.message,code:verification.code,retry:verification.retry},verification.status);
   // Hash IP; the raw IP is not persisted. Hour-specific salt prevents cross-hour correlation.
   const hour=Math.floor(now/HOUR), day=Math.floor(now/DAY);
   const ip=request.headers.get('CF-Connecting-IP')||'unknown';
   const scope='ip:'+hour+':'+await keyedHash(hour+':'+ip,env.RATE_LIMIT_SECRET);
   if(!await limiter(db,scope,5,(hour+2)*HOUR))return problem(429,'Too many requests. Please try again later.');
   // Opportunistically remove expired pseudonymous rate-limit buckets.
   await db.prepare('DELETE FROM rate_limits WHERE expires_at < ?').bind(now).run();
   // Bounded maintenance of expired public requests only; retain opt-outs and historical test data.
   await db.prepare("DELETE FROM subscribers WHERE id IN (SELECT id FROM subscribers WHERE state='pending' AND consent_version=? AND requested_at<? LIMIT 100)").bind(VERSION,now-7*DAY).run();
   const raw=token(), vh=await hash(raw);
   const newId=crypto.randomUUID();
   // Atomic reservation: duplicate and confirmed addresses never trigger another email.
   const row=await db.prepare(`INSERT INTO subscribers(id,email,state,consent_version,requested_at,verify_hash,verify_expires_at,next_request_at) VALUES(?,?,'pending',?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET state='pending',consent_version=excluded.consent_version,requested_at=excluded.requested_at,verify_hash=excluded.verify_hash,verify_expires_at=excluded.verify_expires_at,next_request_at=excluded.next_request_at,provider_message_id=NULL,confirmed_at=NULL,unsubscribed_at=NULL WHERE (subscribers.state!='confirmed' OR subscribers.consent_version='owner-test-v1') AND subscribers.next_request_at<=? RETURNING id`).bind(newId,email,VERSION,now,vh,now+DAY,now+HOUR,now).first();
   if(!row)return json({ok:true,message:OK},202);
   // Reserve quota atomically before delivery, even on uncertain provider errors.
   if(!await limiter(db,'send:'+day,MAX_DAILY,(day+2)*DAY)){
     await db.prepare(`UPDATE subscribers SET verify_hash=NULL,verify_expires_at=NULL,next_request_at=? WHERE id=? AND verify_hash=?`).bind((day+1)*DAY,row.id,vh).run();
     return problem(503,'Boarding passes are temporarily unavailable. Please try again tomorrow.');
   }
   try{
     const mid=await send(email,raw,row.id,env,fetcher);
     await db.prepare('UPDATE subscribers SET provider_message_id=? WHERE id=? AND verify_hash=?').bind(mid,row.id,vh).run();
     return json({ok:true,message:OK},202);
   }catch{
     // Delivery may have succeeded but timed out; retain this token until expiry, and do not retry immediately.
     return problem(503,'We could not confirm delivery. Please try again later.');
   }
 }catch{return problem(503,'Boarding is temporarily unavailable. Please try again later.')}
}
