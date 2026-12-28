#!/usr/bin/env python3
"""patch CRMCARD (night test 12/28): after a customer signs, the PM's ✅ Approvals shows "Schedule of values draft", "Deposit invoice draft" and other cards that
only change something inside the CRM (channel 'crm': the server never sends those to a customer). They read "🟠 Goes to the customer · Approve sends this e-mail to
Hannah Homeowner: “Schedule of values draft …”", with "✅ Approve & send" and "This sends it to the customer." — so people do not dare to press it, or think the
customer was told. Now those cards say what really happens. The deposit draft that has its amount is really made AND sent (invsend cardSay), and says that.
index.html only.   python3 tools/patch_CRMCARD.py [index.html]     a second run says "already patched" """
import sys, os
F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
R = [("W._gcApprSay = function(x, last){\n  if (!x) return '';\n",
      "/* patch CRMCARD: 'crm' = approving only changes something in the CRM · 'inv' = a deposit / draw draft with its amount: made and sent · 'invd' = one without an amount: a draft only · '' = a real message */\n"
      "W._gcCrmOnly = function(x){ if (!x || s(x.channel) !== 'crm' || s(x.to) || s(x.kind) === 'sub_autoinvite') return ''; var a = (x.meta && x.meta.apply) || {}; if (s(a.op) !== 'create_invoice') return 'crm'; return +((x.meta || {}).amount || ((a.data || {}).invoice || {}).amt || 0) > 0 ? 'inv' : 'invd'; };\n"
      "W._gcApprSay = function(x, last){\n  if (!x) return '';\n"
      "  var co = W._gcCrmOnly(x); if (co && !/^(dup_review|bid_review|social_post|soc_week)$/.test(x.kind)) { var cw = co === 'inv' ? 'makes the invoice and sends it to the customer. Don’t approve: nothing is sent.' : co === 'invd' ? 'makes the draft invoice on the job. Type the amount on it, then press Send — nothing goes to the customer before that.' : 'saves it in the CRM. Nothing is sent to the customer.'; return last ? 'Approve ' + cw : 'Approve passes it to Owner 1 or Owner 2; when they approve, it ' + cw; }   /* patch CRMCARD */\n"),
     ("return { t: 1, why: x.channel === 'sms' ? 'Text to the customer' : 'Goes to the customer' };\n",
      "return { t: 1, why: x.channel === 'sms' ? 'Text to the customer' : /^(crm|invd)$/.test(window._gcCrmOnly ? window._gcCrmOnly(x) : '') ? 'In the CRM — nothing is sent' : 'Goes to the customer' };   /* patch CRMCARD */\n"),
     ("|| '✅ Approve — put in portal' : (realAdmin() || lastStep) ? '✅ Approve & send' : '✅ Approve → Owner 1 / Owner 2', mode:",
      "|| '✅ Approve — put in portal' : (realAdmin() || lastStep) ? (/^(crm|invd)$/.test(W._gcCrmOnly ? W._gcCrmOnly(x) : '') ? '✅ Approve' /* patch CRMCARD */ : '✅ Approve & send') : '✅ Approve → Owner 1 / Owner 2', mode:"),
     (" || 'This puts it in the customer’s portal.' : (realAdmin() || lastStep) ? 'This sends it to ' + (s(x.to) || 'the customer') + '.' : '',",
      " || 'This puts it in the customer’s portal.' : (realAdmin() || lastStep) ? (/^(crm|invd)$/.test(W._gcCrmOnly ? W._gcCrmOnly(x) : '') ? 'Nothing is sent to the customer.' /* patch CRMCARD */ : 'This sends it to ' + (s(x.to) || 'the customer') + '.') : '',"),
     ("function ok(x){ return !!(x && x.status === 'waiting' && s(x.kind) && !NO.test(s(x.kind))); }\nfunction lastStep(x)",
      "function ok(x){ return !!(x && x.status === 'waiting' && s(x.kind) && !NO.test(s(x.kind)) && !/^(crm|invd)$/.test(W._gcCrmOnly ? W._gcCrmOnly(x) : '')); }   /* patch CRMCARD: nothing would be sent, so no second button */\nfunction lastStep(x)")]
s = open(F, encoding='utf-8').read()
if 'patch CRMCARD' in s: print('already patched'); sys.exit()
for a, b in R:
    if s.count(a) != 1: sys.exit('CRMCARD: found ' + str(s.count(a)) + ' times: ' + a[:90])
    s = s.replace(a, b)
open(F, 'w', encoding='utf-8').write(s); print('patched')
