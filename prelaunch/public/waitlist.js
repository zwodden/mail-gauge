(async ()=>{
 const form=document.getElementById('boarding-form');if(!form)return;
 const button=form.querySelector('button'), result=document.getElementById('signup-result');
 const buttonLabel=button.querySelector('.button-label'),arrow=button.querySelector('.button-arrow');
 let token='',widget=null,busy=false,complete=false,blocked=false,retryFailed=false;
 const label='Join the boarding list';
 const sync=()=>{
  button.disabled=busy||complete||blocked||!token||!form.checkValidity();
  button.dataset.state=busy?'loading':complete?'success':blocked?'blocked':retryFailed?'error':'idle';
  button.setAttribute('aria-busy',String(busy));
  buttonLabel.textContent=busy?'Preparing your boarding pass…':complete?'Check your inbox ✓':blocked?'Verification unavailable':retryFailed?'Try again':label;
  arrow.hidden=busy||complete||blocked;
 };
 const message=text=>{result.textContent=text};
 const reset=()=>{token='';if(widget!==null&&window.turnstile){try{window.turnstile.reset(widget)}catch{message('Verification could not restart. Please refresh the page.')}}sync()};
 form.addEventListener('input',sync);
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(!form.reportValidity()||busy||complete||blocked||!token)return;
  const submittedToken=token;token='';busy=true;retryFailed=false;sync();message('Preparing your boarding pass…');
  let retry=true;
  try{
   const r=await fetch('/api/waitlist',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({email:form.email.value,consent:form.consent.checked,companyWebsite:form.companyWebsite.value,turnstileToken:submittedToken})});
   const data=await r.json();
   message((data.message||'Please try again.')+(data.code?' ('+data.code+')':''));
   if(r.ok&&data.ok){
    complete=true;retry=false;
    form.querySelectorAll('input').forEach(el=>el.disabled=true);
    if(widget!==null&&window.turnstile){try{window.turnstile.remove(widget)}catch{}}
    document.getElementById('captcha').hidden=true;
   }else if(data.retry===false){blocked=true;retry=false}else{retryFailed=true}
  }catch{retryFailed=true;message('Unable to connect. Please try again.')}
  finally{busy=false;if(retry)reset();else sync()}
 });
 try{
  const response=await fetch('/api/waitlist/config',{cache:'no-store',credentials:'same-origin'});
  if(!response.ok)return;
  const config=await response.json();if(!config.enabled||!config.siteKey)return;
  form.hidden=false;sync();
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
  script.onload=()=>{try{widget=window.turnstile.render('#captcha',{sitekey:config.siteKey,action:'waitlist',callback:t=>{if(!complete&&!blocked){token=t;sync()}},'expired-callback':()=>{token='';sync()},'error-callback':()=>{token='';sync();if(!complete&&!blocked)message('Verification unavailable. Please reload and try again.')}});sync()}catch{message('Verification unavailable. Please reload and try again.')}};
  script.onerror=()=>{message('Verification unavailable. Please reload and try again.')};
  document.head.append(script);
 }catch{return}
})();
