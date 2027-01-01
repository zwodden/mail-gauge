const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export function boardingPass(verifyUrl,unsubscribeUrl) {
 const url=escape(verifyUrl), unsubscribe=escape(unsubscribeUrl)
 const subject='Your PreMailCheck boarding pass — confirm your email'
 const text='PREMAILCHECK | BOARDING PASS\n\nYou’re one step away from joining our boarding list.\nConfirm your email to receive the launch date and launch announcement:\n'+verifyUrl+'\n\nThis link expires in 24 hours. If you did not request this, ignore this email. No subscription is active until you confirm.\n\nManage or cancel your subscription: '+unsubscribeUrl+'\n\nPreMailCheck · premailcheck.com'
 const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PreMailCheck Boarding Pass</title></head><body style="margin:0;background-color:#FAF9F6;color:#111827;font-family:Arial,sans-serif">
 <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF9F6"><tr><td align="center" style="padding:32px 12px">
 <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E5E5E0;border-radius:10px">
 <tr><td style="background:#111827;padding:24px;color:#FFFFFF"><div style="font-size:20px;font-weight:bold">PreMailCheck</div><div style="color:#34D399;font-size:12px;letter-spacing:1px;margin-top:10px">BOARDING PASS · PRE-LAUNCH</div></td></tr>
 <tr><td style="padding:28px 24px"><h1 style="font-size:27px;line-height:1.2;margin:0 0 14px">You're one step away from boarding.</h1><p style="font-size:16px;line-height:1.6;color:#57534E;margin:0 0 24px">Confirm your email to join our boarding list and receive the launch date announcement and a notification when we go live.</p>
 <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F3F2EE;border:1px solid #E5E5E0"><tr><td style="padding:15px;font-size:12px;color:#57534E">DESTINATION<br><strong style="font-size:16px;color:#111827">LAUNCH</strong></td><td style="padding:15px;font-size:12px;color:#57534E">STATUS<br><strong style="font-size:16px;color:#047857">AWAITING CONFIRMATION</strong></td></tr></table>
 <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:24px"><tr><td bgcolor="#059669" style="border-radius:6px"><a href="${url}" style="display:inline-block;padding:14px 24px;color:#FFFFFF;font-size:16px;font-weight:bold;text-decoration:none">Confirm boarding</a></td></tr></table>
 <p style="color:#57534E;font-size:13px;line-height:1.6;margin:24px 0 0">Your boarding pass expires in 24 hours. If you didn't request this email, simply ignore it. You won't be subscribed until you confirm. <a href="${unsubscribe}" style="color:#047857">Unsubscribe or cancel this request</a>.</p></td></tr>
 <tr><td style="border-top:1px dashed #E5E5E0;padding:20px 24px;color:#57534E;font-size:12px">© PreMailCheck · <a style="color:#047857" href="https://premailcheck.com/">premailcheck.com</a></td></tr></table></td></tr></table></body></html>`
 return {subject,text,html}
}
