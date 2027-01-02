// Local-only prelaunch homepage design preview. No real CAPTCHA, subscriber or mail.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../public/',import.meta.url)).replace(/\/$/,'');
const port=Number(process.env.PMC_UI_PORT||8790),host='127.0.0.1',origin='http://'+host+':'+port;
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain'};
const fixture="window.turnstile={render:(selector,options)=>{const el=document.querySelector(selector);const box=document.createElement('div');box.style.cssText='width:300px;max-width:100%;height:65px;display:grid;place-items:center;border:1px solid #858F89;background:#FAF9F6;font-size:14px';box.textContent='Synthetic verification — local only';el.append(box);options.callback('fixture-token');return 1},reset:()=>{},remove:()=>{}};";
createServer(async(req,res)=>{
 if(req.headers.host!==host+':'+port||(req.headers.origin&&req.headers.origin!==origin)){res.writeHead(403).end();return}
 const path=new URL(req.url,origin).pathname;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex,nofollow');
 res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method==='GET'&&path==='/api/waitlist/config'){res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({enabled:true,siteKey:'fixture-only'}));return}
 if(req.method==='POST'&&path==='/api/waitlist'){req.resume();res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({ok:false,retry:false,message:'Local synthetic preview: no signup was created and no email was sent.'}));return}
 if(req.method!=='GET'||path.startsWith('/api/')||path.startsWith('/_')&&!path.startsWith('/__ui/')){res.writeHead(404).end();return}
 try{
  if(path==='/__ui/turnstile.js'){res.writeHead(200,{'Content-Type':mime['.js']}).end(fixture);return}
  if(path==='/__ui/grid.js'){res.writeHead(200,{'Content-Type':mime['.js']}).end(await readFile(new URL('./ui-grid-debug.js',import.meta.url)));return}
  const target=resolve(root,'.'+(path.endsWith('/')?path+'index.html':path));
  if(!target.startsWith(root+sep)){res.writeHead(404).end();return}
  let data=await readFile(target);
  if(path==='/'){data=data.toString().replace('</body>','<script src="/__ui/grid.js" defer></script>\n</body>')}
  if(path==='/waitlist.js'){data=data.toString().replace('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit','/__ui/turnstile.js')}
  res.writeHead(200,{'Content-Type':mime[extname(target)]||'application/octet-stream'}).end(data);
 }catch{res.writeHead(404).end()}
}).listen(port,host,()=>console.log('Local-only design preview: '+origin+'/ (G: grid; no real signup)'));
