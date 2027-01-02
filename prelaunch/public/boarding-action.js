// Never submit on page load: email scanners may open links automatically.
const card=document.querySelector('main .card');
const action=card.dataset.action;
const confirming=action==='confirm';
const token=new URLSearchParams(location.hash.slice(1)).get('token');
const btn=document.querySelector('#confirm'),result=document.querySelector('#result');
const successPath=confirming?'/boarding-confirmed/':'/unsubscribed/';
const storageKey='pmc-boarding-result';
history.replaceState(null,'',location.pathname);
const pattern=confirming?/^[a-f0-9]{64}$/:/^[a-f0-9-]{36}\.[a-f0-9]{64}$/;
const label=confirming?'Confirm boarding':'Unsubscribe';
const setButton=(state,text,disabled)=>{
 btn.dataset.state=state;btn.textContent=text;btn.disabled=disabled;btn.setAttribute('aria-busy',String(state==='loading'));
};
if(token&&pattern.test(token))setButton('idle',label,false);
else{setButton('blocked',label,true);result.textContent='This link is invalid or incomplete.';}
btn.addEventListener('click',async()=>{
 if(btn.disabled)return;
 setButton('loading','Processing…',true);card.setAttribute('aria-busy','true');result.textContent='';
 try{
  const response=await fetch('/api/waitlist/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
  const data=await response.json();
  if(response.ok&&data.ok===true){
   setButton('success',confirming?'Boarding confirmed.':'Boarding list updated.',true);
   try{sessionStorage.setItem(storageKey,JSON.stringify({action,at:Date.now()}));}
   catch{
    // If browser storage is blocked, show the verified success view without a disabled button.
    document.querySelector('#action-content').hidden=true;
    document.querySelector('#fallback-success').hidden=false;
    document.querySelector('#fallback-heading').focus();
    return;
   }
   location.replace(successPath);
   return;
  }
  result.textContent=data.message||'Unable to complete your request.';
  if(response.status>=500)setButton('error','Try again',false);else setButton('blocked',label,true);
 }catch{result.textContent='Could not connect. Please try again.';setButton('error','Try again',false)}
 finally{card.removeAttribute('aria-busy')}
});
