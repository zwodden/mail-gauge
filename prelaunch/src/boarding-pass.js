import {boardingTemplate} from './boarding-pass-template.generated.js';
const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function boardingPass(verifyUrl,unsubscribeUrl) {
 const subject='Your PreMailCheck boarding pass — confirm your email';
 const text="PREMAILCHECK | BOARDING PASS\n\nYou’re one step away from boarding. Confirm your email to receive the launch date announcement and a notification when we go live:\n"+verifyUrl+"\n\nYour boarding pass expires in 24 hours. If you didn't request this email, simply ignore it. Your subscription is not active until you confirm.\n\nOnly launch-related updates. Unsubscribe or cancel request: "+unsubscribeUrl+"\n\nPreMailCheck · https://premailcheck.com/\nPrivacy notice: https://premailcheck.com/privacy/";
 const html=boardingTemplate.replace('%%CONFIRM_URL%%',()=>escape(verifyUrl)).replace('%%UNSUBSCRIBE_URL%%',()=>escape(unsubscribeUrl));
 return {subject,text,html};
}
