// Local-only fixture preview. Never deploy this script or place it under public/.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardingPass } from '../src/boarding-pass.js';
const root=fileURLToPath(new URL('../dist-direct/',import.meta.url)).replace(/\/$/,'');
const port=Number(process.env.PMC_PREVIEW_PORT||8789);
const host='127.0.0.1';
const origin='http://'+host+':'+port;
const token='a'.repeat(64);
const unsub='00000000-0000-4000-8000-000000000000.'+'b'.repeat(64);
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
  // Reject DNS rebinding and cross-origin requests; no production provider access.
  if(req.headers.host!==host+':'+port || (req.headers.origin&&req.headers.origin!==origin)){res.writeHead(403).end();return}
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
  const url=new URL(req.url,origin),path=url.pathname;
  if(req.method==='GET'&&path==='/api/waitlist/config'){res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({enabled:false,siteKey:null}));return}
  if(req.method==='POST'&&['/api/waitlist/confirm','/api/waitlist/unsubscribe'].includes(path)){
    let body='';for await(const chunk of req){body+=chunk;if(body.length>1024){res.writeHead(413).end();return}}
    let valid=false;try{valid=JSON.parse(body).token===(path.endsWith('/confirm')?token:unsub)}catch{}
    res.writeHead(valid?200:400,{'Content-Type':'application/json'}).end(JSON.stringify({ok:valid,message:valid?'Synthetic success (nothing stored)':'Invalid synthetic token'}));return
  }
  if(req.method!=='GET'){res.writeHead(405).end();return}
  if(path==='/synthetic-mail/'){
    const html=boardingPass(origin+'/confirm-boarding/#token='+token,origin+'/unsubscribe/#token='+unsub).html.replaceAll('https://premailcheck.com',origin).replace(/(<body[^>]*>)/,'$1<div style="text-align:center;padding:12px;background:#111827;color:white">SYNTHETIC LOCAL PREVIEW — no real send or subscription</div>');
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html);return
  }
  if(path.startsWith('/api/')||path.startsWith('/_')){res.writeHead(404).end();return}
  try{
    const target=resolve(root,'.'+(path.endsWith('/')?path+'index.html':path));
    if(!target.startsWith(root+sep)){res.writeHead(404).end();return}
    const content=await readFile(target);
    res.writeHead(200,{'Content-Type':mime[extname(target)]||'application/octet-stream'}).end(content);
  }catch{res.writeHead(404).end()}
});
server.listen(port,host,()=>console.log('Synthetic local email preview: '+origin+'/synthetic-mail/'));
