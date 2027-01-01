// A direct visit is not proof of a completed subscription action.
const expected=document.querySelector('main .card').dataset.action;
let verified=false;
try{
 const marker=JSON.parse(sessionStorage.getItem('pmc-boarding-result')||'null');
 const age=Date.now()-Number(marker?.at);
 verified=marker?.action===expected&&age>=0&&age<10*60*1000;
 if(verified)sessionStorage.removeItem('pmc-boarding-result');
}catch{}
if(verified){
 document.querySelector('#verified').hidden=false;
 document.querySelector('#unverified').hidden=true;
 document.querySelector('#success-heading').focus();
}
